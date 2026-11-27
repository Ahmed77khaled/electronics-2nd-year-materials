begin;

create table if not exists public.portal_notifications (
  id uuid primary key,
  resource_id uuid references public.resources(id) on delete cascade,
  title text not null check (char_length(title) between 1 and 120 and title !~ '^[[:space:]]*$'),
  message text not null check (char_length(message) between 1 and 1000 and message !~ '^[[:space:]]*$'),
  sent_at timestamptz not null default now()
);

create index if not exists portal_notifications_sent_idx on public.portal_notifications (sent_at desc, id desc);

create table if not exists public.portal_notification_receipts (
  user_id uuid not null references auth.users(id) on delete cascade,
  notification_id uuid not null references public.portal_notifications(id) on delete cascade,
  read_at timestamptz,
  dismissed_at timestamptz,
  primary key (user_id, notification_id)
);

alter table public.portal_notifications enable row level security;
alter table public.portal_notification_receipts enable row level security;
revoke all on public.portal_notifications, public.portal_notification_receipts from public, anon, authenticated;

insert into public.portal_notifications (id, resource_id, title, message, sent_at)
select id, id, 'ملف جديد في المكتبة', 'اتضاف ملف «' || title || '».', published_at
from public.resources where published_at is not null and notify_students
on conflict (id) do nothing;

create or replace function public.send_portal_notification(p_id uuid, p_resource_key text, p_title text, p_message text)
returns boolean
language plpgsql security definer set search_path = ''
as $$
declare
  v_resource_id uuid;
  v_title text := btrim(p_title);
  v_message text := btrim(p_message);
begin
  if not public.is_admin() then
    raise exception 'material_admin_required' using errcode = '42501';
  end if;
  if p_id is null or v_title is null or v_message is null
    or char_length(v_title) not between 1 and 120 or char_length(v_message) not between 1 and 1000
    or v_title ~ '^[[:space:]]*$' or v_message ~ '^[[:space:]]*$' then
    raise exception 'notification_invalid_text' using errcode = '22023';
  end if;

  if p_resource_key is not null then
    select file.id into v_resource_id
    from public.resources file
    join public.resources folder on folder.id = file.parent_resource_id and folder.is_active
    join public.courses course on course.id = file.course_id and course.is_active
    where file.resource_key = p_resource_key and file.is_active and file.published_at is not null;
    if not found then
      raise exception 'notification_file_unavailable' using errcode = '22023';
    end if;
  end if;

  insert into public.portal_notifications (id, resource_id, title, message)
  values (p_id, v_resource_id, v_title, v_message)
  on conflict (id) do nothing;
  return found;
end;
$$;

create or replace function public.publish_portal_material_with_notification(
  p_parent_key text, p_title text, p_url text, p_notification_id uuid, p_notification_title text, p_message text
)
returns table (resource_key text, title text, created boolean, notification_sent boolean)
language plpgsql security invoker set search_path = ''
as $$
declare
  v_file record;
  v_sent boolean := false;
begin
  select * into v_file from public.publish_portal_material(p_parent_key, p_title, p_url, false);
  if v_file.created then
    v_sent := public.send_portal_notification(p_notification_id, v_file.resource_key, p_notification_title, p_message);
    if not v_sent then
      raise exception 'notification_id_conflict' using errcode = '22023';
    end if;
  end if;
  return query select v_file.resource_key, v_file.title, v_file.created, v_sent;
end;
$$;

create or replace function public.list_portal_notifications(p_before_time timestamptz default null, p_before_id uuid default null)
returns jsonb
language sql stable security definer set search_path = ''
as $$
  with inbox as materialized (
    select n.id, n.title, n.message, n.sent_at, receipt.read_at, receipt.dismissed_at,
      file.id as resource_id, file.resource_key, file.title as file_title, file.url, folder.resource_key as parent_key
    from public.portal_notifications n
    left join public.portal_notification_receipts receipt on receipt.notification_id = n.id and receipt.user_id = (select auth.uid())
    left join public.resources file on file.id = n.resource_id and file.is_active
    left join public.resources folder on folder.id = file.parent_resource_id and folder.is_active
    left join public.courses course on course.id = file.course_id and course.is_active
    where (select auth.uid()) is not null
      and (n.resource_id is null or (folder.id is not null and course.id is not null))
  ), page as (
    select * from inbox
    where p_before_time is null or (sent_at, id) < (p_before_time, p_before_id)
    order by sent_at desc, id desc limit 30
  ), entry as (
    select * from inbox
    where read_at is null and dismissed_at is null and sent_at > now() - interval '14 days'
    order by sent_at desc, id desc limit 3
  )
  select jsonb_build_object(
    'items', coalesce((select jsonb_agg(to_jsonb(page) order by sent_at desc, id desc) from page), '[]'::jsonb),
    'entry', coalesce((select jsonb_agg(to_jsonb(entry) order by sent_at desc, id desc) from entry), '[]'::jsonb),
    'unread_count', (select count(*) from inbox where read_at is null)
  );
$$;

create or replace function public.update_portal_notification_receipts(p_ids uuid[], p_read boolean)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_user_id uuid := auth.uid();
begin
  if v_user_id is null then
    raise exception 'notification_sign_in_required' using errcode = '42501';
  end if;
  if coalesce(cardinality(p_ids), 0) not between 1 and 30 or p_read is null then
    raise exception 'notification_invalid_selection' using errcode = '22023';
  end if;

  insert into public.portal_notification_receipts as receipt (user_id, notification_id, read_at, dismissed_at)
  select v_user_id, n.id, case when p_read then now() end, case when not p_read then now() end
  from public.portal_notifications n where n.id = any(p_ids)
  on conflict (user_id, notification_id) do update set
    read_at = coalesce(receipt.read_at, excluded.read_at),
    dismissed_at = coalesce(receipt.dismissed_at, excluded.dismissed_at);
end;
$$;

revoke all on function public.send_portal_notification(uuid, text, text, text) from public, anon, authenticated;
revoke all on function public.publish_portal_material_with_notification(text, text, text, uuid, text, text) from public, anon, authenticated;
revoke all on function public.list_portal_notifications(timestamptz, uuid) from public, anon, authenticated;
revoke all on function public.update_portal_notification_receipts(uuid[], boolean) from public, anon, authenticated;
grant execute on function public.send_portal_notification(uuid, text, text, text) to authenticated;
grant execute on function public.publish_portal_material_with_notification(text, text, text, uuid, text, text) to authenticated;
grant execute on function public.list_portal_notifications(timestamptz, uuid) to authenticated;
grant execute on function public.update_portal_notification_receipts(uuid[], boolean) to authenticated;

commit;
