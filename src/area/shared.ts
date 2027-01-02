import {
  createElement,
  House,
  GraduationCap,
  BookOpen,
  Gamepad2,
  UserRound,
  IdCard,
  UsersRound,
  Coins,
  ChevronRight,
  Crown,
  Layers,
  LockKeyhole,
  Check,
  CircleCheck,
  Bell,
  Wallet,
  ArrowLeft,
  X,
  Play,
  Download,
  Landmark,
  Settings,
  LogOut,
  Link,
  MessageCircle,
  TicketPercent,
  RefreshCw,
} from 'lucide';
import { timeoutSignal } from '../requestTimeout.ts';
import type { PayoutInbox } from '../payoutInbox.ts';
import { salesLinks } from '../memberGuidance.ts';
import { upgradeDestination } from '../appLaunch.ts';
import { runningInstalled } from './install.ts';

const icons = {
  home: House,
  kelas: GraduationCap,
  ebook: BookOpen,
  game: Gamepad2,
  profile: UserRound,
  accountData: IdCard,
  network: UsersRound,
  coins: Coins,
  next: ChevronRight,
  crown: Crown,
  bank: Layers,
  lock: LockKeyhole,
  check: Check,
  active: CircleCheck,
  bell: Bell,
  wallet: Wallet,
  back: ArrowLeft,
  close: X,
  play: Play,
  download: Download,
  account: Landmark,
  settings: Settings,
  out: LogOut,
  link: Link,
  group: MessageCircle,
  coupon: TicketPercent,
  reload: RefreshCw,
};
export type Icon = keyof typeof icons;
export function icon(name: Icon) {
  const el = createElement(icons[name]);
  el.setAttribute('aria-hidden', 'true');
  return el.outerHTML;
}
export type Affiliate = {
  member_id: string;
  member_name: string;
  eligible: boolean;
  enabled: boolean;
  code: string;
  coupon_code?: string;
  parent_coupon_code?: string;
  parent_coupons?: { code: string; discount: number; kind: string; value: number }[];
  commission_percent: number | null;
  contest_enabled?: boolean;
  contest_code?: string;
  contest_identity_verified?: boolean;
  can_save_bank?: boolean;
  bank_profile_saved?: boolean;
  bank_profile?: { bank: string; holder: string; masked_account: string; updated_at: string };
  payout_enabled?: boolean;
  payout_minimum?: number;
  can_withdraw?: boolean;
  payout_inbox?: PayoutInbox;
  wallet?: {
    available: number;
    reserved: number;
    paid: number;
    shortfall: number;
    earned: number;
    self_purchase_earned?: number;
    referral_earned?: number;
  };
  withdrawals?: {
    id: string;
    created_at: string;
    status: string;
    amount: number;
    has_proof?: boolean;
    reference?: string;
    note?: string;
  }[];
};
export type Session = {
  id: string;
  paid: boolean;
  name: string;
  phone?: string;
  email?: string;
  pending: boolean;
};
export type State = { session: Session; a: Affiliate };
export const esc = (s: unknown) =>
  String(s ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
export const money = (n?: number) =>
  n != null && Number.isSafeInteger(n) ? 'Rp' + n.toLocaleString('id-ID') : '—';
export function links(a: Affiliate) {
  return a.commission_percent == null ? { sale: '', coupon: '', contest: '' } : salesLinks(a);
}
export const row = (id: string, label: string, key: Icon) =>
  `<button class="row" data-action="${id}">${icon(key)}<span>${label}</span>${icon('next')}</button>`;
export const sub = (title: string) =>
  `<div class="sub"><a aria-label="Kembali ke HOME" href="#home">${icon('back')}</a><h1>${title}</h1></div>`;
export async function request(path: string, body?: object) {
  const r = await fetch(path, {
    credentials: 'same-origin',
    cache: 'no-store',
    signal: timeoutSignal(15000),
    ...(body
      ? { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }
      : {}),
  });
  const d = await r.json().catch(() => null);
  if (!r.ok || !d || d.error) throw Error(d?.error || 'Data belum bisa dimuat. Periksa koneksi dan coba lagi.');
  return d;
}
export async function affiliate(id: string, op = 'affiliate', body = {}): Promise<Affiliate> {
  const d = await request('/api/registration/' + op, body);
  if (d.affiliate?.member_id !== id) throw Error('Sesi berubah. Muat ulang halaman.');
  return d.affiliate;
}
export const sheet = document.querySelector<HTMLDialogElement>('#sheet')!;
let cleanup: (() => void) | undefined;
export function close() {
  const fn = cleanup;
  cleanup = undefined;
  sheet.close();
  sheet.replaceChildren();
  fn?.();
}
sheet.oncancel = (e) => {
  e.preventDefault();
  close();
};
sheet.onclick = (e) => {
  if (e.target === sheet) close();
};
export function modal(title: string, html: string, onClose?: () => void) {
  close();
  cleanup = onClose;
  sheet.innerHTML = `<div class="inner"><div class="sub"><h2 id="sheet-title">${esc(title)}</h2><button aria-label="Tutup">${icon('close')}</button></div><div id="content">${html}</div></div>`;
  sheet.querySelector('button')!.onclick = close;
  sheet.showModal();
  sheet.scrollTop = 0;
  return sheet.querySelector<HTMLElement>('#content')!;
}
let timer = 0;
export function toast(message: string) {
  const out = document.getElementById('toast')!;
  out.hidden = false;
  out.textContent = message;
  clearTimeout(timer);
  timer = window.setTimeout(() => (out.hidden = true), 3500);
}
export async function copy(value: string) {
  if (!value) return;
  try {
    await navigator.clipboard.writeText(value);
    close();
    toast('Berhasil disalin.');
  } catch {
    const el = modal(
      'Salin secara manual',
      `<textarea aria-label="Teks untuk disalin" readonly>${esc(value)}</textarea>`,
    );
    el.querySelector('textarea')!.select();
  }
}
export const errorText = (err: unknown) =>
  err instanceof Error && err.name === 'Error' ? err.message : 'Periksa koneksi internet dan coba lagi.';
export function upgrade(session: Session) {
  const dest = upgradeDestination({pending:session.pending,standalone:runningInstalled(),userAgent:navigator.userAgent,origin:location.origin});
  return `<a class="primary ajUpgradeCta" href="${esc(dest.href)}" target="${dest.target}" rel="noopener noreferrer">${icon('crown')}${session.pending ? 'Cek pembayaran' : 'Upgrade AUTOJUALAN'}${icon('next')}</a>`;
}
export function locked(session: Session, title: string) {
  modal(
    title,
    `<p>Fitur ini terkunci. Akses terbuka di akun yang sama setelah pembayaran AUTOJUALAN terverifikasi.</p>${upgrade(session)}<button class="later">Nanti saja</button>`,
  ).querySelector('button')!.onclick = close;
}
