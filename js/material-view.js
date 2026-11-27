(function () {
  'use strict';

  const root = document.documentElement;
  const key = 'portal.material-view';
  const url = new URL(location.href);
  const requested = url.searchParams.get('view');
  let toggle;
  let chosen;

  function remember(view) {
    chosen = view;
    try { localStorage.setItem(key, view); } catch (_) {}
  }

  if (requested === 'plain' || requested === 'cards') {
    remember(requested);
  } else {
    try { chosen = localStorage.getItem(key); } catch (_) {}
  }

  function show(view) {
    if (view === 'plain') root.dataset.materialView = 'plain';
    else delete root.dataset.materialView;
    if (toggle) toggle.setAttribute('aria-pressed', String(view === 'plain'));
  }

  if (chosen === 'plain' || chosen === 'cards') {
    show(chosen);
  } else if (/\bAndroid\b/i.test(navigator.userAgent) && typeof navigator.brave?.isBrave === 'function') {
    navigator.brave.isBrave().then(brave => {
      if (brave && chosen !== 'plain' && chosen !== 'cards') show('plain');
    }).catch(() => {});
  }

  document.addEventListener('DOMContentLoaded', () => {
    toggle = document.getElementById('material-view-toggle');
    if (!toggle) return;
    toggle.hidden = false;
    toggle.setAttribute('aria-pressed', String(root.dataset.materialView === 'plain'));
    toggle.addEventListener('click', () => {
      remember(root.dataset.materialView === 'plain' ? 'cards' : 'plain');
      show(chosen);
      const current = new URL(location.href);
      current.searchParams.set('view', chosen);
      history.replaceState(history.state, '', current);
    });
  });
})();
