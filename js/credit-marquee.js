(function () {
  'use strict';

  const banner = document.querySelector('.credit-banner');
  const viewport = banner.querySelector('.credit-window');
  const credit = banner.querySelector('.credit-static');
  const track = document.createElement('div');
  const lane = document.createElement('div');
  const contacts = new Set();
  let hovered = false;

  track.className = 'credit-track';
  track.setAttribute('aria-hidden', 'true');
  lane.className = 'credit-lane';
  for (let i = 0; i < 3; i++) {
    const copy = credit.cloneNode(true);
    copy.classList.remove('credit-static');
    lane.append(copy);
  }
  // The extra lane keeps the track continuous as the loop wraps.
  track.append(lane, lane.cloneNode(true));
  viewport.append(track);
  banner.classList.add('credit-banner-ready');

  banner.tabIndex = 0;

  if ('IntersectionObserver' in window) {
    banner.classList.add('credit-banner-offscreen');
    new IntersectionObserver(([entry]) => {
      banner.classList.toggle('credit-banner-offscreen', !entry.isIntersecting);
    }).observe(banner);
  }

  function updatePause() {
    banner.classList.toggle('credit-banner-paused', hovered || contacts.size > 0);
  }

  function release(event) {
    if (contacts.delete(event.pointerId)) updatePause();
  }

  banner.addEventListener('pointerenter', event => {
    if (event.pointerType !== 'mouse') return;
    hovered = true;
    updatePause();
  });
  banner.addEventListener('pointerleave', event => {
    if (event.pointerType !== 'mouse') return;
    hovered = false;
    updatePause();
  });
  banner.addEventListener('pointerdown', event => {
    if (event.pointerType === 'mouse') return;
    contacts.add(event.pointerId);
    updatePause();
  }, { passive: true });
  window.addEventListener('pointerup', release);
  window.addEventListener('pointercancel', release);
  window.addEventListener('blur', () => {
    hovered = false;
    contacts.clear();
    updatePause();
  });
})();
