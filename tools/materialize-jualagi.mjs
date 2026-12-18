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
const renderBrandedPage = (html) => {
  const legacyHeroBoxes = [
    '6169a527-2885-1639-4bc6-4e04a6f3618b', // old navigation
    '38c979e5-eac3-ee79-df8f-0a1b8509ad60', // headline
    '65ce0abf-99dd-b28d-70a6-c719e929c000','ecf97975-244b-8bb6-7268-5f75338120cb','202fc31d-2423-7fd5-3f60-e276f0b105d7', // labels
    'abd97ca3-b128-e7e6-5657-c4996e65dd12', // tagline
    '09fff758-9982-b543-ee3f-fafc051a9ce5', // unfilled video
    'f60bab39-2be2-a0e5-bc57-e4c3503eb38f','e7a46976-9612-f3d3-4adb-5a769f005687', // legacy CTA and replay
  ].map(id => '#box'+id).join(',');
  const css = `<style id="hajji-brand-layout">
html{overflow-x:hidden;background:#0b0b0b;color-scheme:dark}
body{margin:0;background:#0b0b0b;font-family:system-ui,-apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif}
/* Keep the reference artwork and text geometry; use the native landing’s font stack. */
.main-page :is(h1,h2,h3,h4,h5,h6,p,li,a,button,label,summary,span,strong,small,del):not([class*="fa-"]){font-family:system-ui,-apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif!important}
.cvt-1568371626-main-page-background{background:#0b0b0b!important}
.main-page.page-section{filter:grayscale(1);background:#101010}
#box469b85d0-a229-3c04-0701-91c7e682c887>.cvt-1568371626-element-body{background:#101010!important}
.main-page .c19.c21{background:#242424!important;box-shadow:inset 0 0 0 1px #444!important}
#box17ed92ab-25ee-cdc4-c819-67f462144b1f>.cvt-1568371626-element-body{background:#111!important}
#hajji-brand-hero .checkout-note{margin:0 auto;color:#d7cec0;font:500 13px/1.45 system-ui,sans-serif;max-width:43ch}
#hajji-brand-hero .checkout-note strong{color:#f9f7f0}
@media(max-width:767px){html{scrollbar-width:none}html::-webkit-scrollbar{display:none}}
#hajji-brand-hero{
 display:grid;position:relative;z-index:10;box-sizing:border-box;gap:20px;
 padding:clamp(22px,6vw,80px) max(16px,calc((100% - 760px)/2)) clamp(26px,5vw,56px);
 padding-top:max(clamp(22px,6vw,80px),env(safe-area-inset-top));
 text-align:center;color:#f6f4ed;background:radial-gradient(ellipse at 50% 0,#252015 0%,#11100d 42%,#0b0b0b 75%);border-bottom:1px solid #3c3220;
 font:500 16px/1.45 system-ui,sans-serif;
}
#hajji-brand-hero *{box-sizing:border-box}
#hajji-brand-hero h1{margin:0;color:#efc46d;font:850 clamp(25px,6.9vw,59px)/1.12 system-ui,sans-serif;letter-spacing:-.035em;text-wrap:balance}
#hajji-brand-hero h1 span{display:block;margin-top:7px;color:#f6f4ed;font-size:.74em;line-height:1.22}
#hajji-brand-hero .benefits{display:flex;flex-wrap:wrap;justify-content:center;gap:8px;margin:0;padding:0;list-style:none}
#hajji-brand-hero .benefits li{padding:7px 10px;border:1px solid #6e552e;border-radius:999px;background:#221b12;color:#fff;font-size:clamp(10px,2.8vw,14px);font-weight:800;line-height:1.2}
#hajji-brand-hero .promise{margin:0;padding:12px 8px;border:1px solid #795e32;border-radius:12px;background:#201a12;color:#f4ce7e;font-weight:800;font-size:clamp(16px,4.7vw,22px)}
#hajji-brand-hero .promise small{display:block;margin-top:3px;font-size:12px;font-weight:500;color:#e2d9cb}
#hajji-brand-hero .video-slot{width:100%;aspect-ratio:16 / 9;margin:0;border:1px solid #795e32;border-radius:14px;background:#0e0e0e;overflow:hidden}
#hajji-brand-hero .video-slot :is(video,iframe){display:block;width:100%;height:100%;border:0}
#hajji-brand-hero button{justify-self:center;width:min(100%,410px);min-height:52px;border:0;border-radius:10px;padding:12px;background:#167443;color:#fff;font:850 16px/1.2 system-ui,sans-serif;cursor:pointer}
#hajji-brand-hero button:hover{background:#12643a}
#hajji-brand-hero button:focus-visible{outline:3px solid #fff;outline-offset:3px}
${legacyHeroBoxes},.whatsapp-container,.whatsapp-popup{display:none!important}
html #hajji-brand-hero~.main-page.page-section{z-index:0!important;margin-top:var(--hajji-brand-page-start,-58px)!important}
#hajji-brand-hero button:focus-visible{outline-color:#efc46d}
[data-hajji-legacy-action],a:has(> [data-hajji-legacy-action]){display:none!important}
</style>`;
  const hero = `<section id="hajji-brand-hero" aria-labelledby="hajji-brand-heading">
<h1 id="hajji-brand-heading">Solusi Cepat Punya Bisnis Digital<span>Tanpa Harus Buat Dari NOL</span></h1>
<ul class="benefits"><li>TANPA HARUS NGONTEN</li><li>TANPA HARUS JUALAN</li><li>TANPA NGEJAR2 ORANG</li></ul>
<p class="promise">Daftar, Aktifkan, Duit Datang<small>Komisi dari penjualan yang memenuhi syarat.</small></p>
<!-- Hero video slot remains empty until an approved asset is supplied. -->
<div id="autojualan-hero-video" class="video-slot" aria-hidden="true"></div>
<p class="checkout-note" id="hajji-checkout-note">Pendaftaran untuk <strong>AUTOJUALAN</strong>, dengan bonus Game Haji Digital. Rincian resmi dan harga berlaku ada di checkout. Katalog, lisensi, dan promo contoh di bawah bukan bagian dari paket.</p>
<button type="button" data-hajji-checkout="1" aria-describedby="hajji-checkout-note">Daftar AUTOJUALAN</button>
</section>`;
  const align = `<script>(() => {
 const hero=document.getElementById('hajji-brand-hero');
 const page=document.querySelector('.main-page.page-section');
 const first=document.getElementById('boxc52de7a4-202a-f79a-2a43-4a7eda9693a1');
 if(!hero||!page||!first)return;
 let pending=false;
 const align=()=>{
   if(pending)return;
   pending=true;
   requestAnimationFrame(()=>{
     pending=false;
     const bodyOffset=first.getBoundingClientRect().top-page.getBoundingClientRect().top;
     const current=parseFloat(getComputedStyle(page).marginTop)||0;
     const pagePosition=page.getBoundingClientRect().top+scrollY-current;
     const heroBottom=hero.getBoundingClientRect().bottom+scrollY;
     page.style.setProperty('--hajji-brand-page-start',Math.round(heroBottom+16-bodyOffset-pagePosition)+'px');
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
  // Neutralize all legacy purchase buttons, including nested buttons in outgoing links.
  // Keep the reference copy and non-purchase interactions intact.
  const noLegacyCheckout = (markup) => markup.replace(/<script\b[^>]*>[\s\S]*?<\/script>|<button\b([^>]*)>([\s\S]*?)<\/button>/gi,
    (match, attrs, inner) => {
      if (!attrs) return match;
      const label = inner.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim();
      return /\bdata-hajji-checkout\b/i.test(attrs) || /^(miliki sekarang juga|beli via whatsapp|daftar|replay webinar)$/i.test(label)
        ? '<button hidden data-hajji-legacy-action'+attrs.replace(/\sdata-hajji-checkout="[^"]*"/gi,'')+'>'+inner+'</button>' : match;
    }).replace(/<a\b[^>]*>/gi, tag => /\bdata-hajji-checkout\b/i.test(tag)
      ? tag.replace(/^<a\b/i,'<a hidden data-hajji-legacy-action').replace(/\sdata-hajji-checkout="[^"]*"/gi,'') : tag);
  return noLegacyCheckout(html.slice(0, bodyEnd) + align + html.slice(bodyEnd))
    .replace('</head>', css + '</head>').replace(mainStart, hero + mainStart);
};
// Update only the four cards immediately below the hero.
const replaceActivationSteps = (html) => {
  const steps = [
  [
    "boxc52de7a4-202a-f79a-2a43-4a7eda9693a1",
    "Bisa dijual kembali dengan lisensi personal",
    "Siapkan Kolam Nya"
  ],
  [
    "boxf903ffbf-6348-dd6c-e293-c4f1798553f0",
    "Bisa dijual kembali dengan lisensi PLR",
    "Aktifkan Sekarang"
  ],
  [
    "boxf5adb1eb-9dfa-966c-6d97-c20ba105dea2",
    "Bisa dijadikan bonus (affiliate atau produk lain) dengan lisensi personal",
    "Langsung Running"
  ],
  [
    "box603b7d89-8883-938e-bd50-7ef8951bb941",
    "Bisa dijadikan bonus (affiliate atau produk lain) dengan lisensi PLR",
    "Siap Terima Komisi"
  ]
];
  for (const [id, before, after] of steps) {
    const anchor = 'id="' + id + '"';
    const start = html.indexOf(anchor);
    const end = html.indexOf('</ul>', start);
    if (start < 0 || end < start || end - start > 1200) throw Error('Missing activation step: '+id);
    const section = html.slice(start,end);
    const phrase = '>' + before + '</span>';
    if (section.split(phrase).length !== 2) throw Error('Unexpected activation step copy: '+id);
    html = html.slice(0,start) + section.replace(phrase,'>' + after + '</span>') + html.slice(end);
  }
  return html;
};
// Rename visitor-facing copy only; IDs, bundle URLs, script text, and CSS stay intact.
const rebrandReferenceCopy = (html) => {
  const brand = () => /\bjual[\s\u00a0-]*agi(?:[\s\u00a0]+6(?:[.,]0)?\b)?\b/gi;
  const textOnly = (content) => content.replace(/<[^>]*>/g, '').replace(/&(?:nbsp|#160);/gi, ' ').replace(/\s+/g, ' ').trim();
  const copyRules = [
    [/grand launching|penjualan .+ditutup/i, 'Cek penawaran AUTOJUALAN yang berlaku di checkout.'],
    [/lisensi whitelabel|70 produk digital|50 produk digital/i, 'AUTOJUALAN membantu menyiapkan dan menjadwalkan konten promosi untuk Status WhatsApp atau Threads.'],
    [/diskon 50%|kupon diskon|harga sangat rendah|100rban/i, 'Cek harga, kupon, dan rincian paket AUTOJUALAN di checkout.'],
    [/elementor kit|wordpress plugin/i, 'Bank Konten AUTOJUALAN'],
    [/dalam angka dan statistik/i, 'Kenali cara kerja AUTOJUALAN'],
    [/4500 user|4\.500 user/i, 'Mulai dari audiens yang sudah melihat Status WhatsApp atau mengikuti Threads kamu.'],
    [/tahun 2019|5 tahun lamanya/i, 'Hubungkan satu kanal dan cek jadwalnya sebelum promosi diaktifkan.'],
    [/200 jam|35\.000 file|10 terabytes/i, 'Lihat bahan promosi, jadwal, dan komisi yang tercatat di lobi AUTOJUALAN.'],
    [/marketing plan canvas|file camtasia|seluruh kontennya boleh anda edit/i, 'Buka Bank Konten AUTOJUALAN untuk melihat bahan promosi yang tersedia.'],
    [/sistem lms|membership dan lms|template desain|template copywriting/i, 'Konten, jadwal, dan komisi bisa dicek dari lobi member AUTOJUALAN.'],
    [/dijamin|hasil pengalaman dan riset|laris manis/i, 'Promosi berjalan setelah kamu memberi izin. Komisi mengikuti penjualan yang memenuhi syarat.'],
    [/penjelasan tentang lisensi/i, 'Penjelasan program AUTOJUALAN'],
    [/special bonus/i, 'Bonus member AUTOJUALAN: Game Haji Digital.'],
    [/harga yang sangat murah|simak video demo/i, 'Kenali fitur promosi AUTOJUALAN sebelum mendaftar.'],
    [/seluruh produk|seluruh marketing tool|panduan tutorial/i, 'Fitur promosi AUTOJUALAN'],
  ];
  const skip = (token) => /^<(?:script|style)\b|^<!--/i.test(token);
  const rewriteText = (htmlText, substitute) => htmlText.replace(/<[^>]*>|[^<]+/g, (part) => part.startsWith('<') ? part : substitute(part));
  return html.replace(/<script\b[^>]*>[\s\S]*?<\/script>|<style\b[^>]*>[\s\S]*?<\/style>|<!--[\s\S]*?-->|<(p|li|h[1-6])\b([^>]*)>([\s\S]*?)<\/\1>|<meta\b[^>]*>|<[^>]*>|[^<]+/gi,
    (token, tag, attrs, inner) => {
      if (skip(token)) return token;
      if (tag && brand().test(textOnly(inner))) {
        const clean = textOnly(inner);
        const rule = copyRules.find(([pattern]) => pattern.test(clean));
        if (!rule) return '<' + tag + attrs + '>' + rewriteText(inner, text => text.replace(brand(), 'AUTOJUALAN')) + '</' + tag + '>';
        let inserted = false;
        const updated = rewriteText(inner, text => {
          if (!text.trim()) return text;
          if (inserted) return '';
          inserted = true;
          return rule[1];
        });
        return '<' + tag + attrs + '>' + updated + '</' + tag + '>';
      }
      if (/^<meta\b/i.test(token) && /(?:name|property)="(?:application-name|title|og:title|twitter:title|description|og:description|twitter:description)"/i.test(token)) {
        const description = /description"/i.test(token);
        return token.replace(/\bcontent="[^"]*"/i, 'content="' + (description ? 'AUTOJUALAN membantu promosi terjadwal di Status WhatsApp atau Threads. Bonus Game Haji Digital.' : 'AUTOJUALAN') + '"');
      }
      if (token.startsWith('<')) return token;
      return token.replace(brand(), 'AUTOJUALAN').replace('AUTOJUALAN - SPECIAL GRAND LAUNCHING','AUTOJUALAN');
    });
};
// The first “Apa itu” description is a separate box from the FAQ.
const updateAboutAutojualan = (html) => {
  const start = html.indexOf('id="box1faba56b-b344-8d1e-0697-c754d9727cd9"');
  const end = html.indexOf('</p>', start);
  if (start === -1 || end === -1 || end - start > 1100) throw Error('Missing Autojualan introduction');
  const box = html.slice(start, end);
  const previous = '>AUTOJUALAN membantu menyiapkan dan menjadwalkan konten promosi untuk Status WhatsApp atau Threads.</span>';
  if (box.split(previous).length !== 2) throw Error('Unexpected Autojualan introduction copy');
  return html.slice(0, start) + box.replace(previous, '>AUTOJUALAN adalah program untuk membantu Anda mengelola program afiliasi, mengurus kolam Anda, mendatangkan traffic ke kolam Anda, dan berpromosi untuk Anda agar Anda bisa mendapatkan komisi dari program ini.</span>') + html.slice(end);
};
const html = renderBrandedPage(updateAboutAutojualan(rebrandReferenceCopy(replaceActivationSteps(snapshot.html)))
  // Relative assets are served on either production alias. Leave the sandbox and all other CSP directives intact.
  .replace(/<meta http-equiv="Content-Security-Policy"[^>]*>/i, (policy) =>
    policy.replaceAll('https://hajji.digital http://127.0.0.1:5207', 'https://hajji.digital https://autojualan.biz.id/jualagi-assets/ http://127.0.0.1:5207'))
  .replace(/<script\s+src="\.\/jualagi-assets\/external\/2b0c71283684a80b19\.js"[^>]*><\/script>/gi, '')
  .replace(/(<[a-z][^>]* class=")([^"]*\bpresto-player\b[^"]*)"/gi, (_all, open, names) => open + names.replace(/\bpresto-player\b/g, 'media-placeholder') + '"')
  .replace(/<div class="play-overlay\s*">\s*<button[^>]*><\/button>\s*<\/div>/gi, ''));
await fs.writeFile(new URL('public/jualagi-reference.html',root),html);
console.log('Jualagi layout and '+files.length+' local style/font/runtime files ready. No network media.');
