import { initMemberInstall, memberInstallAvailable, runningInstalled } from './area/install.ts';
import { checkCityAccess } from './cityMemberAccess.ts';
import { decodeKey, equalKeys, pushSupported, requestPush, worker } from './memberPush.ts';
import { chooseLaunchTarget, hasMemberHint, hasStandaloneLaunch, isDefaultLaunch, publicEntry, pushReferralTarget, readPublicEntry, rememberPublicEntry, rememberStandaloneLaunch, rememberVerifiedMember, type PublicStage } from './appLaunch.ts';

const site = () => location.protocol === 'https:' && location.hostname === 'autojualan.biz.id';
const validVisitorStage = (value: unknown): value is PublicStage => value === 'lp' || value === 'contest';
type DeviceRegistration = { ok?: boolean; stage?: 'lp' | 'contest' | 'free' | 'paid'; active?: boolean; retired?: boolean; visitorEligible?: boolean };
const publicNotice = 'Perangkat yang membuka aplikasi tercatat tanpa nama atau nomor WA sampai Anda masuk akun. Notifikasi promosi hanya dikirim jika Anda mengaktifkannya.';
const memberNotice = 'Perangkat yang membuka aplikasi tercatat untuk akun Anda; notifikasi hanya aktif dengan izin Anda.';
const mayRemember = (url: URL) => !['access','resume-payment','guest-invoice','open-checkout','mitra','member','token','aktivasi','verify','transfer'].some(k => url.searchParams.has(k)) && !url.hash;

async function registerVisitorDevice(stage: PublicStage): Promise<DeviceRegistration> {
  // Device cookies are issued by the server. No client-generated member IDs, contact details or fingerprint.
  if (!site()) throw Error('Notifikasi tersedia di situs resmi AUTOJUALAN.');
  const result = await requestPush('visitor-register', {stage, installed:true, notice:true});
  if (result.ok !== true || (!validVisitorStage(result.stage) && !['free','paid'].includes(result.stage))) throw Error('Perangkat belum bisa dikenali. Coba lagi.');
  return result;
}

// Account association retires anonymous delivery on the server. The browser may retain an endpoint,
// but only the separate, explicit member opt-in may register it for member delivery.
async function enableVisitorPush() {
  if (!pushSupported()) throw Error('Browser ini belum mendukung notifikasi aplikasi.');
  // This function is entered directly from the opt-in button, before asynchronous network operations.
  const permission = Notification.permission === 'granted' ? 'granted' : await Notification.requestPermission();
  if (permission !== 'granted') throw Error('Izin notifikasi belum diberikan. Anda dapat mengubahnya di pengaturan perangkat.');
  const config = await requestPush('visitor-config');
  if (typeof config.publicKey !== 'string' || !/^[A-Za-z0-9_-]{87}$/.test(config.publicKey)) throw Error('Notifikasi belum tersedia.');
  const key = decodeKey(config.publicKey);
  const reg = await worker();
  let sub = await reg.pushManager.getSubscription();
  if (sub && !equalKeys(sub.options.applicationServerKey, key)) { await sub.unsubscribe(); sub = null; }
  let created = false;
  if (!sub) {
    sub = await reg.pushManager.subscribe({userVisibleOnly:true, applicationServerKey:key});
    created = true;
  }
  const json = sub.toJSON();
  try {
    const result = await requestPush('visitor-enable',{endpoint:sub.endpoint,p256dh:json.keys?.p256dh,auth:json.keys?.auth,consent:true});
    if (result.active !== true) throw Error('Notifikasi belum aktif.');
  } catch (e) {
    if (created) await sub.unsubscribe().catch(()=>false);
    throw e;
  }
}
async function disableVisitorPush(): Promise<{eligible:boolean;browserCleared:boolean}> {
  // A stale public tab may share a PushSubscription with a newly signed-in member.
  let sub: PushSubscription | null = null, browserRead = true;
  if (pushSupported()) {
    try { sub = await (await navigator.serviceWorker.getRegistration('/'))?.pushManager.getSubscription() ?? null; }
    catch { browserRead=false; }
  }
  // The server must confirm this is still a guest device and that the captured endpoint matches.
  const result = await requestPush('visitor-disable',sub?{endpoint:sub.endpoint}:{});
  if (result.visitorEligible===false) return {eligible:false,browserCleared:false};
  if (result.active!==false) throw Error('Notifikasi belum bisa dinonaktifkan. Coba lagi.');
  // Unknown/legacy eligibility or a failed browser read can never authorize OS unsubscribe.
  if (result.visitorEligible!==true || !browserRead) return {eligible:true,browserCleared:false};
  if (!sub) return {eligible:true,browserCleared:true};
  try {
    const current=await (await navigator.serviceWorker.getRegistration('/'))?.pushManager.getSubscription() ?? null;
    if (!current) return {eligible:true,browserCleared:true};
    if (current.endpoint!==sub.endpoint) return {eligible:true,browserCleared:false};
    // Recheck after reading the endpoint again: another tab could have converted to a member.
    const verified=await requestPush('visitor-status',{endpoint:sub.endpoint});
    if (verified.visitorEligible===false) return {eligible:false,browserCleared:false};
    if (verified.visitorEligible!==true || verified.active!==false) return {eligible:true,browserCleared:false};
    return {eligible:true,browserCleared:await current.unsubscribe()};
  } catch { return {eligible:true,browserCleared:false}; }
}

