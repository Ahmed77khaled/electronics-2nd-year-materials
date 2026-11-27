(function (root) {
  'use strict';

  const registry = root.ResourceRegistry;
  const settings = document.documentElement.dataset;
  const current = registry.getTerm(settings.portalTerm) || registry.getTerm(registry.metadata.defaultTermKey);
  const base = new URL(settings.portalBase || './', root.location.href);
  const returnKey = 'portal.oauth-term-return';
  let picker;

  function element(tag, content, className) {
    const node = document.createElement(tag);
    if (content) node.textContent = content;
    if (className) node.className = className;
    return node;
  }

  function pathUrl(route = '') {
    return new URL(route, base).href;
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
    button.addEventListener('click', () => { if (!picker.open) picker.showModal(); });
    return button;
  }

  function rememberOAuthTerm() {
    try {
      if (current.route) root.sessionStorage.setItem(returnKey, JSON.stringify({ key: current.key, time: Date.now() }));
      else root.sessionStorage.removeItem(returnKey);
    } catch (_) {
      // The root sign-in page still works if tab storage is unavailable.
    }
  }

  function returnAfterOAuth() {
    if (current.key !== registry.metadata.defaultTermKey) return false;
    try {
      const pending = JSON.parse(root.sessionStorage.getItem(returnKey));
      root.sessionStorage.removeItem(returnKey);
      const term = pending && registry.getTerm(pending.key);
      if (!term?.route || Date.now() - pending.time > 15 * 60 * 1000) return false;
      root.location.replace(pathUrl(term.route));
      return true;
    } catch (_) {
      return false;
    }
  }

  root.PortalTerms = { current, pathUrl, createControl, rememberOAuthTerm, returnAfterOAuth };
})(window);
