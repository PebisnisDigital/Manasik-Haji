import fs from 'node:fs/promises';
import { gunzipSync } from 'node:zlib';
const root = new URL('../', import.meta.url);
const parts = (await fs.readdir(new URL('./', import.meta.url))).filter(name => /^jualagi-reference\.part-\d{2}$/.test(name)).sort();
if (!parts.length) throw Error('Missing local Jualagi snapshot');
const compressed = Buffer.concat(await Promise.all(parts.map(name => fs.readFile(new URL(name, import.meta.url)))));
const snapshot = JSON.parse(gunzipSync(compressed));
const files = Object.entries(snapshot.files);
if (typeof snapshot.html !== 'string' || !snapshot.html.includes('hajji-review-start-checkout')) throw Error('Invalid review snapshot');
await Promise.all(files.map(async ([name,base64]) => {
  if (!/^(assets|external|webfonts)\/[a-zA-Z0-9_.-]+\.(?:css|js|woff2?|ttf|eot|otf)$/i.test(name)) throw Error('Unexpected snapshot asset');
  const out = new URL('public/jualagi-assets/'+name,root);
  await fs.mkdir(new URL('./',out),{recursive:true});
  await fs.writeFile(out,Buffer.from(base64,'base64'));
}));
const headerlessCss = '<style id="hajji-hide-reference-navigation">#box6169a527-2885-1639-4bc6-4e04a6f3618b{display:none!important}.main-page.page-section{margin-top:-89px!important}@media(max-width:959px){.main-page.page-section{margin-top:-58px!important}}</style>';
const heroCopyCss = '<style id="hajji-hero-copy">#box65ce0abf-99dd-b28d-70a6-c719e929c000 span,#boxecf97975-244b-8bb6-7268-5f75338120cb span,#box202fc31d-2423-7fd5-3f60-e276f0b105d7 span{font-size:clamp(11px,1.36vw,18px)!important;font-weight:750!important;white-space:nowrap}#boxabd97ca3-b128-e7e6-5657-c4996e65dd12 .hajji-commission-note{display:block;font:550 11px/1.2 system-ui,sans-serif;color:#fff;margin-top:1px}#boxabd97ca3-b128-e7e6-5657-c4996e65dd12 p{line-height:1.12!important;transform:translateY(-4px)}@media(max-width:959px){#box65ce0abf-99dd-b28d-70a6-c719e929c000 span,#boxecf97975-244b-8bb6-7268-5f75338120cb span,#box202fc31d-2423-7fd5-3f60-e276f0b105d7 span{font-size:11.5px!important}#boxabd97ca3-b128-e7e6-5657-c4996e65dd12 .hajji-commission-note{font-size:9px}}</style>';
const changes = [
  ['>Solusi Cepat Memiliki 70 Produk Digital</span><span','>Solusi Cepat Punya Bisnis Digital</span><br><span'],
  ['> Tanpa Harus Membuatnya dari NOL</span>','>Tanpa Harus Buat Dari NOL</span>'],
  ['>Bisa dijual kembali</span>','>TANPA HARUS NGONTEN</span>'],
  ['>Bisa Jadi Bonus</span>','>TANPA HARUS JUALAN</span>'],
  ['>Bisa Jadi Lead Magnet</span>','>TANPA NGEJAR2 ORANG</span>'],
  ['>GRATIS UPDATE KELAS SETIAP BULAN 10 PRODUK BARU</span>','>Daftar, Aktifkan, Duit Datang</span><small class="hajji-commission-note">Komisi dari penjualan yang memenuhi syarat.</small>']
];
let updatedCopy = snapshot.html;
for(const [before,after] of changes){
  if (updatedCopy.split(before).length !== 2) throw Error('Unexpected hero copy: '+before);
  updatedCopy = updatedCopy.replace(before,after);
}
const renderMobileHero = (html) => {
  const legacyHeroBoxes = [
    '38c979e5-eac3-ee79-df8f-0a1b8509ad60', // headline
    '65ce0abf-99dd-b28d-70a6-c719e929c000','ecf97975-244b-8bb6-7268-5f75338120cb','202fc31d-2423-7fd5-3f60-e276f0b105d7', // labels
    'abd97ca3-b128-e7e6-5657-c4996e65dd12', // tagline
    '09fff758-9982-b543-ee3f-fafc051a9ce5', // unfilled video
    'f60bab39-2be2-a0e5-bc57-e4c3503eb38f','e7a46976-9612-f3d3-4adb-5a769f005687', // legacy CTA and replay
  ].map(id => '#box'+id).join(',');
  const css = `<style id="hajji-mobile-layout">
#hajji-mobile-hero{display:none}
@media(max-width:767px){
html{overflow-x:hidden;scrollbar-width:none}
html::-webkit-scrollbar{display:none}
body{margin:0}
#hajji-mobile-hero{
 display:grid;position:relative;z-index:10;box-sizing:border-box;gap:20px;
 padding:clamp(22px,7vw,50px) max(16px,calc((100% - 520px)/2)) 26px;
 padding-top:max(clamp(22px,7vw,50px),env(safe-area-inset-top));
 text-align:center;color:#f9f8ff;background:radial-gradient(ellipse at top,#26203d 0%,#141326 62%);
 font:500 16px/1.45 system-ui,sans-serif;
}
#hajji-mobile-hero *{box-sizing:border-box}
#hajji-mobile-hero h1{margin:0;color:#ffc529;font:850 clamp(25px,6.9vw,40px)/1.12 system-ui,sans-serif;letter-spacing:-.035em;text-wrap:balance}
#hajji-mobile-hero h1 span{display:block;margin-top:7px;color:#f9f8ff;font-size:.74em;line-height:1.22}
#hajji-mobile-hero .benefits{display:flex;flex-wrap:wrap;justify-content:center;gap:8px;margin:0;padding:0;list-style:none}
#hajji-mobile-hero .benefits li{padding:7px 10px;border:1px solid #69578e;border-radius:999px;background:#302448;color:#fff;font-size:clamp(10px,2.8vw,12px);font-weight:800;line-height:1.2}
#hajji-mobile-hero .promise{margin:0;padding:12px 8px;border:1px solid #376a52;border-radius:12px;background:#19382d;color:#ebfff2;font-weight:800;font-size:clamp(16px,4.7vw,22px)}
#hajji-mobile-hero .promise small{display:block;margin-top:3px;font-size:12px;font-weight:500;color:#cee9d9}
#hajji-mobile-hero button{width:100%;min-height:52px;border:0;border-radius:10px;padding:12px;background:#ffc529;color:#261b00;font:850 16px/1.2 system-ui,sans-serif;cursor:pointer}
#hajji-mobile-hero button:focus-visible{outline:3px solid #fff;outline-offset:3px}
${legacyHeroBoxes},.whatsapp-container,.whatsapp-popup{display:none!important}
html #hajji-mobile-hero~.main-page.page-section{z-index:0!important;margin-top:var(--hajji-mobile-page-start,-58px)!important}
}
</style>`;
  const hero = `<section id="hajji-mobile-hero" aria-labelledby="hajji-mobile-heading">
<h1 id="hajji-mobile-heading">Solusi Cepat Punya Bisnis Digital<span>Tanpa Harus Buat Dari NOL</span></h1>
<ul class="benefits"><li>TANPA HARUS NGONTEN</li><li>TANPA HARUS JUALAN</li><li>TANPA NGEJAR2 ORANG</li></ul>
<p class="promise">Daftar, Aktifkan, Duit Datang<small>Komisi dari penjualan yang memenuhi syarat.</small></p>
<button type="button" data-hajji-checkout="1">MILIKI SEKARANG JUGA</button>
</section>`;
  const align = `<script>(() => {
 const media=matchMedia('(max-width:767px)');
 const hero=document.getElementById('hajji-mobile-hero');
 const page=document.querySelector('.main-page.page-section');
 const first=document.getElementById('boxc52de7a4-202a-f79a-2a43-4a7eda9693a1');
 if(!hero||!page||!first)return;
 let pending=false;
 const align=()=>{
   if(pending)return;
   pending=true;
   requestAnimationFrame(()=>{
     pending=false;
     if(!media.matches)return;
     const bodyOffset=first.getBoundingClientRect().top-page.getBoundingClientRect().top;
     const current=parseFloat(getComputedStyle(page).marginTop)||0;
     const pagePosition=page.getBoundingClientRect().top+scrollY-current;
     const heroBottom=hero.getBoundingClientRect().bottom+scrollY;
     page.style.setProperty('--hajji-mobile-page-start',Math.round(heroBottom+16-bodyOffset-pagePosition)+'px');
   });
 };
 if(typeof ResizeObserver==='function'){
   const observer=new ResizeObserver(align);
   for(const el of [hero,page,first])observer.observe(el);
 }
 addEventListener('resize',align);
 addEventListener('load',align);
 align();
})();</script>`;
  const mainStart = '<div class="main-page page-section funnel-entry-page">';
  if (html.split(mainStart).length !== 2) throw Error('Unexpected Jualagi page structure');
  const bodyEnd = html.lastIndexOf('</body>');
  if (bodyEnd === -1) throw Error('Missing Jualagi document end');
  return (html.slice(0, bodyEnd) + align + html.slice(bodyEnd))
    .replace('</head>', css + '</head>').replace(mainStart, hero + mainStart);
};
const html = renderMobileHero(updatedCopy
  .replace('</head>', headerlessCss + heroCopyCss + '</head>')
  .replace(/<script\s+src="\.\/jualagi-assets\/external\/2b0c71283684a80b19\.js"[^>]*><\/script>/gi, '')
  .replace(/(<[a-z][^>]* class=")([^"]*\bpresto-player\b[^"]*)"/gi, (_all, open, names) => open + names.replace(/\bpresto-player\b/g, 'media-placeholder') + '"')
  .replace(/<div class="play-overlay\s*">\s*<button[^>]*><\/button>\s*<\/div>/gi, ''));
await fs.writeFile(new URL('public/jualagi-reference.html',root),html);
console.log('Jualagi layout and '+files.length+' local style/font/runtime files ready. No network media.');