function mountVisitorNotice(host: HTMLElement, stage: PublicStage) {
  const card = document.createElement('section');
  card.className = 'ajPublicCard ajVisitorPush';
  card.setAttribute('aria-label','Notifikasi aplikasi AUTOJUALAN');
  card.innerHTML = '<strong>Notifikasi AUTOJUALAN</strong><p class="ajDeviceNotice"></p><button type="button" disabled>Memeriksa…</button><small role="status"></small>';
  card.querySelector('.ajDeviceNotice')!.textContent = publicNotice;
  if (stage === 'lp') {
    const nav = document.createElement('nav');
    nav.setAttribute('aria-label','Akses aplikasi');
    nav.innerHTML = '<a href="/50juta">Daftar Kontes 50 Juta</a><a href="/member-area?access=1">Masuk Member Area</a>';
    card.append(nav);
  }
  host.before(card);
  const button = card.querySelector<HTMLButtonElement>('button')!;
  const status = card.querySelector<HTMLElement>('small')!;
  let known = false, active = false, busy = false, member = false, needsLogin = false, serverFailed = false;
  function paint() {
    button.hidden = member || (known && !active && !pushSupported());
    button.disabled = busy || (!known && !serverFailed);
    button.textContent = !known ? (serverFailed?'Coba lagi':'Memeriksa…') : active?'Nonaktifkan notifikasi promosi':'Aktifkan notifikasi promosi';
    button.classList.toggle('ajVisitorOff',active);
    if (member) status.textContent = needsLogin ? 'Perangkat ini pernah terhubung ke akun. Masuk kembali untuk mengelola notifikasi.' : 'Perangkat sudah terhubung ke akun. Kelola notifikasi di Member Area.';
    else if (known && !pushSupported()) status.textContent = active ? 'Kelola izin notifikasi perangkat ini.' : 'Browser ini belum mendukung notifikasi. Aplikasi tetap dapat digunakan.';
    else if (known && !active && Notification.permission === 'denied') status.textContent = 'Izin notifikasi diblokir. Ubah melalui pengaturan perangkat jika ingin mengaktifkannya.';
  }
  let loginLink: HTMLAnchorElement | null = null;
  function markMember(recover:boolean) {
    member=true; known=true; active=false; needsLogin=recover;
    card.querySelector('.ajDeviceNotice')!.textContent = recover ? 'Masuk kembali agar perangkat dapat dikelola melalui akun Anda.' : memberNotice;
    // Keep the explicit deep-link content, not a forced redirect.
    if (stage!=='lp') {
      if (!loginLink) { loginLink=document.createElement('a'); card.append(loginLink); }
      loginLink.href=recover?'/member-area?access=1':'/member-area';
      loginLink.textContent=recover?'Masuk kembali':'Buka Member Area';
    }
  }
  async function load() {
    busy = true; serverFailed = false; known = false; status.textContent = '';
    paint();
    try {
      const result = await registerVisitorDevice(stage);
      if (!validVisitorStage(result.stage) || result.visitorEligible===false) {
        markMember(validVisitorStage(result.stage));
      } else {
        const server = await requestPush('visitor-status',{});
        if (server.visitorEligible===false) { markMember(true); return; }
        active = server.active === true; known = true;
        if (active && pushSupported()) {
          // Respect a device-side revoke; no background re-subscription.
          const reg = await worker();
          const sub = await reg.pushManager.getSubscription();
          if (Notification.permission !== 'granted' || !sub) {
            const disabled = await disableVisitorPush();
            if (!disabled.eligible) markMember(true);
            else active = false;
          }
        }
      }
    } catch (e) {
      known = false; serverFailed = true; status.textContent = e instanceof Error ? e.message : 'Perangkat belum bisa dikenali.';
    } finally { busy = false; paint(); }
  }
  button.onclick = async () => {
    if (busy) return;
    if (!known) { void load(); return; }
    if (!active && !pushSupported()) return;
    busy = true; paint(); status.textContent = 'Memproses…';
    try {
      if (active) {
        const disabled = await disableVisitorPush();
        if (!disabled.eligible) markMember(true);
        else { active=false; status.textContent=disabled.browserCleared?'Notifikasi promosi dinonaktifkan.':'Pengiriman dihentikan. Izin browser dapat dihapus melalui pengaturan perangkat.'; }
      }
      else { await enableVisitorPush(); active = true; status.textContent = 'Notifikasi promosi aktif. Nonaktifkan kapan saja di sini.'; }
    } catch (e) { status.textContent = e instanceof Error ? e.message : 'Belum berhasil. Coba lagi.'; }
    finally { busy = false; paint(); }
  };
  // The disclosure is rendered before requesting a server-side installed-device record.
  requestAnimationFrame(() => requestAnimationFrame(() => { if (card.isConnected) void load(); }));
  return card;
}

