(function (root) {
  'use strict';

  const data = root.AdminData;
  const time = new Intl.DateTimeFormat('ar-EG', { dateStyle: 'short', timeStyle: 'short' });

  function mount(panel, sourceLabel, openDraft) {
    if (!data.has('listDriveSuggestions') || !data.has('dismissDriveSuggestion')) return null;

    panel.innerHTML = `<div class="drive-suggestions-heading">
      <h3 id="drive-suggestions-title" class="card-t">اقتراحات النشر من Drive</h3>
      <button type="button" class="btn" data-refresh-drive>تحديث القائمة</button>
    </div>
    <p class="muted small" role="status"></p>
    <ul class="drive-suggestion-list"></ul>`;
    panel.hidden = false;

    const status = panel.querySelector('[role="status"]');
    const list = panel.querySelector('ul');
    const refreshButton = panel.querySelector('[data-refresh-drive]');
    let latestRequest = 0;

    function row(suggestion, source) {
      const li = document.createElement('li');
      const info = document.createElement('div');
      const name = document.createElement('strong');
      name.dir = 'auto';
      name.textContent = suggestion.name;
      const detail = document.createElement('div');
      detail.className = 'small muted';
      detail.textContent = source;
      info.append(name, detail);

      const actions = document.createElement('div');
      actions.className = 'drive-suggestion-actions';
      const review = document.createElement('button');
      review.type = 'button';
      review.className = 'btn btn-primary';
      review.textContent = 'راجع الاقتراح';
      review.addEventListener('click', () => openDraft(suggestion));

      const dismiss = document.createElement('button');
      dismiss.type = 'button';
      dismiss.className = 'btn btn-ghost';
      dismiss.textContent = 'تجاهل';
      dismiss.addEventListener('click', async () => {
        dismiss.disabled = true;
        review.disabled = true;
        try {
          await data.call('dismissDriveSuggestion', suggestion.folder_key, suggestion.drive_id);
          await refresh();
        } catch {
          status.textContent = 'تعذّر تجاهل الاقتراح. حاول تاني.';
        } finally {
          dismiss.disabled = false;
          review.disabled = false;
        }
      });
      actions.append(review, dismiss);
      li.append(info, actions);
      return li;
    }

    async function refresh() {
      const request = ++latestRequest;
      refreshButton.disabled = true;
      status.textContent = 'جاري تحميل اقتراحات Drive…';
      try {
        const snapshot = await data.call('listDriveSuggestions');
        if (request !== latestRequest) return;
        const rows = (snapshot?.items || []).flatMap(suggestion => {
          const source = sourceLabel(suggestion.folder_key);
          return source ? [row(suggestion, source)] : [];
        });
        list.replaceChildren(...rows);
        if (snapshot?.folder_count === 0) {
          status.textContent = 'مفيش مجلدات مواد متاحة للفحص.';
        } else if (!snapshot?.scanned_at) {
          status.textContent = 'بانتظار أول فحص لمجلدات المواد.';
        } else {
          const lastScan = `آخر فحص ${time.format(new Date(snapshot.scanned_at))}`;
          const coverage = snapshot.scanned_count < snapshot.folder_count
            ? ` اتفحص ${snapshot.scanned_count} من ${snapshot.folder_count} مجلد.` : '';
          status.textContent = (rows.length ? lastScan : `مفيش ملفات جديدة للمراجعة. ${lastScan}`) + coverage;
        }
      } catch (error) {
        if (request !== latestRequest) return;
        status.textContent = error.code === 'PGRST202'
          ? 'اقتراحات Drive هتظهر بعد تفعيل الربط على الموقع.'
          : 'تعذّر تحميل اقتراحات Drive. حاول تحدّث القائمة.';
      } finally {
        if (request === latestRequest) refreshButton.disabled = false;
      }
    }

    refreshButton.addEventListener('click', refresh);
    refresh();
    return { refresh };
  }

  root.AdminDriveSuggestions = { mount };
})(window);
