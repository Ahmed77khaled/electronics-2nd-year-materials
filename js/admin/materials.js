(function (root) {
  'use strict';

  const data = root.AdminData;
  const errorMessages = {
    material_admin_required: 'النشر متاح لحسابات المشرفين فقط.',
    material_invalid_title: 'اكتب اسم الملف في 180 حرفًا أو أقل.',
    material_invalid_link: 'انسخ رابط مشاركة الملف من Google Drive.',
    material_invalid_folder: 'المجلد ده مش متاح للنشر. اختار مجلد تاني.'
  };
  const folderGroups = [
    ['exams', 'الامتحانات والكويزات'],
    ['sheets', 'الشيتات والتكليفات'],
    ['lectures', 'المحاضرات والمراجعات'],
    ['sections', 'السكاشن والمعامل'],
    ['summaries', 'الملخصات والأسئلة المحلولة'],
    ['books', 'الكتب والمراجع'],
    ['external', 'مصادر إضافية'],
    ['general', 'مجلدات عامة']
  ];
  const folderNames = new Map([
    ['finals', 'فاينال'], ['final exams', 'فاينال'],
    ['midterms', 'ميدترم'],
    ['quizzes', 'كويزات'], ['quizes', 'كويزات'],
    ['exams', 'امتحانات عامة'],
    ['sheets', 'الشيتات'], ['sheets&assighments', 'الشيتات والتكليفات'],
    ['lecture', 'المحاضرات'], ['lectures & revision', 'المحاضرات والمراجعات'],
    ['sections', 'السكاشن'], ['labs', 'المعامل'], ['book', 'الكتاب'],
    ['other material', 'ماتريال إضافية'],
    ['solved questions & notes', 'أسئلة محلولة وملاحظات'],
    ['lectures & summaries', 'المحاضرات والملخصات'],
    ['questions & question bank', 'بنك الأسئلة']
  ]);
  const fileKinds = [
    ['final', 'exams', /\bfinals?\b|فاينا?ل|(?:امتحان|اختبار)\s+(?:ال)?نهاي[يئ]/i],
    ['midterm', 'exams', /\bmid\s?terms?\b|ميد\s?ترم|منتصف\s+(?:ال)?ترم/i],
    ['quiz', 'exams', /\b(?:quiz|quizzes|quizes)\b|كويز/i],
    ['exam', 'exams', /\bexams?\b|امتحان|اختبار/i],
    ['sheet', 'sheets', /\b(?:sheets?|assignments?)\b|شيت|تكليف/i],
    ['lecture', 'lectures', /\blectures?\b|محاضر/i],
    ['section', 'sections', /\bsections?\b|سكشن|سكاشن/i],
    ['lab', 'sections', /\blabs?\b|معمل/i],
    ['book', 'books', /\bbooks?\b|كتاب/i]
  ];

  function guessKind(name) {
    const words = name.replace(/[_-]/g, ' ').replace(/[أإآ]/g, 'ا');
    const matches = fileKinds.filter(([, , pattern]) => pattern.test(words));
    const specific = matches.filter(([kind]) => kind !== 'exam');
    return specific.length === 1 ? specific[0] : specific.length === 0 ? matches[0] : null;
  }

  function describeFolder(registry, destination, showCard) {
    const path = [];
    for (let item = registry.getResourceById(destination.id);
      item && item.id !== destination.subject.id;
      item = registry.getResourceById(item.parentKey)) {
      path.unshift(item);
    }
    const resource = path.at(-1);
    const names = path.map(item => item.name || item.title);
    const choiceNames = path.filter(item => showCard || item.type !== 'card')
      .map(item => {
        const name = item.name || item.title;
        return folderNames.get(name.toLowerCase()) || name;
      });
    const start = 'بداية صفحة المادة';
    const kind = resource && resource.type !== 'card' ? guessKind(names.at(-1)) : null;
    return {
      ...destination,
      choice: choiceNames.length ? choiceNames.reverse().join(' — ') : resource ? 'داخل المجلد الرئيسي' : start,
      path: names.length ? names : [start],
      kind: kind?.[0],
      group: kind?.[1] || (resource?.type !== 'card' && resource?.category) || 'general'
    };
  }

  function render(main) {
    const notifications = root.AdminNotifications;
    const catalog = root.MaterialCatalog;
    main.innerHTML = `<section class="card material-publish-card" aria-labelledby="material-publish-heading">
      <h2 class="card-t" id="material-publish-heading">إضافة ملف للمكتبة</h2>
      <p class="muted">ارفع الملف على Google Drive، واكتب اسمه هنا عشان تختار مكان ظهوره للطلبة.</p>
      <section class="drive-suggestions" aria-labelledby="drive-suggestions-title" hidden></section>
      <form class="material-publish-form">
        <div class="material-form-grid">
          ${catalog.termFields}
          <label class="fld material-field">المادة والدكتور
            <select name="subject" required><option value="">اختار المادة</option></select>
          </label>
          <label class="fld material-field">اسم الملف
            <input type="text" name="title" placeholder="مثال: فاينال 2025–2026 بالحل" maxlength="180" dir="auto" required>
          </label>
          <div class="material-field material-field-wide">
            <label class="fld">مكان ظهور الملف
              <select name="folder" aria-describedby="material-folder-preview" required disabled></select>
            </label>
            <div class="material-folder-panel" data-folder-suggestion hidden>
              <div>المكان المقترح <strong data-folder-choice dir="auto"></strong></div>
              <button type="button" class="btn" data-apply-folder>اختار المكان المقترح</button>
            </div>
            <div id="material-folder-preview" aria-live="polite">
              <div class="material-folder-panel" data-folder-details hidden>
                <div>
                  <strong>مسار ظهور الملف للطالب</strong>
                  <ol class="material-folder-path" aria-label="مسار ظهور الملف"></ol>
                </div>
                <a class="lnk small" id="material-drive-folder" target="_blank" rel="noopener noreferrer">افتح المجلد على Drive ↗</a>
              </div>
            </div>
          </div>
          <label class="fld material-field material-field-wide">رابط الملف على Google Drive
            <input type="url" name="url" placeholder="https://drive.google.com/…" aria-describedby="material-link-hint" dir="ltr" required>
            <span id="material-link-hint" class="muted">اتأكد إن الطلبة عندهم صلاحية فتح الملف على Drive.</span>
          </label>
          <div class="material-field-wide" data-drive-upload hidden>
            <button type="button" class="btn" data-upload-pdf disabled>ارفع PDF من جهازك</button>
            <p class="small muted" role="status" data-upload-status></p>
          </div>
        </div>
        <label class="material-notify-option">
          <input type="checkbox" name="notify" checked>
          <span>ابعث تنبيه للطلبة مع نشر الملف</span>
        </label>
        <fieldset class="notification-inline" data-notification-fields>${notifications.textFields}</fieldset>
        <div class="material-publish-actions">
          <button type="submit" class="btn btn-primary">نشر الملف</button>
          <p class="material-publish-status" role="status"></p>
        </div>
      </form>
    </section>`;

    const form = main.querySelector('form');
    const { level, term, subject, folder, title, url, notify } = form.elements;
    const registry = root.ResourceRegistry;
    const submit = form.querySelector('button[type="submit"]');
    const status = form.querySelector('.material-publish-status');
    const folderLink = form.querySelector('#material-drive-folder');
    const folderDetails = form.querySelector('[data-folder-details]');
    const folderPath = form.querySelector('.material-folder-path');
    const folderSuggestion = form.querySelector('[data-folder-suggestion]');
    const suggestionChoice = form.querySelector('[data-folder-choice]');
    const applyFolder = form.querySelector('[data-apply-folder]');
    const folders = catalog.folders();
    const driveUpload = root.AdminDriveUpload;
    const uploadPanel = form.querySelector('[data-drive-upload]');
    const uploadButton = form.querySelector('[data-upload-pdf]');
    const uploadStatus = form.querySelector('[data-upload-status]');
    let uploadReady = false;
    let uploading = false;
    let destinations = [];
    let byId = new Map();
    let suggestedFolder = null;
    const notificationFields = form.querySelector('[data-notification-fields]');
    const editor = notifications.bindDraft(form, () => title.value.trim() && folder.value && {
      title: title.value.trim(), subject: byId.get(folder.value)?.subject
    });

    notify.addEventListener('change', () => {
      notificationFields.disabled = !notify.checked;
      notificationFields.hidden = !notify.checked;
      if (notify.checked) editor.suggest();
    });

    function setStatus(message, kind) {
      status.dataset.kind = kind;
      status.textContent = message;
    }

    function updateSuggestion() {
      suggestedFolder = null;
      const kind = !folder.value && guessKind(title.value);
      if (kind) {
        const [name, group] = kind;
        const exact = destinations.filter(destination => destination.kind === name);
        const choices = exact.length || group !== 'exams'
          ? exact : destinations.filter(destination => destination.kind === 'exam');
        if (choices.length === 1) suggestedFolder = choices[0];
      }
      folderSuggestion.hidden = !suggestedFolder;
      suggestionChoice.textContent = suggestedFolder?.choice || '';
    }

    function updateDestination() {
      const destination = byId.get(folder.value);
      uploadButton.disabled = !uploadReady || uploading || !destination;
      folderDetails.hidden = !destination;
      folderPath.replaceChildren();
      if (destination) {
        const labels = [level.selectedOptions[0].text, term.selectedOptions[0].text, destination.subject.title, ...destination.path];
        labels.forEach(text => {
          const step = document.createElement('li');
          const label = document.createElement('bdi');
          label.textContent = text;
          step.append(label);
          folderPath.append(step);
        });
        folderLink.href = destination.url;
      } else {
        folderLink.removeAttribute('href');
      }
      updateSuggestion();
      if (!destination) editor.clearSuggestion();
      else if (notify.checked) editor.suggest();
    }

    function updateFolders() {
      const matches = folders.filter(destination => destination.termKey === term.value && destination.subject.id === subject.value);
      const showCard = registry.getResourcesBySubject(subject.value).filter(item => item.type === 'card').length > 1;
      destinations = matches.map(destination => describeFolder(registry, destination, showCard));
      byId = new Map(destinations.map(destination => [destination.id, destination]));
      folder.replaceChildren(new Option(subject.value ? 'اختار مكان ظهور الملف' : 'اختار المادة الأول', ''));
      const groups = new Map(folderGroups.map(([key, label]) => {
        const group = document.createElement('optgroup');
        group.label = label;
        return [key, group];
      }));
      destinations.forEach(destination => {
        const group = groups.get(destination.group) || groups.get('general');
        group.append(new Option(destination.choice, destination.id));
      });
      folder.append(...Array.from(groups.values()).filter(group => group.children.length));
      folder.disabled = !subject.value;
      updateDestination();
    }
    catalog.mountTermFields(form, termKey => {
      const subjects = new Map(folders.filter(destination => destination.termKey === termKey)
        .map(destination => [destination.subject.id, destination.subject]));
      subject.replaceChildren(new Option(subjects.size ? 'اختار المادة' : 'مفيش مجلدات جاهزة في الترم ده', ''));
      subjects.forEach(course => subject.add(new Option([course.title, course.doctor].filter(Boolean).join(' · '), course.id)));
      updateFolders();
    });
    subject.addEventListener('change', updateFolders);
    folder.addEventListener('change', updateDestination);
    applyFolder.addEventListener('click', () => {
      if (!suggestedFolder) return;
      folder.value = suggestedFolder.id;
      updateDestination();
      folder.focus();
    });
    url.addEventListener('input', () => url.setCustomValidity(''));
    title.addEventListener('input', () => {
      title.setCustomValidity('');
      updateSuggestion();
      if (notify.checked) editor.suggest();
    });

    if (!data.has('publishMaterial')) {
      submit.disabled = true;
      setStatus('النشر متاح من لوحة المشرف المتصلة بالموقع.', 'info');
      return;
    }

    if (driveUpload.configured) {
      uploadPanel.hidden = false;
      uploadStatus.textContent = 'اختار مكان ظهور الملف الأول.';
      driveUpload.prepare().then(() => {
        uploadReady = true;
        uploadButton.disabled = !folder.value;
      }).catch(() => {
        uploadStatus.textContent = 'تعذّر تحميل نافذة Google. حدّث الصفحة وجرب تاني.';
      });
      uploadButton.addEventListener('click', () => {
        const target = byId.get(folder.value);
        if (!target || uploading || submit.disabled) return;
        const parent = new URL(target.url).pathname.split('/').at(-1);
        uploading = true;
        uploadButton.disabled = true;
        submit.disabled = true;
        uploadStatus.textContent = 'كمّل اختيار الملف ورفعه في نافذة Google.';

        function finish(message) {
          uploading = false;
          submit.disabled = false;
          uploadButton.disabled = !folder.value;
          uploadStatus.textContent = message;
        }

        const fail = () => finish('تعذّر تأكيد الرفع. راجع إذن الحساب ومساحة Drive، وتحقق من المجلد قبل إعادة المحاولة.');
        try {
          driveUpload.upload(parent, uploaded => {
            if (folder.value !== target.id) return finish('الملف اترفع للمجلد الأصلي. اختاره تاني أو انسخ رابطه من Drive.');
            title.value = uploaded.title;
            url.value = uploaded.url;
            title.dispatchEvent(new Event('input'));
            url.dispatchEvent(new Event('input'));
            finish('الملف اترفع على Drive. راجع البيانات واضغط نشر الملف.');
          }, fail, () => finish('تم إلغاء اختيار الملف.'));
        } catch {
          fail();
        }
      });
    }

    const inbox = root.AdminDriveSuggestions.mount(
      main.querySelector('.drive-suggestions'),
      key => {
        const target = folders.find(item => item.id === key);
        if (!target) return null;
        const destination = describeFolder(registry, target, false);
        const targetTerm = registry.getTerm(target.termKey);
        const targetLevel = registry.getLevels().find(item => item.key === targetTerm?.levelKey);
        return [targetLevel?.shortName, targetTerm?.name, target.subject.title, target.subject.doctor, destination.choice]
          .filter(Boolean).join(' · ');
      },
      suggestion => {
        if (submit.disabled) return;
        const target = folders.find(item => item.id === suggestion.folder_key);
        const targetTerm = target && registry.getTerm(target.termKey);
        const fileUrl = catalog.driveFileUrl(suggestion.url);
        if (!targetTerm || !fileUrl) {
          setStatus('تعذّر فتح الاقتراح. حدّث القائمة وحاول تاني.', 'error');
          return;
        }

        editor.reset();
        title.value = suggestion.name;
        url.value = fileUrl;
        title.setCustomValidity('');
        url.setCustomValidity('');
        if (level.value !== targetTerm.levelKey) {
          level.value = targetTerm.levelKey;
          level.dispatchEvent(new Event('change'));
        }
        if (term.value !== targetTerm.key) {
          term.value = targetTerm.key;
          term.dispatchEvent(new Event('change'));
        }
        subject.value = target.subject.id;
        updateFolders();
        folder.value = target.id;
        updateDestination();
        setStatus('', '');
        title.focus();
      }
    );

    form.addEventListener('submit', async event => {
      event.preventDefault();
      if (submit.disabled) return;
      const target = byId.get(folder.value);
      if (!target || target.termKey !== term.value || target.subject.id !== subject.value) {
        setStatus('اختار المجلد اللي هيظهر فيه الملف.', 'error');
        folder.focus();
        return;
      }

      const name = title.value.trim();
      const fileUrl = root.MaterialCatalog.driveFileUrl(url.value);
      title.setCustomValidity(name ? '' : 'اكتب اسم الملف.');
      url.setCustomValidity(fileUrl ? '' : 'حط رابط مشاركة ملف من Google Drive.');
      if (!form.reportValidity()) return;

      const notification = notify.checked ? editor.prepare(null, JSON.stringify([target.id, name, fileUrl])) : null;
      if (notify.checked && !notification) return;
      const request = { parentKey: target.id, title: name, url: fileUrl, notification };
      submit.disabled = true;
      setStatus('جاري نشر الملف…', 'info');
      try {
        const result = await data.call('publishMaterial', request);
        inbox?.refresh();
        if (result.created) {
          setStatus(result.notification_sent ? 'الملف اتنشر والتّنبيه اتبعت.' : 'الملف اتنشر في المجلد اللي اخترته.', 'success');
          if (title.value.trim() === request.title && root.MaterialCatalog.driveFileUrl(url.value) === request.url) {
            title.value = '';
            url.value = '';
            editor.reset();
          }
        } else {
          setStatus(`الملف منشور في المجلد ده باسم «${result.title}».`, 'info');
        }
      } catch (error) {
        const message = Object.hasOwn(errorMessages, error.message) ? errorMessages[error.message] : null;
        setStatus(message || (error.code === 'PGRST202'
          ? 'النشر محتاج تفعيل تحديث قاعدة البيانات.'
          : 'تعذّر نشر الملف. راجع اتصالك وحاول تاني.'), 'error');
      } finally {
        submit.disabled = false;
      }
    });
  }

  root.AdminMaterials = { render };
})(window);