export function mountPublicApplication(host: HTMLElement, stage: PublicStage) {
  if (!site() || window.top !== window.self) return;
  initMemberInstall();
  if ('serviceWorker' in navigator) void navigator.serviceWorker.register('/sw.js',{scope:'/',updateViaCache:'none'}).catch(()=>{});
  const first = new URL(location.href);
  const iconEntry = isDefaultLaunch(first,stage);
  let userInteracting = false;
  // Do not redirect an already-started registration or checkout after a slow API response.
  if (runningInstalled()) {
    document.addEventListener('input',()=>{userInteracting=true;},{once:true});
    document.addEventListener('pointerdown',()=>{userInteracting=true;},{once:true});
    document.addEventListener('keydown',()=>{userInteracting=true;},{once:true});
  }
  let visitorCard: HTMLElement | null = null;
  let checking = false;
  // Browser visits only retain a minimal local routing hint; they never create a server device record.
  if (!runningInstalled() && mayRemember(first)) {
    if (stage === 'contest' || memberInstallAvailable() || publicEntry(stage,first).ref) rememberPublicEntry(publicEntry(stage,first));
  }
  window.addEventListener('appinstalled', () => {
    const url = new URL(location.href);
    if (mayRemember(url)) rememberPublicEntry(publicEntry(stage,url));
  });
  // Installation invitations are exclusive to the verified Member Area.
  // Keep the worker, suppressed native prompt, and routing for existing installations.
  async function route() {
    if (checking || !runningInstalled()) return;
    checking = true;
    rememberStandaloneLaunch();
    const url = new URL(location.href);
    try {
      const saved = readPublicEntry();
      const referredPush = pushReferralTarget(url,stage,readPublicEntry(stage));
      if (referredPush && !userInteracting && !document.querySelector('dialog[open]')) { location.replace(referredPush); return; }
      const activeDialog = document.querySelector('dialog[open]');
      if (activeDialog) { activeDialog.addEventListener('close',()=>void route(),{once:true}); return; }
      const access = await checkCityAccess();
      if (access.status==='admin' || location.href !== url.href) return;
      // Don't interrupt checkout or modal interaction that started while checking.
      const opened = document.querySelector('dialog[open]');
      if (opened) { opened.addEventListener('close',()=>void route(),{once:true}); return; }
      if (iconEntry && !userInteracting && isDefaultLaunch(url,stage)) {
        const target = chooseLaunchTarget({standalone:true,stage,url,saved,memberHint:hasMemberHint(),access:access.status});
        if (target) { location.replace(target); return; }
      }
      if (mayRemember(url) && !(stage==='lp' && url.searchParams.get('aj-push')==='1')) rememberPublicEntry(publicEntry(stage,url));
      if (!visitorCard) visitorCard = mountVisitorNotice(host,stage);
    } finally { checking = false; }
  }
  void route();
  window.addEventListener('pageshow', e => { if (e.persisted) void route(); });
  document.addEventListener('visibilitychange', () => { if (!document.hidden) void route(); });
}

/** Call only after the existing member shell has verified account access. */
export async function registerInstalledMember(host: HTMLElement): Promise<void> {
  rememberVerifiedMember();
  if (!site() || (!runningInstalled() && !hasStandaloneLaunch())) return;
  if (runningInstalled()) rememberStandaloneLaunch();
  const note = document.createElement('p');
  note.className = 'memberDevicePrivacy';
  note.textContent = memberNotice;
  host.before(note);
  try {
    await new Promise<void>(resolve => requestAnimationFrame(()=>requestAnimationFrame(()=>resolve())));
    if (!note.isConnected) return;
    await registerVisitorDevice(readPublicEntry()?.stage ?? 'lp');
  } catch { /* Member features are independent of optional device registration. */ }
}

