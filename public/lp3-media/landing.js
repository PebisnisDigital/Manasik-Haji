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
