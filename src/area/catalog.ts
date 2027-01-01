import { referencePreviews } from '../referenceCatalog.ts';
export type CityBonusRoom =
  | 'manasik'
  | 'ai01'
  | 'ai02'
  | 'ai03'
  | 'ai04'
  | 'ai05'
  | 'ai06'
  | 'ai07'
  | 'ai08'
  | 'library';
export type LessonRoom = Exclude<CityBonusRoom, 'manasik' | 'library'>;
export type Preview = { title: string; cover: string; description?: string };
/** These are existing promotional previews, not published course files. */
export const lessonPreviews: Readonly<Record<LessonRoom, Preview>> = {
  ai01: {
    title: 'Cara Dapat ChatGPT Plus Gratis?',
    cover: 'kelas-ai-01-chatgpt-plus.webp',
    description:
      'Pelajari cara mengecek promo resmi dan kelayakan akun; akses gratis mengikuti ketentuan penyedia.',
  },
  ai02: {
    title: 'Cara Bikin Karyawan AI Pake ChatGPT',
    cover: 'kelas-ai-02-karyawan-chatgpt.webp',
    description:
      'Bikin asisten ChatGPT untuk tugas berulang, seperti menulis caption atau menyiapkan balasan pelanggan.',
  },
  ai03: {
    title: 'Cara Bikin Web Membership dengan Pembayaran Otomatis',
    cover: 'kelas-ai-03-web-membership.webp',
    description:
      'Bikin halaman daftar, checkout, dan akses member yang terbuka setelah pembayaran terverifikasi.',
  },
  ai04: {
    title: 'Baca & Bales Email Dikerjain AI',
    cover: 'kelas-ai-04-baca-bales-email.webp',
    description: 'Ringkas email masuk, pilah yang penting, dan siapkan draf balasan untuk kamu cek.',
  },
  ai05: {
    title: 'Cara Nyuruh AI Ngonten Terus Tiap Hari',
    cover: 'kelas-ai-05-ngonten-tiap-hari.webp',
    description: 'Belajar mengolah satu ide jadi konten seminggu untuk berbagai kanal.',
  },
  ai06: {
    title: 'Nyuruh AI Kirimin Berita Tiap Hari',
    cover: 'kelas-ai-06-berita-tiap-hari.webp',
    description: 'Atur ringkasan berita harian sesuai topik dan jam yang kamu pilih, lengkap dengan sumber.',
  },
  ai07: {
    title: 'Cara Nyuruh AI Buatin Gambar Promosi',
    cover: 'kelas-ai-07-gambar-promosi.webp',
    description: 'Ubah foto produk dari HP jadi poster untuk Status WhatsApp dan feed Instagram.',
  },
  ai08: {
    title: 'Suruh AI Ubah Artikel Jadi Carousel Instagram',
    cover: 'kelas-ai-08-artikel-carousel.webp',
    description: 'Ringkas satu artikel jadi satu cover dan lima slide carousel yang siap diunggah.',
  },
};
export const ebookPreviews: readonly (Preview & { id: string })[] = [
  { id: 'whatsapp', title: 'Trik Jualan Efektif di WhatsApp', cover: 'bonus-ebook-whatsapp-sampul.png' },
  {
    id: 'passive-income',
    title: 'Rahasia Passive Income dari Produk Digital',
    cover: 'bonus-ebook-passive-income-sampul.png',
  },
];
export const libraryPreviews: readonly (Preview & { id: string; credit?: string; reference?: boolean })[] = [
  ...ebookPreviews,
  ...referencePreviews,
];
