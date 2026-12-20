import { stat } from 'node:fs/promises';

export const bonusLayout = {
  d: { before: 8534, top: 7640, height: 3240 },
  m: { before: 8589, top: 8264, height: 4990 },
};

const features = [
  ['Dunia 3D','Jelajahi Distrik','Jelajahi gedung misi, antre di pintu arena, dan ikuti penanda di minimap.','lp3-media/district-city.webp','Kawasan Distrik 3D di dalam game'],
  ['Gameplay','Belajar bersama pemandu','Temui Pak Husen atau Bu Salma. Di arena yang mendukung, buka Radio Rombongan saat perlu petunjuk.','lp3-media/bonus-pemandu.webp','Pemandu di dalam game manasik'],
  ['Koleksi','Gedung Oleh-Oleh','Kumpulkan bintang dari level manasik, lalu jelajahi koleksi di Gedung Oleh-Oleh.','lp2-media/area-oleh-oleh.webp','Zona koleksi di Gedung Oleh-Oleh'],
  ['Perjalanan','Kemudikan bus','Naik bus rombongan, ikuti rute, rem, dan turun di terminal latihan.','lp3-media/bonus-bus.webp','Perjalanan dengan bus rombongan di area Distrik'],
  ['Progres','Peta Perjalanan','Lihat 12 level, misi yang sudah selesai, dan level berikutnya. Di lobi ada Peta & Misi AUTOJUALAN.','lp3-media/bonus-map.webp','Peta level dan progres di game manasik'],
  ['Avatar','Karakter','Pilih avatar laki-laki atau perempuan tanpa menghapus misi yang sudah tersimpan.','lp3-media/bonus-character.webp','Menu Pilih Karakter di dalam game'],
];
const memberMenus = [
  ['Affiliate','Affiliate Saya','Siapkan kode dan tautan promosi milik Anda.','lp3-media/bonus-affiliate.webp','Panel Affiliate Saya dengan data contoh',[
    'Kode Affiliate','Link Affiliate','Link KULWA','Statistik KULWA','Kode Kupon','Kupon Induk',
  ]],
  ['Affiliate','Komisi Saya','Komisi dihitung dari penjualan terverifikasi. Pencairan mengikuti syarat yang berlaku.','lp3-media/bonus-commission.webp','Dompet Komisi Saya dengan saldo contoh',[
    'Dompet Komisi: total, tersedia, dalam proses, sudah dicairkan','Rekening Tujuan','Ajukan Pencairan','Riwayat Pencairan','Notifikasi Pencairan',
  ]],
  ['Affiliate','Dashboard Affiliate Lengkap','Pantau performa dan kelola calon pembeli dari dashboard lengkap.','lp3-media/bonus-aff-dashboard.webp','Dashboard Affiliate dengan data contoh',[
    'Performa Jualan','Misi Harian Affiliate','Achievement & Peringkat','Program Aktivasi 7 Hari','Bengkel Affiliate','CRM Calon Pembeli','Arahan Pak Haji','Follow Up WhatsApp dengan izin','Riwayat Follow Up',
  ]],
  ['Promosi','AUTOJUALAN','Pilih satu kanal promosi. Hubungkan akun, aktifkan, lalu pantau status program.','lp3-media/autojualan-aktivasi.webp','Panel aktivasi dengan pilihan Threads dan Status WhatsApp',[
    'Hubungkan Threads','Hubungkan Status WhatsApp','Aktivasi & Status Jadwal',
  ]],
  ['Promosi','Bank Konten','Cari dan salin bahan promosi untuk grup WhatsApp.','lp3-media/bonus-bank.webp','Bank Konten dengan contoh bahan promosi',[
    'Cari Bahan Promosi','Salin Bahan Promosi',
  ]],
  ['Komunitas','Grup WhatsApp Member','Masuk ke grup khusus member untuk bantuan, informasi, dan berjejaring.','lp3-media/autojualan-grup-wa-menu.webp','Menu Grup WhatsApp Member di lobi'],
  ['Kontrol','Pengaturan','Sesuaikan kontrol dan tampilan saat bermain.','lp3-media/bonus-settings.webp','Panel pengaturan grafis, suara, dan kamera',[
    'Kualitas Grafis & Mode LITE','Suara & Volume','Sudut Pandang Kamera','Layar Penuh',
  ]],

];
const levels = [
  ['Miqat & Ihram Haji','Kenali niat haji qiran dan persiapan ihram.','lp3-media/miqat.webp','Ruang latihan Miqat dan ihram'],
  ['Tawaf Qudum','Temukan titik awal, lalu ikuti tujuh putaran tawaf kedatangan.','lp2-media/simulasi-mataf.webp','Pelataran Ka’bah pada latihan Tawaf Qudum'],
  ['Sa’i Safa–Marwah','Tempuh tujuh lintasan dari Safa hingga Marwah.','lp3-media/sai.webp','Lintasan latihan Sa’i di dalam game'],
  ['Mina · Hari Tarwiyah','Ikuti kegiatan di tenda Mina sebelum berangkat ke Arafah.','lp2-media/area-mina.webp','Kawasan tenda Mina dalam game'],
  ['Wukuf Arafah','Kenali kawasan Arafah dan ikuti latihan wukuf.','lp2-media/area-arafah.webp','Tempat latihan wukuf di Arafah'],
  ['Mabit Muzdalifah','Singgah semalam dan siapkan kerikil untuk jumrah.','lp2-media/area-muzdalifah.webp','Kawasan Muzdalifah di dalam game'],
  ['Lontar Jumrah Aqabah','Ikuti petunjuk petugas dan berlatih melontar jumrah.','lp3-media/aqabah.webp','Arena latihan lontar Jumrah Aqabah'],
  ['Hady / Dam Haji','Pelajari pelaksanaan hady atau dam bersama pembimbing.','lp3-media/bonus-hady.webp','Adegan panduan Hady dan Dam Haji'],
  ['Tahallul Awal Haji','Ikuti simulasi tahallul dan pelajari apa yang berubah sesudahnya.','lp3-media/bonus-tahallul.webp','Adegan latihan tahallul di dalam game'],
  ['Tawaf Ifadah','Kembali ke Masjidil Haram untuk berlatih Tawaf Ifadah.','lp3-media/bonus-ifadah.webp','Adegan latihan Tawaf Ifadah'],
  ['Mina & Jumrah Hari Tasyrik','Pelajari urutan lontar Ula, Wustha, dan Aqabah.','lp3-media/bonus-tasyrik.webp','Arena jumrah Hari Tasyrik dalam game'],
  ['Tawaf Wada’','Akhiri perjalanan dengan latihan tawaf perpisahan.','lp3-media/bonus-wada.webp','Adegan latihan Tawaf Wada’'],
].map((level, i) => ['Level ' + String(i + 1).padStart(2,'0'), ...level]);

