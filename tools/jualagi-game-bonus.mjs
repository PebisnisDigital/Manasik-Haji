import { stat } from 'node:fs/promises';

export const bonusLayout = {
  d: { before: 8534, top: 7640, height: 1710 },
  m: { before: 8589, top: 8264, height: 2460 },
};

const features = [
  ['Dunia 3D','Jelajahi Distrik','Jalan di kawasan 3D, temui rombongan, dan lanjutkan perjalanan dari satu lokasi ke lokasi berikutnya.','lp3-media/district-city.webp','Kawasan Distrik 3D di dalam game'],
  ['Gameplay','Belajar bersama pemandu','Temui pemandu dan ikuti petunjuknya saat menjalankan misi manasik.','lp3-media/bonus-pemandu.webp','Pemandu di dalam game manasik'],
  ['Koleksi','Gedung Oleh-Oleh','Setelah menyelesaikan perjalanan, jelajahi koleksi oleh-oleh digital.','lp2-media/area-oleh-oleh.webp','Zona koleksi di Gedung Oleh-Oleh'],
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
const card = ([label,title,description,img,alt]) =>
  '<li><figure><img src="./'+img+'" alt="'+esc(alt)+'" width="560" height="315" loading="lazy" decoding="async"><figcaption>'+esc(label)+'</figcaption></figure><div class="aj-bonus-card-copy"><h4>'+esc(title)+'</h4><p>'+esc(description)+'</p></div></li>';
const rail = (name, title, items) => '<div class="aj-bonus-group"><div class="aj-bonus-row"><h3 id="aj-bonus-'+name+'-label">'+title+'</h3><div class="aj-bonus-arrows" hidden>'
  + '<button type="button" data-bonus-direction="-1" aria-controls="aj-bonus-'+name+'" aria-label="'+title+' sebelumnya">‹</button>'
  + '<button type="button" data-bonus-direction="1" aria-controls="aj-bonus-'+name+'" aria-label="'+title+' berikutnya">›</button></div></div>'
  + '<ul class="aj-bonus-cards aj-bonus-rail" id="aj-bonus-'+name+'" tabindex="0" aria-labelledby="aj-bonus-'+name+'-label">'+items.map(card).join('')+'</ul></div>';

export async function renderGameBonus(html, root) {
  // Insert directly before the existing class-catalog backdrop and headline.
  const anchorId = 'boxd1c67a01-f111-785f-3b41-1037c515f21e';
  const at = html.indexOf('id="'+anchorId+'"'), start = html.lastIndexOf('<div class=" cvt-1568371626-box', at);
  if (at < 0 || start < 0 || !html.slice(at,at+1700).includes('id="aj-contents-heading"')) throw Error('Missing AUTOJUALAN class catalog');
  const assets = [...new Set([...features,...levels].map(x => x[3]))];
  if (assets.length !== features.length + levels.length) throw Error('Each game card needs its own screenshot');
  await Promise.all(assets.map(async path => {
    if (!(await stat(new URL('public/'+path,root))).isFile()) throw Error('Missing game screenshot: '+path);
  }));
  const section = '<section id="aj-game-bonus" class="cvt-1568371626-box" aria-labelledby="aj-game-bonus-title"><div class="aj-bonus-wrap">'
    + '<header><p class="aj-bonus-kicker">BONUS EXTRA</p><h2 id="aj-game-bonus-title">Dapat Game Manasik Haji Digital 3D</h2>'
    + '<p>Setelah AUTOJUALAN aktif, temui Pak Haji di loket Produk. Jelajahi dunia 3D dan pelajari urutan manasik dari Miqat sampai Tawaf Wada’.</p></header>'
    + rail('features','Fitur & gameplay',features)
    + '<div class="aj-bonus-group"><div class="aj-bonus-row"><h3 id="aj-bonus-levels-label">12 level manasik haji</h3></div>'
    + '<ol class="aj-bonus-cards aj-bonus-grid" id="aj-bonus-levels" aria-labelledby="aj-bonus-levels-label">'
    + levels.map(card).join('') + '</ol></div>'
    + '<p class="aj-bonus-note">Cuplikan dari dalam game. Untuk latihan, bukan pengganti bimbingan manasik resmi.</p></div></section>';
  const style = `<style id="aj-game-bonus-style">
#aj-game-bonus{position:absolute;box-sizing:border-box;left:0;top:${bonusLayout.d.top}px;width:100%;height:${bonusLayout.d.height}px;z-index:590;filter:none!important;background:#17130f;color:#fff9ec;overflow:hidden}
.aj-bonus-wrap{box-sizing:border-box;width:min(1100px,calc(100% - 64px));margin:0 auto;padding:35px 0}
#aj-game-bonus header{margin:0 auto 21px;text-align:center}
#aj-game-bonus .aj-bonus-kicker{display:inline-block;margin:0 0 9px;padding:4px 12px;border:1px solid #957349;border-radius:999px;color:#f6d990;font-size:13px;letter-spacing:.13em;font-weight:800}
#aj-game-bonus h2{margin:0;font:800 36px/1.2 var(--aj-heading-font)}
#aj-game-bonus header p:not(.aj-bonus-kicker){max-width:640px;margin:10px auto 0;font:400 17px/1.4 var(--aj-body-font);color:#f4e6cf}
.aj-bonus-group+.aj-bonus-group{margin-top:14px}
.aj-bonus-row{display:flex;min-height:42px;justify-content:space-between;align-items:center;gap:10px;margin-bottom:7px}
.aj-bonus-row h3{margin:0;font:800 22px/1.15 var(--aj-heading-font)}
.aj-bonus-arrows:not([hidden]){display:flex;gap:8px}
.aj-bonus-arrows button{display:grid;place-content:center;width:42px;height:42px;border:1px solid #957349;border-radius:50%;color:#ffebba;background:#282017;cursor:pointer;font:700 26px/1 var(--aj-heading-font)}
.aj-bonus-arrows button:disabled{opacity:.45;cursor:default}
.aj-bonus-rail{box-sizing:border-box;display:grid;grid-auto-flow:column;grid-auto-columns:calc((100% - 32px)/3);gap:16px;overflow-x:auto;scroll-snap-type:x mandatory;overscroll-behavior-x:contain;list-style:none;margin:0;padding:0 0 9px;scrollbar-color:#be9a60 #282017}
.aj-bonus-rail:focus-visible,.aj-bonus-arrows button:focus-visible{outline:2px solid #f5cb72;outline-offset:2px}
.aj-bonus-grid{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:16px;list-style:none;margin:0;padding:0}
.aj-bonus-rail>li{scroll-snap-align:start}
.aj-bonus-cards>li{min-width:0;background:#fffaf1;color:#21180f;border-radius:12px;overflow:hidden}
.aj-bonus-cards figure{position:relative;margin:0;height:150px;background:#2b241a}
.aj-bonus-cards img{width:100%;height:100%;display:block;object-fit:cover;object-position:center 15%}
.aj-bonus-cards figcaption{position:absolute;top:10px;left:10px;margin:0;padding:4px 9px;font:800 13px/1.2 var(--aj-heading-font);color:#331f0b;background:#f8e2ad;border-radius:30px}
.aj-bonus-card-copy{padding:12px 14px}
.aj-bonus-card-copy h4{margin:0;text-align:left;font:800 19px/1.18 var(--aj-heading-font)}
.aj-bonus-card-copy p{margin:6px 0 0;font:400 15px/1.35 var(--aj-body-font);color:#483627}
.aj-bonus-note{margin:11px 0 0;font:400 13px/1.25 var(--aj-body-font);color:#f4e6cf}
@media(min-width:960px){#aj-bonus-features .aj-bonus-card-copy{min-height:90px}}
@media(max-width:959px){#aj-game-bonus{top:${bonusLayout.m.top}px;width:480px;height:${bonusLayout.m.height}px;transform-origin:0 -${bonusLayout.m.top}px}.aj-bonus-wrap{width:432px;padding:37px 0}
#aj-game-bonus .aj-bonus-kicker{font-size:17px}#aj-game-bonus h2{font-size:32px}#aj-game-bonus header p:not(.aj-bonus-kicker){font-size:21px}
.aj-bonus-row h3{font-size:24px}.aj-bonus-arrows button{width:66px;height:66px;font-size:36px}.aj-bonus-rail{grid-auto-columns:88%}.aj-bonus-rail figure{height:169px}.aj-bonus-rail figcaption{font-size:18px}

.aj-bonus-card-copy h4{font-size:23px}.aj-bonus-card-copy p{font-size:20px}.aj-bonus-note{font-size:17px}
.aj-bonus-grid{grid-template-columns:repeat(2,minmax(0,1fr));gap:12px}
.aj-bonus-grid figure{height:114px}
.aj-bonus-grid figcaption{top:7px;left:7px;padding:3px 7px;font-size:16px}
.aj-bonus-grid .aj-bonus-card-copy{padding:9px 10px}
.aj-bonus-grid .aj-bonus-card-copy h4{font-size:21px;line-height:1.2}
.aj-bonus-grid .aj-bonus-card-copy p{font-size:19px;line-height:1.28}}
</style>`;
  const script = `<script>(function(){
    var box=document.getElementById('aj-game-bonus');
    box.querySelectorAll('.aj-bonus-group').forEach(function(group){
      var rail=group.querySelector('.aj-bonus-rail'), arrows=group.querySelector('.aj-bonus-arrows');
      if(!rail||!arrows)return;
      var buttons=arrows.querySelectorAll('button');
      function update(){arrows.hidden=rail.scrollWidth-rail.clientWidth<2;buttons[0].disabled=rail.scrollLeft<2;buttons[1].disabled=rail.scrollLeft+rail.clientWidth>=rail.scrollWidth-2;}
      buttons.forEach(function(button){button.addEventListener('click',function(){
        var next=rail.children[1],first=rail.children[0],stride=next.offsetLeft-first.offsetLeft;
        rail.scrollBy({left:Number(button.dataset.bonusDirection)*stride,behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth'});
      });});
      rail.addEventListener('scroll',update,{passive:true});window.addEventListener('resize',update);update();
    });
  })();</script>`;
  const sources = ['https://autojualan.biz.id','https://hajji.digital','http://127.0.0.1:5207'].flatMap(base=>assets.map(path=>base+'/'+path));
  return (html.slice(0,start)+section+script+html.slice(start))
    .replace('</head>',style+'</head>')
    .replace(/<meta http-equiv="Content-Security-Policy"[^>]*>/i, policy=>policy.replace('img-src data: ','img-src data: '+sources.join(' ')+' '));
}
