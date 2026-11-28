begin;

-- Publish one already shared Drive PDF for the direct-link pilot.
insert into public.resources (
  course_id, parent_resource_id, resource_key, title, resource_type, url, published_at, notify_students
)
select folder.course_id, folder.id,
  'SUB_04_CIRCUITS_SHEETS_FILE_1gGRpCDSC7ZkdwVnTfJi93gLxG9LqDSS2',
  'حل شيت 1 — الدوائر الكهربية', 'drive',
  'https://drive.google.com/file/d/1gGRpCDSC7ZkdwVnTfJi93gLxG9LqDSS2/view', now(), false
from public.resources folder
join public.courses course on course.id = folder.course_id
where folder.resource_key = 'SUB_04_CIRCUITS_SHEETS'
  and course.term_key = 'year-2-t1'
  and folder.is_active and course.is_active
on conflict (resource_key) do nothing;

commit;
