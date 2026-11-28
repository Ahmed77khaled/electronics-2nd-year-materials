begin;

-- Previously shared PDFs matched to their current Drive folders.
with files(folder_key, drive_id, title) as (
  values
    ('SUB_04_CIRCUITS_SHEETS', '1UZJ0RYwrwdiX0nPKzh-c2TBwCvtNdJhr', 'حل شيت 2 — الدوائر الكهربية'),
    ('SUB_04_CIRCUITS_SHEETS', '1DqWHyFMYZ1V-b14UMUr3KFDNxjpmBPdK', 'حل شيت 3 — الدوائر الكهربية'),
    ('SUB_04_CIRCUITS_SHEETS', '1F0dVNDFy5CES8MUwoMtoy-JR_GAjnJsX', 'حل شيت 4 — الدوائر الكهربية'),
    ('SUB_04_CIRCUITS_SHEETS', '1uECfrpCKTh8Y8IN554VSV_yyGEcuYLya', 'أسئلة شيت 4 — الدوائر الكهربية'),
    ('SUB_01_EMF_MIDTERMS_FOLDER', '185XrR9FtYVqmzmQXhsjc6dfoVSRpZLkp', 'حل ميدترم المجالات'),
    ('SUB_01_EMF_QUIZZES_FOLDER', '1eil5iaZ8wevcfEZzls2fUoqHYps8Xz7S', 'حل كويز 1 — المجالات'),
    ('SUB_01_EMF_QUIZZES_FOLDER', '1bPSqnMRnmXpnjFCb0msIBkVdRwK1XcRO', 'كويز 2 — المجالات — 2025–2026'),
    ('SUB_02_LOGIC_EXAMS_FINALS', '1HRfw_BE9muMDFujlLXicsyfaudp5qOw-', 'حل فاينل الدوائر المنطقية — 2023–2024'),
    ('SUB_02_LOGIC_EXAMS_FINALS', '1dQGjGhI8wpNd4w6CBkf3znCrxD9Y5diL', 'حل فاينل الدوائر المنطقية — 2024–2025'),
    ('SUB_02_LOGIC_EXAMS_MIDTERMS', '1wY9Dt228Op2RHL8oF8W_yfaP4k3-mixW', 'أسئلة ميدترم الدوائر المنطقية — 2022–2023'),
    ('SUB_02_LOGIC_EXAMS_MIDTERMS', '1OpwENG4TAGcmLm2Cyfph6iqfRcfbGqaW', 'حل ميدترم الدوائر المنطقية — 2022–2023'),
    ('SUB_02_LOGIC_EXAMS_MIDTERMS', '128cavyVLZjXdkxkbPbrBtZZ7EzDC6qAG', 'حل ميدترم الدوائر المنطقية — 2023–2024'),
    ('SUB_02_LOGIC_EXAMS_MIDTERMS', '19lu3fs9G3DpvQ5rf-WoF_lm-uRWkOYvZ', 'حل ميدترم الدوائر المنطقية — 2024–2025'),
    ('SUB_02_LOGIC_EXAMS_MIDTERMS', '1Ma_dstJvE7lOlQw1vst1pMNCS0Z1q278', 'حل ميدترم الدوائر المنطقية — 2025–2026'),
    ('SUB_02_LOGIC_EXAMS_QUIZZES', '1jmK-aXTT8sRHWgNyl1prxY-mWTyxkq0X', 'حل كويز 1 — الدوائر المنطقية — 2025–2026'),
    ('SUB_02_LOGIC_EXAMS_QUIZZES', '1BwidX6dAYiMAQjza0A4IZwCMDSBp7wKF', 'حل كويز 2 — الدوائر المنطقية — 2025–2026'),
    ('SUB_03_OOP_JAVA_MAT_EXAMS_FINALS', '1HCNE3Rd7WCH5Lv7VXj9nINnE7A6a9A_N', 'فاينل الجافا — H.I.E — 2025–2026'),
    ('SUB_03_OOP_JAVA_MAT_EXAMS_MIDTERMS', '1eddCebgdUVhyd6x6TYLrrUcpZWekcSol', 'ميدترم الجافا — H.I.E — 2025–2026'),
    ('SUB_03_OOP_JAVA_OTHER_FINALS', '15gxkbppjaZc26tm4ce-pMv9VcPwNRe1o', 'فاينل الجافا — معهد دمياط الجديدة — 2023–2024'),
    ('SUB_03_OOP_JAVA_OTHER_FINALS', '1dlffpNt9U6rUoaDfb1m0I6a-DM6Uv1xZ', 'نموذج إجابة الجافا — معهد دمياط الجديدة — 2025'),
    ('SUB_04_CIRCUITS_EXAMS_FINALS', '1w4G2RJ91jNYkqc9ppF-Vg3WElttI9-U3', 'حل فاينل الدوائر الكهربية — 2024–2025'),
    ('SUB_04_CIRCUITS_EXAMS_FINALS', '1ZEWXK1xasG3js6TmJdrOH-m4avGf5ydN', 'أسئلة فاينل الدوائر الكهربية — 2024–2025'),
    ('SUB_04_CIRCUITS_EXAMS_MIDTERMS', '1hEXh8605cLUhLo761z4AiNr7CLihjvzK', 'حل ميدترم الدوائر الكهربية'),
    ('SUB_05_MATH5_EXAMS', '1eyl8KdeMYyanFLaZx75FaXHwc7MaLRTG', 'باقي أسئلة الامتحان — رياضيات 5'),
    ('SUB_05_MATH5_FINALS_FOLDER', '1hRQQWbjirQvsoBjuY2OfYUfyqB_oZVE-', 'حل الفاينل — رياضيات 5')
)
insert into public.resources (
  course_id, parent_resource_id, resource_key, title, resource_type, url, published_at, notify_students
)
select folder.course_id, folder.id, files.folder_key || '_FILE_' || files.drive_id,
  files.title, 'drive', 'https://drive.google.com/file/d/' || files.drive_id || '/view', now(), false
from files
join public.resources folder on folder.resource_key = files.folder_key and folder.is_active
join public.courses course on course.id = folder.course_id and course.is_active and course.term_key = 'year-2-t1'
where not exists (
  select 1 from public.resources existing
  where substring(existing.url from '/file/(?:u/[0-9]+/)?d/([A-Za-z0-9_-]+)') = files.drive_id
    or substring(existing.url from '[?&]id=([A-Za-z0-9_-]+)') = files.drive_id
)
on conflict (resource_key) do nothing;

commit;
