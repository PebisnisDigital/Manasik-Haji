import { timeoutSignal } from './requestTimeout.ts';
import { manualConfirmationUrl } from './registrationHandoff.ts';

const el = (id) => document.getElementById(id);
const dialog = el('checkout');
const form = el('order-form');
const invoice = el('invoice');
const coupon = el('coupon');
const method = el('method');
const status = el('checkout-status');
const money = (n) => 'Rp' + n.toLocaleString('id-ID');
const ref =
  new URLSearchParams(location.search).get('ref')?.trim().toUpperCase() || '';
let verifiedReferral = false;
let draft = null;
const track = (name, detail = {}) => { try { window.hajjiConversionTrack?.(name, detail); } catch {} };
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
  const response = await fetch('/api/registration' + action, {
    method: body ? 'POST' : 'GET',
    credentials: 'same-origin',
    cache: 'no-store',
    headers: body ? { 'Content-Type': 'application/json' } : {},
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
    verifiedReferral = !!ref;
  } catch (error) {
    verifiedReferral = false;
    if (ref && !/affiliate|kupon/i.test(error.message)) throw error;
    if (ref) { try { offer = checkedQuote(await request('/coupon', { reward_ref: '' })); offer = {...offer, notice:'Link affiliate tidak valid atau tidak aktif. Penawaran umum diterapkan.'}; displayOffer(); return; } catch {} }
    offer = {
      code: '',
      amount: ticket.amount,
      discount: 0,
      notice:
        'Promo belum tersedia. Periksa harga normal di bawah atau terapkan kode kupon Anda.',
    };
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
    : 'Terapkan kupon dahulu';
}
async function apply() {
  const code = coupon.value.trim().toUpperCase();
  if (verifiedReferral && code !== offer.code) throw Error('Penawaran affiliate ini menggunakan kupon '+offer.code+'. Hubungi admin untuk perubahan kupon.');
  const next = code
    ? checkedQuote(await request('/coupon', { code }))
    : { code: '', amount: ticket.amount, discount: 0 };
  if (next.amount + next.discount !== ticket.amount)
    throw Error('Harga telah berubah. Muat ulang penawaran.');
  quote = next;
  coupon.value = next.code;
  total();
}
function prepare() {
  quote = offer;
  coupon.value = offer.code;
  coupon.readOnly = verifiedReferral;
  if (draft) { for (const id of ['full-name','email','whatsapp','avatar']) el(id).value = draft[id]; }
  total();
  method.replaceChildren();
  const banks =
    ticket.bank_options ??
    (ticket.account ? [{ id: 'primary', bank: ticket.bank }] : []);
  if (ticket.manual_enabled)
    for (const b of banks)
      method.add(new Option('Transfer bank · ' + b.bank, 'bank:' + b.id));
  if (ticket.qris_enabled && !ticket.qris_test)
    method.add(new Option('QRIS', 'qris'));
  form.hidden = false;
  if (!method.length || ticket.enabled === false) {
    method.required = false;
    status.textContent =
      'Pendaftaran baru sedang ditutup. Peserta terdaftar dapat memeriksa tiket dengan data yang sama.';
  } else method.required = true;
}
async function run(action) {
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
      status.textContent =
        e instanceof TypeError || e.name === 'TimeoutError'
          ? 'Koneksi terputus. Periksa kembali tagihan sebelum membayar.'
          : e.message;
      if (!activeId) el('retry-settings').hidden = false;
    }
  } finally {
    for (const control of controls) control.disabled = false;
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
}
for (const button of document.querySelectorAll('[data-checkout]'))
  button.addEventListener('click', () => {
    if (busy || dialog.open) return;
    track('cta_clicked', {cta: button.dataset.cta || 'signup'});
    dialog.showModal();
    track('form_opened');
    void run(setup);
  });
