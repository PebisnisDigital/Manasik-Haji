import './install.css';
import { clearStandaloneLaunch } from '../appLaunch.ts';

type InstallPromptEvent = Event & {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
};
const installedKey = 'autojualan-member-installed-v1';
export const installPlatform = (ua: string, platform: string, touch: number) =>
  /iPad|iPhone|iPod/i.test(ua) || (platform === 'MacIntel' && touch > 1)
    ? 'ios'
    : /Android/i.test(ua) ? 'android' : 'desktop';
// Firefox desktop web-app installation is Windows-only starting in v143.
// Do not treat an absent beforeinstallprompt alone as unsupported (e.g. iOS/manual install).
export function installInvitationSupported(ua: string, devicePlatform: string, touch: number, hasNativePrompt = false) {
  if (hasNativePrompt || installPlatform(ua, devicePlatform, touch) !== 'desktop') return true;
  const ff = ua.match(/Firefox\/(\d+)/i);
  if (!ff) return true;
  return /Windows/i.test(ua+' '+devicePlatform) && Number(ff[1]) >= 143;
}
export function shouldShowInstallPopup(args: { installed: boolean; dismissed: boolean; anotherDialogOpen: boolean; browserSupported?: boolean }) {
  return shouldOfferInstall(args) && !args.dismissed && !args.anotherDialogOpen;
}
export function shouldOfferInstall(args: { installed: boolean; browserSupported?: boolean }) {
  return !args.installed && args.browserSupported !== false;
}
export async function askNativeInstall(event: InstallPromptEvent, timeoutMs = 12000): Promise<'accepted' | 'dismissed' | 'timeout'> {
  // A browser may consume the offer without delivering a choice (old WebViews, interrupted prompts).
  // This does not cancel an OS dialog: it just restores our in-page guidance.
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    const native = (async () => { await event.prompt(); return (await event.userChoice).outcome; })();
    return await Promise.race([native, new Promise<'timeout'>(resolve => { timer = setTimeout(() => resolve('timeout'), timeoutMs); })]);
  } finally { if (timer !== undefined) clearTimeout(timer); }
}
export function installButtonLabel(ready: boolean, device: ReturnType<typeof installPlatform>) {
  return ready ? 'INSTAL SEKARANG' : device === 'desktop' ? 'CARA INSTAL' : 'CARA INSTAL DI HP';
}
export const inAppBrowser = (ua: string) => /WhatsApp|FBAN|FBAV|FB_IAB|Instagram|Line\/|Telegram|;\s*wv\)|WebView|GSA\//i.test(ua);

