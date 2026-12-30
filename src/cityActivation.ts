import { paidMember, threadsContent } from './memberThreads.ts';
import './gameAffiliateHud.css';
import './cityActivation.css';

export type CityActivationPlatform = 'whatsapp' | 'threads' | 'instagram';
export type CityActivationOptions = {
  onClose?: () => void;
  backLabel?: string;
  startWithCodes?: boolean;
  onStateChange?: () => void;
};

export function isCityActivationPlatform(value: unknown): value is CityActivationPlatform {
  return value === 'whatsapp' || value === 'threads' || value === 'instagram';
}

const officeCopy = {
  whatsapp: {
    title: 'Bu Salma · Status WhatsApp',
    description: 'Hubungkan WhatsApp milik Kakak, lalu setujui jadwal promosi dari panel ini. Jika akun terputus, periksa status dan pilih sambungkan ulang bila tersedia.',
  },
  threads: {
    title: 'Pak Hasan · Threads',
    description: 'Hubungkan akun melalui halaman resmi Threads. Setelah kembali ke sini, Kakak dapat menyetujui jadwal promosi dan memeriksa progres.',
  },
  instagram: {
    title: 'Pak Mali · Instagram',
    description: 'Hubungkan akun Instagram profesional (Bisnis atau Kreator) melalui halaman resmi Instagram. Periksa jadwal Instagram Reels sebelum memberi izin publikasi.',
  },
} as const;

function paragraph(text: string, className?: string) {
  const element = document.createElement('p');
  if (className) element.className = className;
  element.textContent = text;
  return element;
}

function button(text: string, className: string, onClick: () => void) {
  const element = document.createElement('button');
  element.type = 'button';
  element.className = className;
  element.textContent = text;
  element.addEventListener('click', onClick);
  return element;
}

/**
 * The city is presentation only: all actual member actions go through the
 * existing authenticated AUTOJUALAN activation UI and its production API.
 * Opening an office is deliberately not a connection, authorization or
 * publishing action. An existing WhatsApp session in the same authenticated
 * browser is resumed just like in the District; no new session is created.
 */
export function mountCityActivation(host: HTMLElement, options: CityActivationOptions = {}) {
  let content: ReturnType<typeof threadsContent> | undefined;
  let generation = 0;
  let opened = false;
  let verified = false;
  let selected: CityActivationPlatform | undefined;

  const root = document.createElement('section');
  root.className = 'city-activation';
  const header = document.createElement('header');
  const title = document.createElement('h2');
  const description = paragraph('', 'city-activation-description');
  header.append(title, description);
  const panel = document.createElement('div');
  panel.className = 'city-activation-content';
  root.append(header, panel);

  // The caller owns the surrounding modal; close() only clears the content.
  // An explicit "Kembali" action may ask the caller to dismiss that modal.
  if (options.onClose) {
    const back = button(options.backLabel ?? 'Kembali ke kota', 'city-activation-secondary', () => options.onClose?.());
    root.append(back);
  }

  function showText(message: string, retry = false) {
    const note = paragraph(message, 'city-activation-note');
    note.setAttribute('role', 'status');
    panel.replaceChildren(note);
    if (retry) {
      panel.append(button('Coba lagi', 'city-activation-primary', () => void open(selected)));
    }
  }

  async function open(platform?: CityActivationPlatform) {
    const id = ++generation;
    content?.clear();
    verified = false;
    opened = true;
    selected = platform;
    host.replaceChildren(root);
    panel.replaceChildren();

    if (platform !== undefined && !isCityActivationPlatform(platform)) {
      title.textContent = 'Kantor AUTOJUALAN';
      description.textContent = '';
      showText('Pilihan kolam tidak dikenali. Kembali ke kantor dan pilih WhatsApp, Threads, atau Instagram.');
      return;
    }

    title.textContent = platform ? officeCopy[platform].title : 'Kantor AUTOJUALAN';
    description.textContent = platform
      ? officeCopy[platform].description
      : 'Siapkan kode jualan, pilih satu kolam promosi, hubungkan akun, lalu nyalakan jadwal setelah Kakak menyetujuinya.';

    showText('Memeriksa akses member…');
    if (!await paidMember()) {
      if (id !== generation || !opened) return;
      showText('Akses member belum bisa diverifikasi. Buka Magic Link pribadi di browser ini atau coba lagi.', true);
      const link = document.createElement('a');
      link.href = '/member-area?access=1';
      link.textContent = 'Buka halaman akses member';
      link.className = 'city-activation-access';
      panel.append(link);
      return;
    }
    if (id !== generation || !opened) return;
    verified = true;

    content ??= threadsContent({
      lobby: true,
      onActivationChange: () => {
        if (opened && verified) options.onStateChange?.();
      },
    });
    if (platform) {
      const note = paragraph('Jika kolam lain sudah terhubung, panel tetap menampilkan akun tersebut.', 'city-activation-note');
      panel.replaceChildren(note, content.body);
    } else {
      panel.replaceChildren(content.body);
    }
    content.setPreferredPlatform(platform);
    // Resume an already-authorized WhatsApp QR from this browser, exactly as
    // the District does. threadsContent checks pending + resumable and never
    // starts a fresh session without explicit member consent.
    await content.refresh(platform === 'whatsapp' || platform === undefined);
    if (options.startWithCodes && opened && id === generation) content.openCodes();
  }

  function close() {
    ++generation;
    opened = false;
    verified = false;
    selected = undefined;
    content?.clear();
    panel.replaceChildren();
    root.remove();
  }

  async function refresh() {
    if (!opened) return;
    if (!verified || !content) return open(selected);
    await content.refresh(selected === 'whatsapp' || selected === undefined);
  }

  return { open, close, refresh };
}
