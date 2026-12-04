import { timeoutSignal } from './requestTimeout.ts';
import { manualConfirmationUrl } from './registrationHandoff.ts';

const el = (id) => document.getElementById(id);
const dialog = el('checkout');
const lp3 = dialog.hasAttribute('data-lp3-checkout');
const form = el('order-form');
const invoice = el('invoice');
const coupon = el('coupon');
const method = el('method');
const status = el('checkout-status');
const money = (n) => 'Rp' + n.toLocaleString('id-ID');
const ref =
  new URLSearchParams(location.search).get('ref')?.trim().toUpperCase() || '';
const whatsapp = el('whatsapp');
const whatsappIndonesia = /^(?:\+?62|0)8\d{7,12}$/;
const track = (event, detail = {}) => {
  if (lp3) document.dispatchEvent(new CustomEvent('lp3-checkout', { detail: { event, ...detail } }));
};
let ticket,
  offer,
  quote,
  activeId,
  loading,
  busy = false,
  revision = 0,
  timer;

async function request(action, body) {
  const version = revision;
  const headers = body ? { 'Content-Type': 'application/json' } : {};
  const visit = lp3 && document.documentElement.dataset.lp3Visit;
  if (visit && body && !action) headers['X-LP3-Visit'] = visit;
  const response = await fetch('/api/registration' + action, {
    method: body ? 'POST' : 'GET',
    credentials: 'same-origin',
    cache: 'no-store',
    headers,
    body: body ? JSON.stringify(body) : undefined,
    signal: timeoutSignal(action.startsWith('/qris') ? 30000 : 12000),
  });
  const data = await response.json();
  if (body && version !== revision) throw Error('Checkout telah ditutup.');
  if (!response.ok || data.error)
    throw Error(data.error || 'Layanan belum tersedia.');
  return data;
}
function checkedQuote(data) {
  const q = data.coupon;
  if (
    !q ||
    !Number.isInteger(q.amount) ||
    q.amount <= 0 ||
    !Number.isInteger(q.discount) ||
    q.discount < 0 ||
    q.amount + q.discount !== data.ticket?.amount ||
    !q.code
  )
    throw Error('Penawaran berubah. Muat ulang harga sebelum melanjutkan.');
  return q;
}
function displayOffer() {
  const amounts = {
    normal: money(ticket.amount),
    promo: money(offer.amount),
    saving: money(offer.discount),
    percent: '−' + Math.round((100 * offer.discount) / ticket.amount) + '%',
  };
  for (const node of document.querySelectorAll('[data-amount]'))
    node.textContent = amounts[node.dataset.amount];
  document.querySelector('.savings').hidden = !offer.discount;
  for (const n of document.querySelectorAll('[data-promo-nudge]')) n.hidden = !offer.discount;
  document.querySelector('.discount').hidden = !offer.discount;
  document.querySelector('.offer-prices del').parentElement.hidden =
    !offer.discount;
  if (lp3) {
    const heroPrice = document.querySelector('[data-hero-price]');
    heroPrice.hidden = Boolean(offer.pendingReferral);
    if (offer.pendingReferral) document.querySelector('.offer-prices strong').textContent = 'Periksa penawaran referral';
  }
}
async function loadSettings() {
  const data = await request('');
  if (!Number.isInteger(data.ticket?.amount) || data.ticket.amount <= 0)
    throw Error('Harga belum tersedia.');
  ticket = data.ticket;
  // The public referral quote contains no participant data and creates no order.
  try {
    const result = await request('/coupon', { reward_ref: ref });
    offer = checkedQuote(result);
  } catch (error) {
    track('checkout_error', { stage: 'quote' });
    if (ref) {
      if (!lp3) throw error;
      try {
        const referral = checkedQuote(await request('/coupon', { code: ref }));
        if (referral.code !== ref || !referral.referrer_id) throw Error('Referral belum terverifikasi.');
        offer = { ...referral, notice: 'Penawaran mitra terverifikasi. Periksa total sebelum membayar.' };
      } catch {
        offer = { code: ref, amount: ticket.amount, discount: 0, pendingReferral: true };
      }
    } else {
      offer = {
        code: '',
        amount: ticket.amount,
        discount: 0,
        notice:
          'Promo belum tersedia. Periksa harga normal di bawah atau terapkan kode kupon Anda.',
      };
    }
  }
  if (ticket.amount !== offer.amount + offer.discount)
    throw Error('Harga baru tersedia. Muat ulang penawaran.');
  displayOffer();
}
function settings() {
  if (!loading)
    loading = loadSettings().finally(() => {
      loading = null;
    });
  return loading;
}
function total() {
  el('base').textContent = money(ticket.amount);
  el('discount').textContent = quote ? money(quote.discount) : '—';
  el('total').textContent = quote
    ? money(quote.amount)
    : offer?.pendingReferral ? 'Periksa penawaran' : 'Terapkan kupon dahulu';
}
async function apply() {
  const code = coupon.value.trim().toUpperCase();
  const next = code
    ? checkedQuote(await request('/coupon', { code }))
    : { code: '', amount: ticket.amount, discount: 0 };
  if (next.amount + next.discount !== ticket.amount)
    throw Error('Harga telah berubah. Muat ulang penawaran.');
  if (offer.pendingReferral) {
    if (next.code !== ref || !next.referrer_id) throw Error('Kode mitra belum terverifikasi. Muat ulang penawaran.');
    offer = next;
    displayOffer();
    showReferralStatus();
    track('begin_checkout');
  }
  quote = next;
  coupon.value = next.code;
  total();
}
function showReferralStatus() {
  if (!lp3) return;
  const pending = Boolean(offer.pendingReferral);
  const notice = el('referral-status');
  notice.hidden = !pending;
  notice.textContent = pending ? 'Penawaran mitra belum terverifikasi. Anda dapat mengisi data sambil menunggu. Muat ulang penawaran sebelum lanjut.' : '';
  el('retry-settings').hidden = !pending;
}
function prepare() {
  quote = offer.pendingReferral ? null : offer;
  coupon.value = offer.code;
  total();
  const selectedMethod = method.value;
  method.replaceChildren();
  const banks =
    ticket.bank_options ??
    (ticket.account ? [{ id: 'primary', bank: ticket.bank }] : []);
  if (ticket.manual_enabled)
    for (const b of banks)
      method.add(new Option('Transfer bank · ' + b.bank, 'bank:' + b.id));
  if (ticket.qris_enabled && !ticket.qris_test)
    method.add(new Option('QRIS', 'qris'));
  if (lp3 && [...method.options].some(option => option.value === selectedMethod)) method.value = selectedMethod;
  form.hidden = false;
  if (!method.length || ticket.enabled === false) {
    method.required = false;
    status.textContent =
      'Pendaftaran baru sedang ditutup. Peserta terdaftar dapat memeriksa tiket dengan data yang sama.';
  } else method.required = true;
}
async function run(action, stage = 'payment') {
  if (busy || !dialog.open) return;
  const version = revision;
  busy = true;
  dialog.setAttribute('aria-busy', 'true');
  const controls = [
    ...dialog.querySelectorAll('button:not(#close-checkout),input,select'),
  ];
  for (const control of controls) control.disabled = true;
  status.textContent = 'Mohon tunggu…';
  try {
    await action();
  } catch (e) {
    if (dialog.open && version === revision) {
      track('checkout_error', { stage });
      status.textContent =
        e instanceof TypeError || e.name === 'TimeoutError'
          ? 'Koneksi terputus. Periksa kembali tagihan sebelum membayar.'
          : e.message;
      if (!activeId) el('retry-settings').hidden = false;
    }
  } finally {
    for (const control of controls) control.disabled = false;
    if (lp3 && offer?.pendingReferral) form.querySelector('[type=submit]').disabled = true;
    busy = false;
    dialog.removeAttribute('aria-busy');
  }
}
async function setup() {
  el('retry-settings').hidden = true;
  const version = revision;
  await settings();
  if (version !== revision || !dialog.open) return;
  status.textContent = offer.notice || '';
  prepare();
  showReferralStatus();
  if (!offer.pendingReferral) track('begin_checkout');
}
for (const button of document.querySelectorAll('[data-checkout]'))
  button.addEventListener('click', () => {
    if (busy || dialog.open) return;
    dialog.showModal();
    if (lp3) el('dialog-title').focus();
    void run(setup, 'settings');
  });
