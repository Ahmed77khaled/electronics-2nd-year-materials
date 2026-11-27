begin;

create table if not exists public.study_levels (
  key text primary key check (key ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  name text not null,
  sort_order integer not null
);

create table if not exists public.portal_terms (
  key text primary key,
  level_key text not null references public.study_levels(key),
  number integer not null check (number > 0),
  title text not null,
  status text not null check (status in ('planned', 'published')),
  unique (level_key, number),
  check (key = level_key || '-t' || number::text)
);

alter table public.study_levels enable row level security;
alter table public.portal_terms enable row level security;
revoke all on public.study_levels, public.portal_terms from public, anon, authenticated;
grant select, insert, update on public.study_levels, public.portal_terms to service_role;

insert into public.study_levels (key, name, sort_order) values
  ('year-2', 'الفرقة الثانية', 2), ('year-3', 'الفرقة الثالثة', 3)
on conflict (key) do nothing;

insert into public.portal_terms (key, level_key, number, title, status) values
  ('year-2-t1', 'year-2', 1, 'الترم الأول', 'published'),
  ('year-2-t2', 'year-2', 2, 'الترم الثاني', 'planned'),
  ('year-3-t1', 'year-3', 1, 'الترم الأول', 'planned'),
  ('year-3-t2', 'year-3', 2, 'الترم الثاني', 'planned')
on conflict (key) do nothing;

alter table public.courses add column if not exists term_key text references public.portal_terms(key);
create index if not exists courses_term_key_idx on public.courses (term_key);

update public.courses set term_key = 'year-2-t1'
where term_key is null and slug in ('general-term-1', 'emf', 'logic-circuits', 'oop-java', 'electric-circuits', 'math-5', 'humanities');

create or replace function public.list_term_published_materials(p_term_key text, p_after_key text default '')
returns table (
  resource_id uuid, resource_key text, parent_key text, title text, url text,
  published_at timestamptz, notify_students boolean
)
language sql stable security definer set search_path = ''
as $$
  select file.id, file.resource_key, folder.resource_key, file.title, file.url, file.published_at, file.notify_students
  from public.resources file
  join public.resources folder on folder.id = file.parent_resource_id and folder.is_active
  join public.courses course on course.id = file.course_id and course.is_active
  join public.portal_terms term on term.key = course.term_key and term.status = 'published'
  where (select auth.uid()) is not null and term.key = p_term_key
    and file.is_active and file.published_at is not null and file.resource_key > p_after_key
  order by file.resource_key limit 200;
$$;

create or replace function public.list_term_portal_notifications(
  p_term_key text, p_before_time timestamptz default null, p_before_id uuid default null
)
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
    left join public.portal_terms term on term.key = course.term_key and term.status = 'published'
    where (select auth.uid()) is not null and n.withdrawn_at is null
      and (n.resource_id is null or (folder.id is not null and term.key = p_term_key))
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

revoke all on function public.list_term_published_materials(text, text) from public, anon, authenticated;
revoke all on function public.list_term_portal_notifications(text, timestamptz, uuid) from public, anon, authenticated;
grant execute on function public.list_term_published_materials(text, text) to authenticated;
grant execute on function public.list_term_portal_notifications(text, timestamptz, uuid) to authenticated;

-- Older clients continue to represent the original second-year term.
create or replace function public.list_published_portal_materials(p_after_key text default '')
returns table (
  resource_id uuid, resource_key text, parent_key text, title text, url text,
  published_at timestamptz, notify_students boolean
)
language sql stable security invoker set search_path = ''
as $$
  select * from public.list_term_published_materials('year-2-t1', p_after_key);
$$;

create or replace function public.list_portal_notifications(p_before_time timestamptz default null, p_before_id uuid default null)
returns jsonb
language sql stable security invoker set search_path = ''
as $$
  select public.list_term_portal_notifications('year-2-t1', p_before_time, p_before_id);
$$;

commit;
