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

function connectFunnel() {
  if (!globalThis.crypto?.randomUUID || document.querySelector('[data-lp3-preview]') ||
      navigator.globalPrivacyControl || navigator.doNotTrack === '1') return;

  let visit;
  try {
    visit = sessionStorage.getItem('hajj-lp3-visit') || crypto.randomUUID();
    sessionStorage.setItem('hajj-lp3-visit', visit);
  } catch {
    return;
  }
  document.documentElement.dataset.lp3Visit = visit;
  const sent = new Set();
  const query = new URLSearchParams(location.search);
  const campaignTag = (key) => {
    const tag = query.get(key)?.toLowerCase() ?? '';
    return /^[a-z][a-z0-9_-]{0,47}$/.test(tag) && !/\d{6}/.test(tag) ? tag : undefined;
  };
  function record(event, details = {}) {
    const key = [event, details.placement, details.method, details.stage].join(':');
    if (sent.has(key)) return;
    sent.add(key);
    void fetch('/api/lp3-funnel', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      keepalive: true,
      body: JSON.stringify({ visit, event, ...details }),
    }).catch(() => {});
  }

  record('landing_view', {
    device: matchMedia('(max-width: 620px)').matches ? 'mobile' : 'wide',
    source: campaignTag('utm_source'),
    medium: campaignTag('utm_medium'),
    campaign: campaignTag('utm_campaign'),
    referral: query.get('ref')?.trim().toUpperCase().slice(0, 30),
  });
  document.addEventListener('click', (event) => {
    const button = event.target.closest('[data-placement]');
    if (button) record('cta_click', { placement: button.dataset.placement });
  });
  document.addEventListener('lp3-checkout', ({ detail }) => {
    const { event, ...properties } = detail;
    record(event, properties);
  });
}

connectFunnel();
