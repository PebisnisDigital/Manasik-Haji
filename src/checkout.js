import {checkoutSeconds,drawClock} from './checkoutClock.js';
import './checkoutClock.css';
import {memberAccessUrl} from '../server/autojualanDomain.js';
import { timeoutSignal } from './requestTimeout.ts';
import { renderPayments, checkoutSnapshot } from './inlinePayments.js';
import { ADMIN_WHATSAPP, manualConfirmationUrl } from './registrationHandoff.ts';
import { manualInvoicePrices } from './manualInvoicePrices.js';
import { landingReferral } from './landingReferral.js';
import { renderCheckoutOffer } from './checkoutOfferDisplay.js';
import { requestRegistrationConsent } from './checkoutConsent.js';
import { contestCheckoutProfile, canRecoverOwnReferral, applyCheckoutIdentity } from './contestCheckoutProfile.js';

const el = (id) => document.getElementById(id);
const dialog = el('checkout');
const form = el('order-form');
const invoice = el('invoice');
const coupon = el('coupon');
const applyCouponButton = el('apply-coupon');
const couponFeedback = el('coupon-feedback');
const method = el('method');
const status = el('checkout-status');
const quoteBanner = document.querySelector('[data-aj-quote-banner]');
const priceCountdown = el('price-countdown');
// Main landing page only: completed registration opens its existing invoice in a modal.
// Legacy and LP2 checkouts have no such dialog, so their prior behavior stays unchanged.
const paymentPopup = el('payment-confirmation');
const popupTitle = el('payment-confirmation-title');
const popupStatus = el('payment-popup-status');
const reopenPayment = el('reopen-payment-confirmation');
function syncPopupStatus() {
  if (!popupStatus) return;
  popupStatus.textContent = status.textContent;
  popupStatus.hidden = !status.textContent.trim();
}
function openPaymentPopup() {
  if (!paymentPopup || invoice.hidden || paymentPopup.open) return;
  syncPopupStatus();
  if (typeof paymentPopup.showModal === 'function') {
    try { paymentPopup.showModal(); }
    catch { paymentPopup.setAttribute('open',''); }
  } else paymentPopup.setAttribute('open','');
  popupTitle?.focus({preventScroll:true});
}
function closePaymentPopup() {
  if (!paymentPopup?.open) return;
  if (typeof paymentPopup.close === 'function') paymentPopup.close();
  else paymentPopup.removeAttribute('open');
}
if (paymentPopup) {
  el('close-payment-confirmation').onclick = closePaymentPopup;
  reopenPayment.onclick = openPaymentPopup;
  paymentPopup.addEventListener('close', () => {
    if (!invoice.hidden) reopenPayment.focus({preventScroll:true});
  });
  new MutationObserver(syncPopupStatus).observe(status,{childList:true,subtree:true,characterData:true});
}

const money = (n) => 'Rp' + n.toLocaleString('id-ID');
const ref = landingReferral(location);
const pricingControls = '#coupon,#apply-coupon,#method,button[type="submit"]';
let ticket,
  offer,
  quote,
  manualCoupon = null,
  contestBuyer = null,
  contestIdentity = null,
  guestInvoice = false,
  staleGuestReferral = null,
  activeId,
  loading,
  busy = false,
  priceReady = false,
  revision = 0,
  timer;
