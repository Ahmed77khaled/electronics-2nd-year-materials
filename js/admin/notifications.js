(function (root) {
  'use strict';

  const data = root.AdminData;
  const textFields = `<div class="notification-editor">
    <label class="fld material-field">عنوان التنبيه
      <input type="text" name="notificationTitle" maxlength="120" dir="auto" placeholder="مثال: فاينال جديد للدوائر المنطقية" required>
    </label>
    <label class="fld material-field">نص التنبيه
      <textarea name="notificationMessage" rows="4" maxlength="1000" dir="auto" required></textarea>
    </label>
    <div class="notification-suggestion">
      <button type="button" class="btn btn-sm" data-suggest>اقترح صياغة</button>
      <p class="muted small" data-suggestion-hint role="status"></p>
    </div>
  </div>`;

  function bindDraft(form, currentFile) {
    const title = form.elements.notificationTitle;
    const message = form.elements.notificationMessage;
    const hint = form.querySelector('[data-suggestion-hint]');
    let suggestedTitle = '';
    let suggestedMessage = '';
    let lastRequest;

    function suggest(overwrite = false) {
      if (title.matches(':disabled')) return;
      const file = currentFile();
      if (!file) {
        if (overwrite) {
          if (!title.value.trim()) { title.value = 'تنبيه للطلبة'; title.setCustomValidity(''); }
          const draft = message.value.trim();
          if (draft && !draft.startsWith('يا شباب،') && draft.length <= 991) {
            message.value = `يا شباب، ${draft}`;
            message.setCustomValidity('');
          }
          hint.textContent = 'اكتب التحديث في أول سطر، وبعده أي موعد أو مكان أو خطوة مطلوبة من الطلبة.';
        }
        return;
      }
      const course = file.subject;
      const nextTitle = course ? `ملف جديد في ${course.title}` : 'ملف جديد في المكتبة';
      const context = course ? ` في مادة ${course.title}${course.doctor ? ` مع ${course.doctor}` : ''}` : '';
      const nextMessage = `اتضاف ملف «${file.title}»${context}. دوس على «اطّلع على الملف» علشان تفتحه.`;
      if (overwrite || !title.value || title.value === suggestedTitle) {
        title.value = nextTitle;
        title.setCustomValidity('');
      }
      if (overwrite || !message.value || message.value === suggestedMessage) {
        message.value = nextMessage;
        message.setCustomValidity('');
      }
      suggestedTitle = nextTitle;
      suggestedMessage = nextMessage;
      hint.textContent = 'تقدر تعدّل العنوان والنص قبل ما تبعت التنبيه.';
    }

    function clearSuggestion() {
      if (title.value === suggestedTitle) title.value = '';
      if (message.value === suggestedMessage) message.value = '';
      suggestedTitle = '';
      suggestedMessage = '';
      hint.textContent = '';
    }

    form.querySelector('[data-suggest]').addEventListener('click', () => suggest(true));
    [title, message].forEach(field => field.addEventListener('input', () => field.setCustomValidity('')));
    return {
      suggest,
      clearSuggestion,
      prepare(resourceKey, identity = '') {
        const draft = { resourceKey, title: title.value.trim(), message: message.value.trim() };
        title.setCustomValidity(draft.title.length && draft.title.length <= 120 ? '' : 'اكتب عنوان في 120 حرف أو أقل.');
        message.setCustomValidity(draft.message.length && draft.message.length <= 1000 ? '' : 'اكتب نص التنبيه في 1000 حرف أو أقل.');
        if (!form.reportValidity()) return null;
        const signature = JSON.stringify([draft, identity]);
        if (signature !== lastRequest?.signature) lastRequest = { signature, id: root.crypto.randomUUID() };
        return { ...draft, id: lastRequest.id };
      },
      reset() {
        clearSuggestion();
        title.value = '';
        message.value = '';
        title.setCustomValidity('');
        message.setCustomValidity('');
        lastRequest = null;
      }
    };
  }

  function mountSentNotifications(main) {
    const section = main.querySelector('#sent-notifications');
    const list = section.querySelector('.sent-notification-list');
    const status = section.querySelector('[data-sent-status]');
    const refresh = section.querySelector('[data-sent-refresh]');
    const more = section.querySelector('[data-sent-more]');
    const dialog = section.querySelector('dialog');
    const confirm = dialog.querySelector('[data-confirm-withdraw]');
    const cancel = dialog.querySelector('[data-cancel-withdraw]');
    const description = dialog.querySelector('[data-withdraw-description]');
    const errorStatus = dialog.querySelector('[data-withdraw-status]');
    const date = new Intl.DateTimeFormat('ar-EG', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Africa/Cairo' });
    let cursor;
    let selected;
    let version = 0;

    function rowFor(notice) {
      const row = document.createElement('li');
      const details = document.createElement('div');
      const heading = document.createElement('h3');
      const time = document.createElement('p');
      const message = document.createElement('p');
      heading.textContent = notice.title;
      heading.dir = 'auto';
      time.className = 'muted small';
      time.textContent = `${notice.file_title ? 'ملف · ' + notice.file_title : 'تنبيه عام'} · ${date.format(new Date(notice.sent_at))}`;
      message.className = 'sent-notification-message';
      message.dir = 'auto';
      message.textContent = notice.message;
      details.append(heading, time, message);

      const withdraw = document.createElement('button');
      withdraw.type = 'button';
      withdraw.className = 'btn btn-sm btn-danger';
      withdraw.textContent = 'سحب التنبيه';
      withdraw.setAttribute('aria-label', `سحب التنبيه: ${notice.title}`);
      withdraw.addEventListener('click', () => {
        selected = notice;
        description.textContent = `هيختفي «${notice.title}» من الإشعارات عند الطلبة.`;
        errorStatus.textContent = '';
        dialog.showModal();
      });
      row.append(details, withdraw);
      return row;
    }

    async function load(append = false) {
      const request = ++version;
      status.textContent = 'جاري تحميل التنبيهات…';
      more.disabled = true;
      try {
        const rows = await data.call('listSentNotifications', append ? cursor : null);
        if (request !== version || !section.isConnected) return false;
        if (!append) list.replaceChildren();
        list.append(...rows.map(rowFor));
        cursor = rows.at(-1);
        more.hidden = rows.length < 30;
        status.textContent = list.children.length ? '' : 'مفيش تنبيهات مرسلة حاليًا.';
        return true;
      } catch (error) {
        if (request === version) status.textContent = error.code === 'PGRST202'
          ? 'سجل الإرسال محتاج تفعيل تحديث قاعدة البيانات.'
          : 'تعذّر تحميل التنبيهات. اضغط «تحديث» للمحاولة.';
        return false;
      } finally {
        if (request === version) more.disabled = false;
      }
    }

    refresh.addEventListener('click', () => load());
    more.addEventListener('click', () => load(true));
    cancel.addEventListener('click', () => dialog.close());
    dialog.addEventListener('cancel', event => { if (confirm.disabled) event.preventDefault(); });
    confirm.addEventListener('click', async () => {
      if (confirm.disabled || !selected) return;
      confirm.disabled = true;
      cancel.disabled = true;
      errorStatus.textContent = 'جاري سحب التنبيه…';
      try {
        const removed = await data.call('withdrawNotification', selected.id);
        dialog.close();
        const loaded = await load();
        if (loaded) status.textContent = removed ? 'تم سحب التنبيه من الطلبة.' : 'التنبيه مسحوب بالفعل.';
        if (refresh.isConnected) refresh.focus({ preventScroll: true });
      } catch (error) {
        errorStatus.textContent = 'تعذّر سحب التنبيه. جرّب تاني.';
      } finally {
        confirm.disabled = false;
        cancel.disabled = false;
      }
    });

    if (!data.has('listSentNotifications') || !data.has('withdrawNotification')) {
      refresh.disabled = true;
      status.textContent = 'سجل الإرسال متاح من لوحة المشرف المتصلة بالموقع.';
      return () => {};
    }
    load();
    return load;
  }

  function render(main) {
    const catalog = root.MaterialCatalog;
    main.innerHTML = `<section class="card material-publish-card" aria-labelledby="send-notification-heading">
      <h2 class="card-t" id="send-notification-heading">إرسال تنبيه للطلبة</h2>
      <p class="muted">التنبيه هيظهر للطلبة في المنصة، ويقدروا يرجعوا له من زر الإشعارات.</p>
      <form class="material-publish-form">
        <div class="material-form-grid">
          <label class="fld material-field">نوع التنبيه
            <select name="noticeType"><option value="general">تنبيه عام</option><option value="file">تنبيه عن ملف منشور</option></select>
          </label>
        </div>
        <fieldset class="material-form-grid notification-file-scope" data-file-scope disabled hidden>
          ${catalog.termFields}
          <label class="fld material-field">الملف المنشور
            <select name="resource" required><option value="">اختار ملف</option></select>
          </label>
        </fieldset>
        ${textFields}
        <div class="material-publish-actions">
          <button type="submit" class="btn btn-primary">إرسال التنبيه</button>
          <p class="material-publish-status" role="status"></p>
        </div>
      </form>
    </section>
    <section class="card material-publish-card sent-notifications" id="sent-notifications" aria-labelledby="sent-notifications-heading">
      <div class="sent-notifications-heading">
        <h2 class="card-t" id="sent-notifications-heading">التنبيهات المرسلة</h2>
        <button type="button" class="btn btn-sm" data-sent-refresh>تحديث</button>
      </div>
      <p class="muted small" data-sent-status role="status"></p>
      <ul class="sent-notification-list" role="list"></ul>
      <button type="button" class="btn btn-sm" data-sent-more hidden>عرض تنبيهات أقدم</button>
      <dialog class="withdraw-notice-dialog" aria-labelledby="withdraw-notice-heading" aria-describedby="withdraw-notice-description">
        <h3 id="withdraw-notice-heading">تسحب التنبيه؟</h3>
        <p class="muted" id="withdraw-notice-description" data-withdraw-description></p>
        <p class="material-publish-status" role="status" data-withdraw-status></p>
        <div class="material-publish-actions">
          <button type="button" class="btn btn-sm" data-cancel-withdraw autofocus>إلغاء</button>
          <button type="button" class="btn btn-sm btn-danger" data-confirm-withdraw>تأكيد السحب</button>
        </div>
      </dialog>
    </section>`;

    const form = main.querySelector('form');
    const refreshSent = mountSentNotifications(main);
    const { noticeType, term, resource } = form.elements;
    const fileScope = form.querySelector('[data-file-scope]');
    const status = form.querySelector('.material-publish-status');
    const submit = form.querySelector('[type="submit"]');
    const files = new Map();
    const folders = new Map(catalog.folders().map(folder => [folder.id, folder]));
    const editor = bindDraft(form, () => noticeType.value === 'file' && files.get(resource.value));
    let fileRequest = 0;
    let sending = false;

    function setStatus(message, kind) {
      status.dataset.kind = kind;
      status.textContent = message;
    }

    function updateSubmit() {
      submit.disabled = sending || (noticeType.value === 'file' && !resource.value);
    }

    async function updateFiles(termKey) {
      const request = ++fileRequest;
      files.clear();
      resource.replaceChildren(new Option('اختار ملف', ''));
      editor.clearSuggestion();
      setStatus('', 'info');
      updateSubmit();
      if (noticeType.value !== 'file' || !termKey) return;

      resource.replaceChildren(new Option('جاري تحميل الملفات…', ''));
      try {
        const rows = await data.call('listPublishedFiles', termKey);
        if (request !== fileRequest) return;
        resource.replaceChildren(new Option(rows.length ? 'اختار ملف' : 'لسه مفيش ملفات منشورة', ''));
        rows.sort((a, b) => Date.parse(b.published_at) - Date.parse(a.published_at)).forEach(file => {
          const subject = folders.get(file.parent_key)?.subject;
          const destination = folders.get(file.parent_key)?.label;
          files.set(file.resource_key, { title: file.title, subject });
          resource.add(new Option([file.title, subject?.title, destination].filter(Boolean).join(' · '), file.resource_key));
        });
      } catch (error) {
        if (request !== fileRequest) return;
        resource.replaceChildren(new Option('تعذّر تحميل الملفات', ''));
        if (noticeType.value === 'file') setStatus('اختار «تنبيه عام» وارجع لـ«تنبيه عن ملف» علشان تحاول تاني.', 'error');
      } finally {
        if (request === fileRequest) updateSubmit();
      }
    }

    catalog.mountTermFields(form, updateFiles);
    noticeType.addEventListener('change', () => {
      const linkFile = noticeType.value === 'file';
      fileScope.hidden = !linkFile;
      fileScope.disabled = !linkFile;
      updateFiles(term.value);
    });

    resource.addEventListener('change', () => {
      editor.suggest();
      updateSubmit();
    });

    if (!data.has('sendNotification')) {
      submit.disabled = true;
      noticeType.disabled = true;
      setStatus('إرسال التنبيه متاح من لوحة المشرف المتصلة بالموقع.', 'info');
      return;
    }

    form.addEventListener('submit', async event => {
      event.preventDefault();
      if (submit.disabled) return;
      const draft = editor.prepare(noticeType.value === 'file' ? resource.value : null);
      if (!draft) return;
      sending = true;
      updateSubmit();
      setStatus('جاري إرسال التنبيه…', 'info');
      try {
        const sent = await data.call('sendNotification', draft);
        setStatus(sent ? 'التنبيه اتبعت للطلبة.' : 'التنبيه ده اتبعت قبل كده.', 'success');
        if (form.elements.notificationTitle.value.trim() === draft.title && form.elements.notificationMessage.value.trim() === draft.message) editor.reset();
        refreshSent();
      } catch (error) {
        const message = error.message === 'notification_file_unavailable' ? 'الملف ده مش متاح حاليًا. اختار ملف تاني.'
          : error.code === 'PGRST202' ? 'إرسال التنبيه محتاج تفعيل تحديث قاعدة البيانات.'
          : 'تعذّر إرسال التنبيه. جرّب تاني.';
        setStatus(message, 'error');
      } finally {
        sending = false;
        updateSubmit();
      }
    });
  }

  root.AdminNotifications = { render, textFields, bindDraft };
})(window);
