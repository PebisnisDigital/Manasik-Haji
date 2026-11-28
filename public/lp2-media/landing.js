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
const slides = [
  {
    file: 'masjidil-haram',
    type: 'Foto lokasi',
    title: 'Masjidil Haram',
    place: 'Makkah, Arab Saudi',
    alt: 'Jemaah mengelilingi Ka’bah di pelataran Masjidil Haram, Makkah',
  },
  {
    file: 'simulasi-broadcast',
    type: 'Cuplikan gameplay',
    title: 'Pelataran tawaf',
    place: 'Arena virtual',
    alt: 'Tangkapan layar HAJJI.DIGITAL dari atas, memperlihatkan jemaah mengelilingi Ka’bah virtual',
  },
  {
    file: 'simulasi-mataf',
    type: 'Cuplikan gameplay',
    title: 'Di dekat Ka’bah',
    place: 'Arena virtual',
    alt: 'Tangkapan layar HAJJI.DIGITAL dari pelataran, dengan jemaah virtual dan Maqam Ibrahim di dekat Ka’bah',
  },
];
let slide = 0;
function moveSlide(direction) {
  slide = (slide + direction + slides.length) % slides.length;
  const item = slides[slide];
  byId('gallery-image').src = './lp2-media/' + item.file + '.webp';
  byId('gallery-image').alt = item.alt;
  byId('gallery-title').textContent = item.title;
  byId('gallery-type').textContent = item.type;
  byId('gallery-place').textContent = item.place;
  byId('gallery-index').textContent = `0${slide + 1} / 0${slides.length}`;
}
byId('prev-image').addEventListener('click', () => moveSlide(-1));
byId('next-image').addEventListener('click', () => moveSlide(1));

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
dialog.addEventListener('click', (event) => {
  if (event.target !== dialog) return;
  const rect = dialog.getBoundingClientRect();
  if (
    event.clientX < rect.left ||
    event.clientX > rect.right ||
    event.clientY < rect.top ||
    event.clientY > rect.bottom
  )
    dialog.close();
});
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
