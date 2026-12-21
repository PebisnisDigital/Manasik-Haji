import { timeoutSignal } from './requestTimeout.ts';
import { renderPayments, checkoutSnapshot } from './inlinePayments.js';
import { ADMIN_WHATSAPP, manualConfirmationUrl } from './registrationHandoff.ts';
import { manualInvoicePrices } from './manualInvoicePrices.js';
import { landingReferral } from './landingReferral.js';

const el = (id) => document.getElementById(id);
const dialog = el('checkout');
const embedded = dialog.hasAttribute('data-inline');
const isOpen = () => embedded || dialog.open;
const form = el('order-form');
const invoice = el('invoice');
const coupon = el('coupon');
const method = el('method');
const status = el('checkout-status');
const money = (n) => 'Rp' + n.toLocaleString('id-ID');
const ref = landingReferral(location);
const autojualan = document.documentElement?.dataset?.checkoutTitle === 'DAFTAR AUTOJUALAN';
const pricingControls = '#coupon,#apply-coupon,#method,button[type="submit"]';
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
  if (embedded) return;
  document.querySelector('.savings').hidden = !offer.discount;
  for (const n of document.querySelectorAll('[data-promo-nudge]')) n.hidden = !offer.discount;
  document.querySelector('.discount').hidden = !offer.discount;
  document.querySelector('.offer-prices del').parentElement.hidden =
    !offer.discount;
}
async function loadSettings() {
  // Independent reads: the quote contains no participant data and creates no order.
  const [data, quoted] = await Promise.all([
    request(''),
    request('/coupon', { reward_ref: ref }).then(
      (value) => ({ value }),
      (error) => ({ error }),
    ),
  ]);
  if (!Number.isInteger(data.ticket?.amount) || data.ticket.amount <= 0)
    throw Error('Harga belum tersedia.');
  ticket = data.ticket;
  try {
    if ('error' in quoted) throw quoted.error;
    offer = checkedQuote(quoted.value);
  } catch (error) {
    if (ref || embedded) throw error;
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
  if (embedded) {
    el('coupon-name').textContent = quote?.code || '—';
    el('coupon-label').textContent = quote ? 'Kupon terpasang' : 'Kupon otomatis';
  }
  el('base').textContent = money(ticket.amount);
  el('discount').textContent = quote ? money(quote.discount) : '—';
  el('total').textContent = quote
    ? money(quote.amount)
    : 'Terapkan kupon dahulu';
}
async function apply() {
  const code = coupon.value.trim().toUpperCase();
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
  total();
  if (embedded) {
    renderPayments(ticket, method.value, value => {method.value = value;});
    form.hidden = false;
    if (!method.value || !ticket.enabled) status.textContent = 'Pendaftaran belum tersedia. Silakan hubungi admin.';
    return;
  }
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
  if (busy || !isOpen()) return;
  const version = revision;
  busy = true;
  dialog.setAttribute('aria-busy', 'true');
  const loadingOffer = autojualan && action === setup;
  const controls = [
    ...(loadingOffer
      ? form.querySelectorAll(pricingControls)
      : dialog.querySelectorAll('button:not(#close-checkout),input,select')),
  ];
  for (const control of controls) control.disabled = true;
  status.textContent = autojualan ? '' : 'Mohon tunggu…';
  if (loadingOffer) form.hidden = false;
  if (embedded) {
    status.textContent = loadingOffer ? 'Memuat harga dan rekening…' : 'Sedang diproses…';
    if (loadingOffer) el('payment-methods').hidden = true;
    el('submit-order').textContent = loadingOffer ? 'Memuat…' : 'Memproses…';
  }
  let succeeded = false;
  try {
    await action();
    succeeded = version === revision && isOpen();
  } catch (e) {
    if (isOpen() && version === revision) {
      status.textContent =
        e instanceof TypeError || e.name === 'TimeoutError'
          ? 'Koneksi terputus. Periksa kembali tagihan sebelum membayar.'
          : e.message;
      if (!activeId) el('retry-settings').hidden = false;
      if (embedded && !loadingOffer) status.scrollIntoView({block:'center'});
    }
  } finally {
    for (const control of controls) control.disabled = loadingOffer && !succeeded;
    if (embedded) {
      el('submit-order').textContent = 'Daftar Sekarang →';
      el('submit-order').disabled = !ticket?.enabled || !method.value || !quote || (loadingOffer && !succeeded);
    }
    busy = false;
    dialog.removeAttribute('aria-busy');
  }
}
async function setup() {
  el('retry-settings').hidden = true;
  const version = revision;
  await settings();
  if (version !== revision || !isOpen()) return;
  status.textContent = offer.notice || '';
  prepare();
}
for (const button of document.querySelectorAll('[data-checkout]'))
  button.addEventListener('click', () => {
    const inline = dialog.hasAttribute('data-inline-checkout-pending');
    if (busy || (dialog.open && !inline)) return;
    dialog.removeAttribute('data-inline-checkout-pending');
    if (!dialog.open) dialog.showModal();
    void run(setup);
  });
el('retry-settings').onclick = () => run(setup);
function resetCheckout() {
  revision++;
  clearInterval(timer);
  activeId = null;
  form.reset();
  delete invoice.dataset.shown;
  if (autojualan) {
    method.replaceChildren();
    for (const id of ['base', 'discount', 'total']) el(id).textContent = '—';
  }
  form.hidden = invoice.hidden = true;
  invoice.replaceChildren();
  status.textContent = '';
  el('dialog-title').textContent = document.documentElement?.dataset?.checkoutTitle || 'PENDAFTARAN HAJJI.DIGITAL';
}
if (embedded) {
  el('ask-admin').href = 'https://wa.me/' + ADMIN_WHATSAPP + '?text=' + encodeURIComponent('Halo, saya ingin bertanya tentang pendaftaran AUTOJUALAN.');
  el('ask-admin').hidden = false;
  el('reset-order').onclick = () => {
    if (busy) return;
    resetCheckout();
    el('dialog-title').textContent = 'Data pendaftaran';
    el('reset-order').hidden = true;
    void run(setup);
  };
} else {
  el('close-checkout').onclick = () => dialog.close();
  dialog.addEventListener('close', resetCheckout);
}
coupon.oninput = () => {
  quote = null;
  total();
};
if (!embedded) el('apply-coupon').onclick = () =>
  run(async () => {
    await apply();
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
  return a;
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
function bankAccountCard(bank) {
  const account = String(bank.account).trim();
  const card = document.createElement('section');
  card.className = 'manual-bank-card';
  const brand = node('strong', bank.bank);
  brand.className = 'manual-bank-name';
  const name = String(bank.bank).trim().toLowerCase();
  if (/^(?:bank\s+)?bca$|^bank central asia$/.test(name)) {
    const img = document.createElement('img');
    img.className = 'manual-bank-logo';
    img.alt = 'BCA';
    img.width = 112;
    img.height = 35;
    img.referrerPolicy = 'no-referrer';
    img.title = 'Logo milik PT Bank Central Asia Tbk';
    img.onerror = () => { img.remove(); brand.hidden = false; };
    img.onload = () => { brand.hidden = true; };
    img.src = 'https://upload.wikimedia.org/wikipedia/commons/5/5c/Bank_Central_Asia.svg';
    card.append(img);
  }
  card.append(brand);
  const number = node('strong', account);
  number.className = 'manual-bank-account';
  card.append(number, node('p', 'a.n. ' + bank.holder));
  const copy = node('button', '▣ Salin rekening');
  copy.type = 'button';
  copy.className = 'btn secondary manual-copy-account';
  const feedback = node('span', '');
  feedback.className = 'manual-copy-feedback';
  feedback.setAttribute('role', 'status');
  copy.onclick = async () => {
    let copied = false;
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(account);
        copied = true;
      }
    } catch {}
    if (!copied) {
      const field = document.createElement('textarea');
      field.value = account;
      field.setAttribute('readonly', '');
      field.style.cssText = 'position:fixed;left:0;top:0;opacity:0;width:1px;height:1px';
      card.append(field);
      field.focus(); field.select(); field.setSelectionRange(0, account.length);
      try { copied = document.execCommand('copy'); } catch {}
      field.remove(); copy.focus();
    }
    if (copied) {
      copy.textContent = '✓ Rekening tersalin';
      feedback.textContent = 'Nomor rekening berhasil disalin.';
    } else {
      const range = document.createRange();
      range.selectNodeContents(number);
      const selection = window.getSelection();
      if (selection) { selection.removeAllRanges(); selection.addRange(range); }
      feedback.textContent = 'Tekan lama nomor rekening untuk menyalin.';
    }
  };
  card.append(copy, feedback);
  return card;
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
  invoice.classList.toggle('manual-invoice', r.payment_method !== 'qris' && r.status !== 'approved');
  el('retry-settings').hidden = true;
  clearInterval(timer);
  status.textContent = '';
  el('dialog-title').textContent = embedded ? 'Tagihan AUTOJUALAN' : 'Tagihan peserta';
  if (embedded) {
    el('reset-order').hidden = false;
    if (!invoice.dataset.shown) {
      el('dialog-title').focus({preventScroll:true});
      dialog.scrollIntoView({block:'start'});
      invoice.dataset.shown = 'true';
    }
  }
  if (r.payment_method === 'qris' || r.status === 'approved') {
    invoice.append(node('h3', r.name), node('p', 'ID ' + r.id + ' · ' + money(r.amount ?? bank.amount)));
  }
  if (r.access_suspended) {
    status.textContent = 'Akses ini dinonaktifkan. Hubungi admin.';
    return;
  }
  if (r.status === 'approved') {
    const id = r.id, version = revision;
    const current = () => isOpen() && revision === version && activeId === id;
    let issuing = false;
    async function showAutojualanLink() {
      if (issuing || !current()) return;
      issuing = true;
      invoice.querySelector('[data-magic-retry]')?.remove();
      status.textContent = 'Pembayaran terverifikasi. Menyiapkan Magic Link Autojualan…';
      try {
        const issued = sameTicket(await request('/magic-link', {}));
        if (!current()) return;
        if (issued.registration.status !== 'approved' || issued.registration.access_suspended !== false)
          throw Error('Akses member belum aktif.');
        const url = new URL(issued.href, location.origin);
        if (
          url.origin !== location.origin ||
          !['/index.html', '/akses-member.html'].includes(url.pathname) ||
          url.searchParams.get('access') !== '1' ||
          !/^#token=[a-f0-9]{64}$/.test(url.hash)
        ) throw Error('Tautan akses belum tersedia.');
        url.pathname = '/akses-member.html';
        url.searchParams.set('tujuan', 'autojualan');
        const access = link('Masuk Autojualan', url.href);
        const copy = node('button', 'Salin Magic Link');
        copy.type = 'button';
        copy.className = 'btn secondary';
        copy.onclick = async () => {
          try {
            await navigator.clipboard.writeText(url.href);
            if (current()) status.textContent = 'Magic Link tersalin. Simpan untuk masuk kembali.';
          } catch {
            if (current()) status.textContent = 'Tekan lama atau klik kanan tombol Masuk Autojualan untuk menyalin tautan.';
          }
        };
        access.referrerPolicy = 'no-referrer';
        invoice.append(copy);
        status.textContent = 'Pembayaran terverifikasi. Simpan Magic Link ini untuk masuk kembali.';
      } catch {
        if (!current()) return;
        status.textContent = 'Pembayaran terverifikasi. Magic Link belum bisa dimuat.';
        const retry = node('button', 'Coba lagi');
        retry.type = 'button';
        retry.className = 'btn secondary';
        retry.setAttribute('data-magic-retry', '');
        retry.onclick = () => void showAutojualanLink();
        invoice.append(retry);
      } finally { issuing = false; }
    }
    void showAutojualanLink();
    return;
  }
  if (r.payment_method === 'qris') {
    status.textContent = q?.is_test
      ? 'QRIS ini berstatus uji coba. Hubungi admin sebelum membayar.'
      : 'Menunggu pembayaran QRIS.';
    if (embedded && (!bank.qris_enabled || bank.qris_test)) {
      status.textContent = 'Pembayaran QRIS sedang tidak tersedia. Hubungi admin untuk memeriksa tagihan ini.';
      return;
    }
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
    button('Periksa status QRIS', () => refresh(q?.status === 'pending'));
  } else {
    if (!bank.account || !bank.bank || !bank.holder)
      throw Error('Rekening belum tersedia. Hubungi admin sebelum transfer.');
    const prices = manualInvoicePrices(r);
    const message = document.createElement('div');
    message.className = 'manual-invoice-message';
    message.append(node('p', 'Siap kak ' + r.name + ' 🫡'));
    if (r.status === 'reported') {
      message.append(node('p', 'Bukti pembayaran sedang menunggu verifikasi admin. Tidak perlu transfer ulang.'));
    } else {
      const price = node('p', embedded ? 'Pendaftaran AUTOJUALAN' : 'Untuk pendaftaran hajji.digital');
      if (prices.normal !== null && prices.normal > prices.total) {
        price.append(document.createElement('br'), document.createTextNode('Harga Normal : '), node('del', money(prices.normal)));
        price.append(document.createElement('br'), document.createTextNode(embedded ? 'Total setelah kupon ' : 'Harga Promo Rilis : '), node('strong', money(prices.total)));
      } else {
        price.append(document.createElement('br'), document.createTextNode('Harga tiket : '), node('strong', money(prices.total)));
      }
      message.append(price);
      const destination = node('p', 'Silahkan Tf ');
      destination.append(node('strong', money(prices.total)), document.createElement('br'), document.createTextNode('ke REKENING :'));
      message.append(destination, bankAccountCard(bank));
      message.append(node('p', 'Jika sudah tf, harap segera kirim buktinya ke saya ya kak, biar saya bisa proses pendaftarannya dengan cepat dan sat set.'), node('p', 'Ditunggu 😉'));
    }
    invoice.append(message);
    link('Kirim bukti transfer ke admin', manualConfirmationUrl(r, bank, embedded), true);
    const cta = invoice.lastElementChild;
    cta.classList.add('full');
    const arrow = document.createElement('span');
    arrow.setAttribute('aria-hidden', 'true');
    arrow.textContent = ' →';
    cta.append(arrow);
  }
  timer = setInterval(async () => {
    if (busy || document.hidden || !isOpen()) return;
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
      /* Retry status automatically while checkout is open. */
    }
  }, 25000);
}
form.onsubmit = (e) => {
  e.preventDefault();
  if (autojualan && (busy || form.querySelector('button[type="submit"]').disabled)) return;
  const identity = {
    name: el('full-name').value.trim(),
    email: el('email').value.trim().toLowerCase(),
    phone: el('whatsapp').value.replace(/[\s()-]/g, ''),
  };
  if (embedded && !/^(?:\+?62|0)8\d{7,12}$/.test(identity.phone)) {
    status.textContent = 'Gunakan nomor WhatsApp Indonesia, diawali 08 atau +628.';
    el('whatsapp').focus();
    return;
  }
  if (identity.name.length < 2 || !/^\+?\d{10,16}$/.test(identity.phone)) {
    status.textContent = 'Periksa nama dan nomor WhatsApp Anda.';
    if (embedded) status.scrollIntoView({block:'center'});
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
    if (!embedded && (!quote || coupon.value.trim().toUpperCase() !== quote.code)) {
      await apply();
      status.textContent =
        'Periksa total terbaru, lalu lanjutkan ke pembayaran.';
      return;
    }
    if (embedded) {
      // Re-resolve the code and price immediately before creating an order.
      if (!quote?.code) throw Error('Muat ulang kupon terlebih dahulu.');
      const before = checkoutSnapshot(ticket, quote, method.value);
      await settings();
      prepare();
      const after = checkoutSnapshot(ticket, quote, method.value);
      if (!ticket.enabled || !method.value || before !== after) {
        status.textContent = 'Pengaturan berubah. Periksa kembali kupon, total, dan rekening sebelum mendaftar.';
        status.scrollIntoView({block:'center'});
        return;
      }
    }
    const qr = method.value === 'qris';
    const created = await request('', {
      ...identity,
      program: 'hajj',
      avatar: 'male', // Legacy registration API requires a starter avatar; members choose their character in-game.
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
  });
};
// Resume links establish a server session first. Open the existing invoice, never create a new order.
if(!embedded && new URLSearchParams(location.search).get('resume-payment')==='1'){
  const clean=new URL(location.href);clean.searchParams.delete('resume-payment');history.replaceState(null,'',clean.href);
  if(!dialog.open){dialog.showModal();void run(async()=>{const data=await request('');if(!data.registration||data.registration.access_suspended)throw Error('Tagihan tidak tersedia. Hubungi admin.');paint(data);});}
}
// Entry from the reference page opens the actual Autojualan checkout; it does not submit an order.
if (document.documentElement?.dataset?.checkoutTitle === 'DAFTAR AUTOJUALAN' &&
    new URLSearchParams(location.search).get('open-checkout') === '1') {
  const clean = new URL(location.href);
  clean.searchParams.delete('open-checkout');
  history.replaceState(null, '', clean.href);
  document.querySelector('[data-checkout]')?.click();
}
if (embedded) void run(setup);
else void settings().catch(() => {
  for (const el of document.querySelectorAll('[data-amount]'))
    el.textContent = '—';
});
