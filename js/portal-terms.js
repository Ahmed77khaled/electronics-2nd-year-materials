(function (root) {
  'use strict';

  const registry = root.ResourceRegistry;
  const settings = document.documentElement.dataset;
  const current = registry.getTerm(settings.portalTerm) || registry.getTerm(registry.metadata.defaultTermKey);
  const base = new URL(settings.portalBase || './', root.location.href);
  const returnKey = 'portal.oauth-term-return';
  const materialKeyPattern = /^[A-Za-z0-9_-]{1,150}$/;
  const preferenceKey = 'portal_preferred_term';
  let picker;
  let accountId;
  let required = false;
  let saveOperation;
  let navigating = false;

  function element(tag, content, className) {
    const node = document.createElement(tag);
    if (content) node.textContent = content;
    if (className) node.className = className;
    return node;
  }

  function pathUrl(route = '') {
    return new URL(route, base).href;
  }

  function sharedMaterialKey() {
    const key = new URL(root.location.href).searchParams.get('material');
    return key && materialKeyPattern.test(key) ? key : null;
  }

  function sharedMaterialUrl(key, term = current) {
    if (typeof key !== 'string' || !materialKeyPattern.test(key)) return null;
    const url = new URL(pathUrl(term.route));
    url.searchParams.set('material', key);
    return url.href;
  }

  function buildPicker() {
    const dialog = element('dialog', '', 'portal-notifications-dialog term-picker');
    dialog.id = 'portal-term-picker';
    dialog.setAttribute('aria-labelledby', 'portal-term-picker-title');
    const heading = element('div', '', 'portal-notifications-heading');
    const title = element('h2', 'اختار الفرقة والترم');
    title.id = 'portal-term-picker-title';
    const form = document.createElement('form');
    form.method = 'dialog';
    const close = element('button', '×', 'material-notice-close');
    close.type = 'submit';
    close.setAttribute('aria-label', 'إغلاق اختيار الترم');
    form.append(close);
    heading.append(title, form);
    dialog.append(heading);
    const status = element('p', '', 'material-notice-status');
    status.setAttribute('role', 'status');
    dialog.append(status);
    for (const target of [dialog, form]) {
      target.addEventListener(target === dialog ? 'cancel' : 'submit', event => {
        if (required || saveOperation) event.preventDefault();
      });
    }

    const terms = registry.getTerms();
    for (const level of registry.getLevels()) {
      const entries = terms.filter(term => term.levelKey === level.key);
      if (!entries.length) continue;
      const group = element('section', '', 'term-picker-group');
      group.append(element('h3', level.name));
      const list = element('ul', '', 'term-picker-links');
      list.setAttribute('role', 'list');
      for (const term of entries) {
        const item = element('li');
        const anchor = element('a', '', 'term-picker-link');
        anchor.href = pathUrl(term.route);
        anchor.addEventListener('click', event => {
          event.preventDefault();
          saveTerm(term, status);
        });
        anchor.append(element('span', term.name));
        if (term.status === 'planned') anchor.append(element('small', 'قريبًا', 'term-soon'));
        if (term.key === current.key) anchor.setAttribute('aria-current', 'page');
        item.append(anchor);
        list.append(item);
      }
      group.append(list);
      dialog.append(group);
    }
    dialog.addEventListener('close', () => document.dispatchEvent(new Event('portal:term-picker-closed')));
    document.body.append(dialog);
    return dialog;
  }

  function createControl() {
    const level = registry.getLevels().find(item => item.key === current.levelKey);
    const button = element('button', '', 'auth-term-button');
    button.type = 'button';
    button.setAttribute('aria-label', `تغيير الفرقة والترم، ${level.name}، ${current.name}`);
    button.setAttribute('aria-haspopup', 'dialog');
    button.setAttribute('aria-controls', 'portal-term-picker');
    const arrow = element('span', '⌄');
    arrow.setAttribute('aria-hidden', 'true');
    button.append(element('span', `${level.shortName || level.name} · ${current.name}`, 'auth-term-label'), arrow);
    if (!picker) picker = buildPicker();
    button.addEventListener('click', () => showPicker(false));
    return button;
  }

  function rememberOAuthTerm() {
    const material = sharedMaterialKey();
    try {
      if (current.route || material) root.sessionStorage.setItem(returnKey, JSON.stringify({ key: current.key, material, time: Date.now() }));
      else root.sessionStorage.removeItem(returnKey);
    } catch (_) {
      if (material) throw new Error('Cannot preserve the shared file during sign-in');
      // The root sign-in page still works if tab storage is unavailable.
    }
  }

  function returnAfterOAuth() {
    if (current.key !== registry.metadata.defaultTermKey) return false;
    try {
      const pending = JSON.parse(root.sessionStorage.getItem(returnKey));
      root.sessionStorage.removeItem(returnKey);
      if (!pending || !Number.isFinite(pending.time) || Date.now() - pending.time > 15 * 60 * 1000) return false;
      const term = registry.getTerm(pending.key);
      if (!term) return false;
      const materialUrl = sharedMaterialUrl(pending.material, term);
      if (materialUrl && !sharedMaterialKey()) {
        root.location.replace(materialUrl);
        return true;
      }
      if (!term?.route) return false;
      root.location.replace(pathUrl(term.route));
      return true;
    } catch (_) {
      return false;
    }
  }

  function showPicker(mandatory) {
    if (!picker) picker = buildPicker();
    required = mandatory;
    picker.querySelector('button[type="submit"]').hidden = mandatory;
    if (!picker.open) {
      picker.querySelector('[role="status"]').textContent = '';
      picker.showModal();
    }
  }

  async function saveTerm(term, status) {
    if (saveOperation || !accountId) return;
    const operation = {};
    saveOperation = operation;
    status.textContent = 'جاري حفظ الاختيار…';
    try {
      const client = root.SupabaseBridge.getClient();
      const result = await client.auth.updateUser({ data: { [preferenceKey]: term.key } });
      if (result.error) throw result.error;
      if (saveOperation !== operation) return;
      required = false;
      if (term.key === current.key) picker.close();
      else {
        navigating = true;
        root.location.assign(pathUrl(term.route));
      }
    } catch (_) {
      if (saveOperation === operation) status.textContent = 'تعذّر حفظ الاختيار. اضغط على الترم مرة تانية للمحاولة.';
    } finally {
      if (saveOperation === operation) saveOperation = null;
    }
  }

  function routeAccount(user) {
    if (accountId && accountId !== user.id) resetAccount();
    accountId = user.id;
    if (saveOperation || navigating) return true;
    if (returnAfterOAuth()) {
      navigating = true;
      return true;
    }
    if (sharedMaterialKey()) return false;
    const key = user.user_metadata?.[preferenceKey];
    const term = typeof key === 'string' ? registry.getTerm(key) : null;
    if (term && !current.route && term.route) {
      navigating = true;
      root.location.replace(pathUrl(term.route));
      return true;
    }
    if (!term) showPicker(true);
    return false;
  }

  function resetAccount() {
    accountId = null;
    saveOperation = null;
    navigating = false;
    required = false;
    if (picker?.open) picker.close();
  }

  root.PortalTerms = { current, pathUrl, createControl, rememberOAuthTerm, routeAccount, resetAccount, sharedMaterialKey, sharedMaterialUrl };
})(window);
