begin;

-- Keep existing resource UUIDs so old links, published materials and analytics stay attached.
-- New Drive folders will be baselined by the scheduled scanner on their first scan.
do $$
declare
  entry record;
  parent_row public.resources%rowtype;
begin
  for entry in
    select * from (values
      (1, 'SUB_01_EMF_MAT', 'Material', 'folder', 'https://drive.google.com/drive/folders/11uJnVqIpCF3Wy2VzAVCDoJ6vnZ9dacFW', 'SUB_01_EMF_MAIN', 'emf'),
      (2, 'SUB_01_EMF_SHEETS', 'Sheets', 'folder', 'https://drive.google.com/drive/folders/1mXY9NP1Sq3pKexiRKuO17ZIRJ8_qFqmO', 'SUB_01_EMF_MAIN', 'emf'),
      (3, 'SUB_05_MATH5_EXAMS', 'Exams', 'folder', 'https://drive.google.com/drive/folders/1yGkqsLHetSx_YFgCHGO51tzZFaYtFm1m', 'SUB_05_MATH5_MAIN', 'math-5'),
      (4, 'SUB_06_HUMANITIES_QUESTION_BANK', 'Question Bank', 'folder', 'https://drive.google.com/drive/folders/1ONn0eTxbqQI-qSR9qO0crfua2HadVdfK', 'SUB_06_HUMANITIES_MAIN', 'humanities'),
      (5, 'SUB_06_HUMANITIES_PRESENTATIONS', 'Presentations', 'folder', 'https://drive.google.com/drive/folders/1-6L4lJpB2-s4Sde2RhIPjnZCE59uAfiG', 'SUB_06_HUMANITIES_MAIN', 'humanities'),
      (6, 'SUB_01_EMF_MIDTERMS_FOLDER', 'Midterms', 'drive', 'https://drive.google.com/drive/folders/1Ei1k0MLENiy2R3xJN__BTVe6eimb2Nr-', 'SUB_01_EMF_EXAMS', 'emf'),
      (7, 'SUB_01_EMF_QUIZZES_FOLDER', 'Quizzes', 'drive', 'https://drive.google.com/drive/folders/1nU7hNmvqFeLpB3TDHfaJFPR9b13sIBqp', 'SUB_01_EMF_EXAMS', 'emf'),
      (8, 'SUB_03_OOP_JAVA_MAT_LECTURE', 'Lectures', 'drive', 'https://drive.google.com/drive/folders/16_ugmx-nda6q-zw-EXY6dDuTuacJ0lTO', 'SUB_03_OOP_JAVA_MAT', 'oop-java'),
      (9, 'SUB_03_OOP_JAVA_MAT_SECTIONS', 'Sections', 'drive', 'https://drive.google.com/drive/folders/1M1KiYf1V-prG4Xj_98uLV_cWxW5oh7ah', 'SUB_03_OOP_JAVA_MAT', 'oop-java'),
      (10, 'SUB_03_OOP_JAVA_MAT_LABS', 'Labs', 'drive', 'https://drive.google.com/drive/folders/1-ffJzBP2Gs0_xXHW7xOkCyQzY3TVd7v0', 'SUB_03_OOP_JAVA_MAT', 'oop-java'),
      (11, 'SUB_03_OOP_JAVA_MAT_SHEETS', 'Sheets', 'drive', 'https://drive.google.com/drive/folders/1xnSk6agCcZ3nnJ0q-N8cH1necDFEt-LL', 'SUB_03_OOP_JAVA_MAT', 'oop-java'),
      (12, 'SUB_03_OOP_JAVA_MAT_BOOK', 'Book', 'drive', 'https://drive.google.com/drive/folders/13mJgJcbwrVxVM06NNkByyMaTZDEw9uVt', 'SUB_03_OOP_JAVA_MAT', 'oop-java'),
      (13, 'SUB_03_OOP_JAVA_MAT_EXAMS', 'Exams', 'folder', 'https://drive.google.com/drive/folders/1_I7m_6gy8trRPpjWO4b0Nig8hGdd-ZK1', 'SUB_03_OOP_JAVA_MAT', 'oop-java'),
      (14, 'SUB_03_OOP_JAVA_OTHER_EXAMS', 'Exams', 'folder', 'https://drive.google.com/drive/folders/1mpU5zYpKCoC8Im0JR-mLN_ZBE1Z6hUKr', 'SUB_03_OOP_JAVA_OTHER_MAT', 'oop-java'),
      (15, 'SUB_05_MATH5_IMPORTANT_EXAMS', 'حلول باقي أسئلة الامتحانات المهمة', 'drive', 'https://drive.google.com/drive/folders/1yGkqsLHetSx_YFgCHGO51tzZFaYtFm1m', 'SUB_05_MATH5_EXAMS', 'math-5'),
      (16, 'SUB_05_MATH5_FINALS_FOLDER', 'Finals', 'folder', 'https://drive.google.com/drive/folders/1EnLBSIP8p4xdb6QH9C4PlL6W8DVAAJYd', 'SUB_05_MATH5_EXAMS', 'math-5'),
      (17, 'SUB_03_OOP_JAVA_MAT_EXAMS_MIDTERMS', 'Midterms', 'drive', 'https://drive.google.com/drive/folders/1SSntFtxalSp8V3DlgPHqvP0hoGvmQWn2', 'SUB_03_OOP_JAVA_MAT_EXAMS', 'oop-java'),
      (18, 'SUB_03_OOP_JAVA_MAT_EXAMS_FINALS', 'Finals', 'drive', 'https://drive.google.com/drive/folders/1QYiqx0voSb0Vx1jXI5AyWMEsyFqk4jk2', 'SUB_03_OOP_JAVA_MAT_EXAMS', 'oop-java'),
      (19, 'SUB_03_OOP_JAVA_MAT_EXAMS_QUIZZES', 'Quizzes', 'drive', 'https://drive.google.com/drive/folders/15iUorWXbxZNrlJGVfKKwN-buaysAZUE0', 'SUB_03_OOP_JAVA_MAT_EXAMS', 'oop-java'),
      (20, 'SUB_03_OOP_JAVA_OTHER_MIDTERMS', 'Midterms', 'drive', 'https://drive.google.com/drive/folders/1fnchkZk2ju544e7aDpqZzvgY0iGNZZZb', 'SUB_03_OOP_JAVA_OTHER_EXAMS', 'oop-java'),
      (21, 'SUB_03_OOP_JAVA_OTHER_FINALS', 'Finals', 'drive', 'https://drive.google.com/drive/folders/11bdg5s8AF-6Lu5OeWf_psHLyM8mE1r5P', 'SUB_03_OOP_JAVA_OTHER_EXAMS', 'oop-java'),
      (22, 'SUB_03_OOP_JAVA_OTHER_QUIZZES', 'Quizzes', 'drive', 'https://drive.google.com/drive/folders/1tOwNm4UHXRwMWokCzhkGMrIfiwXD0PV-', 'SUB_03_OOP_JAVA_OTHER_EXAMS', 'oop-java'),
      (23, 'SUB_05_MATH5_FINAL_SOLVED', 'حل امتحان الفاينل السابق', 'drive', 'https://drive.google.com/drive/folders/1EnLBSIP8p4xdb6QH9C4PlL6W8DVAAJYd', 'SUB_05_MATH5_FINALS_FOLDER', 'math-5')
    ) as changes(position, resource_key, title, resource_type, url, parent_key, course_slug)
    order by position
  loop
    select parent.* into strict parent_row
    from public.resources parent
    join public.courses course on course.id = parent.course_id
    where parent.resource_key = entry.parent_key
      and course.slug = entry.course_slug;

    insert into public.resources (course_id, parent_resource_id, resource_key, title, resource_type, url)
    values (parent_row.course_id, parent_row.id, entry.resource_key, entry.title, entry.resource_type, entry.url)
    on conflict (resource_key) do update set
      parent_resource_id = excluded.parent_resource_id,
      title = excluded.title,
      resource_type = excluded.resource_type,
      url = excluded.url
    where resources.course_id = excluded.course_id;
    if not found then
      raise exception 'Resource belongs to a different course: %', entry.resource_key;
    end if;
  end loop;
end;
$$;

commit;
