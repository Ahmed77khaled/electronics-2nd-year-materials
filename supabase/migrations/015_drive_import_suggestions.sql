begin;

create table public.drive_import_sources (
  drive_folder_id text primary key check (drive_folder_id ~ '^[A-Za-z0-9_-]{10,150}$'),
  scanned_at timestamptz
);

create table public.drive_import_files (
  drive_folder_id text not null references public.drive_import_sources(drive_folder_id) on delete cascade,
  drive_id text not null check (drive_id ~ '^[A-Za-z0-9_-]{10,150}$'),
  name text not null check (char_length(name) between 1 and 180 and name !~ '^[[:space:]]*$'),
  resource_key text check (resource_key ~ '^[A-Za-z0-9_-]{1,150}$'),
  first_seen_at timestamptz not null,
  last_seen_at timestamptz not null,
  reviewable boolean not null,
  dismissed_at timestamptz,
  primary key (drive_folder_id, drive_id)
);

alter table public.drive_import_sources enable row level security;
alter table public.drive_import_files enable row level security;
revoke all on public.drive_import_sources, public.drive_import_files from public, anon, authenticated, service_role;

create function public.get_drive_import_sources()
returns table(folder_key text, drive_folder_id text, scanned_at timestamptz)
language sql stable security definer set search_path = ''
as $$
  with catalog_folders as (
    select distinct on (folder.url) folder.resource_key as folder_key,
      substring(folder.url from '/folders/([A-Za-z0-9_-]+)$') as drive_folder_id
    from public.resources folder
    join public.courses course on course.id = folder.course_id and course.is_active
    join public.portal_terms term on term.key = course.term_key and term.status = 'published'
    left join public.resources container on container.id = folder.parent_resource_id
    where folder.is_active
      and folder.resource_key ~ '^SUB_[A-Z0-9_]+$'
      and folder.url ~ '^https://drive[.]google[.]com/drive/folders/[A-Za-z0-9_-]{10,150}$'
      -- Match the publishing RPC: text-only chips reuse their parent URL.
      and (folder.resource_type = 'folder' or folder.url is distinct from container.url)
    order by folder.url, folder.sort_order, folder.resource_key
  )
  select catalog.folder_key, catalog.drive_folder_id, scans.scanned_at
  from catalog_folders catalog
  left join public.drive_import_sources scans using (drive_folder_id)
  order by scans.scanned_at nulls first, catalog.folder_key;
$$;

create function public.record_drive_import_scan(
  p_folder_key text, p_drive_folder_id text, p_scanned_at timestamptz, p_files jsonb
)
returns boolean
language plpgsql security definer set search_path = ''
as $$
declare
  v_last_scan timestamptz;
begin
  if not exists (
    select 1 from public.get_drive_import_sources() source
    where source.folder_key = p_folder_key and source.drive_folder_id = p_drive_folder_id
  ) then
    raise exception 'drive_import_invalid_folder' using errcode = '22023';
  end if;
  if p_scanned_at is null or jsonb_typeof(p_files) is distinct from 'array' then
    raise exception 'drive_import_invalid_scan' using errcode = '22023';
  end if;

  insert into public.drive_import_sources(drive_folder_id)
  values (p_drive_folder_id) on conflict do nothing;

  select source.scanned_at into v_last_scan
  from public.drive_import_sources source
  where source.drive_folder_id = p_drive_folder_id
  for update;
  if v_last_scan is not null and p_scanned_at <= v_last_scan then
    return false;
  end if;

  -- The first complete snapshot is a baseline. Earlier files stay out of the inbox.
  insert into public.drive_import_files(drive_folder_id, drive_id, name, resource_key, first_seen_at, last_seen_at, reviewable)
  select p_drive_folder_id, file.id, file.name, file.resource_key, p_scanned_at, p_scanned_at, v_last_scan is not null
  from jsonb_to_recordset(p_files) as file(id text, name text, resource_key text)
  on conflict (drive_folder_id, drive_id) do update
  set name = excluded.name, resource_key = excluded.resource_key, last_seen_at = excluded.last_seen_at;

  update public.drive_import_sources set scanned_at = p_scanned_at where drive_folder_id = p_drive_folder_id;
  return true;
end;
$$;

create function public.list_drive_import_suggestions()
returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
declare
  v_result jsonb;
begin
  if not public.is_admin() then
    raise exception 'material_admin_required' using errcode = '42501';
  end if;

  with active_sources as (
    select * from public.get_drive_import_sources()
  ), latest_files as (
    select distinct on (file.drive_id) source.folder_key, file.drive_id, file.name, file.first_seen_at,
      'https://drive.google.com/file/d/' || file.drive_id || '/view' ||
        coalesce('?resourcekey=' || file.resource_key, '') as url
    from public.drive_import_files file
    join active_sources source using (drive_folder_id)
    where source.scanned_at = file.last_seen_at and file.reviewable and file.dismissed_at is null and not exists (
      select 1 from public.resources published
      where published.published_at is not null
        and split_part(published.url, '?', 1) = 'https://drive.google.com/file/d/' || file.drive_id || '/view'
    )
    order by file.drive_id, file.last_seen_at desc, source.folder_key
  ), pending as (
    select * from latest_files order by first_seen_at desc, folder_key, drive_id
    limit 50
  )
  select jsonb_build_object(
    'scanned_at', (select max(scanned_at) from active_sources),
    'folder_count', (select count(*) from active_sources),
    'scanned_count', (select count(scanned_at) from active_sources),
    'items', coalesce(jsonb_agg(to_jsonb(pending) order by first_seen_at desc, folder_key, drive_id), '[]'::jsonb)
  ) into v_result from pending;
  return v_result;
end;
$$;

create function public.dismiss_drive_import_suggestion(p_folder_key text, p_drive_id text)
returns boolean
language plpgsql security definer set search_path = ''
as $$
begin
  if not public.is_admin() then
    raise exception 'material_admin_required' using errcode = '42501';
  end if;
  update public.drive_import_files file set dismissed_at = now()
  from public.get_drive_import_sources() source
  where source.folder_key = p_folder_key and source.drive_folder_id = file.drive_folder_id
    and file.drive_id = p_drive_id and file.reviewable and file.dismissed_at is null;
  return found;
end;
$$;

revoke all on function public.get_drive_import_sources() from public, anon, authenticated;
revoke all on function public.record_drive_import_scan(text, text, timestamptz, jsonb) from public, anon, authenticated;
revoke all on function public.list_drive_import_suggestions() from public, anon, authenticated;
revoke all on function public.dismiss_drive_import_suggestion(text, text) from public, anon, authenticated;
grant execute on function public.get_drive_import_sources() to service_role;
grant execute on function public.record_drive_import_scan(text, text, timestamptz, jsonb) to service_role;
grant execute on function public.list_drive_import_suggestions() to authenticated;
grant execute on function public.dismiss_drive_import_suggestion(text, text) to authenticated;

commit;
