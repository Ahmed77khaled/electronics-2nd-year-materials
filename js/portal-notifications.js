(function (root) {
  'use strict';

  const byId = id => document.getElementById(id);
  const bell = byId('portal-notifications-button');
  const count = byId('portal-notifications-count');
  const dialog = byId('portal-notifications-dialog');
  const list = byId('portal-notifications-list');
  const status = byId('portal-notifications-status');
  const more = byId('portal-notifications-more');
  const entryDialog = byId('material-notice');
  const entryList = byId('material-notice-list');
  const entryStatus = byId('material-notice-status');
  const dismiss = byId('material-notice-dismiss');
  const termKey = root.PortalTerms.current.key;
  const folders = new Map(root.MaterialCatalog.folders(termKey).map(folder => [folder.id, folder]));
  const dates = new Intl.DateTimeFormat('ar-EG', { dateStyle: 'medium', timeZone: 'Africa/Cairo' });
  const pending = new Set();
  let userId = null;
  let session = 0;
  let fetchVersion = 0;
  let revision = 0;
  let items = [];
  let entry = [];
  let unread = 0;
  let nextPage = false;
  let checkingWithdrawals = false;

  function element(tag, className, text) {
    const el = document.createElement(tag);
    if (className) el.className = className;
    if (text) el.textContent = text;
    return el;
  }

  function updateBadge() {
    count.hidden = !unread;
    count.textContent = unread > 99 ? '+99' : String(unread);
    bell.setAttribute('aria-label', unread ? `الإشعارات، ${unread} غير مقروء` : 'الإشعارات');
  }

  function renderItem(item, inInbox) {
    const row = element('li', inInbox ? 'portal-notification-item' : 'material-notice-row');
    row.dataset.noticeId = item.id;
    const info = element('div', 'material-notice-info');
    const title = element('strong');
    title.append(element('bdi', '', item.title));
    const message = element('p', 'portal-notification-message', item.message);
    message.dir = 'auto';
    info.append(title, message);

    const subject = folders.get(item.parent_key)?.subject;
    if (subject) {
      const context = element('p', 'material-notice-context');
      context.append(element('bdi', '', subject.title));
      if (subject.doctor) context.append(' · ', element('bdi', '', subject.doctor));
      info.append(context);
    }
    if (inInbox) {
      const meta = element('p', 'portal-notification-meta');
      if (!item.read_at) {
        row.classList.add('notification-unread');
        meta.append(element('span', 'portal-notification-unread', 'غير مقروء'), ' · ');
      }
      const time = element('time', '', dates.format(new Date(item.sent_at)));
      time.dateTime = item.sent_at;
      meta.append(time);
      info.append(meta);
    }
    row.append(info);

    const url = root.MaterialCatalog.driveFileUrl(item.url);
    if (url) {
      const link = element('a', 'material-notice-link', 'اطّلع على الملف ↗');
      link.href = url;
      link.target = '_blank';
      link.rel = 'noopener noreferrer';
      link.dataset.resourceId = item.resource_key;
      link.dataset.resourceUuid = item.resource_id;
      link.dataset.resourceType = 'file';
      link.dataset.parentResourceId = item.parent_key;
      link.setAttribute('aria-label', `اطّلع على ${item.file_title} على Google Drive (علامة تبويب جديدة)`);
      link.addEventListener('click', () => { if (!item.read_at) updateReceipts([item.id], true); });
      row.append(link);
    }
    if (!url && !item.read_at) {
      const read = element('button', 'material-notice-link', 'تمت القراءة');
      read.type = 'button';
      read.addEventListener('click', () => updateReceipts([item.id], true));
      row.append(read);
    }
    return row;
  }

  function renderEntry() {
    const hadFocus = entryDialog.contains(document.activeElement);
    entryList.replaceChildren(...entry.map(item => renderItem(item, false)));
    if (entry.length) {
      if (!entryDialog.open && !document.querySelector('dialog[open]')) entryDialog.showModal();
      if (hadFocus) dismiss.focus({ preventScroll: true });
    } else if (entryDialog.open) {
      entryDialog.close();
      if (hadFocus && userId) bell.focus({ preventScroll: true });
    }
  }

  function dismissEntry() {
    const ids = entry.map(item => item.id);
    entry = [];
    renderEntry();
    updateReceipts(ids, false);
  }

  function renderInbox() {
    const focused = list.contains(document.activeElement) ? document.activeElement.closest('li')?.dataset.noticeId : null;
    list.replaceChildren(...items.map(item => renderItem(item, true)));
    more.hidden = !nextPage;
    status.textContent = items.length ? '' : 'مفيش تنبيهات لسه.';
    if (focused) {
      const replacement = [...list.children].find(row => row.dataset.noticeId === focused);
      if (replacement) {
        replacement.tabIndex = -1;
        (replacement.querySelector('a, button') || replacement).focus({ preventScroll: true });
      }
    }
  }

  async function loadNotifications({ append = false, showEntry = false } = {}) {
    const client = root.SupabaseBridge.getClient();
    if (!userId || !client) return;
    const request = ++fetchVersion;
    const before = append ? items[items.length - 1] : null;
    const startedAt = revision;
    if (dialog.open) status.textContent = 'جاري تحميل الإشعارات…';
    more.disabled = true;
    try {
      const { data, error } = await client.rpc('list_term_portal_notifications', {
        p_term_key: termKey,
        p_before_time: before?.sent_at || null,
        p_before_id: before?.id || null
      });
      if (error) throw error;
      if (request !== fetchVersion || startedAt !== revision) return;
      items = append ? items.concat(data.items) : data.items;
      nextPage = data.items.length === 30;
      unread = Number(data.unread_count);
      updateBadge();
      if (showEntry) {
        entry = data.entry;
        renderEntry();
      }
      if (dialog.open) renderInbox();
    } catch (error) {
      if (request === fetchVersion && dialog.open) status.textContent = 'تعذّر تحميل الإشعارات. افتحها تاني للمحاولة.';
    } finally {
      if (request === fetchVersion) more.disabled = false;
    }
  }

  async function updateReceipts(ids, read) {
    const client = root.SupabaseBridge.getClient();
    if (!userId || !client || !ids.length) return;
    const operation = id => `${id}:${read}`;
    const keys = ids.filter(id => !pending.has(operation(id)));
    if (!keys.length) return;
    const requestedSession = session;
    keys.forEach(id => pending.add(operation(id)));
    try {
      const { error } = await client.rpc('update_portal_notification_receipts', { p_ids: keys, p_read: read });
      if (error) throw error;
      if (requestedSession !== session) return;
      revision++;
      if (read) {
        const previous = new Map([...entry, ...items].map(item => [item.id, item]));
        unread = Math.max(0, unread - keys.filter(id => previous.has(id) && !previous.get(id).read_at).length);
        const now = new Date().toISOString();
        items = items.map(item => keys.includes(item.id) ? { ...item, read_at: now } : item);
        updateBadge();
      }
      const remaining = entry.filter(item => !keys.includes(item.id));
      if (remaining.length !== entry.length) {
        entry = remaining;
        renderEntry();
      }
      if (dialog.open) renderInbox();
    } catch (error) {
      if (requestedSession !== session) return;
      if (dialog.open) status.textContent = 'تعذّر حفظ حالة التنبيه. جرّب تاني.';
      else entryStatus.textContent = 'تعذّر حفظ حالة التنبيه. جرّب تاني.';
    } finally {
      if (requestedSession === session) keys.forEach(id => pending.delete(operation(id)));
    }
  }

  async function checkWithdrawals() {
    const visible = entryDialog.open ? entry : dialog.open ? items : [];
    if (!userId || !visible.length || document.hidden || checkingWithdrawals) return;
    const client = root.SupabaseBridge.getClient();
    if (!client) return;
    const requestedSession = session;
    checkingWithdrawals = true;
    try {
      const { data, error } = await client.rpc('list_withdrawn_portal_notification_ids', {
        p_ids: visible.map(item => item.id)
      });
      if (error || requestedSession !== session || !data?.length) return;
      const withdrawn = new Set(data);
      const active = new Map([...entry, ...items].map(item => [item.id, item]));
      if (![...withdrawn].some(id => active.has(id))) return;
      revision++;
      unread = Math.max(0, unread - [...withdrawn].filter(id => active.has(id) && !active.get(id).read_at).length);
      items = items.filter(item => !withdrawn.has(item.id));
      const remaining = entry.filter(item => !withdrawn.has(item.id));
      if (remaining.length !== entry.length) {
        entry = remaining;
        renderEntry();
      }
      updateBadge();
      if (dialog.open) renderInbox();
    } catch (error) {
      // An interrupted request can be retried while the dialog remains open.
    } finally {
      checkingWithdrawals = false;
    }
  }

  function openInbox() {
    dialog.showModal();
    renderInbox();
    loadNotifications();
  }

  bell.addEventListener('click', openInbox);
  dismiss.addEventListener('click', dismissEntry);
  byId('material-notice-later').addEventListener('click', dismissEntry);
  byId('material-notice-inbox').addEventListener('click', () => {
    dismissEntry();
    openInbox();
  });
  entryDialog.addEventListener('cancel', event => {
    event.preventDefault();
    dismissEntry();
  });
  more.addEventListener('click', () => loadNotifications({ append: true }));
  root.addEventListener('focus', checkWithdrawals);
  root.setInterval(checkWithdrawals, 12000);
  document.addEventListener('portal:term-picker-closed', () => { if (entry.length) renderEntry(); });

  document.addEventListener('portal:user-changed', event => {
    if (userId === event.detail) return;
    userId = event.detail;
    session++;
    fetchVersion++;
    items = [];
    entry = [];
    unread = 0;
    nextPage = false;
    pending.clear();
    entryStatus.textContent = '';
    if (dialog.open) dialog.close();
    renderEntry();
    renderInbox();
    updateBadge();
    bell.hidden = !userId;
    if (userId) loadNotifications({ showEntry: true });
  });
})(window);
