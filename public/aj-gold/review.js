// Form-only review for Vercel previews without a registration backend.
const byId = id => document.getElementById(id);
function setupReview(id, trigger, close, status) {
  const dialog = byId(id);
  byId(status).textContent = 'Pratinjau saja. Kolom dinonaktifkan dan data tidak dikirim.';
  dialog.querySelector('form').hidden = false;
  dialog.querySelector('form').addEventListener('submit', e => e.preventDefault());
  document.querySelectorAll(trigger).forEach(button => button.addEventListener('click', e => {
    e.preventDefault();
    dialog.showModal();
  }));
  byId(close).onclick = () => dialog.close();
}
setupReview('checkout','[data-checkout]','close-checkout','checkout-status');
setupReview('member-login','#open-member-login','close-member-login','member-login-status');
const amount = Number(document.documentElement.dataset.reviewPrice);
const label = amount > 0 ? 'Rp' + amount.toLocaleString('id-ID') : 'Cek saat daftar';
document.querySelector('[data-amount="promo"]').textContent = label;
document.querySelector('.offer-prices').textContent = 'Pratinjau · Harga sebelum kupon';
byId('base').textContent = label;
byId('discount').textContent = '—';
byId('total').textContent = 'Setelah cek kupon';
byId('method').add(new Option('Pilih saat pendaftaran dibuka'));
if (new URL(location.href).searchParams.get('open-checkout') === '1') byId('checkout').showModal();