let pending: InstallPromptEvent | null = null;
let installedThisPage = false, knownInstalled = false, setup = false, busy = false;
let banner: HTMLDialogElement | null = null;
let dismissedThisPage = false;
let waitingFor: HTMLDialogElement | null = null;
let noticeHost: HTMLElement | null = null;
let help: HTMLDialogElement | null = null;
let displayMode: MediaQueryList;
function platform() {
  return installPlatform(navigator.userAgent, navigator.platform, navigator.maxTouchPoints);
}
function supportsInvitation() {
  return installInvitationSupported(navigator.userAgent, navigator.platform, navigator.maxTouchPoints, !!pending);
}
export function runningInstalled() {
  return matchMedia('(display-mode: standalone)').matches ||
    matchMedia('(display-mode: window-controls-overlay)').matches ||
    (navigator as Navigator & { standalone?: boolean }).standalone === true;
}
function installed() {
  return installedThisPage || knownInstalled || runningInstalled();
}
function rememberInstalled(value: boolean) {
  knownInstalled = value;
  try {
    if (value) localStorage.setItem(installedKey, '1');
    else localStorage.removeItem(installedKey);
  } catch {}
}
export function memberInstallAvailable() { return !installed(); }
function closeInstallPopup() {
  if (!banner) return;
  if (banner.open && typeof banner.close === 'function') banner.close();
  else banner.removeAttribute('open');
  banner.hidden = true;
}
function paintInstallAction() {
  if (!banner) return;
  const go = banner.querySelector<HTMLButtonElement>('.memberInstallGo')!;
  const hint = banner.querySelector<HTMLElement>('.memberInstallHint')!;
  go.textContent = installButtonLabel(!!pending && !busy, platform());
  hint.textContent = pending && !busy ? 'Tekan tombol untuk membuka konfirmasi instalasi.' : busy ? 'Belum muncul konfirmasi? Tekan tombol untuk panduan manual.' : platform() === 'ios' ? 'iPhone/iPad: instal melalui menu Bagikan di Safari.' : inAppBrowser(navigator.userAgent) ? 'Buka website di browser utama dahulu, bukan di aplikasi chat.' : 'Jika instal otomatis belum tersedia, ikuti panduan dari tombol ini.';
}
function update() {
  const browserSupported=supportsInvitation();
  if (banner) {
    paintInstallAction();
    if (installed() || !browserSupported || dismissedThisPage || !noticeHost?.isConnected) closeInstallPopup();
    else if (!banner.open && document.visibilityState !== 'hidden') {
      const other = Array.from(document.querySelectorAll<HTMLDialogElement>('dialog[open]')).find(d => d !== banner);
      if (other) {
        if (waitingFor !== other) {
          waitingFor = other;
          other.addEventListener('close', () => { waitingFor = null; queueMicrotask(update); }, { once: true });
        }
      } else if (shouldShowInstallPopup({ installed: installed(), dismissed: dismissedThisPage, anotherDialogOpen: false, browserSupported })) {
        banner.hidden = false;
        try { banner.showModal(); } catch { banner.setAttribute('open', ''); }
      }
    }
  }
  for (const b of document.querySelectorAll<HTMLElement>('[data-member-install]')) b.hidden = installed() || !browserSupported;
}
export function initMemberInstall() {
  if (setup) return;
  setup = true;
  try { knownInstalled = localStorage.getItem(installedKey) === '1'; } catch {}
  if (runningInstalled()) rememberInstalled(true);
  // Retain the native installation event even if it arrives before session validation.
  window.addEventListener('beforeinstallprompt', (event) => {
    const candidate = event as InstallPromptEvent;
    if (typeof candidate.prompt !== 'function' || !candidate.userChoice) return;
    event.preventDefault();
    // A fresh native offer means the browser can install again (e.g. after uninstall).
    if (!runningInstalled()) {
      installedThisPage = false;
      rememberInstalled(false);
      clearStandaloneLaunch();
      pending = candidate;
    }
    update();
  });
  window.addEventListener('appinstalled', () => {
    installedThisPage = true;
    pending = null;
    rememberInstalled(true);
    update();
    if (help?.open) help.close();
  });
  window.addEventListener('storage', (event) => {
    if (event.key === installedKey || event.key === null) {
      knownInstalled = event.newValue === '1';
      update();
    }
  });
  displayMode = matchMedia('(display-mode: standalone)');
  const refreshInstalled = () => {
    if (runningInstalled()) rememberInstalled(true);
    update();
  };
  displayMode.addEventListener?.('change', refreshInstalled);
  matchMedia('(display-mode: window-controls-overlay)').addEventListener?.('change', refreshInstalled);
  window.addEventListener('pageshow', refreshInstalled);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) refreshInstalled(); });
}
function installSteps() {
  if (!supportsInvitation()) return ['Firefox pada perangkat ini belum mendukung pemasangan web app secara langsung. Anda tetap dapat menggunakan seluruh fitur AUTOJUALAN melalui browser.', 'Simpan halaman Member Area sebagai bookmark agar mudah dibuka lagi.', 'Jika ingin ikon aplikasi, gunakan Chrome atau Chromium, kemudian masuk dengan akses member Anda.'];
  return platform() === 'ios'
    ? ['Buka Safari langsung, lalu buka autojualan.biz.id (jika dari chat, pilih Buka di Safari).', 'Tekan Bagikan, lalu Tambahkan ke Layar Utama.', 'Aktifkan Buka sebagai App Web jika tersedia, lalu tekan Tambah.']
    : platform() === 'android'
      ? ['Buka Chrome langsung. Jika dari WhatsApp, pilih menu titik tiga lalu Buka di Chrome atau Buka di browser.', 'Di Chrome, tekan menu titik tiga di kanan atas.', 'Pilih Instal aplikasi atau Tambahkan ke layar utama, lalu konfirmasi jika tersedia.']
      : ['Buka website ini di Chrome atau Edge.', 'Buka menu titik tiga, lalu pilih Instal aplikasi atau opsi memasang situs sebagai aplikasi jika tersedia.', 'Buka AUTOJUALAN melalui ikon aplikasi.'];
}
function showInstructions(message?: string) {
  if (banner?.open) {
    const details = banner.querySelector<HTMLElement>('.memberInstallManual')!;
    details.hidden = false;
    const list = details.querySelector('ol')!;
    list.textContent = '';
    for (const step of installSteps()) { const li = document.createElement('li'); li.textContent = step; list.append(li); }
    banner.querySelector<HTMLElement>('.memberInstallStatus')!.textContent = message ?? 'Ikuti langkah berikut. Jika pilihan instal tidak tersedia, Anda tetap bisa memakai website.';
    // The dialog can be taller than a small phone screen; don't leave the instructions out of sight.
    try { details.focus({preventScroll:true}); } catch { details.focus(); }
    requestAnimationFrame(() => {
      if (!details.isConnected || details.hidden || !banner?.open) return;
      try { details.scrollIntoView({block:'nearest',inline:'nearest'}); } catch { try { details.scrollIntoView(); } catch {} }
    });
    return;
  }
  if (help?.open) return;
  const dialog = document.createElement('dialog');
  help = dialog;
  dialog.className = 'memberInstallHelp' + (banner?.dataset.surface === 'public' ? ' ajPublicInstallHelp' : '');
  dialog.setAttribute('aria-label', 'Cara instal AUTOJUALAN');
  const title = document.createElement('h2');
  title.textContent = supportsInvitation() ? 'Pasang AUTOJUALAN' : 'Tetap gunakan browser';
  const instructions = document.createElement('ol');
  const steps = installSteps();
  for (const step of steps) {
    const li = document.createElement('li');
    li.textContent = step;
    instructions.append(li);
  }
  const note = document.createElement('p');
  note.textContent = supportsInvitation() ? 'Setelah terpasang, buka lewat ikon AUTOJUALAN. Koneksi internet tetap diperlukan.' : 'Instalasi tidak wajib untuk menggunakan Member Area.';
  const done = document.createElement('button');
  done.type = 'button'; done.textContent = 'Mengerti';
  done.onclick = () => dialog.close();
  dialog.onclose = () => { dialog.remove(); if (help === dialog) help = null; };
  dialog.append(title, instructions, note, done);
  document.body.append(dialog);
  try { dialog.showModal(); } catch { dialog.setAttribute('open', ''); }
}
export async function openMemberInstall() {
  if (installed()) { update(); return; }
  if (busy) { showInstructions('Jika konfirmasi belum muncul, gunakan langkah instal manual di bawah.'); return; }
  if (!pending) { showInstructions(); return; }
  busy = true;
  const event = pending;
  pending = null;
  if (banner?.open) banner.querySelector<HTMLElement>('.memberInstallStatus')!.textContent = 'Membuka konfirmasi instalasi…';
  paintInstallAction();
  try {
    // Accepting the prompt is not proof the installation finished.
    // Wait for appinstalled or an actual standalone launch.
    const outcome = await askNativeInstall(event);
    if (!installed()) {
      if (outcome === 'dismissed') showInstructions('Instalasi belum selesai. Bila ingin, coba cara manual.');
      else if (outcome === 'timeout') showInstructions('Konfirmasi instalasi belum muncul. Gunakan cara manual di bawah.');
      else if (banner?.open) banner.querySelector<HTMLElement>('.memberInstallStatus')!.textContent = 'Selesaikan konfirmasi dari browser. Jika sudah terpasang, buka ikon AUTOJUALAN.';
    }
  } catch { if (!installed()) showInstructions('Browser tidak dapat membuka instalasi otomatis. Gunakan cara manual.'); }
  finally { busy = false; update(); }
}
export function mountMemberInstallNotice(host: HTMLElement, surface: 'member' | 'public' = 'member') {
  if (banner) { closeInstallPopup(); banner.remove(); }
  noticeHost = host;
  const dialog = document.createElement('dialog');
  banner = dialog;
  dialog.className = 'memberInstallNotice memberInstallModal';
  dialog.dataset.surface = surface;
  dialog.setAttribute('aria-labelledby', 'memberInstallTitle');
  dialog.setAttribute('aria-describedby', 'memberInstallDescription');
  dialog.hidden = true;
  dialog.innerHTML = `<div class="memberInstallHero"><img src="/pwa-icon-192.png" alt="" width="88" height="88"><h2 id="memberInstallTitle">Instal Aplikasi<br>AUTOJUALAN</h2><p id="memberInstallDescription">Buka langsung dari ikon di layar HP atau komputer. Nggak perlu buka browser setiap kali.</p></div><div class="memberInstallActions"><button type="button" class="memberInstallGo" autofocus>INSTAL SEKARANG</button><p class="memberInstallHint"></p><p class="memberInstallStatus" role="status"></p><div class="memberInstallManual" tabindex="-1" hidden><strong>Cara instal di perangkat Anda</strong><ol></ol><p>Setelah terpasang, buka lewat ikon AUTOJUALAN. Jika pindah browser, Anda mungkin perlu masuk kembali.</p></div><button type="button" class="memberInstallLater">Lanjut lewat browser</button></div><small class="memberInstallPrivacy">Saat aplikasi dibuka, perangkat tercatat. Notifikasi hanya aktif dengan izin Anda.</small>`;
  const later = () => { dismissedThisPage = true; closeInstallPopup(); };
  dialog.querySelector<HTMLButtonElement>('.memberInstallGo')!.onclick = () => void openMemberInstall();
  dialog.querySelector<HTMLButtonElement>('.memberInstallLater')!.onclick = later;
  dialog.addEventListener('cancel', event => { event.preventDefault(); later(); });
  document.body.append(dialog);
  paintInstallAction();
  // Allow existing login, registration, and purchase flows to finish before showing.
  requestAnimationFrame(() => { if (banner === dialog && host.isConnected) update(); });
  return dialog;
}