el('retry-settings').onclick = () => run(setup, 'settings');
el('close-checkout').onclick = () => dialog.close();
dialog.addEventListener('close', () => {
  revision++;
  clearInterval(timer);
  activeId = null;
  if (!lp3 || !invoice.hidden) form.reset();
  if (lp3) {
    el('referral-status').hidden = true;
    showPhoneError();
  }
  form.hidden = invoice.hidden = true;
  invoice.replaceChildren();
  status.textContent = '';
  el('dialog-title').textContent = lp3 ? 'Daftar manasik' : 'Daftar akses manasik';
});
coupon.oninput = () => {
  quote = null;
  total();
};
el('apply-coupon').onclick = () =>
  run(async () => {
    await apply();
    status.textContent = 'Ringkasan pembayaran diperbarui.';
  }, 'quote');

function showPhoneError(message = '') {
  if (!lp3) return;
  const error = el('whatsapp-error');
  error.hidden = !message;
  error.textContent = message;
  if (message) {
    whatsapp.setAttribute('aria-invalid', 'true');
    whatsapp.focus();
  } else whatsapp.removeAttribute('aria-invalid');
}
if (lp3) {
  whatsapp.addEventListener('input', () => showPhoneError());
  form.addEventListener('input', () => track('signup_form_started'), { once: true });
}

