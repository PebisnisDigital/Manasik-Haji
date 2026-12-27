import './districtAdminHub.css';

type DistrictAction = Readonly<{ label: string; href: string }>;
type DistrictModule = Readonly<{
  title: string;
  description: string;
  actions: readonly DistrictAction[];
}>;

// These are admin-side destinations only. The member page uses its own paid-member
// session and never receives a superadmin credential or impersonation link.
export const districtAdminModules: readonly DistrictModule[] = [
  {
    title: 'Member & akses',
    description: 'Data pendaftaran, verifikasi pembayaran, aktivasi dan Magic Link pribadi.',
    actions: [
      { label: 'Member aktif', href: '#tickets?status=approved' },
      { label: 'Belum bayar', href: '#tickets?status=pending' },
      { label: 'Verifikasi', href: '#tickets?status=reported' },
      { label: 'Harga & kupon', href: '#settings?modal=pricing' },
    ],
  },
  {
    title: 'Loket Autojualan',
    description: 'Bu Salma (WhatsApp), Pak Husen (Threads), dan Pak Mali (Instagram): akun, persetujuan, dan kapasitas.',
    actions: [
      { label: 'Akun member', href: '#autojualan?tab=members' },
      { label: 'Pengaturan paket', href: '#autojualan?tab=settings' },
    ],
  },
  {
    title: 'Affiliate Saya',
    description: 'Status affiliate, kode, penjualan dan pembinaan member. Kelola Affiliate Kontes 50 Juta dan arsip prospek KULWA lama.',
    actions: [
      { label: 'Data affiliate', href: '#referrals?tab=members' },
      { label: 'Pembinaan', href: '#referrals?tab=command' },
      { label: 'Kontes 50 Juta', href: '#kulwa' },
    ],
  },
  {
    title: 'Komisi Saya',
    description: 'Saldo komisi, pengajuan pencairan, riwayat, dan aturan komisi.',
    actions: [
      { label: 'Pencairan', href: '#referrals?tab=payout' },
      { label: 'Aturan komisi', href: '#referrals?tab=settings' },
    ],
  },
  {
    title: 'Bank Konten & jadwal',
    description: 'Materi promosi member, campaign dan kalender posting.',
    actions: [
      { label: 'Kelola konten', href: '#autojualan?tab=content' },
      { label: 'Buat campaign', href: '#autojualan?tab=campaign' },
      { label: 'Kalender', href: '#autojualan?tab=calendar' },
      { label: 'Pratinjau bank member', href: './bankkonten?admin=1' },
    ],
  },
  {
    title: 'Grup WhatsApp Member',
    description: 'Ubah link undangan grup bantuan yang muncul di Member Area.',
    actions: [{ label: 'Atur link grup', href: '#settings?modal=support' }],
  },
  {
    title: 'Bonus Manasik Haji 3D',
    description: 'Loket Pak Haji: pengaturan sesi bonus dan pantau progres latihan.',
    actions: [
      { label: 'Pengaturan bonus', href: '#hajji-bonus' },
      { label: 'Progres peserta', href: '#participants' },
    ],
  },
];

function element<K extends keyof HTMLElementTagNameMap>(tag: K, className?: string, value?: string) {
  const el = document.createElement(tag);
  if (className) el.className = className;
  if (value !== undefined) el.textContent = value;
  return el;
}

/** Mount inside the existing authenticated admin console, not a member session. */
export function mountDistrictAdminHub(host: HTMLElement) {
  host.classList.add('districtAdminHub');
  const title = element('h2', undefined, 'Kelola Member Area (Distrik)');
  title.id = 'district-admin-heading';
  host.setAttribute('aria-labelledby', title.id);
  host.setAttribute('role', 'region');
  const intro = element('p', 'districtAdminIntro', 'Akses semua menu pengelolaan bisnis member dari admin.');
  const list = element('ul', 'districtAdminList');

  for (const module of districtAdminModules) {
    const row = element('li', 'districtAdminRow');
    const body = element('div', 'districtAdminDescription');
    body.append(element('h3', undefined, module.title), element('p', undefined, module.description));
    const links = element('div', 'districtAdminLinks');
    for (const action of module.actions) {
      const link = element('a', 'districtAdminLink', action.label);
      link.href = action.href;
      links.append(link);
    }
    row.append(body, links);
    list.append(row);
  }
  const note = element('p', 'districtAdminNote', 'Koneksi akun, persetujuan posting, pengaturan karakter, kamera, dan misi dalam permainan tetap dilakukan oleh member.');
  host.replaceChildren(title, intro, list, note);
}