el('retry-settings').onclick = () => run(setup);
el('close-checkout').onclick = () => dialog.close();
dialog.addEventListener('close', () => {
  revision++;
  clearInterval(timer);
  activeId = null;
  if (!form.hidden) draft = Object.fromEntries(['full-name','email','whatsapp','avatar'].map(id=>[id,el(id).value]));
  form.reset();
  form.hidden = invoice.hidden = true;
  invoice.replaceChildren();
  status.textContent = '';
  el('dialog-title').textContent = 'Daftar akses manasik';
});
form.addEventListener('input', () => track('form_started'));
method.addEventListener('change', () => track('payment_method_selected', {method:method.value==='qris'?'qris':'transfer'}));
coupon.oninput = () => {
  quote = null;
  total();
};
el('apply-coupon').onclick = () =>
  run(async () => {
    try { await apply(); track('coupon_applied'); } catch(e) { track('coupon_failed'); throw e; }
    status.textContent = 'Ringkasan pembayaran diperbarui.';
  });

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
function link(text, href, external = false) {
  const a = node('a', text);
  a.href = href;
  a.className = 'btn primary';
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
  draft = null;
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
    button('Tampilkan magic link', async () => {
      const data = await request('/magic-link', {});
      sameTicket(data);
      const url = new URL(data.href, location.origin);
      if (
        url.origin !== location.origin ||
        url.pathname !== '/index.html' ||
        url.searchParams.get('access') !== '1' ||
        !/^#token=[a-f0-9]{64}$/.test(url.hash)
      )
        throw Error('Tautan akses belum tersedia.');
      invoice.replaceChildren();
      link('Buka akses member', url.href);
      status.textContent = 'Magic link pribadi Anda sudah siap.';
    });
    return;
  }
  if (r.payment_method === 'qris') {
    status.textContent = q?.is_test
      ? 'QRIS ini berstatus uji coba. Hubungi admin sebelum membayar.'
      : 'Menunggu pembayaran QRIS.';
    if (q?.status === 'pending' && !q.is_test) {
      invoice.append(
        node('strong', 'Total QRIS ' + money(q.total_amount ?? q.amount)),
      );
      if (q.qr_image || q.qr_url) {
        const img = document.createElement('img');
        img.alt = 'QRIS pembayaran';
        img.src = q.qr_image || q.qr_url;
        invoice.append(img);
      }
      if (q.payment_url) link('Buka halaman pembayaran', q.payment_url, true);
    }
    if (
      (!q || ['expired', 'failed', 'canceled'].includes(q.status)) &&
      bank.qris_enabled &&
      !bank.qris_test
    )
      button('Buat kode QRIS', async () =>
        paint(sameTicket(await request('/qris-create', {}))),
      );
    if (bank.preview_mock && q?.status === 'pending') button('SIMULASI — pembayaran QRIS berhasil', async () => paint(sameTicket(await request('/mock-pay-qris', {}))));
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
      const report = document.createElement('form'),
        label = node('label', 'Referensi transfer'),
        input = document.createElement('input');
      input.required = true;
      input.minLength = 4;
      input.maxLength = 120;
      label.append(input);
      const send = node('button', 'Saya sudah transfer');
      send.className = 'btn primary';
      report.append(label, send);
      report.onsubmit = (e) => {
        e.preventDefault();
        void run(async () =>
          paint(
            sameTicket(
              await request('/report', { reference: input.value.trim() }),
            ),
          ),
        );
      };
      invoice.append(report);
    }
    if (!bank.preview_mock) link('Kirim bukti ke admin WhatsApp', manualConfirmationUrl(r, bank), true);
    if (bank.preview_mock && r.status === 'reported') button('SIMULASI — admin menyetujui transfer', async () => paint(sameTicket(await request('/mock-approve', {}))));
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
  const identity = {
    name: el('full-name').value.trim(),
    email: el('email').value.trim().toLowerCase(),
    phone: el('whatsapp').value.replace(/[\s()-]/g, ''),
  };
  if (identity.name.length < 2 || !/^(?:\+?62|0)8\d{7,12}$/.test(identity.phone)) {
    track('form_validation_failed',{field:'identity'});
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
      ...(verifiedReferral ? { reward_ref: ref } : {}),
      expected_amount: quote.amount,
      ...(window.hajjiConversionContext || {}),
    });
    paint(created);
    if (
      qr &&
      created.registration?.payment_method === 'qris' &&
      created.registration.status === 'pending'
    )
      paint(sameTicket(await request('/qris-create', {})));
  });
};
void settings().catch(() => {
  for (const el of document.querySelectorAll('[data-amount]'))
    el.textContent = '—';
});