function node(tag, text) {
  const n = document.createElement(tag);
  n.textContent = text;
  return n;
}
function button(text, action) {
  const n = node('button', text);
  n.type = 'button';
  n.className = 'btn secondary';
  n.onclick = () => run(action);
  invoice.append(n);
}
function link(text, href, external = false, secondary = false) {
  const a = node('a', text);
  a.href = href;
  a.className = 'btn ' + (secondary ? 'secondary' : 'primary');
  a.rel = 'noopener noreferrer';
  if (external) a.target = '_blank';
  invoice.append(a);
}
function sameTicket(data) {
  if (!activeId || data.registration?.id !== activeId)
    throw Error(
      'Sesi peserta berubah. Tutup checkout dan periksa identitas kembali.',
    );
  return data;
}
async function refresh(qris = false) {
  const data = sameTicket(
    await request(qris ? '/qris-check' : '', qris ? {} : undefined),
  );
  paint(data);
}
function paint(data) {
  const r = data.registration,
    bank = data.ticket,
    q = data.qris;
  if (!r?.id || !['approved', 'reported', 'pending'].includes(r.status))
    throw Error('Tagihan belum tersedia. Periksa kembali data peserta.');
  activeId = r.id;
  form.hidden = true;
  invoice.hidden = false;
  invoice.replaceChildren();
  el('retry-settings').hidden = true;
  clearInterval(timer);
  status.textContent = '';
  el('dialog-title').textContent = 'Tagihan peserta';
  invoice.append(
    node('h3', r.name),
    node('p', 'ID ' + r.id + ' · ' + money(r.amount ?? bank.amount)),
  );
  if (r.access_suspended) {
    status.textContent = 'Akses ini dinonaktifkan. Hubungi admin.';
    return;
  }
  if (r.status === 'approved') {
    status.textContent = 'Pembayaran terverifikasi.';
    button(lp3 ? 'Siapkan tautan masuk game' : 'Tampilkan magic link', async () => {
      const data = await request('/magic-link', {});
      sameTicket(data);
      const url = new URL(data.href, location.origin);
      if (
        url.origin !== location.origin ||
        url.searchParams.get('access') !== '1' ||
        !/^#token=[a-f0-9]{64}$/.test(url.hash)
      )
        throw Error('Tautan akses belum tersedia.');
      invoice.replaceChildren();
      link(lp3 ? 'Buka akses game' : 'Buka akses member', url.href);
      status.textContent = lp3 ? 'Tautan pribadi siap digunakan.' : 'Magic link pribadi Anda sudah siap.';
    });
    return;
  }
  if (r.payment_method === 'qris') {
    status.textContent = q?.is_test
      ? 'QRIS ini berstatus uji coba. Hubungi admin sebelum membayar.'
      : 'Menunggu pembayaran QRIS.';
    if (q?.status === 'pending' && !q.is_test) {
      const qrImage = q.qr_image || q.qr_url;
      invoice.append(
        node('strong', 'Total QRIS ' + money(q.total_amount ?? q.amount)),
      );
      if (qrImage) {
        const img = document.createElement('img');
        img.alt = 'QRIS pembayaran';
        if (lp3 && !q.payment_url) img.addEventListener('load', () => track('payment_initiated', { method: 'qris' }), { once: true });
        if (lp3) img.addEventListener('error', () => {
          track('checkout_error', { stage: 'payment_display' });
          img.replaceWith(node('p', q.payment_url ? 'Gambar QR gagal dimuat. Gunakan tautan pembayaran.' : 'Gambar QR gagal dimuat. Periksa status QRIS atau buka kembali tagihan dengan data yang sama.'));
        }, { once: true });
        img.src = qrImage;
        invoice.append(img);
      }
      if (q.payment_url) link('Buka halaman pembayaran', q.payment_url, true);
      if (lp3 && qrImage && !q.payment_url) invoice.append(node('p', 'Bayar dari HP ini dengan tangkapan layar kode QR. Pilih gambar itu dari galeri jika aplikasi pembayaran Anda mendukungnya. Anda juga bisa memindai kode dengan perangkat lain.'));
      if (lp3 && !qrImage && !q.payment_url) {
        track('checkout_error', { stage: 'payment_display' });
        invoice.append(node('p', 'Kode QR belum tampil. Periksa status QRIS atau buka kembali tagihan dengan data yang sama.'));
      }
      if (q.payment_url) track('payment_initiated', { method: 'qris' });
    }
    if (
      (!q || ['expired', 'failed', 'canceled'].includes(q.status)) &&
      bank.qris_enabled &&
      !bank.qris_test
    )
      button('Buat kode QRIS', async () =>
        paint(sameTicket(await request('/qris-create', {}))),
      );
    button('Periksa status QRIS', () => refresh(q?.status === 'pending'));
  } else {
    status.textContent =
      r.status === 'reported'
        ? 'Transfer sudah dilaporkan. Menunggu verifikasi admin.'
        : 'Bayar sesuai total tagihan ke rekening berikut.';
    if (r.status === 'pending') {
      if (!bank.account || !bank.bank || !bank.holder)
        throw Error('Rekening belum tersedia. Hubungi admin sebelum transfer.');
      invoice.append(
        node('strong', bank.bank + ' · ' + bank.account),
        node('p', 'Atas nama ' + bank.holder),
      );
      track('payment_initiated', { method: 'transfer' });
      if (lp3) invoice.append(node('p', 'Transfer sesuai tagihan. Setelah itu, laporkan nomor referensi dan kirim bukti ke admin.'));
      const report = document.createElement('form'),
        label = node('label', 'Referensi transfer'),
        input = document.createElement('input');
      input.required = true;
      input.minLength = 4;
      input.maxLength = 120;
      if (lp3) input.placeholder = 'Nomor referensi pada bukti transfer';
      label.append(input);
      const send = node('button', 'Saya sudah transfer');
      send.className = 'btn primary';
      report.append(label, send);
      report.onsubmit = (e) => {
        e.preventDefault();
        void run(async () => {
          const reported = sameTicket(await request('/report', { reference: input.value.trim() }));
          if (reported.registration.status === 'reported') track('payment_reported', { method: 'transfer' });
          paint(reported);
        }, 'report');
      };
      invoice.append(report);
    }
    if (lp3 && r.status === 'reported') invoice.append(node('p', 'Kirim bukti transfer ke admin agar pembayaran dapat diperiksa. Anda bisa kembali ke tagihan ini untuk melihat statusnya.'));
    link('Kirim bukti ke admin WhatsApp', manualConfirmationUrl(r, bank), true, lp3 && r.status === 'pending');
    button('Periksa status pembayaran', () => refresh());
  }
  timer = setInterval(async () => {
    if (busy || document.hidden || !dialog.open) return;
    const id = activeId,
      version = revision;
    try {
      const pollQr = r.payment_method === 'qris' && q?.status === 'pending';
      const next = await request(
        pollQr ? '/qris-check' : '',
        pollQr ? {} : undefined,
      );
      if (
        !busy &&
        revision === version &&
        activeId === id &&
        next.registration?.id === id &&
        (next.registration.status !== r.status ||
          next.registration.access_suspended ||
          next.qris?.status !== q?.status)
      )
        paint(next);
    } catch {
      /* Manual status checks remain available. */
    }
  }, 25000);
}
form.onsubmit = (e) => {
  e.preventDefault();
  if (offer?.pendingReferral) return;
  const identity = {
    name: el('full-name').value.trim(),
    email: el('email').value.trim().toLowerCase(),
    phone: whatsapp.value.replace(/[\s()-]/g, ''),
  };
  if (lp3 && !whatsappIndonesia.test(identity.phone)) {
    showPhoneError('Masukkan nomor WhatsApp Indonesia yang diawali 08 atau +628.');
    track('checkout_error', { stage: 'validation' });
    return;
  }
  if (identity.name.length < 2 || !/^\+?\d{10,16}$/.test(identity.phone)) {
    status.textContent = 'Periksa nama dan nomor WhatsApp Anda.';
    return;
  }
  void run(async () => {
    const found = await request('/lookup', identity);
    if (found.lookup === 'verified' && found.registration) {
      paint(found);
      return;
    }
    if (found.lookup !== 'new')
      throw Error(
        'Identitas perlu diperiksa. Gunakan data terdaftar atau hubungi admin sebelum membayar.',
      );
    if (!method.value || !ticket.enabled)
      throw Error('Pendaftaran baru sedang ditutup.');
    if (!quote || coupon.value.trim().toUpperCase() !== quote.code) {
      await apply();
      status.textContent =
        'Periksa total terbaru, lalu lanjutkan ke pembayaran.';
      return;
    }
    const qr = method.value === 'qris';
    const created = await request('', {
      ...identity,
      program: 'hajj',
      avatar: el('avatar').value,
      method: qr ? 'qris' : 'transfer',
      bank_id: qr ? undefined : method.value.slice(5),
      consent: true,
      coupon: quote.code,
      expected_amount: quote.amount,
    });
    paint(created);
    if (
      qr &&
      created.registration?.payment_method === 'qris' &&
      created.registration.status === 'pending'
    )
      paint(sameTicket(await request('/qris-create', {})));
  }, 'registration');
};
void settings().catch(() => {
  for (const el of document.querySelectorAll('[data-amount]'))
    el.textContent = '—';
});
