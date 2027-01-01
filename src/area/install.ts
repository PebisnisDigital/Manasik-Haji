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
let banner: HTMLElement | null = null;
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
function update() {
  if (banner) banner.hidden = !shouldOfferInstall({ installed: installed() });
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
  displayMode.addEventListener?.('change', () => {
    if (runningInstalled()) rememberInstalled(true);
    update();
  });
}
function showInstructions() {
  if (help?.open) return;
  const ios = platform() === 'ios';
  const dialog = document.createElement('dialog');
  help = dialog;
  dialog.className = 'memberInstallHelp' + (banner?.classList.contains('ajPublicCard') ? ' ajPublicInstallHelp' : '');
  dialog.setAttribute('aria-label', 'Cara instal AUTOJUALAN');
  const title = document.createElement('h2');
  title.textContent = 'Pasang AUTOJUALAN';
  const instructions = document.createElement('ol');
  const steps = ios
    ? ['Buka halaman AUTOJUALAN ini di Safari.', 'Tekan Bagikan, lalu pilih Tambahkan ke Layar Utama.', 'Aktifkan Buka sebagai App Web jika tersedia, lalu tekan Tambah.']
    : platform() === 'android'
      ? ['Jika dari WhatsApp, buka halaman ini di Chrome atau browser utama.', 'Tekan menu titik tiga browser.', 'Pilih Instal aplikasi atau Tambahkan ke layar utama jika tersedia.']
      : ['Buka menu Chrome atau Edge.', 'Pilih Instal aplikasi atau opsi memasang halaman ini sebagai aplikasi jika tersedia.', 'Buka AUTOJUALAN melalui ikon aplikasi.'];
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
    await askNativeInstall(event);
  } catch { showInstructions(); }
  finally { busy = false; update(); }
}
export function mountMemberInstallNotice(host: HTMLElement, surface: 'member' | 'public' = 'member') {
  if (banner) banner.remove();
  const section = document.createElement('section');
  banner = section;
  section.className = 'memberInstallNotice' + (surface === 'public' ? ' ajPublicCard' : '');
  section.setAttribute('aria-label', 'Instal aplikasi AUTOJUALAN');
  section.hidden = true;
  section.innerHTML = `<div class="memberInstallIntro"><img src="/pwa-icon-192.png" alt="" width="44" height="44"><div><strong>Pasang aplikasi AUTOJUALAN</strong><p>Buka langsung dari ikon HP, tanpa harus buka Chrome lagi.</p><small class="memberInstallPrivacy">Saat aplikasi dibuka, perangkat tercatat. Notifikasi hanya aktif dengan izin Anda.</small></div></div><div class="memberInstallActions"><button type="button" class="memberInstallGo">Instal aplikasi</button></div>`;
  section.querySelector<HTMLButtonElement>('.memberInstallGo')!.onclick = () => void openMemberInstall();
  host.before(section);
  update();
  return section;
}
