(function (root) {
  'use strict';

  const catalog = root.MaterialCatalog;
  const term = root.PortalTerms.current;
  const termKey = term.key;
  const folders = new Map(catalog.folders(termKey).map(folder => [folder.id, folder]));
  const folderAnchors = new Map();
  const folderLists = new Map();
  const previewPilotKey = 'SUB_04_CIRCUITS_SHEETS_FILE_1gGRpCDSC7ZkdwVnTfJi93gLxG9LqDSS2';
  const fileTypes = [
    /\blectures?\b|محاضر[ةات]/i,
    /\bsections?\b|سكشن|سكاشن/i,
    /\blabs?\b|لاب/i,
    /\bsheets?\b|شيت/i,
    /\bquizzes?\b|\bquiz\b|كويز/i,
    /\bmid[\s_-]*terms?\b|ميد\s*ت[يى]?رم/i,
    /\bfinals?\b|فاين[ا]?ل/i
  ];
  const fileTitles = new Intl.Collator(['ar', 'en'], { numeric: true, sensitivity: 'base' });
  let userId = null;
  let version = 0;
  let sharedPanel;

  document.querySelectorAll('a[data-resource-id]').forEach(anchor => {
    const id = anchor.dataset.resourceId;
    if (folders.has(id) && !folderAnchors.has(id)) folderAnchors.set(id, anchor);
  });

  function listFor(folder) {
    if (folderLists.has(folder.id)) return folderLists.get(folder.id);
    const anchor = folderAnchors.get(folder.id);
    if (!anchor) return null;

    let container;
    if (folder.type === 'subject') container = anchor.closest('.branch')?.querySelector('.stack');
    else if (folder.type === 'chip') container = anchor.closest('li');
    else container = anchor.closest(folder.type === 'card' ? '.card' : '.sub');
    if (!container) return null;

    const list = document.createElement('ul');
    list.className = 'published-files';
    list.setAttribute('role', 'list');
    list.setAttribute('aria-label', 'ملفات هذا المجلد');
    if (folder.type === 'subject') container.prepend(list);
    else container.append(list);
    folderLists.set(folder.id, list);
    return list;
  }

  function materialLink(file, url) {
    const anchor = document.createElement('a');
    anchor.className = 'published-file-link';
    anchor.href = url;
    anchor.target = '_blank';
    anchor.rel = 'noopener noreferrer';
    anchor.dataset.resourceId = file.resource_key;
    anchor.dataset.resourceUuid = file.resource_id;
    anchor.dataset.resourceType = 'file';
    anchor.dataset.parentResourceId = file.parent_key;
    anchor.setAttribute('aria-label', `${file.title} على Google Drive (علامة تبويب جديدة)`);
    const title = document.createElement('bdi');
    title.textContent = file.title;
    const arrow = document.createElement('span');
    arrow.className = 'material-link-arrow';
    arrow.setAttribute('aria-hidden', 'true');
    arrow.textContent = '↗';
    anchor.append(title, arrow);
    return anchor;
  }

  function sharedFileLink(file, url) {
    const link = document.createElement('a');
    link.className = 'published-file-link';
    link.href = url;
    link.textContent = file.title;
    return link;
  }

  function previewControls(file, url) {
    const toggle = document.createElement('button');
    toggle.type = 'button';
    toggle.className = 'material-notice-link material-notice-primary';
    toggle.textContent = 'عاين الـPDF هنا';
    toggle.setAttribute('aria-expanded', 'false');
    toggle.setAttribute('aria-controls', 'material-pdf-preview');

    const preview = document.createElement('div');
    preview.id = 'material-pdf-preview';
    preview.hidden = true;
    const close = document.createElement('button');
    close.type = 'button';
    close.className = 'material-notice-link';
    close.textContent = 'اقفل المعاينة';
    close.addEventListener('click', () => {
      preview.hidden = true;
      preview.replaceChildren();
      toggle.setAttribute('aria-expanded', 'false');
      toggle.focus();
    });
    toggle.addEventListener('click', () => {
      if (!preview.hidden) {
        close.focus();
        return;
      }
      const status = document.createElement('p');
      status.setAttribute('role', 'status');
      status.textContent = 'المعاينة بتتحمّل…';
      const frame = document.createElement('iframe');
      const previewUrl = new URL(url);
      previewUrl.pathname = previewUrl.pathname.replace(/\/view$/, '/preview');
      frame.title = `معاينة PDF — ${file.title}`;
      frame.addEventListener('load', () => { status.textContent = ''; }, { once: true });
      frame.src = previewUrl.href;
      preview.append(close, status, frame);
      preview.hidden = false;
      toggle.setAttribute('aria-expanded', 'true');
    });
    return { toggle, preview };
  }

  function showSharedFile(file, url, message, retry) {
    if (!sharedPanel) {
      sharedPanel = document.createElement('section');
      sharedPanel.className = 'term-empty';
      sharedPanel.id = 'shared-material';
      sharedPanel.setAttribute('aria-labelledby', 'shared-material-title');
      document.querySelector('main.page').prepend(sharedPanel);
    }
    const title = document.createElement('h2');
    title.id = 'shared-material-title';
    title.textContent = file ? file.title : 'رابط الملف';
    const status = document.createElement('p');
    if (!file) status.setAttribute('role', 'status');
    status.textContent = message;
    sharedPanel.replaceChildren(title, status);
    if (file && url) {
      const open = materialLink(file, url);
      open.querySelector('bdi').textContent = 'افتح الملف على Drive';
      open.className = 'material-notice-link';
      const actions = document.createElement('div');
      actions.className = 'shared-material-actions';
      const copy = document.createElement('button');
      copy.type = 'button';
      copy.className = 'shared-material-copy';
      copy.textContent = 'انسخ رابط الملف';
      const copyStatus = document.createElement('span');
      copyStatus.setAttribute('role', 'status');
      copy.addEventListener('click', async () => {
        const link = root.PortalTerms.sharedMaterialUrl(file.resource_key);
        try {
          await root.navigator.clipboard.writeText(link);
          copyStatus.textContent = 'اتنسخ رابط الملف.';
        } catch (_) {
          copyStatus.textContent = 'انسخ رابط الملف من شريط العنوان.';
        }
      });
      const controls = file.resource_key === previewPilotKey ? previewControls(file, url) : null;
      if (controls) actions.append(controls.toggle);
      else open.classList.add('material-notice-primary');
      actions.append(open);
      sharedPanel.append(actions, copy, ' ', copyStatus);
      if (controls) sharedPanel.append(controls.preview);
    } else if (retry) {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'material-notice-link';
      button.textContent = 'جرّب تاني';
      button.addEventListener('click', retry);
      sharedPanel.append(button);
    }
  }

  function notifySearch() {
    document.dispatchEvent(new Event('portal:materials-updated'));
  }

  async function loadMaterials(client, requestedVersion) {
    const files = [];
    let afterKey = '';
    while (requestedVersion === version) {
      const { data, error } = await client.rpc('list_term_published_materials', { p_term_key: termKey, p_after_key: afterKey });
      if (error) throw error;
      const page = data || [];
      files.push(...page);
      if (page.length < 200) break;
      afterKey = page[page.length - 1].resource_key;
    }
    return files;
  }

  async function userChanged(event, retry = false) {
    if (event.detail === userId && !retry) return;
    const requestedVersion = ++version;
    userId = event.detail;
    if (folderLists.size) {
      folderLists.forEach(list => list.remove());
      folderLists.clear();
      notifySearch();
    }
    if (!userId) {
      sharedPanel?.remove();
      sharedPanel = null;
      return;
    }
    const sharedKey = root.PortalTerms.sharedMaterialKey();
    if (!sharedKey && !folderAnchors.size) return;
    if (sharedKey) showSharedFile(null, null, 'بنتأكد إن الملف متاح…');

    const client = root.SupabaseBridge.getClient();
    try {
      if (!client) throw new Error('Supabase client unavailable');
      const files = await loadMaterials(client, requestedVersion);
      if (requestedVersion !== version) return;

      if (sharedKey) {
        const file = files.find(item => item.resource_key === sharedKey);
        const url = file && catalog.driveFileUrl(file.url);
        const folder = file && folders.get(file.parent_key);
        const subject = folder?.subject;
        const level = root.ResourceRegistry.getLevels().find(entry => entry.key === term.levelKey);
        const termLabel = [level?.shortName || level?.name, term.name].filter(Boolean).join(' ');
        const context = [subject?.name || subject?.title, subject?.doctor, termLabel].filter(Boolean).join(' · ');
        if (url) showSharedFile(file, url, context);
        else showSharedFile(null, null, 'الملف مش متاح دلوقتي.');
      }

      const orderedFiles = files.map(file => {
        const title = file.title.replace(/[_-]/g, ' ').replace(/[٠-٩۰-۹]/g, digit =>
          String((digit.charCodeAt(0) - (digit <= '٩' ? 0x660 : 0x6f0))));
        const kind = fileTypes.findIndex(pattern => pattern.test(title));
        const number = title.match(/\d+/)?.[0];
        return { file, rank: kind < 0 ? fileTypes.length : kind, number: number ? Number(number) : Infinity };
      });
      orderedFiles.sort((a, b) => a.rank - b.rank || a.number - b.number ||
        fileTitles.compare(a.file.title, b.file.title) || fileTitles.compare(a.file.resource_key, b.file.resource_key));
      orderedFiles.forEach(({ file }) => {
        const folder = folders.get(file.parent_key);
        const url = catalog.driveFileUrl(file.url);
        if (!folder || !url) return;
        const list = listFor(folder);
        if (!list) return;
        const row = document.createElement('li');
        const share = root.PortalTerms.sharedMaterialUrl(file.resource_key);
        row.append(share ? sharedFileLink(file, share) : materialLink(file, url));
        list.append(row);
      });
      if (folderLists.size) notifySearch();
    } catch (error) {
      if (requestedVersion === version && sharedKey) {
        showSharedFile(null, null, 'مقدرناش نحمّل الملف. جرّب تاني.', () => userChanged(event, true));
      }
      if (root.APP_CONFIG && root.APP_CONFIG.analytics && root.APP_CONFIG.analytics.debug) {
        console.warn('[MaterialUpdates] Could not load published files:', error);
      }
    }
  }

  document.addEventListener('portal:user-changed', userChanged);
})(window);