const esc = value => value.replace(/[&<>"]/g, char => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'})[char]);
const card = ([label,title,description,img,alt,items=[]]) =>
  '<li><figure><img src="./'+img+'" alt="'+esc(alt)+'" width="560" height="315" loading="lazy" decoding="async"><figcaption>'+esc(label)+'</figcaption></figure><div class="aj-bonus-card-copy"><h4>'+esc(title)+'</h4><p>'+esc(description)+'</p>'
  + (items.length ? '<ul class="aj-bonus-points">'+items.map(item=>'<li>'+esc(item)+'</li>').join('')+'</ul>' : '') + '</div></li>';
const grid = (name, title, items, ordered=false) => {
  const tag = ordered ? 'ol' : 'ul';
  return '<div class="aj-bonus-group"><div class="aj-bonus-row"><h3 id="aj-bonus-'+name+'-label">'+esc(title)+'</h3></div>'
    + '<'+tag+' class="aj-bonus-cards aj-bonus-grid" id="aj-bonus-'+name+'" aria-labelledby="aj-bonus-'+name+'-label">'
    + items.map(card).join('') + '</'+tag+'></div>';
};

export async function renderGameBonus(html, root) {
  // Insert directly before the existing class-catalog backdrop and headline.
  const anchorId = 'boxd1c67a01-f111-785f-3b41-1037c515f21e';
  const at = html.indexOf('id="'+anchorId+'"'), start = html.lastIndexOf('<div class=" cvt-1568371626-box', at);
  if (at < 0 || start < 0 || !html.slice(at,at+1700).includes('id="aj-contents-heading"')) throw Error('Missing AUTOJUALAN class catalog');
  const assets = [...new Set([...features,...memberMenus,...levels].map(x => x[3]))];
  if (assets.length !== features.length + memberMenus.length + levels.length) throw Error('Each game card needs its own screenshot');
  await Promise.all(assets.map(async path => {
    if (!(await stat(new URL('public/'+path,root))).isFile()) throw Error('Missing game screenshot: '+path);
  }));
  const section = '<section id="aj-game-bonus" class="cvt-1568371626-box" aria-labelledby="aj-game-bonus-title"><div class="aj-bonus-wrap">'
    + '<header><p class="aj-bonus-kicker">BONUS EXTRA</p><h2 id="aj-game-bonus-title">Dapat Game Manasik Haji Digital 3D</h2>'
    + '<p>Setelah AUTOJUALAN aktif, temui Pak Haji di loket Produk. Jelajahi dunia 3D dan pelajari urutan manasik dari Miqat sampai Tawaf Wada’.</p></header>'
    + grid('features','Fitur & gameplay',features)
    + grid('menus','Menu Affiliate & member',memberMenus)
    + grid('levels','12 level manasik haji',levels,true)
    + '<p class="aj-bonus-note">Cuplikan dari dalam game. Tampilan dashboard memakai data contoh. Game ini untuk latihan, bukan pengganti bimbingan manasik resmi.</p></div></section>';
  const style = `<style id="aj-game-bonus-style">
#aj-game-bonus{position:absolute;box-sizing:border-box;left:0;top:${bonusLayout.d.top}px;width:100%;height:${bonusLayout.d.height}px;z-index:590;filter:none!important;background:#0b0b0b;color:#ffffff;overflow:hidden}
.aj-bonus-wrap{box-sizing:border-box;width:min(1100px,calc(100% - 64px));margin:0 auto;padding:35px 0}
#aj-game-bonus header{margin:0 auto 21px;text-align:center}
#aj-game-bonus .aj-bonus-kicker{display:inline-block;margin:0 0 9px;padding:4px 12px;border:1px solid #6c6c6c;border-radius:999px;color:#ffde59;font-size:13px;letter-spacing:.13em;font-weight:800}
#aj-game-bonus h2{margin:0;font:800 36px/1.2 var(--aj-heading-font)}
#aj-game-bonus header p:not(.aj-bonus-kicker){max-width:640px;margin:10px auto 0;font:400 17px/1.4 var(--aj-body-font);color:#ffffff}
.aj-bonus-group+.aj-bonus-group{margin-top:14px}
.aj-bonus-row{display:flex;min-height:42px;justify-content:space-between;align-items:center;gap:10px;margin-bottom:7px}
.aj-bonus-row h3{margin:0;font:800 22px/1.15 var(--aj-heading-font)}
.aj-bonus-grid{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:16px;list-style:none;margin:0;padding:0}
.aj-bonus-cards>li{min-width:0;background:#ffffff;color:#111111;border-radius:12px;overflow:hidden}
.aj-bonus-cards figure{position:relative;margin:0;height:150px;background:#151515}
.aj-bonus-cards img{width:100%;height:100%;display:block;object-fit:cover;object-position:center 15%}
.aj-bonus-cards figcaption{position:absolute;top:10px;left:10px;margin:0;padding:4px 9px;font:800 13px/1.2 var(--aj-heading-font);color:#111111;background:#ffde59;border-radius:30px}
.aj-bonus-card-copy{padding:12px 14px}
.aj-bonus-card-copy h4{margin:0;text-align:left;font:800 19px/1.18 var(--aj-heading-font)}
.aj-bonus-card-copy p{margin:6px 0 0;font:400 15px/1.35 var(--aj-body-font);color:#303030}
#aj-bonus-menus img{object-position:center top}
.aj-bonus-points{margin:10px 0 0;padding:9px 0 0 18px;border-top:1px solid #d9d9d9;color:#303030;font:700 14px/1.35 var(--aj-body-font);list-style:disc}
.aj-bonus-points li+li{margin-top:4px}
.aj-bonus-note{margin:11px 0 0;font:400 13px/1.25 var(--aj-body-font);color:#ffffff}
@media(min-width:960px){#aj-bonus-features .aj-bonus-card-copy{min-height:90px}}
@media(max-width:959px){#aj-game-bonus{top:${bonusLayout.m.top}px;width:480px;height:${bonusLayout.m.height}px;transform-origin:0 -${bonusLayout.m.top}px}.aj-bonus-wrap{width:432px;padding:37px 0}
#aj-game-bonus .aj-bonus-kicker{font-size:17px}#aj-game-bonus h2{font-size:32px}#aj-game-bonus header p:not(.aj-bonus-kicker){font-size:21px}
.aj-bonus-row h3{font-size:24px}

.aj-bonus-card-copy h4{font-size:23px}.aj-bonus-card-copy p{font-size:20px}.aj-bonus-note{font-size:17px}
.aj-bonus-grid{grid-template-columns:repeat(2,minmax(0,1fr));gap:12px}
.aj-bonus-grid figure{height:114px}
.aj-bonus-grid figcaption{top:7px;left:7px;padding:3px 7px;font-size:16px}
.aj-bonus-grid .aj-bonus-card-copy{padding:9px 10px}
.aj-bonus-grid .aj-bonus-card-copy h4{font-size:21px;line-height:1.2}
.aj-bonus-grid .aj-bonus-card-copy p{font-size:19px;line-height:1.28}.aj-bonus-points{font-size:17px;line-height:1.24;padding-left:19px}}
</style>`;
  const sources = ['https://autojualan.biz.id','https://hajji.digital','http://127.0.0.1:5207'].flatMap(base=>assets.map(path=>base+'/'+path));
  return (html.slice(0,start)+section+html.slice(start))
    .replace('</head>',style+'</head>')
    .replace(/<meta http-equiv="Content-Security-Policy"[^>]*>/i, policy=>policy.replace('img-src data: ','img-src data: '+sources.join(' ')+' '));
}
