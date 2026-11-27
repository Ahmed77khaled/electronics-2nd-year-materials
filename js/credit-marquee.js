(function () {
  'use strict';

  const banner = document.querySelector('#credits .credit-banner');
  if (!banner || !('IntersectionObserver' in window)) return;

  const viewport = banner.querySelector('.credit-window');
  const credit = banner.querySelector('.credit-static');
  const track = document.createElement('div');
  const lanes = document.createElement('div');
  const lane = document.createElement('div');
  const contacts = new Set();
  let hovered = false;

  track.className = 'credit-track';
  track.setAttribute('aria-hidden', 'true');
  lanes.className = 'credit-lanes';
  lane.className = 'credit-lane';
  for (let i = 0; i < 3; i++) {
    const copy = credit.cloneNode(true);
    const pulse = document.createElement('span');
    copy.classList.remove('credit-static');
    pulse.className = 'credit-pulse';
    copy.append(pulse);
    lane.append(copy);
  }
  // The extra lane keeps the track continuous as the loop wraps.
  lanes.append(lane, lane.cloneNode(true));
  track.append(lanes);
  viewport.append(track);
  banner.classList.add('credit-banner-ready');
  banner.tabIndex = 0;

  new IntersectionObserver(([entry]) => {
    banner.classList.toggle('credit-banner-visible', entry.isIntersecting);
  }).observe(banner);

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
