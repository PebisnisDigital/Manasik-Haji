const gallery = document.querySelector('#level-gallery');
const galleryButtons = [...document.querySelectorAll('[data-slide]')];
const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');

function updateGalleryButtons() {
  galleryButtons[0].disabled = gallery.scrollLeft < 2;
  galleryButtons[1].disabled = gallery.scrollWidth - gallery.clientWidth - gallery.scrollLeft < 2;
}

for (const button of galleryButtons) {
  button.addEventListener('click', () => {
    const [first, second] = gallery.children;
    const cardStep = second.offsetLeft - first.offsetLeft;
    gallery.scrollBy({
      left: Number(button.dataset.slide) * cardStep,
      behavior: reducedMotion.matches ? 'auto' : 'smooth',
    });
  });
}
gallery.addEventListener('scroll', updateGalleryButtons, { passive: true });
window.addEventListener('resize', updateGalleryButtons);
updateGalleryButtons();

const base = document.querySelector('#commission-base');
const rate = document.querySelector('#commission-rate');
const results = document.querySelectorAll('[data-sales]');
const rupiah = new Intl.NumberFormat('id-ID');

function renderCommission() {
  const valid = base.value !== '' && rate.value !== '' && base.validity.valid && rate.validity.valid;
  const rateBasisPoints = Math.round(Number(rate.value) * 100);
  const commission = Math.floor(Number(base.value) * rateBasisPoints / 10000);
  for (const result of results) {
    result.textContent = valid ? 'Rp' + rupiah.format(commission * Number(result.dataset.sales)) : '—';
  }
}

base.addEventListener('input', renderCommission);
rate.addEventListener('input', renderCommission);

function mountFeatureLoop() {
  const nav = document.querySelector('.pillars');
  if (!nav) return;
  const links = Array.from(nav.querySelectorAll('a'));
  if (links.length < 2) return;
  const viewport = document.createElement('div');
  viewport.className = 'pillar-viewport';
  const track = document.createElement('div');
  track.className = 'pillar-track';
  const group = document.createElement('div');
  group.className = 'pillar-group';
  group.append(...links);
  const repeat = group.cloneNode(true);
  repeat.setAttribute('aria-hidden', 'true');
  repeat.querySelectorAll('a').forEach(a => a.tabIndex = -1);
  track.append(group, repeat);
  viewport.append(track);
  const pause = document.createElement('button');
  pause.type = 'button';
  pause.className = 'pillar-pause';
  pause.setAttribute('aria-label', 'Jeda slide fitur');
  pause.setAttribute('aria-pressed', 'false');
  pause.title = 'Jeda slide fitur';
  pause.textContent = 'Ⅱ';
  pause.addEventListener('click', () => {
    const paused = nav.classList.toggle('is-paused');
    pause.setAttribute('aria-pressed', String(paused));
    pause.setAttribute('aria-label', paused ? 'Putar slide fitur' : 'Jeda slide fitur');
    pause.title = pause.getAttribute('aria-label');
    pause.textContent = paused ? '▶' : 'Ⅱ';
  });
  nav.append(viewport, pause);
  nav.classList.add('is-looping');
  function sizeLoop() {
    const width = viewport.clientWidth;
    if (!width) return;
    const card = Math.max(window.matchMedia('(max-width: 620px)').matches ? 174 : 214, Math.ceil((width - 44) / links.length));
    nav.style.setProperty('--pillar-card', card + 'px');
    nav.style.setProperty('--pillar-duration', Math.max(11, (card + 11) * links.length / 76) + 's');
  }
  sizeLoop();
  if (typeof ResizeObserver === 'function') {
    const observer = new ResizeObserver(sizeLoop);
    observer.observe(viewport);
  } else window.addEventListener('resize', sizeLoop);
  viewport.addEventListener('pointerdown', () => nav.classList.add('is-pressed'));
  for (const event of ['pointerup', 'pointercancel', 'blur']) {
    window.addEventListener(event, () => nav.classList.remove('is-pressed'));
  }
  viewport.addEventListener('focusin', event => {
    if (event.target.matches('a:focus-visible') && !repeat.contains(event.target)) {
      nav.classList.add('is-keyboard');
      const target=event.target.getBoundingClientRect(), bounds=viewport.getBoundingClientRect();
      if(target.left<bounds.left) viewport.scrollLeft+=target.left-bounds.left;
      else if(target.right>bounds.right) viewport.scrollLeft+=target.right-bounds.right;
    }
  });
  viewport.addEventListener('focusout', event => {
    if (!viewport.contains(event.relatedTarget)) {
      nav.classList.remove('is-keyboard');
      viewport.scrollLeft = 0;
    }
  });
}
mountFeatureLoop();
