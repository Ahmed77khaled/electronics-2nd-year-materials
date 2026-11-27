begin;

alter table public.resources
  add column if not exists published_at timestamptz,
  add column if not exists notify_students boolean not null default false;

create or replace function public.publish_portal_material(
  p_parent_key text,
  p_title text,
  p_url text,
  p_notify_students boolean
)
returns table (resource_key text, title text, created boolean)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_parent_id uuid;
  v_course_id uuid;
  v_title text := btrim(p_title);
  v_file_id text;
  v_key text;
  v_saved_title text;
begin
  if not public.is_admin() then
    raise exception 'material_admin_required' using errcode = '42501';
  end if;

  if v_title is null or char_length(v_title) not between 1 and 180 or v_title ~ '^[[:space:]]*$' then
    raise exception 'material_invalid_title' using errcode = '22023';
  end if;

  v_file_id := substring(p_url from '^https://drive[.]google[.]com/file/d/([A-Za-z0-9_-]{10,150})/view([?]resourcekey=[A-Za-z0-9_-]{1,150})?$');
  if v_file_id is null then
    raise exception 'material_invalid_link' using errcode = '22023';
  end if;

  select folder.id, folder.course_id into v_parent_id, v_course_id
  from public.resources folder
  join public.courses course on course.id = folder.course_id and course.is_active
  left join public.resources container on container.id = folder.parent_resource_id
  where folder.resource_key = p_parent_key
    and folder.is_active
    and folder.resource_key ~ '^SUB_[A-Z0-9_]+$'
    and folder.url ~ '^https://drive[.]google[.]com/drive/folders/[A-Za-z0-9_-]+$'
    -- Some folder chips are stored as Drive resources. Seeded text items
    -- repeat their parent folder's URL and are not publication destinations.
    and (folder.resource_type = 'folder' or folder.url is distinct from container.url);

  if not found then
    raise exception 'material_invalid_folder' using errcode = '22023';
  end if;

  v_key := p_parent_key || '_FILE_' || v_file_id;

  insert into public.resources as file (
    course_id, parent_resource_id, resource_key, title, resource_type, url, published_at, notify_students
  ) values (
    v_course_id, v_parent_id, v_key, v_title, 'drive', p_url, now(), coalesce(p_notify_students, false)
  )
  on conflict on constraint resources_resource_key_key do nothing
  returning file.title into v_saved_title;

  if found then
    return query select v_key, v_saved_title, true;
  else
    return query select file.resource_key, file.title, false
    from public.resources file where file.resource_key = v_key;
  end if;
end;
$$;

create or replace function public.list_published_portal_materials(p_after_key text default '')
returns table (
  resource_id uuid,
  resource_key text,
  parent_key text,
  title text,
  url text,
  published_at timestamptz,
  notify_students boolean
)
language sql
stable
security invoker
set search_path = ''
as $$
  select file.id, file.resource_key, folder.resource_key, file.title, file.url,
    file.published_at, file.notify_students
  from public.resources file
  join public.resources folder on folder.id = file.parent_resource_id and folder.is_active
  join public.courses course on course.id = file.course_id and course.is_active
  where file.is_active and file.published_at is not null and file.resource_key > p_after_key
  order by file.resource_key
  limit 200;
$$;

revoke all on function public.publish_portal_material(text, text, text, boolean) from public, anon, authenticated;
grant execute on function public.publish_portal_material(text, text, text, boolean) to authenticated;

revoke all on function public.list_published_portal_materials(text) from public, anon, authenticated;
grant execute on function public.list_published_portal_materials(text) to authenticated;

commit;