let priceDeadline = null, refreshAfter = 0;
const priceExpired = () => priceDeadline !== null && performance.now() >= priceDeadline;
function syncPriceCountdown() {
  if (!priceCountdown) return;
  priceCountdown.hidden = true;
  priceDeadline = null;
  const schedule = offer?.price_schedule;
  const remaining = Date.parse(schedule?.next_at) - Date.parse(schedule?.server_now);
  if (!priceReady || activeId || !Number.isFinite(remaining) || remaining <= 0 ||
      !Number.isInteger(schedule?.next_amount) || schedule.next_amount < offer.amount) return;
  priceDeadline = performance.now() + remaining;
  refreshAfter = 0;
  el('price-next-label').textContent = (schedule.next_amount > offer.amount ? 'Harga akan naik jadi ' : 'Harga berikutnya ') + money(schedule.next_amount);
  el('price-next-date').textContent = new Intl.DateTimeFormat('id-ID',{dateStyle:'medium',timeStyle:'short',timeZone:'Asia/Jakarta'}).format(new Date(schedule.next_at))+' WIB · dengan kupon saat ini';
  priceCountdown.hidden = false;
  updatePriceCountdown();
}
function updatePriceCountdown() {
  if (!priceCountdown || priceDeadline === null || activeId) return;
  const seconds=Math.max(0,Math.ceil((priceDeadline-performance.now())/1000));
  drawClock(el('price-countdown-time'),seconds);
  if(seconds>0||busy||document.hidden||form.hidden||performance.now()<refreshAfter)return;
  priceReady=false;syncCouponControls();
  refreshAfter=performance.now()+20000;
  el('price-next-label').textContent='Memperbarui harga…';
  const draft=isCouponDirty()&&normalizedCoupon()!==quote?.code?coupon.value:null;
  void run(async()=>{
    await loadSettings();
    prepare();
    if(draft!==null){coupon.value=draft;showCouponFeedback('Klik Terapkan untuk menghitung ulang harga.');}
    status.textContent='Harga terbaru sudah diperbarui.';
  });
}
if(priceCountdown){
  setInterval(updatePriceCountdown,1000);
  document.addEventListener('visibilitychange',updatePriceCountdown);
}

