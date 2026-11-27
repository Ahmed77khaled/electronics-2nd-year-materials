begin;

alter table public.portal_notifications add column if not exists withdrawn_at timestamptz;

create or replace function public.list_sent_portal_notifications(p_before_time timestamptz default null, p_before_id uuid default null)
returns table (id uuid, title text, message text, sent_at timestamptz, file_title text)
language plpgsql stable security definer set search_path = ''
as $$
begin
  if not public.is_admin() then
    raise exception 'material_admin_required' using errcode = '42501';
  end if;

  return query
  select n.id, n.title, n.message, n.sent_at, file.title
  from public.portal_notifications n
  left join public.resources file on file.id = n.resource_id
  where n.withdrawn_at is null
    and (p_before_time is null or (n.sent_at, n.id) < (p_before_time, p_before_id))
  order by n.sent_at desc, n.id desc limit 30;
end;
$$;

create or replace function public.withdraw_portal_notification(p_id uuid)
returns boolean
language plpgsql security definer set search_path = ''
as $$
begin
  if not public.is_admin() then
    raise exception 'material_admin_required' using errcode = '42501';
  end if;

  update public.portal_notifications set withdrawn_at = now()
  where id = p_id and withdrawn_at is null;
  return found;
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
    where (select auth.uid()) is not null and n.withdrawn_at is null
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

create or replace function public.list_withdrawn_portal_notification_ids(p_ids uuid[])
returns uuid[]
language sql stable security definer set search_path = ''
as $$
  select coalesce(array_agg(n.id), '{}'::uuid[])
  from public.portal_notifications n
  where (select auth.uid()) is not null and n.withdrawn_at is not null and n.id = any(p_ids);
$$;

revoke all on function public.list_sent_portal_notifications(timestamptz, uuid) from public, anon, authenticated;
revoke all on function public.withdraw_portal_notification(uuid) from public, anon, authenticated;
revoke all on function public.list_withdrawn_portal_notification_ids(uuid[]) from public, anon, authenticated;
grant execute on function public.list_sent_portal_notifications(timestamptz, uuid) to authenticated;
grant execute on function public.withdraw_portal_notification(uuid) to authenticated;
grant execute on function public.list_withdrawn_portal_notification_ids(uuid[]) to authenticated;

commit;
