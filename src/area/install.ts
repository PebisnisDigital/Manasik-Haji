import './install.css';

type InstallPromptEvent = Event & {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
};
const snoozeKey = 'autojualan-member-install-snooze-v1';
const day = 86400000;
export const installPlatform = (ua: string, platform: string, touch: number) =>
  /iPad|iPhone|iPod/i.test(ua) || (platform === 'MacIntel' && touch > 1)
    ? 'ios'
    : /Android/i.test(ua) ? 'android' : 'desktop';
export function shouldOfferInstall(args: { installed: boolean; snoozedUntil: number; now: number; nativeReady: boolean; mobile: boolean; fallbackReady: boolean }) {
  return !args.installed && args.now >= args.snoozedUntil &&
    (args.nativeReady || (args.mobile && args.fallbackReady));
}
export async function askNativeInstall(event: InstallPromptEvent) {
  // Called directly from the member's click handler, never on load.
  await event.prompt();
  return (await event.userChoice).outcome;
}

let pending: InstallPromptEvent | null = null;
let installedThisPage = false, setup = false, busy = false, fallbackReady = false;
let snoozedUntil = 0;
let banner: HTMLElement | null = null;
let help: HTMLDialogElement | null = null;
let displayMode: MediaQueryList;
function platform() {
  return installPlatform(navigator.userAgent, navigator.platform, navigator.maxTouchPoints);
}
function installed() {
  return installedThisPage || matchMedia('(display-mode: standalone)').matches ||
    matchMedia('(display-mode: fullscreen)').matches ||
    matchMedia('(display-mode: window-controls-overlay)').matches ||
    (navigator as Navigator & { standalone?: boolean }).standalone === true;
}
export function memberInstallAvailable() { return !installed(); }
function postpone(days: number) {
  snoozedUntil = Date.now() + days * day;
  try { localStorage.setItem(snoozeKey, String(snoozedUntil)); } catch {}
  update();
}
function update() {
  if (banner) banner.hidden = !shouldOfferInstall({
    installed: installed(), snoozedUntil, now: Date.now(), nativeReady: pending !== null,
    mobile: platform() !== 'desktop', fallbackReady,
  });
  for (const b of document.querySelectorAll<HTMLElement>('[data-member-install]')) b.hidden = installed();
}
export function initMemberInstall() {
  if (setup) return;
  setup = true;
  try {
    const value = Number(localStorage.getItem(snoozeKey) || 0);
    if (Number.isFinite(value) && value > Date.now()) snoozedUntil = value;
  } catch {}
  // Retain the native installation event even if it arrives before session validation.
  window.addEventListener('beforeinstallprompt', (event) => {
    const candidate = event as InstallPromptEvent;
    if (typeof candidate.prompt !== 'function' || !candidate.userChoice) return;
    event.preventDefault();
    if (!installed()) pending = candidate;
    update();
  });
  window.addEventListener('appinstalled', () => {
    installedThisPage = true;
    pending = null;
    postpone(30);
    if (help?.open) help.close();
  });
  displayMode = matchMedia('(display-mode: standalone)');
  displayMode.addEventListener?.('change', update);
}
function showInstructions() {
  if (help?.open) return;
  const ios = platform() === 'ios';
  const dialog = document.createElement('dialog');
  help = dialog;
  dialog.className = 'memberInstallHelp';
  dialog.setAttribute('aria-label', 'Cara instal AUTOJUALAN');
  const title = document.createElement('h2');
  title.textContent = 'Pasang AUTOJUALAN';
  const instructions = document.createElement('ol');
  const steps = ios
    ? ['Buka halaman Member Area ini di Safari.', 'Tekan Bagikan, lalu pilih Tambahkan ke Layar Utama.', 'Aktifkan Buka sebagai App Web jika tersedia, lalu tekan Tambah.']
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
    const outcome = await askNativeInstall(event);
    if (outcome === 'accepted') {
      installedThisPage = true;
      postpone(30);
    } else postpone(7);
  } catch { showInstructions(); }
  finally { busy = false; update(); }
}
export function mountMemberInstallNotice(host: HTMLElement) {
  if (banner) banner.remove();
  const section = document.createElement('section');
  banner = section;
  section.className = 'memberInstallNotice';
  section.setAttribute('aria-label', 'Instal aplikasi AUTOJUALAN');
  section.hidden = true;
  section.innerHTML = `<div class="memberInstallIntro"><img src="/pwa-icon-192.png" alt="" width="44" height="44"><div><strong>Pasang aplikasi AUTOJUALAN</strong><p>Buka langsung dari ikon HP, tanpa harus buka Chrome lagi.</p></div></div><div class="memberInstallActions"><button type="button" class="memberInstallGo">Instal aplikasi</button><button type="button" class="memberInstallLater">Nanti</button></div>`;
  section.querySelector<HTMLButtonElement>('.memberInstallGo')!.onclick = () => void openMemberInstall();
  section.querySelector<HTMLButtonElement>('.memberInstallLater')!.onclick = () => postpone(7);
  host.before(section);
  fallbackReady = platform() === 'ios';
  update();
  // Give the native event time to arrive before showing mobile manual instructions.
  if (!fallbackReady) window.setTimeout(() => { fallbackReady = true; update(); }, 2500);
}