async function request(action, body, credentials = 'same-origin') {
  const version = revision;
  if (guestInvoice && ['', '/report', '/qris-create', '/qris-check'].includes(action)) {
    action = '/contest-guest-' + (action ? action.slice(1) : 'get');
    body ??= {};
  }
  const response = await fetch('/api/registration' + action, {
    method: body ? 'POST' : 'GET',
    credentials,
    cache: 'no-store',
    headers: body ? { 'Content-Type': 'application/json' } : {},
    body: body ? JSON.stringify(body) : undefined,
    signal: timeoutSignal(action.includes('qris-') ? 30000 : 12000),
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
  priceReady = renderCheckoutOffer(document, ticket, offer);
  syncPriceCountdown();
  if (manualCoupon && priceReady) for (const node of document.querySelectorAll('[data-aj-quote-caption]')) node.textContent = 'Kupon sudah dihitung';
}
function clearOfferDisplay(caption = 'Harga belum tersedia. Muat ulang penawaran.') {
  priceReady = renderCheckoutOffer(document, null, null, caption);
  if(priceCountdown){priceCountdown.hidden=true;priceDeadline=null;}
  for (const id of ['coupon-name', 'base', 'discount', 'total']) el(id).textContent = '—';
  el('coupon-label').textContent = 'Kupon otomatis';
  for (const node of document.querySelectorAll('[data-aj-checkout-discount]')) node.hidden = true;
}
async function loadSettings(code = manualCoupon) {
  // Independent reads: the quote contains no participant data and creates no order.
  const [data, quoteResult] = await Promise.all([
    request(''),
    request('/coupon', code === null ? { reward_ref: ref } : { code })
      .then(value => ({value}), error => ({error})),
  ]);
  // Contest sessions intentionally return a limited profile. Read public
  // payment options without changing the authenticated browser session.
  const buyer = data.memberAreaAccess === 'affiliate_only' &&
    data.registration?.program === 'affiliate_only' && data.registration.status === 'affiliate_only' &&
    data.registration.access_suspended === false ? data.registration.id : null;
  const profile = buyer ? contestCheckoutProfile(await request('/affiliate', {view:'checkout-profile'}), buyer) : null;
  let quoted = quoteResult.value;
  let stale = null;
  if (quoteResult.error) {
    // An outdated or mistyped affiliate URL must not make a signed-in buyer
    // re-register. Preserve valid third-party links and explicitly applied coupons.
    if (canRecoverOwnReferral({profile, code, ref, error:quoteResult.error})) {
      quoted = await request('/coupon', {code:profile.coupon});
      if (quoted.coupon?.referrer_id !== buyer) throw Error('Kupon akun sendiri belum tersedia. Buka halaman afiliasi Anda.');
    } else if (!buyer && code === null && ref && ['Link affiliate tidak aktif atau tidak valid.','Link affiliate tidak valid.'].includes(quoteResult.error.message)) {
      quoted = await request('/coupon', {code:'MAUCUAN'});
      stale = ref;
    } else throw quoteResult.error;
  }
  const own = Boolean(data.registration?.id && quoted.coupon?.referrer_id === data.registration.id);
  const ownUpgrade = own && Boolean(buyer || data.contestUpgradeCommission === true);
  const [prices, selected] = await Promise.all([
    data.ticket ? data : request('', undefined, 'omit'),
    own && !ownUpgrade ? request('/coupon', {code:'MAUCUAN'}) : quoted,
  ]);
  if (!Number.isInteger(prices.ticket?.amount) || prices.ticket.amount <= 0)
    throw Error('Harga belum tersedia.');
  const next = checkedQuote(selected);
  if (prices.ticket.amount !== next.amount + next.discount ||
      (own && !ownUpgrade ? next.code !== 'MAUCUAN' || next.referrer_id != null || next.commission !== 0 : code !== null && next.code !== code))
    throw Error('Harga atau kode kupon berubah. Muat ulang penawaran.');
  if (ownUpgrade) next.notice = 'Komisi pembelian sendiri '+money(Math.floor(next.amount*30/100))+' masuk ke saldo komisi setelah lunas.';
  else if (own) next.notice = 'Kupon MAUCUAN digunakan. Komisi pembelian sendiri hanya untuk upgrade pertama dari Kontes.';
  ticket = prices.ticket;
  contestBuyer = buyer;
  contestIdentity = profile?.identity ?? null;
  staleGuestReferral = stale;
  applyCheckoutIdentity(document, contestIdentity);
  offer = next;
  manualCoupon = code;
  displayOffer();
}
function settings() {
  if (!loading)
    loading = loadSettings().catch(error => {
      clearOfferDisplay();
      throw error;
    }).finally(() => {
      loading = null;
    });
  return loading;
}
function total() {
  el('coupon-name').textContent = quote?.code || '—';
  el('coupon-label').textContent = quote?.discount > 0 ? 'Kupon terpakai' : 'Kupon otomatis';
  el('base').textContent = money(ticket.amount);
  el('discount').textContent = quote ? money(quote.discount) : '—';
  for (const node of document.querySelectorAll('[data-aj-checkout-discount]')) node.hidden = !(quote?.discount > 0);
  el('total').textContent = quote
    ? money(quote.amount)
    : 'Terapkan kupon dahulu';
}
function prepare() {
  quote = offer;
  const notice=el('registration-data-notice');
  if(notice&&Number.isInteger(ticket.checkout_minutes)){
    let note=el('aj-deadline-note');
    if(!note){note=node('p','');note.id='aj-deadline-note';note.className='aj-deadline-note';notice.before(note);}
    note.textContent='Setelah daftar, selesaikan pembayaran dalam '+ticket.checkout_minutes+' menit. Jika waktu habis, daftar ulang.';
  }
  coupon.value = offer.code;
  showCouponFeedback(offer.notice || '');
  total();
  renderPayments(ticket, method.value, value => {method.value = value;});
  form.hidden = false;
  if (!method.value || !ticket.enabled) status.textContent = 'Pendaftaran belum tersedia. Silakan hubungi admin.';
}
async function run(action) {
  if (busy) return;
  const version = revision;
  busy = true;
  dialog.setAttribute('aria-busy', 'true');
  const loadingOffer = action === setup;
  const controls = [
    ...(loadingOffer
      ? form.querySelectorAll(pricingControls)
      : dialog.querySelectorAll('button,input,select')),
  ];
  for (const control of controls) control.disabled = true;
  if (loadingOffer) form.hidden = false;
  status.textContent = loadingOffer ? 'Memuat harga dan rekening…' : 'Sedang diproses…';
  if (loadingOffer) el('payment-methods').hidden = true;
  el('submit-order').textContent = loadingOffer ? 'Memuat…' : 'Memproses…';
  let succeeded = false;
  try {
    await action();
    succeeded = version === revision;
  } catch (e) {
    if (version === revision) {
      status.textContent =
        e instanceof TypeError || e.name === 'TimeoutError'
          ? 'Koneksi terputus. Periksa kembali tagihan sebelum membayar.'
          : e.message;
      if (!activeId) el('retry-settings').hidden = false;
      if (!loadingOffer) status.scrollIntoView({block:'center'});
    }
  } finally {
    for (const control of controls) control.disabled = loadingOffer && !succeeded;
    el('submit-order').textContent = el('submit-order').dataset?.readyLabel || (dialog.matches('#landing #beli #checkout[data-inline]') ? 'Daftar & Lanjut Pembayaran →' : 'Daftar Sekarang →');
    busy = false;
    syncCouponControls(loadingOffer && !succeeded);
    dialog.removeAttribute('aria-busy');
  }
}
// Main homepage opts in; older checkout pages and LP2 keep their automatic coupon.
function normalizedCoupon() {
  return coupon.value.trim().toUpperCase();
}
function isCouponDirty() {
  return !!applyCouponButton && (!priceReady || normalizedCoupon() !== quote?.code);
}
function showCouponFeedback(message) {
  if (!couponFeedback) return;
  couponFeedback.textContent = message;
  couponFeedback.hidden = !message;
}
function syncCouponControls(loadFailed = false) {
  el('submit-order').disabled = busy || loadFailed || priceExpired() || !priceReady || !ticket?.enabled || !method.value || !quote || isCouponDirty();
  if (applyCouponButton) {
    coupon.disabled = busy || !ticket;
    applyCouponButton.disabled = busy || !ticket || !isCouponDirty();
  }
}
if (applyCouponButton) {
  coupon.addEventListener('input', () => {
    showCouponFeedback(isCouponDirty() ? 'Klik Terapkan untuk menghitung ulang harga.' : '');
    syncCouponControls();
  });
  coupon.addEventListener('keydown', event => {
    if (event.key === 'Enter') {
      event.preventDefault();
      if (!applyCouponButton.disabled) applyCouponButton.click();
    }
  });
  applyCouponButton.onclick = () => {
    if (busy || !isCouponDirty()) return;
    const code = normalizedCoupon();
    if (!/^[A-Z0-9_-]{2,30}$/.test(code)) {
      showCouponFeedback('Masukkan kode kupon yang valid.');
      return;
    }
    void run(async () => {
      try {
        await loadSettings(code);
        prepare();
        status.textContent = '';
      } catch (error) {
        status.textContent = '';
        showCouponFeedback(error instanceof TypeError || error.name === 'TimeoutError'
          ? 'Koneksi terputus. Coba terapkan kembali.'
          : error.message);
      }
    });
  };
}
async function setup() {
  el('retry-settings').hidden = true;
  const version = revision;
  await settings();
  if (version !== revision) return;
  status.textContent = couponFeedback ? '' : offer.notice || '';
  prepare();
}
el('retry-settings').onclick = () => run(resuming ? resumeInvoice : setup);
function resetCheckout() {
  revision++;
  clearInterval(timer);
  stopInvoiceClock();
  activeId = null;
  manualCoupon = null;
  form.reset();
  contestBuyer = null;
  contestIdentity = null;
  guestInvoice = false;
  staleGuestReferral = null;
  const locationUrl = new URL(location.href);
  locationUrl.searchParams.delete('guest-invoice');
  history.replaceState(null,'',locationUrl.href);
  applyCheckoutIdentity(document, null);
  showCouponFeedback('');
  delete invoice.dataset.shown;
  if (reopenPayment) reopenPayment.hidden = true;
  closePaymentPopup();
  method.replaceChildren();
  clearOfferDisplay('Memuat harga…');
  if (quoteBanner) quoteBanner.hidden = false;
  form.hidden = invoice.hidden = true;
  invoice.replaceChildren();
  status.textContent = '';
}
const askAdmin = el('ask-admin');
if (askAdmin) {
  askAdmin.href = 'https://wa.me/' + ADMIN_WHATSAPP + '?text=' + encodeURIComponent('Halo, saya ingin bertanya tentang pendaftaran AUTOJUALAN.');
  askAdmin.hidden = false;
}
el('reset-order').onclick = () => {
  if (busy) return;
  resetCheckout();
  el('dialog-title').textContent = 'Data pendaftaran';
  el('reset-order').hidden = true;
  void run(setup);
};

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
let clockTimer,checkClock;
function stopInvoiceClock(){
  clearInterval(clockTimer);checkClock=null;
}
document.addEventListener('visibilitychange',()=>{if(!document.hidden)checkClock?.();});
window.addEventListener('pageshow',()=>checkClock?.());
function expiredView(r,checking=false){
  stopInvoiceClock();clearInterval(timer);
  invoice.replaceChildren();
  status.textContent='';
  if(popupTitle)popupTitle.textContent=checking?'Memeriksa pembayaran':'Waktu pendaftaran habis';
  if(reopenPayment)reopenPayment.textContent='Lihat status pendaftaran';
  const panel=node('div','');panel.className='aj-expired';panel.setAttribute('role','status');
  const qr=r.payment_method==='qris';
  panel.append(node('strong',checking?'Tunggu sebentar…':'Pendaftaran dibatalkan'),
    node('p',checking?'Sedang memeriksa status terakhir. Jangan transfer lagi.':'Jangan bayar tagihan ini. Jika sudah membayar, hubungi admin dengan bukti pembayaran dan ID '+r.id+'.'));
  invoice.append(panel);
  if(checking)return;
  const again=node('button','Daftar ulang');
  again.type='button';again.className='btn primary';again.onclick=()=>el('reset-order').click();
  invoice.append(again);
  if(qr)button('Periksa status QRIS',()=>refresh(true));
  link('Hubungi admin','https://wa.me/'+ADMIN_WHATSAPP+'?text='+encodeURIComponent('Mohon cek pembayaran AUTOJUALAN '+r.id+'.'),true);
}
function startInvoiceClock(data){
  const r=data.registration;
  const start=performance.now(),wall=Date.now();
  const wrap=node('div',''),time=node('time','');
  wrap.className='aj-deadline';
  const transfer=r.payment_method==='transfer';
  const end=new Intl.DateTimeFormat('id-ID',{timeZone:'Asia/Jakarta',dateStyle:'medium',timeStyle:'medium'}).format(new Date(r.checkout_expires_at));
  wrap.append(node('strong','Sisa waktu pembayaran'),time,node('small','Batas bayar '+end+' WIB'));
  invoice.append(wrap);
  const version=revision;
  checkClock=()=>{
    const seconds=checkoutSeconds(r.checkout_expires_at,data.server_now,Math.max(performance.now()-start,Date.now()-wall));
    drawClock(time,seconds??0);
    if(seconds>0||busy)return;
    expiredView(r,true);
    void run(async()=>{
      try{await refresh(!transfer&&data.qris?.status==='pending');}
      catch(error){
        if(revision===version&&activeId===r.id){
          button('Periksa status',()=>refresh(!transfer));
          status.textContent='Status belum tersedia. Periksa lagi sebelum membayar.';
        }
      }
    });
  };
  clockTimer=setInterval(checkClock,1000);checkClock();
}
function paint(data) {
  const r = data.registration,
    bank = data.ticket,
    q = data.qris;
  if (!r?.id || !['approved', 'reported', 'pending'].includes(r.status))
    throw Error('Tagihan belum tersedia. Periksa kembali data peserta.');
  activeId = r.id;
  form.hidden = true;
  if (quoteBanner) quoteBanner.hidden = true;
  if(priceCountdown){priceCountdown.hidden=true;priceDeadline=null;}
  invoice.hidden = false;
  invoice.replaceChildren();
  invoice.classList.toggle('manual-invoice', r.payment_method !== 'qris' && r.status !== 'approved');
  el('retry-settings').hidden = true;
  clearInterval(timer);
  stopInvoiceClock();
  status.textContent = '';
  el('dialog-title').textContent = 'Tagihan AUTOJUALAN';
  el('reset-order').hidden = false;
  if (popupTitle) popupTitle.textContent = r.status === 'approved'
    ? 'Pembayaran Terverifikasi'
    : r.status === 'reported' ? 'Pembayaran Sedang Diverifikasi' : 'Segera Bayar';
  if (reopenPayment) {
    reopenPayment.hidden = false;
    reopenPayment.textContent = r.status === 'approved' ? 'Lihat Akses Member' : 'Lihat Tagihan';
  }
  if (!invoice.dataset.shown) {
    el('dialog-title').focus({preventScroll:true});
    dialog.scrollIntoView({block:'start'});
    invoice.dataset.shown = 'true';
    if (paymentPopup) queueMicrotask(openPaymentPopup);
  }
  if (r.payment_method === 'qris' || r.status === 'approved') {
    invoice.append(node('h3', r.name), node('p', 'ID ' + r.id + ' · ' + money(r.amount ?? bank.amount)));
  }
  if (r.access_suspended) {
    status.textContent = 'Akses ini dinonaktifkan. Hubungi admin.';
    return;
  }
  if(r.status==='pending'&&r.checkout_expired){
    expiredView(r);
    return;
  }
  if(r.status==='pending'&&r.checkout_expires_at&&data.server_now)startInvoiceClock(data);
  if (r.status === 'approved' && data.guestInvoice) {
    status.textContent = 'Pembayaran terverifikasi. Akun AUTOJUALAN lama Anda sudah aktif. Buka akses akun sebelumnya; jika hilang, hubungi admin.';
    link('Hubungi admin','https://wa.me/'+ADMIN_WHATSAPP+'?text='+encodeURIComponent('Pembayaran AUTOJUALAN '+r.id+' sudah terverifikasi. Mohon bantu akses akun saya.'),true);
    return;
  }
  if (r.status === 'approved') {
    const id = r.id, version = revision;
    const current = () => revision === version && activeId === id;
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
        const url = memberAccessUrl(issued.href, false, location.origin);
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
        status.textContent = 'Pembayaran terverifikasi. Pilih Masuk Autojualan, lalu ketuk ikon suara di kiri atas kota 3D. Simpan Magic Link untuk masuk kembali.';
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
    if ((!bank.qris_enabled || bank.qris_test)) {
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
      const price = node('div', '');
      price.className = 'aj-invoice-summary';
      const amount = node('strong', money(prices.total));
      amount.className = 'aj-invoice-amount';
      price.append(node('p', 'Total transfer'), amount);
      if (prices.normal !== null && prices.normal > prices.total) {
        const normal = node('p', 'Harga normal ');
        normal.append(node('s', money(prices.normal)));
        price.append(normal);
      }
      message.append(price, node('p', 'Transfer tepat sesuai nominal tagihan ke rekening ini:'), bankAccountCard(bank));
      message.append(node('p', r.checkout_expires_at?'Setelah transfer, tekan tombol di bawah sebelum waktu habis. Konfirmasi pembayaran lalu kirim bukti lewat WhatsApp.':'Setelah transfer, kirim bukti pembayaran ke admin. Akses member diberikan setelah pembayaran terverifikasi.'));
    }
    invoice.append(message);
    if(r.status==='pending'&&r.checkout_expires_at){
      button('Kirim bukti transfer ke admin',async()=>{
        if(!window.confirm('Sudah transfer '+money(r.amount)+' ke '+bank.bank+'? Lanjutkan hanya jika sudah membayar.'))return;
        const reported=sameTicket(await request('/report',{invoice_id:r.id,invoice_until:r.checkout_expires_at,reference:'Transfer dilaporkan peserta. Cek bukti WhatsApp dan mutasi.'}));
        paint(reported);
        if(reported.registration.status==='reported')location.assign(manualConfirmationUrl(reported.registration,bank,true));
      });
      invoice.lastElementChild.className='btn primary full';
    }else{
      link('Kirim bukti transfer ke admin', manualConfirmationUrl(r, bank, true), true);
      const cta = invoice.lastElementChild;
      cta.classList.add('full');
      const arrow = document.createElement('span');
      arrow.setAttribute('aria-hidden', 'true');
      arrow.textContent = ' →';
      cta.append(arrow);
    }
  }
  timer = setInterval(async () => {
    if (busy || document.hidden) return;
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
          next.registration.checkout_expired ||
          next.registration.checkout_expires_at !== r.checkout_expires_at ||
          next.qris?.status !== q?.status)
      )
        paint(next);
    } catch {
      /* Retry status automatically while checkout is open. */
    }
  }, 25000);
}
form.onsubmit = async (e) => {
  e.preventDefault();
  if (busy || form.querySelector('button[type="submit"]').disabled || priceExpired()) {updatePriceCountdown();return;}
  const identity = contestIdentity ?? {
    name: el('full-name').value.trim(),
    email: el('email').value.trim().toLowerCase(),
    phone: el('whatsapp').value.replace(/[\s()-]/g, ''),
  };
  if (!/^(?:\+?62|0)8\d{7,12}$/.test(identity.phone)) {
    status.textContent = 'Gunakan nomor WhatsApp Indonesia, diawali 08 atau +628.';
    el('whatsapp').focus();
    return;
  }
  if (identity.name.length < 2 || !/^\+?\d{10,16}$/.test(identity.phone)) {
    status.textContent = 'Periksa nama dan nomor WhatsApp Anda.';
    status.scrollIntoView({block:'center'});
    return;
  }
  // The main page discloses the data use next to its explicit submit action.
  // Preserve the legacy checkbox/dialog path on other pages; no extra click on main.
  const direct = form.dataset.registrationConsent === 'submit';
  const consent = direct
    ? Boolean(e.submitter === el('submit-order') && el('registration-data-notice')?.isConnected)
    : await requestRegistrationConsent(
      el('registration-consent'),
      el('accept'),
      () => window.confirm(el('registration-consent-text').textContent + '\n\n' + el('payment-note').textContent),
    );
  if (!consent || busy || form.querySelector('button[type="submit"]').disabled) return;
  void run(async () => {
    const buyer = contestBuyer;
    const found = buyer ? null : await request('/lookup', identity);
    let renewal={};
    if (found?.lookup === 'verified' && found.registration) {
      const previous=found.registration;
      if(!previous.checkout_expired||previous.status!=='pending'){paint(found);return;}
      if(previous.payment_method==='qris'&&found.qris?.status==='pending'){
        const checked=await request('/qris-check',{});
        if(checked.registration?.id!==previous.id)throw Error('Sesi berubah. Periksa pendaftaran kembali.');
        if(!checked.registration.checkout_expired||checked.qris?.status==='pending'){paint(checked);return;}
      }
      renewal={renew_id:previous.id,renew_until:previous.checkout_expires_at};
    } else if (!buyer && !['new','review'].includes(found.lookup))
      throw Error('Periksa data pendaftaran atau hubungi admin sebelum membayar.');
    const guestUpgrade = !buyer && found.lookup === 'review';
    if (staleGuestReferral && !guestUpgrade) throw Error('Link affiliate tidak aktif atau tidak valid. Gunakan link yang benar.');
    if (!method.value || !ticket.enabled)
      throw Error('Pendaftaran baru sedang ditutup.');
    // Re-resolve the code and price immediately before creating an order.
    if (!quote?.code) throw Error('Muat ulang kupon terlebih dahulu.');
    const before = checkoutSnapshot(ticket, quote, method.value);
    await settings();
    prepare();
    const after = checkoutSnapshot(ticket, quote, method.value);
    if (buyer !== contestBuyer || !ticket.enabled || !method.value || before !== after) {
      status.textContent = 'Pengaturan berubah. Periksa kembali kupon, total, dan rekening sebelum mendaftar.';
      status.scrollIntoView({block:'center'});
      return;
    }
    const qr = method.value === 'qris';
    const created = await request(buyer ? '/contest-checkout' : guestUpgrade ? '/contest-guest-checkout' : '', {
      ...(buyer ? {contest_id:buyer} : {}),
      ...(guestUpgrade && staleGuestReferral ? {recover_ref:staleGuestReferral} : {}),
      ...(buyer ? contestIdentity : identity),
      ...renewal,
      program: 'hajj',
      avatar: 'male', // Legacy registration API requires a starter avatar; members choose their character in-game.
      method: qr ? 'qris' : 'transfer',
      bank_id: qr ? undefined : method.value.slice(5),
      consent,
      coupon: quote.code,
      expected_amount: quote.amount,
    });
    if (created.guestInvoice) {
      guestInvoice = true;
      const locationUrl=new URL(location.href);
      locationUrl.searchParams.set('guest-invoice','1');
      history.replaceState(null,'',locationUrl.href);
    }
    paint(created);
    if (
      created.registration?.payment_method === 'qris' &&
      created.registration.status === 'pending'
    ) {
      status.textContent = 'Menyiapkan QRIS pembayaran…';
      paint(sameTicket(await request('/qris-create', {})));
    }
  });
};
// A resume link already established a session. Never create an order or
// substitute today's coupon for the amount saved on that invoice.
const entry = new URL(location.href);
let resuming = entry.searchParams.get('resume-payment') === '1';
guestInvoice = entry.searchParams.get('guest-invoice') === '1';
resuming ||= guestInvoice;
async function resumeInvoice() {
  const data = await request('');
  if (!data.registration || data.registration.access_suspended || !data.ticket)
    throw Error('Tagihan tidak tersedia. Hubungi admin.');
  paint(data);
  resuming = false;
  entry.searchParams.delete('resume-payment');
  history.replaceState(null, '', entry.href);
}
if (entry.searchParams.get('open-checkout') === '1') {
  // Keep the explicit checkout marker across reloads and app link capture.
  // Removing it turns the URL into a default PWA launch again. The LP has
  // smooth scrolling and lazy media above the form; align immediately, then
  // once after layout is ready unless the buyer has already interacted.
  history.scrollRestoration = 'manual';
  let interacted = false;
  for (const event of ['pointerdown','keydown','wheel','touchstart'])
    document.addEventListener(event, () => { interacted = true; }, {once:true,passive:true});
  const align = () => { if (!interacted) el('beli').scrollIntoView({block:'start',behavior:'instant'}); };
  align();
  requestAnimationFrame(() => requestAnimationFrame(align));
  if (document.readyState !== 'complete') window.addEventListener('load',align,{once:true});
  window.addEventListener('pageshow',align,{once:true});
}
if (resuming) {
  form.hidden = true;
  if (quoteBanner) quoteBanner.hidden = true;
  dialog.scrollIntoView({block:'start'});
  void run(resumeInvoice);
} else {
  void run(setup);
}
