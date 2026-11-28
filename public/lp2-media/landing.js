// Preview fixture. All displayed totals are derived here. No production checkout is called.
const offer = Object.freeze({ normal: 500000, promo: 75000, coupon: 'MAUHAJJI' });
const formatPrice = (value) => 'Rp' + new Intl.NumberFormat('id-ID').format(value);
const saving = offer.normal - offer.promo;
const prices = {
  normal: formatPrice(offer.normal),
  promo: formatPrice(offer.promo),
  saving: formatPrice(saving),
  percent: '−' + Math.round((100 * saving) / offer.normal) + '%',
};
for (const element of document.querySelectorAll('[data-amount]')) {
  element.textContent = prices[element.dataset.amount];
}
const byId = (id) => document.getElementById(id);
const areas = document.querySelectorAll('.area-choice');
for (const area of areas) {
  area.addEventListener('click', () => {
    for (const item of areas) item.setAttribute('aria-pressed', String(item === area));
    const { level, title, mission, alt } = area.dataset;
    const image = byId('gallery-image');
    image.src = area.querySelector('img').src;
    image.alt = alt;
    byId('gallery-level').textContent = `Level ${level} / 12`;
    byId('gallery-title').textContent = title;
    byId('gallery-mission').textContent = mission;
  });
}

const trailer = byId('trailer');
const film = byId('game-film');
const playButton = byId('open-trailer');
playButton.addEventListener('click', () => {
  trailer.showModal();
  updateSticky();
  // Native video controls stay available if a browser requires a second tap.
  film.play().catch(() => {});
});
byId('close-trailer').addEventListener('click', () => trailer.close());
trailer.addEventListener('close', () => {
  film.pause();
  film.currentTime = 0;
  updateSticky();
  playButton.focus({ preventScroll: true });
});

const dialog = byId('checkout');
const form = byId('order-form');
const coupon = byId('coupon');
const nameInput = byId('full-name');
const phone = byId('whatsapp');
const sticky = byId('sticky');
const hero = document.querySelector('.hero');
const pricing = byId('harga');
const mobile = matchMedia('(max-width: 640px)');
let trigger;
function updateSticky() {
  const priceRect = pricing.getBoundingClientRect();
  sticky.hidden =
    !mobile.matches ||
    dialog.open ||
    trailer.open ||
    hero.getBoundingClientRect().bottom > 0 ||
    (priceRect.bottom > 0 && priceRect.top < innerHeight);
}
const observer = new IntersectionObserver(updateSticky);
observer.observe(hero);
observer.observe(pricing);
mobile.addEventListener('change', updateSticky);

const titles = {
  'order-form': 'Daftar akses promo',
  payment: 'Simulasi pembayaran',
  verification: 'Verifikasi pembayaran',
  verified: 'Pembayaran terverifikasi',
  welcome: 'Akses demo terbuka',
};
function showStage(stage) {
  for (const id of Object.keys(titles)) byId(id).hidden = id !== stage;
  const title = byId('dialog-title');
  title.textContent = titles[stage];
  dialog.scrollTop = 0;
  if (dialog.open) title.focus({ preventScroll: true });
}
function updateCoupon(applied = false) {
  // The demo code unlocks the same offer. Do not stack it with the automatic promo.
  byId('promo-discount').parentElement.hidden = applied;
  byId('coupon-row').hidden = !applied;
  byId('coupon-discount').textContent = '−' + prices.saving;
  byId('promo-discount').textContent = '−' + prices.saving;
  byId('total').textContent = prices.promo;
  const help = byId('coupon-help');
  help.classList.remove('error');
  coupon.removeAttribute('aria-invalid');
  help.textContent = applied
    ? 'Kupon diterapkan. Potongannya sama dengan promo yang sedang berlaku.'
    : `Kode contoh ${offer.coupon} berlaku untuk promo ini.`;
}
function applyCoupon() {
  const code = coupon.value.trim().toUpperCase();
  const applied = code === offer.coupon;
  updateCoupon(applied);
  if (code && !applied) {
    byId('coupon-help').textContent =
      'Kode belum dikenali. Periksa kembali atau kosongkan untuk memakai harga promo.';
    byId('coupon-help').classList.add('error');
    coupon.setAttribute('aria-invalid', 'true');
    coupon.focus();
    return false;
  }
  return true;
}
for (const button of document.querySelectorAll('[data-checkout]')) {
  button.addEventListener('click', () => {
    trigger = button;
    showStage('order-form');
    updateCoupon();
    dialog.showModal();
    byId('dialog-title').focus({ preventScroll: true });
    updateSticky();
  });
}
byId('close-checkout').addEventListener('click', () => dialog.close());
byId('finish').addEventListener('click', () => dialog.close());
function closeOnBackdrop(event) {
  const popup = event.currentTarget;
  if (event.target !== popup) return;
  const rect = popup.getBoundingClientRect();
  if (
    event.clientX < rect.left ||
    event.clientX > rect.right ||
    event.clientY < rect.top ||
    event.clientY > rect.bottom
  )
    popup.close();
}
for (const popup of [dialog, trailer]) popup.addEventListener('click', closeOnBackdrop);
dialog.addEventListener('close', () => {
  form.reset();
  nameInput.setCustomValidity('');
  phone.setCustomValidity('');
  byId('recipient').textContent = '';
  byId('receipt-name').textContent = '';
  updateSticky();
  trigger?.focus({ preventScroll: true });
});
byId('apply-coupon').addEventListener('click', applyCoupon);
coupon.addEventListener('input', () => updateCoupon());
nameInput.addEventListener('input', () => nameInput.setCustomValidity(''));
phone.addEventListener('input', () => phone.setCustomValidity(''));
form.addEventListener('submit', (event) => {
  event.preventDefault();
  nameInput.setCustomValidity(nameInput.value.trim().length >= 2 ? '' : 'Masukkan nama lengkap.');
  const digits = phone.value.trim().replace(/[ ()-]/g, '');
  phone.setCustomValidity(
    /^\+?[0-9]{8,15}$/.test(digits) ? '' : 'Masukkan nomor WhatsApp dengan 8–15 angka.',
  );
  if (!form.reportValidity() || !applyCoupon()) return;
  const qris = form.elements.method.value === 'qris';
  byId('method-icon')
    .querySelector('use')
    .setAttribute('href', './lp2-media/icons.svg#' + (qris ? 'qr-code' : 'landmark'));
  byId('method-title').textContent = qris ? 'QRIS demo' : 'Transfer manual demo';
  byId('method-info').textContent = qris
    ? 'Coba alur setelah pemindaian QRIS dengan mengonfirmasi pembayaran contoh.'
    : 'Coba alur pelaporan transfer ke rekening contoh di bawah ini.';
  byId('payment-example').textContent = qris
    ? 'QRIS simulasi · kode tidak dapat dipindai'
    : 'Bank Demo · Rekening DEMO-0001';
  byId('receipt-name').textContent = nameInput.value.trim();
  byId('receipt-total').textContent = prices.promo;
  byId('verify-info').textContent = qris
    ? 'Konfirmasi diterima. Coba langkah saat sistem menerima status QRIS berhasil.'
    : 'Laporan transfer diterima. Coba langkah saat admin menyetujui pembayaran.';
  showStage('payment');
});
byId('edit-order').addEventListener('click', () => showStage('order-form'));
byId('confirm-payment').addEventListener('click', () => showStage('verification'));
byId('verify-order').addEventListener('click', () => {
  byId('recipient').textContent = byId('email').value.trim();
  showStage('verified');
});
byId('magic-link').addEventListener('click', (event) => {
  event.preventDefault();
  showStage('welcome');
});
