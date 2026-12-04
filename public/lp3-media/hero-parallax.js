/* Lightweight LP3 parallax: no libraries, timers or continuous animation loop. */
(function () {
  'use strict';
  var art = document.querySelector('.hero-art');
  if (!art || !window.requestAnimationFrame || !window.matchMedia) return;
  var reduced = window.matchMedia('(prefers-reduced-motion: reduce)');
  var mobile = window.matchMedia('(max-width: 620px)');
  var frame = 0, last = null, visible = true;
  function eligible() {
    var nav = window.navigator || {};
    if (reduced.matches || (nav.connection && nav.connection.saveData)) return false;
    if ((nav.deviceMemory && nav.deviceMemory <= 3) || (nav.hardwareConcurrency && nav.hardwareConcurrency <= 2)) return false;
    // On phones without a reliable memory hint, prefer the original static composition.
    if (mobile.matches && !(nav.deviceMemory >= 4)) return false;
    return true;
  }
  function update() {
    frame = 0;
    if (!eligible()) {
      art.classList.remove('is-parallax');
      art.style.removeProperty('--hero-parallax-y');
      last = null;
      return;
    }
    if (!visible) return;
    var rect = art.getBoundingClientRect();
    if (rect.bottom <= 0 || rect.top >= window.innerHeight || rect.height <= 0) return;
    // Keep the movement inside the image overscan at every viewport size.
    var limit = Math.min(mobile.matches ? 8 : 28, rect.height * (mobile.matches ? .035 : .05));
    var travel = Math.max(0, -rect.top);
    var y = Math.round(Math.min(limit, travel * (mobile.matches ? .035 : .12)) * 10) / 10;
    art.classList.add('is-parallax');
    if (last !== y) {
      art.style.setProperty('--hero-parallax-y', y + 'px');
      last = y;
    }
  }
  function schedule() {
    if (!frame && visible) frame = window.requestAnimationFrame(update);
  }
  function settingsChanged() {
    if (!frame) frame = window.requestAnimationFrame(update);
  }
  window.addEventListener('scroll', schedule, { passive:true });
  window.addEventListener('resize', settingsChanged, { passive:true });
  [reduced, mobile].forEach(function (query) {
    if (query.addEventListener) query.addEventListener('change', settingsChanged);
    else if (query.addListener) query.addListener(settingsChanged);
  });
  if (window.IntersectionObserver) {
    var observer = new window.IntersectionObserver(function (entries) {
      visible = entries[0].isIntersecting;
      if (visible) schedule();
    });
    observer.observe(art);
  }
  settingsChanged();
})();
