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
export function shouldShowInstallPopup(args: { installed: boolean; dismissed: boolean; anotherDialogOpen: boolean }) {
  return shouldOfferInstall(args) && !args.dismissed && !args.anotherDialogOpen;
}
export function shouldOfferInstall(args: { installed: boolean }) {
  return !args.installed;
}
export async function askNativeInstall(event: InstallPromptEvent) {
  // Called directly from the member's click handler, never on load.
  await event.prompt();
  return (await event.userChoice).outcome;
}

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
function update() {
  if (banner) {
    if (installed() || dismissedThisPage || !noticeHost?.isConnected) closeInstallPopup();
    else if (!banner.open && document.visibilityState !== 'hidden') {
      const other = Array.from(document.querySelectorAll<HTMLDialogElement>('dialog[open]')).find(d => d !== banner);
      if (other) {
        if (waitingFor !== other) {
          waitingFor = other;
          other.addEventListener('close', () => { waitingFor = null; queueMicrotask(update); }, { once: true });
        }
      } else if (shouldShowInstallPopup({ installed: installed(), dismissed: dismissedThisPage, anotherDialogOpen: false })) {
        banner.hidden = false;
        try { banner.showModal(); } catch { banner.setAttribute('open', ''); }
      }
    }
  }
  for (const b of document.querySelectorAll<HTMLElement>('[data-member-install]')) b.hidden = installed();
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
  return platform() === 'ios'
    ? ['Buka halaman ini di Safari.', 'Tekan Bagikan, lalu pilih Tambahkan ke Layar Utama.', 'Aktifkan Buka sebagai App Web jika tersedia, lalu tekan Tambah.']
    : platform() === 'android'
      ? ['Jika dari WhatsApp, buka halaman ini di Chrome atau browser utama.', 'Tekan menu titik tiga browser.', 'Pilih Instal aplikasi atau Tambahkan ke layar utama jika tersedia.']
      : ['Buka menu Chrome atau Edge.', 'Pilih Instal aplikasi atau opsi memasang halaman ini sebagai aplikasi jika tersedia.', 'Buka AUTOJUALAN melalui ikon aplikasi.'];
}
function showInstructions() {
  if (banner?.open) {
    const details = banner.querySelector<HTMLElement>('.memberInstallManual')!;
    details.hidden = false;
    details.querySelector('ol')!.replaceChildren(...installSteps().map(step => {
      const li = document.createElement('li'); li.textContent = step; return li;
    }));
    details.focus({preventScroll:true});
    return;
  }
  if (help?.open) return;
  const dialog = document.createElement('dialog');
  help = dialog;
  dialog.className = 'memberInstallHelp' + (banner?.dataset.surface === 'public' ? ' ajPublicInstallHelp' : '');
  dialog.setAttribute('aria-label', 'Cara instal AUTOJUALAN');
  const title = document.createElement('h2');
  title.textContent = 'Pasang AUTOJUALAN';
  const instructions = document.createElement('ol');
  const steps = installSteps();
  for (const step of steps) {
    const li = document.createElement('li');
    li.textContent = step;
    instructions.append(li);
  }
  const note = document.createElement('p');
  note.textContent = 'Setelah terpasang, buka lewat ikon AUTOJUALAN. Koneksi internet tetap diperlukan.';
  const done = document.createElement('button');
  done.type = 'button'; done.textContent = 'Mengerti';
  done.onclick = () => dialog.close();
  dialog.onclose = () => { dialog.remove(); if (help === dialog) help = null; };
  dialog.append(title, instructions, note, done);
  document.body.append(dialog);
  try { dialog.showModal(); } catch { dialog.setAttribute('open', ''); }
}
export async function openMemberInstall() {
  if (installed() || busy) return;
  if (!pending) { showInstructions(); return; }
  busy = true;
  const event = pending;
  pending = null;
  try {
    // Accepting the prompt is not proof the installation finished.
    // Wait for appinstalled or an actual standalone launch.
    const outcome = await askNativeInstall(event);
    if (outcome === 'dismissed' && banner?.open) {
      const status = banner.querySelector<HTMLElement>('.memberInstallStatus')!;
      status.textContent = 'Instalasi belum selesai. Tekan tombol lagi untuk melihat panduan.';
    }
  } catch { showInstructions(); }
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
  dialog.innerHTML = `<div class="memberInstallHero"><img src="/pwa-icon-192.png" alt="" width="88" height="88"><h2 id="memberInstallTitle">Instal Aplikasi<br>AUTOJUALAN</h2><p id="memberInstallDescription">Buka langsung dari ikon di layar HP atau komputer. Nggak perlu buka browser setiap kali.</p></div><div class="memberInstallActions"><button type="button" class="memberInstallGo" autofocus>INSTAL SEKARANG</button><p class="memberInstallStatus" role="status"></p><div class="memberInstallManual" tabindex="-1" hidden><strong>Cara instal di perangkat Anda</strong><ol></ol><p>Setelah terpasang, buka lewat ikon AUTOJUALAN.</p></div><button type="button" class="memberInstallLater">Lanjut lewat browser</button></div><small class="memberInstallPrivacy">Saat aplikasi dibuka, perangkat tercatat. Notifikasi hanya aktif dengan izin Anda.</small>`;
  const later = () => { dismissedThisPage = true; closeInstallPopup(); };
  dialog.querySelector<HTMLButtonElement>('.memberInstallGo')!.onclick = () => void openMemberInstall();
  dialog.querySelector<HTMLButtonElement>('.memberInstallLater')!.onclick = later;
  dialog.addEventListener('cancel', event => { event.preventDefault(); later(); });
  document.body.append(dialog);
  // Allow existing login, registration, and purchase flows to finish before showing.
  requestAnimationFrame(() => { if (banner === dialog && host.isConnected) update(); });
  return dialog;
}
