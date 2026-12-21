import { parse } from 'parse5';
import { renderDirectHome } from './autojualan-direct.mjs';
import fs from 'node:fs/promises';
import { gunzipSync } from 'node:zlib';
import { bonusLayout, renderGameBonus } from './jualagi-game-bonus.mjs';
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
.cvt-1568371626-main-page-background{background:#0b0b0b!important}
.main-page.page-section{background:#101010}
/* Split the reference's single long white backdrop without disturbing the six positioned cards. */
#box9b920d7c-6ff9-229d-1166-7dca62338c39{--hajji-intro-panel-height:1768px;--hajji-how-panel-start:1811px}
#box9b920d7c-6ff9-229d-1166-7dca62338c39>.cvt-1568371626-element-body{background:#ffffff!important;height:var(--hajji-intro-panel-height)!important;bottom:auto!important;border-bottom-left-radius:20px!important;border-bottom-right-radius:20px!important}
#box9b920d7c-6ff9-229d-1166-7dca62338c39::after{content:"";position:absolute;inset:var(--hajji-how-panel-start) 0 0;background:#ffffff;border-radius:28px 20px 20px 20px;pointer-events:none}
#box1faba56b-b344-8d1e-0697-c754d9727cd9{top:3795px!important}
@media(max-width:959px){
 #box9b920d7c-6ff9-229d-1166-7dca62338c39{--hajji-intro-panel-height:1193px;--hajji-how-panel-start:1223px}
 #box1faba56b-b344-8d1e-0697-c754d9727cd9{top:2818px!important;transform-origin:-42px -2818px!important}
}
/* Use pure white on the existing light cards, including the retained how-it-works boxes. */
.main-page.page-section>.cvt-1568371626-box>.cvt-1568371626-element-body:is(.c37,.c46,.c48,.c52){background-color:#ffffff!important}
/* Keep the introduction copy dark on its white card, without recoloring other sections. */
#box1faba56b-b344-8d1e-0697-c754d9727cd9 :is(p,p *){color:#171717!important}
.main-page.page-section>.cvt-1568371626-box:not(:is(#boxc52de7a4-202a-f79a-2a43-4a7eda9693a1,#boxf903ffbf-6348-dd6c-e293-c4f1798553f0,#boxf5adb1eb-9dfa-966c-6d97-c20ba105dea2,#box603b7d89-8883-938e-bd50-7ef8951bb941)){filter:grayscale(1)}
#box469b85d0-a229-3c04-0701-91c7e682c887>.cvt-1568371626-element-body{background:#101010!important}
.main-page .c19.c21{background:#242424!important;box-shadow:inset 0 0 0 1px #444!important}
#box17ed92ab-25ee-cdc4-c819-67f462144b1f>.cvt-1568371626-element-body{background:#111!important}
@media(max-width:767px){html{scrollbar-width:none}html::-webkit-scrollbar{display:none}}
#hajji-brand-hero{
 display:grid;position:relative;z-index:10;box-sizing:border-box;gap:20px;
 padding:clamp(22px,6vw,80px) max(16px,calc((100% - 760px)/2)) clamp(26px,5vw,56px);
 padding-top:max(clamp(22px,6vw,80px),env(safe-area-inset-top));
 text-align:center;color:#ffffff;background:#0b0b0b;border-bottom:1px solid #2b2b2b;
 font:500 16px/1.45 system-ui,sans-serif;
}
#hajji-brand-hero *{box-sizing:border-box}
#hajji-brand-hero h1{margin:0;color:#ffde59;font:850 clamp(19px,6.1vw,53px)/1.12 system-ui,sans-serif;letter-spacing:-.025em;text-wrap:balance}
#hajji-brand-hero h1 span{display:block;margin-top:6px;color:#ffffff;font-size:.82em;line-height:1.15}
#hajji-brand-hero h1 .hero-title-main{color:inherit;font-size:1em}
#hajji-brand-hero .benefits{display:flex;flex-wrap:wrap;justify-content:center;gap:8px;margin:0;padding:0;list-style:none}
#hajji-brand-hero .benefits li{padding:7px 10px;border:1px solid #6c6c6c;border-radius:999px;background:#151515;color:#fff;font-size:clamp(10px,2.8vw,14px);font-weight:800;line-height:1.2}
#hajji-brand-hero .promise{margin:0;padding:12px 8px;border:1px solid #6c6c6c;border-radius:12px;background:#151515;color:#ffde59;font-weight:800;font-size:clamp(16px,4.7vw,22px)}
#hajji-brand-hero .promise small{display:block;margin-top:3px;font-size:12px;font-weight:500;color:#f5f5f5}
#hajji-brand-hero .video-slot{width:100%;aspect-ratio:16 / 9;margin:0;border:1px solid #6c6c6c;border-radius:14px;background:#0e0e0e;overflow:hidden}
#hajji-brand-hero .video-slot :is(video,iframe){display:block;width:100%;height:100%;border:0}

#hajji-brand-hero .aj-motion-demo{position:relative;min-width:0;padding:clamp(8px,2vw,18px);margin:0;background:#101010;border:1px solid #474747;border-radius:14px;text-align:left}
.aj-motion-demo #aj-demo-heading{margin:0 0 7px;color:#ffde59;font:800 clamp(10px,1.8vw,13px)/1.2 var(--aj-heading-font,system-ui);letter-spacing:.13em}
.aj-motion-demo input{position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%)}
.aj-motion-demo .aj-demo-stage{overflow:hidden;border-radius:9px;background:#181818}
.aj-motion-demo .aj-demo-scene{display:none;grid-template-columns:minmax(0,1.55fr) minmax(0,1fr);align-items:center;gap:clamp(8px,2vw,20px);padding:clamp(6px,1.6vw,14px);margin:0}
.aj-motion-demo .aj-demo-screen{overflow:hidden;aspect-ratio:16/9;position:relative;border:1px solid #575757;border-radius:8px;background:#080808}
.aj-motion-demo img{position:absolute;inset:0;width:100%;height:100%;object-fit:contain}
.aj-motion-demo figcaption{min-width:0;display:grid;gap:.35rem;color:#fff;line-height:1.32}
.aj-motion-demo figcaption strong{color:#ffde59;font:850 clamp(15px,3vw,32px)/1.12 var(--aj-heading-font,system-ui)}
.aj-motion-demo figcaption span{font-size:clamp(11px,2vw,16px)}
.aj-motion-demo .aj-demo-head{display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:6px;min-height:38px}
.aj-motion-demo .aj-demo-head #aj-demo-heading{margin:0}
.aj-motion-demo .aj-demo-head button{appearance:none;background:transparent;color:#ffde59;border:1px solid #626262;border-radius:7px;padding:4px 8px;min-height:36px;font:750 12px/1.1 var(--aj-body-font,system-ui);cursor:pointer}
.aj-motion-demo .aj-demo-head button[hidden]{display:none}
.aj-motion-demo .aj-demo-head button:focus-visible{outline:2px solid #ffde59;outline-offset:2px}
.aj-motion-demo.is-playing #aj-demo-heading::before{content:"";display:inline-block;width:6px;height:6px;margin-right:6px;vertical-align:.18em;border-radius:50%;background:#ffde59;animation:aj-demo-signal 1.25s ease-in-out infinite alternate}
@keyframes aj-demo-signal{from{opacity:.45}to{opacity:1}}
@media(prefers-reduced-motion:reduce){.aj-motion-demo.is-playing #aj-demo-heading::before{animation:none}}
.aj-motion-demo .aj-demo-controls{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:5px;margin-top:7px}
.aj-motion-demo label{min-height:44px;display:flex;align-items:center;justify-content:center;gap:.34em;padding:3px;border-radius:7px;border:1px solid #626262;color:#fff;font:750 clamp(10px,2vw,14px)/1.2 var(--aj-body-font,system-ui);cursor:pointer;text-align:center}
#aj-demo-0:checked~.aj-demo-stage .aj-demo-scene-0{display:grid}
#aj-demo-0:checked~.aj-demo-controls label[for="aj-demo-0"]{color:#111;background:#ffde59;border-color:#ffde59}
#aj-demo-0:focus-visible~.aj-demo-controls label[for="aj-demo-0"]{outline:2px solid #fff;outline-offset:2px}
#aj-demo-1:checked~.aj-demo-stage .aj-demo-scene-1{display:grid}
#aj-demo-1:checked~.aj-demo-controls label[for="aj-demo-1"]{color:#111;background:#ffde59;border-color:#ffde59}
#aj-demo-1:focus-visible~.aj-demo-controls label[for="aj-demo-1"]{outline:2px solid #fff;outline-offset:2px}
#aj-demo-2:checked~.aj-demo-stage .aj-demo-scene-2{display:grid}
#aj-demo-2:checked~.aj-demo-controls label[for="aj-demo-2"]{color:#111;background:#ffde59;border-color:#ffde59}
#aj-demo-2:focus-visible~.aj-demo-controls label[for="aj-demo-2"]{outline:2px solid #fff;outline-offset:2px}
@media(prefers-reduced-motion:no-preference){
.aj-motion-demo .aj-demo-scene{animation:aj-demo-in .42s cubic-bezier(.2,.7,.2,1) both}
@keyframes aj-demo-in{from{opacity:.55;transform:translateY(7px)}to{opacity:1;transform:translateY(0)}}
}
#hajji-brand-hero .aj-hero-steps{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:7px;max-width:680px;width:100%;justify-self:center;margin:0;padding:0;list-style:none}
#hajji-brand-hero .aj-hero-steps li{display:grid;place-items:center;min-height:34px;padding:6px 8px;border:1px solid #6c6c6c;border-radius:8px;background:#151515;color:#ffde59;font:750 clamp(11px,1.7vw,14px)/1.25 system-ui,sans-serif}
@media(max-width:600px){#hajji-brand-hero .aj-hero-steps{grid-template-columns:repeat(2,minmax(0,1fr))}}
#hajji-brand-hero button[data-hajji-checkout]{justify-self:center;width:min(100%,520px);min-height:66px;border:1px solid #ffde59;border-radius:12px;padding:14px 18px;background:#ffde59;color:#111111;box-shadow:0 0 28px #ffde5948,inset 0 1px 0 #ffde59;font:900 clamp(17px,4.5vw,23px)/1.2 system-ui,sans-serif;cursor:pointer}
#hajji-brand-hero button[data-hajji-checkout]:hover{background:#ffeb8a;box-shadow:0 0 32px #ffde5969}
#hajji-brand-hero button[data-hajji-checkout]:focus-visible{outline:3px solid #fff;outline-offset:3px}
${legacyHeroBoxes},.whatsapp-container,.whatsapp-popup{display:none!important}
html #hajji-brand-hero~.main-page.page-section{z-index:0!important;margin-top:var(--hajji-brand-page-start,-58px)!important}
#hajji-brand-hero button[data-hajji-checkout]:focus-visible{outline-color:#ffde59}
/* The shared image is a reference example, not an Autojualan testimonial. */
#box13265836-56a0-ed8b-e3e6-f1e760b715ab div[class^="cvt-1568371626-carouselImage"],#boxef72c34d-59b4-ba55-53d5-d9cab9422366 div[class^="cvt-1568371626-carouselImage"],#box1d732eed-c613-8331-2cae-73ef0a96f9c0 div[class^="cvt-1568371626-carouselImage"]{position:relative}
/* A real placeholder image must not inherit Convertri's hidden lazy background fallback. */
.main-page img[data-hajji-square-photo]{visibility:visible!important;opacity:1!important}
.main-page img[data-hajji-square-photo="slot"]{display:block!important;position:absolute!important;inset:0;width:100%!important;height:100%!important;object-fit:cover;z-index:1}
/* Retain measurable anchors for the positioned reference canvas without showing the old cards. */
.main-page [data-aj-retired-step],.main-page [data-aj-retired-step] *{visibility:hidden!important;pointer-events:none!important}
.main-page [data-aj-retired-step]{height:80px!important}
@media(max-width:959px){
 .main-page [data-aj-retired-step]{height:68px!important}
 .main-page #boxc52de7a4-202a-f79a-2a43-4a7eda9693a1{top:877px!important;transform-origin:-12px -877px!important}
 .main-page #boxf903ffbf-6348-dd6c-e293-c4f1798553f0{top:957px!important;transform-origin:-12px -957px!important}
 .main-page #boxf5adb1eb-9dfa-966c-6d97-c20ba105dea2{top:1037px!important;transform-origin:-12px -1037px!important}
 .main-page #box603b7d89-8883-938e-bd50-7ef8951bb941{top:1117px!important;transform-origin:-12px -1117px!important}
}
.main-page.page-section>:is(#box19e45a12-84e3-2668-cc28-32a25803c221,#box042382ff-58b0-8a10-c281-273c8d671e2e,#box542d76b8-523a-4f36-7e3a-4cf0fe1ad1a4){filter:none!important}
.main-page img[data-hajji-square-photo]{filter:none!important}
[data-hajji-legacy-action],a:has(> [data-hajji-legacy-action]){display:none!important}
</style>`;
  const hero = `<section id="hajji-brand-hero" aria-labelledby="hajji-brand-heading">
<h1 id="hajji-brand-heading">SOLUSI CEPAT<span class="hero-title-main">MEMBANGUN KOLAM UANG</span><span>SEBAGAI ASET DIGITAL</span></h1>
<ul class="benefits"><li>TANPA HARUS NGONTEN</li><li>TANPA HARUS JUALAN</li><li>TANPA NGEJAR2 ORANG</li></ul>
<p class="promise">Daftar, Aktifkan, Duit Datang<small>Komisi dari penjualan yang memenuhi syarat.</small></p>
<section id="autojualan-hero-video" class="aj-motion-demo" aria-labelledby="aj-demo-heading"><div class="aj-demo-head"><p id="aj-demo-heading">CUPLIKAN AREA MEMBER</p><button type="button" data-aj-demo-play hidden>Jeda</button></div>
<input type="radio" name="aj-demo-step" id="aj-demo-0" aria-label="Pilih kanal" checked><input type="radio" name="aj-demo-step" id="aj-demo-1" aria-label="Hubungkan"><input type="radio" name="aj-demo-step" id="aj-demo-2" aria-label="Pantau">
<div class="aj-demo-stage"><figure class="aj-demo-scene aj-demo-scene-0"><div class="aj-demo-screen"><img src="./lp3-media/autojualan-lobi.webp" alt="Lobi AUTOJUALAN dengan loket WA Status dan Threads" decoding="async"></div><figcaption><strong>Pilih kanal</strong><span>Status WhatsApp atau Threads.</span></figcaption></figure><figure class="aj-demo-scene aj-demo-scene-1"><div class="aj-demo-screen"><img src="./lp3-media/autojualan-aktivasi.webp" alt="Tampilan aktivasi di area member" decoding="async" loading="lazy"></div><figcaption><strong>Hubungkan</strong><span>Sambungkan akun, lalu aktifkan.</span></figcaption></figure><figure class="aj-demo-scene aj-demo-scene-2"><div class="aj-demo-screen"><img src="./lp3-media/panel-autojualan.webp" alt="Tampilan panel AUTOJUALAN" decoding="async" loading="lazy"></div><figcaption><strong>Pantau</strong><span>Cek promosi di panel AUTOJUALAN.</span></figcaption></figure></div>
<div class="aj-demo-controls"><label for="aj-demo-0"><span aria-hidden="true">01</span> Pilih kanal</label><label for="aj-demo-1"><span aria-hidden="true">02</span> Hubungkan</label><label for="aj-demo-2"><span aria-hidden="true">03</span> Pantau</label></div></section>
<ul class="aj-hero-steps" aria-label="Langkah AUTOJUALAN"><li>Siapkan Kolam Nya</li><li>Aktifkan Sekarang</li><li>Langsung Running</li><li>Siap Terima Komisi</li></ul>
<button type="button" data-hajji-checkout="1">Daftar AUTOJUALAN</button>
</section>`;
  const motion = `<script>(() => {
 const demo=document.querySelector('.aj-motion-demo');
 if(!demo)return;
 const frames=[...demo.querySelectorAll('input[type="radio"]')];
 const control=demo.querySelector('[data-aj-demo-play]');
 if(frames.length!==3||!control)return;
 const preference=window.matchMedia('(prefers-reduced-motion: reduce)');
 if(preference.matches)return;
 let index=Math.max(0,frames.findIndex(frame=>frame.checked));
 let run=true,visible=false,timer;
 control.hidden=false;
 const clear=()=>clearTimeout(timer);
 const refresh=()=>{
   clear();
   const playing=run&&visible&&!document.hidden&&!preference.matches;
   demo.classList.toggle('is-playing',playing);
   control.textContent=run?'Jeda':index===frames.length-1?'Putar ulang':'Putar';
   if(playing)timer=setTimeout(()=>{
     if(index<frames.length-1){
       index++;
       frames[index].checked=true;
       refresh();
     }else{
       run=false;
       refresh();
     }
   },2800);
 };
 const stop=()=>{run=false;refresh();};
 demo.querySelector('.aj-demo-controls').addEventListener('click',stop);
 for(const frame of frames){
   frame.addEventListener('focus',stop);
   frame.addEventListener('change',()=>{
     index=frames.indexOf(frame);
     stop();
   });
 }
 control.addEventListener('click',()=>{
   if(run){stop();return;}
   if(index===frames.length-1){index=0;frames[0].checked=true;}
   run=true;
   refresh();
 });
 document.addEventListener('visibilitychange',refresh);
 preference.addEventListener?.('change',()=>{control.hidden=preference.matches;if(preference.matches)stop();else refresh();});
 if(typeof IntersectionObserver==='function'){
   new IntersectionObserver(([entry])=>{visible=entry.isIntersecting;refresh();},{threshold:0.2}).observe(demo);
 }else{visible=true;refresh();}
})();</script>`;
  const align = `<script>(() => {
 const hero=document.getElementById('hajji-brand-hero');
 const page=document.querySelector('.main-page.page-section');
 const faq=document.getElementById('faq');
 const retired=[...document.querySelectorAll('[data-aj-retired-step]')];
 if(!hero||!page||retired.length!==4)return;
 let pending=false;
 const align=()=>{
   if(pending)return;
   pending=true;
   requestAnimationFrame(()=>{
     pending=false;
     const bodyOffset=Math.max(...retired.map(el=>el.getBoundingClientRect().bottom))-page.getBoundingClientRect().top;
     const current=parseFloat(getComputedStyle(page).marginTop)||0;
     const pagePosition=page.getBoundingClientRect().top+scrollY-current;
     const heroBottom=hero.getBoundingClientRect().bottom+scrollY;
     page.style.setProperty('--hajji-brand-page-start',Math.round(heroBottom+16-bodyOffset-pagePosition)+'px');
     // The legacy canvas is absolute; reserve its space before the flow-based FAQ.
     if(faq) faq.style.marginTop=Math.max(0,Math.round(page.getBoundingClientRect().bottom-hero.getBoundingClientRect().bottom))+'px';
   });
 };
 if(typeof ResizeObserver==='function'){
   const observer=new ResizeObserver(align);
   for(const el of [hero,page,...retired])observer.observe(el);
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
  return noLegacyCheckout(html.slice(0, bodyEnd) + align + motion + html.slice(bodyEnd))
    .replace('</head>', css + '</head>').replace(mainStart, hero + mainStart)
    .replace(/<meta http-equiv="Content-Security-Policy"[^>]*>/i,policy => {
      const paths = ["/lp3-media/autojualan-lobi.webp","/lp3-media/autojualan-aktivasi.webp","/lp3-media/panel-autojualan.webp"];
      const origins = ['https://autojualan.biz.id','https://hajji.digital','http://127.0.0.1:5207'];
      return policy.replace(/img-src data:(?=[ ;])/, 'img-src data: '+origins.flatMap(origin=>paths.map(path=>origin+path)).join(' '));
    });
};
// Retire the reference cards now that the activation steps live in the hero.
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
    html = html.slice(0,start) + section.replace(anchor,anchor+' aria-hidden="true" data-aj-retired-step').replace(phrase,'></span>') + html.slice(end);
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
  // Remove only the crossed-out heading, not the About paragraph or the later FAQ.
  const heading = html.indexOf('id="box68d722c8-8103-3ec5-b5b8-12b84d5080f3">');
  const headingStart = html.lastIndexOf('<div class=', heading);
  const headingEnd = html.indexOf('<div class=" cvt-1568371626-box', heading);
  if (headingStart < 0 || heading < 0 || headingEnd < 0 || headingEnd - heading > 900
    || !/>Apa itu(?:&nbsp;|\s)*<\/span>/i.test(html.slice(headingStart, headingEnd))) throw Error('Unexpected Autojualan About heading');
  html = html.slice(0, headingStart) + html.slice(headingEnd);
  const start = html.indexOf('id="box1faba56b-b344-8d1e-0697-c754d9727cd9"');
  const end = html.indexOf('</p>', start);
  if (start === -1 || end === -1 || end - start > 1100) throw Error('Missing Autojualan introduction');
  const box = html.slice(start, end);
  const previous = '>AUTOJUALAN membantu menyiapkan dan menjadwalkan konten promosi untuk Status WhatsApp atau Threads.</span>';
  if (box.split(previous).length !== 2) throw Error('Unexpected Autojualan introduction copy');
  return html.slice(0, start) + box.replace(previous, '>AUTOJUALAN adalah program untuk membantu Anda mengelola program afiliasi, mengurus kolam Anda, mendatangkan traffic ke kolam Anda, dan berpromosi untuk Anda agar Anda bisa mendapatkan komisi dari program ini.</span>') + html.slice(end);
};
// Square image slots from the reference artboards: equal width/height on both desktop and mobile.
const populateSquareImages = (html) => {
  const squareBoxes = new Set([
  "box81ae00de-48f1-dd44-f71b-f87c51aeeddc",
  "box35b128e4-faa5-722c-0186-4b9d0d3885ec",
  "box80998161-0a2f-c152-5b47-67a3c1cd5721",
  "box95f0e677-2df6-c146-d633-b6dca58894bc",
  "box70b3b84f-413a-3ea3-7553-6889f581b983",
  "boxd7f511a8-eccf-d37e-3e39-bac43858f3d5",
  "box7c3d9dd2-d9e4-c146-1814-457b839d2c84",
  "box1352184e-34c4-7cdf-6f0b-90919c22778f",
  "box1f46dd75-5620-602f-49c0-fe01e92df5ed",
  "boxa5ceb73f-a685-c159-c6fb-998b535dd666",
  "boxa3554676-0926-8a7a-0267-ed5073d76af1",
  "box4990aa47-ff6f-66f9-3745-130391cf22b3",
  "box0b687f9d-1722-1ddf-7bc5-d6cfa63db195",
  "box1f91f8fd-ac4c-e435-4e8a-87fa10721de5",
  "box56325f5c-0fa2-e5b4-da99-6a674730cb24",
  "box19e45a12-84e3-2668-cc28-32a25803c221",
  "box042382ff-58b0-8a10-c281-273c8d671e2e",
  "box542d76b8-523a-4f36-7e3a-4cf0fe1ad1a4",
  "box8a332d75-1761-a0de-5b10-1d8c62e6a85d",
  "boxdc3f026c-1e96-06a4-39fb-b9f69b55df78",
  "box04b4e9c2-bb3c-9db6-4dbc-75e47725b703",
  "box74823fd1-3d93-69bb-acd7-f3cbad7dc278",
  "boxfa642cc2-d724-0fc5-cbc3-c5cd6a366eed",
  "boxe5b7bc73-07c0-ba9c-e9c9-f61798f83ced",
  "box24677225-0d43-0ac2-3a07-ac26aeef3933",
  "box12541cce-8730-24b5-5dc1-479199a64a86",
  "box04aacbe9-679a-8806-0e73-8cda933007f5",
  "box98055f85-9b49-72cf-d96f-39b4313934e6",
  "box4e8ea72a-6b98-f970-edee-a3911a27cb38",
  "box21c3efce-c539-9ee4-bdd8-c4b2a60827bd",
  "box9da03eec-7514-c15d-82de-d6d4d64f7643",
  "boxe28ebb0f-3329-47c2-a4ef-24ea189d551e",
  "box604c5796-0ff4-2580-4c0f-4647dcb6333e",
  "boxb5e767e2-cb53-711e-a7a4-e7b2c7332957",
  "boxa19d7f56-46a8-449f-f81c-f1ed1524b557",
  "boxacc39dae-8592-741d-bbd7-c725b722eb12",
  "box6369903f-e42b-3b7b-efd9-bad16434d4df",
  "box32dc2c65-4c34-a8c3-a81a-f3adf0b8c829"
]);
  const squareCarousels = new Set([
  "box13265836-56a0-ed8b-e3e6-f1e760b715ab",
  "boxef72c34d-59b4-ba55-53d5-d9cab9422366",
  "box1d732eed-c613-8331-2cae-73ef0a96f9c0"
]);
  let box = '';
  let count = 0;
  const updated = html.replace(/<script\b[^>]*>[\s\S]*?<\/script>|<style\b[^>]*>[\s\S]*?<\/style>|<!--[\s\S]*?-->|<div\b[^>]*\bid="(box[a-f0-9-]+)"[^>]*>|<img\b[^>]*>/gi, (tag, id) => {
    if(id) { box = id; return tag; }
    if(!/^<img\b/i.test(tag) || !/\ssrc="data:image\/svg\+xml,[^"]*"/i.test(tag))return tag;
    const slot = squareBoxes.has(box) && /class="[^"]*\bcvt-1568371626-image-/.test(tag);
    const slide = squareCarousels.has(box) && /class="carousel-img-(?:desktop|mobile)"/.test(tag);
    if(!slot && !slide)return tag;
    count++;
    const image = tag
      .replace(/\sclass="([^"]*)"/i, (_, classes) => ' class="' + classes.split(/\s+/).filter((c) => c && c !== 'lazy-bg').join(' ') + '"')
      .replace(/\ssrc="data:image\/svg\+xml,[^"]*"/i, ' data-hajji-square-photo="' + (slot ? 'slot' : 'slide') + '" src="./lp3-media/autojualan-square-placeholder-v1.jpg"');
    return image;
  });
  if(count !== 72)throw Error('Unexpected number of square image slots: '+count);
  return updated;
};
// Set an ISO-8601 WIB deadline only after the offer cut-off has been confirmed.
const autojualanOfferDeadlineWib = '2026-12-19T23:59:00+07:00';
const buildOfferTimer = (labelId, deadline) =>
  '<p id="' + labelId + '">Penawaran berakhir dalam:</p><div class="hajji-offer-timer" role="group" aria-labelledby="' + labelId + '" data-offer-deadline="' + deadline + '">'
  + ['Hari','Jam','Menit','Detik'].map((label, i) => '<div><strong data-count-unit="' + i + '">00</strong><span>' + label + '</span></div>').join('') + '</div>';
const renderConfirmedOfferPanel = (html, deadline = autojualanOfferDeadlineWib) => {
  const panelId = 'box1ca939b7-331b-d128-b410-d137a64f5042';
  const oldTimerId = 'box1bdba058-59f5-81df-4e50-b61812ed520a';
  const panelStart = html.indexOf('id="' + panelId + '">');
  const oldTimerStart = html.indexOf('id="' + oldTimerId + '">');
  if (panelStart < 0 || oldTimerStart < 0) throw Error('Missing reference offer panel');
  const hasDeadline = typeof deadline === 'string'
    && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\+07:00$/.test(deadline)
    && Number.isFinite(Date.parse(deadline));
  if (deadline && !hasDeadline) throw Error('Invalid confirmed offer deadline (must be ISO 8601 in WIB)');
  const currentPanel = html.slice(panelStart, html.indexOf('</div></div>', panelStart) + 6);
  const oldTimer = html.slice(oldTimerStart, html.indexOf('</div></div>', oldTimerStart) + 6);
  if (!currentPanel.includes('cvt-1568371626-element-body') || !oldTimer.includes('data-countdown=')) throw Error('Unexpected reference offer markup');
  const timer = hasDeadline
    ? buildOfferTimer('hajji-offer-time-label', deadline)
    : '<p id="hajji-offer-time-label">Lihat harga dan rincian pendaftaran di checkout.</p>';
  const section = '<section class="hajji-offer-card" aria-labelledby="hajji-offer-title"><h2 id="hajji-offer-title">Cek penawaran AUTOJUALAN yang berlaku di checkout.</h2>'
    + timer + '<button type="button" data-hajji-checkout="1">Daftar AUTOJUALAN</button></section>';
  const css = '<style id="hajji-offer-panel-style">'
    + '#box02b673f2-f9a0-cacf-828a-d4f3b1d34195,#box2ad52f5c-1fd6-8102-098b-66799c78c514,#box' + oldTimerId.replace(/^box/,'') + '{display:none!important}'
    + '.main-page.page-section>#' + panelId + '{filter:none!important}'
    + '.hajji-offer-card{position:absolute;inset:0;box-sizing:border-box;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:16px;text-align:center;padding:28px;border:1px solid #6c6c6c;border-radius:30px;background:#151515;color:#ffffff;font:500 17px/1.4 system-ui,sans-serif}'
    + '.hajji-offer-card h2{max-width:650px;margin:0;font:800 clamp(22px,3.3vw,32px)/1.25 system-ui,sans-serif}'
    + '.hajji-offer-card p{margin:0;color:#ffffff}'
    + '.hajji-offer-timer{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:8px;width:min(100%,328px)}.hajji-offer-timer[hidden]{display:none}'
    + '.hajji-offer-timer div{padding:8px 4px;border:1px solid #6c6c6c;border-radius:8px;background:#0b0b0b}.hajji-offer-timer strong,.hajji-offer-timer span{display:block}.hajji-offer-timer strong{color:#ffde59;font-size:26px;line-height:1.12;font-variant-numeric:tabular-nums}.hajji-offer-timer span{font-size:13px}'
    + '.hajji-offer-card button{width:min(100%,330px);min-height:52px;padding:10px 16px;border:0;border-radius:9px;background:#ffde59;color:#111111;font:850 17px/1.2 system-ui,sans-serif;cursor:pointer}.hajji-offer-card button:hover{background:#ffeb8a}.hajji-offer-card button:focus-visible{outline:3px solid #ffde59;outline-offset:3px}'
    + '@media(max-width:959px){.hajji-offer-card{gap:13px;padding:24px 17px;border-radius:22px}.hajji-offer-card h2{font-size:25px}.hajji-offer-card p{font-size:17px}.hajji-offer-card button{min-height:56px}}'
    + '</style>';
  const script = hasDeadline ? '<script>(()=>{const timer=document.querySelectorAll(".hajji-offer-timer[data-offer-deadline]");if(!timer.length)return;const groups=[...timer].map(element=>({element,end:Date.parse(element.dataset.offerDeadline),label:document.getElementById(element.getAttribute("aria-labelledby")),units:[...element.querySelectorAll("[data-count-unit]")]}));const render=()=>{const now=Date.now();let active=false;for(const group of groups){const seconds=Math.max(0,Math.ceil((group.end-now)/1000));if(!seconds){group.element.hidden=true;group.label.textContent="Hitung mundur selesai. Cek ketersediaan di checkout.";continue;}active=true;const values=[Math.floor(seconds/86400),Math.floor(seconds/3600)%24,Math.floor(seconds/60)%60,seconds%60];group.units.forEach((unit,index)=>{unit.textContent=String(values[index]).padStart(2,"0");});}return active;};if(render()){const tick=setInterval(()=>{if(!render())clearInterval(tick);},1000);}})();</script>' : '';
  return html.replace(currentPanel, 'id="' + panelId + '">' + section)
    .replace(oldTimer, 'id="' + oldTimerId + '"><div hidden></div>')
    .replace('</head>', css + '</head>')
    .replace(/<\/body>(\s*<\/html>\s*)$/i, script + '</body>$1');
};
const renderProductIntroduction = (html) => {
  const brushId = 'boxd46ca3cc-03a1-9022-a8f6-e0fed58596fd';
  const headingId = 'box485c1c5f-5970-eec7-50a6-2e83f5f8cff8';
  const nameId = 'box898fb66f-7f03-9755-1e09-97d19cd6d9fb';
  const imageId = 'boxbba9ce97-abbe-815f-69f6-e4f382b5b281';
  const arrowId = 'boxfdbe561c-e0b0-3f2d-0134-663877aca52c';
  const asset = '/lp3-media/autojualan-product-white.webp';
  const fill = (source, id, body) => {
    const open = 'id="' + id + '">';
    const start = source.indexOf(open);
    const next = source.indexOf('</div><div class=" cvt-1568371626-box', start + open.length);
    if (start < 0 || next < 0 || next - start > 1200) throw Error('Missing product introduction slot: ' + id);
    return source.slice(0, start + open.length) + body + source.slice(next);
  };
  const image = '<img class="hajji-intro-product-image" src=".' + asset + '" width="1600" height="901" loading="lazy" decoding="async" alt="Paket digital AUTOJUALAN: Program AUTOJUALAN, Game Manasik Haji Digital 3D, Grup WhatsApp Support, Kelas Video AI, Kelas Bisnis Digital, dan Ebook Bisnis.">';
  // Original animation from Flaticon (Magnific), resized and compressed for the page.
  const animatedArrow = '/lp3-media/flaticon-down-16046438.webp';
  const stillArrow = '/lp3-media/flaticon-down-16046438-still.webp';
  const credit = '<footer class="hajji-flaticon-credit"><a href="https://www.flaticon.com/free-animated-icon/down_16046438" target="_blank" rel="noopener noreferrer">Ikon panah oleh Magnific – Flaticon</a></footer>';
  const arrow = '<div class="hajji-intro-scroll-cue"><button type="button" aria-label="Putar animasi panah" title="Putar animasi panah"><img width="96" height="96" alt="" src=".' + stillArrow + '" data-still=".' + stillArrow + '" data-animation=".' + animatedArrow + '"></button></div>'
    + '<script>(()=>{const cue=document.currentScript.previousElementSibling,button=cue.querySelector("button"),img=button.firstElementChild,reduced=matchMedia("(prefers-reduced-motion: reduce)");let visible=false,choice=null;const wantsMotion=()=>choice??!reduced.matches;const sync=()=>{const playing=visible&&wantsMotion(),src=playing?img.dataset.animation:img.dataset.still,label=wantsMotion()?"Jeda animasi panah":"Putar animasi panah";if(img.getAttribute("src")!==src)img.setAttribute("src",src);button.setAttribute("aria-label",label);button.title=label;};button.addEventListener("click",()=>{choice=!wantsMotion();sync();});if("IntersectionObserver" in window){new IntersectionObserver(([entry])=>{visible=entry.isIntersecting;sync();},{threshold:0.25}).observe(cue);}else{visible=true;sync();}reduced.addEventListener?.("change",sync);})();</script>';
  const styles = '<style id="hajji-intro-style">'
    + '#' + brushId + '{display:none!important}'
    + '.main-page.page-section> :is(#' + headingId + ',#' + nameId + ',#' + imageId + ',#' + arrowId + '){filter:none!important}'
    + '#' + headingId + ',#' + nameId + '{display:grid!important;place-items:center;visibility:visible!important}'
    + '.hajji-intro-badge{display:inline-grid;place-items:center;box-sizing:border-box;width:min(100%,360px);min-height:64px;padding:10px 22px;margin:0;background:#121212;color:#fff;text-align:center;font:750 clamp(20px,3.4vw,32px)/1.15 system-ui,sans-serif;clip-path:polygon(3% 5%,52% 1%,95% 7%,100% 14%,95% 24%,99% 38%,96% 49%,100% 62%,96% 74%,100% 83%,96% 94%,48% 99%,2% 96%,0 82%,1% 22%)}'
    + '.hajji-intro-name{margin:0;color:#151515;text-align:center;font:900 clamp(32px,5.6vw,65px)/1.06 system-ui,sans-serif;letter-spacing:.075em}'
    + '#' + imageId + '{visibility:visible!important}'
    + '#' + imageId + '>.hajji-intro-product-image{position:absolute;inset:0;display:block!important;width:100%!important;height:100%!important;object-fit:contain;object-position:center top;visibility:visible!important;opacity:1!important}'
    + '.hajji-intro-scroll-cue{position:absolute;inset:0;display:grid;place-items:center;background:transparent}'
    + '.hajji-intro-scroll-cue button{display:grid;place-items:center;box-sizing:border-box;margin:0;padding:0;width:76px;height:76px;border:0;border-radius:12px;background:transparent;cursor:pointer}'
    + '.hajji-intro-scroll-cue button:focus-visible{outline:2px solid #333;outline-offset:2px}'
    + '.hajji-intro-scroll-cue img{display:block!important;width:100%!important;height:100%!important;object-fit:contain;visibility:visible!important;opacity:1!important}'
    + '.hajji-flaticon-credit{position:relative;text-align:center;padding:12px 16px;background:#0b0b0b;color:#c7c7c7;font:500 12px/1.4 system-ui,sans-serif}.hajji-flaticon-credit a{color:inherit;text-decoration:underline}'
    + '@media(max-width:959px){.hajji-intro-scroll-cue button{width:68px;height:68px}}'
    + '@media(min-width:960px){#' + imageId + '{width:900px;left:calc(50% - 450px)}}'
    + '@media(max-width:959px){.hajji-intro-badge{min-height:46px;width:100%;padding:8px 15px;font-size:23px}.hajji-intro-name{font-size:32px}}'
    + '</style>';
  return fill(fill(fill(fill(html, headingId, '<h2 class="hajji-intro-badge">Memperkenalkan</h2>'), nameId, '<p class="hajji-intro-name">AUTOJUALAN</p>'), imageId, image), arrowId, arrow)
    .replace('</head>', styles + '</head>')
    .replace(/<\/body>(\s*<\/html>\s*)$/i, credit + '</body>$1')
    .replace(/<meta http-equiv="Content-Security-Policy"[^>]*>/i, (policy) => {
      const sources = ['https://autojualan.biz.id','https://hajji.digital','http://127.0.0.1:5207']
        .flatMap(origin => [asset,animatedArrow,stillArrow].map(path => origin + path));
      return policy.replace('img-src data: ', 'img-src data: ' + sources.join(' ') + ' ');
    });
};
const renderHowItWorksCopy = (html) => {
  // Keep the six reference card positions and authored mobile/desktop artwork.
  // Put title and body in one flow so longer titles cannot overlap the paragraph.
  const cards = [
    ['boxd8e1e4d3-01b2-74c7-b6a2-3edf804bee6e','box35ba0301-3491-e647-2eef-3dc5be45b213','Buat Kolam Dulu','Kolamnya berupa Threads atau WhatsApp.'],
    ['boxc8cf0aba-b12b-eb71-8a7a-b5e754aa9cdf','box77e673b1-e741-08f9-3a92-ed545ab0dd0e','Aktifkan AUTOJUALAN','Daftar, lalu hubungkan akun di member area. Setelah terhubung, aktifkan AUTOJUALAN.'],
    ['box987ddc89-2bbb-342f-7017-4587c454573f','box2a44860e-93c8-6e9e-ddb2-46c888e0b98d','Ngonten Setiap Hari','Setelah aktif, tim kami akan ngonten setiap hari: pagi, siang, sore, dan malam.'],
    ['boxb1c5d2ed-de31-8d5a-3aaf-54aab8b954b8','boxada3199b-5110-d33c-864a-b2f555a6b505','Gratis Manasik Haji Digital 3D','Setelah aktif, kamu bisa belajar manasik haji lewat game 3D.'],
    ['box68fdc3c5-4940-bf3a-bb93-a134736dcd03','box87196168-a9e0-dec1-e406-cd9569fafa48','Bonus Kelas AI','Bonus kelas AI untuk belajar bikin video motion.'],
    ['box5e076141-ca20-5bde-fed1-d0d59b53bf5f','box25ff60ad-af9a-c842-bce2-3e6d502b8486','Grup WA Support','Grup khusus member AUTOJUALAN untuk saling berjejaring.'],
  ];
  const editBox = (source, id, replacement) => {
    const marker = 'id="' + id + '">';
    const start = source.indexOf(marker);
    const node = source.lastIndexOf('<div class=',start);
    const after = source.indexOf('<div class=" cvt-1568371626-box',start + marker.length);
    if (start < 0 || node < 0 || after < 0 || after - start > 1600 || !source.slice(start,after).includes('te-scope')) {
      throw Error('Unexpected Autojualan how-it-works text box: ' + id);
    }
    return replacement == null
      ? source.slice(0,node) + source.slice(after)
      : source.slice(0,start + marker.length) + replacement + '</div>' + source.slice(after);
  };
  for (const [titleId, bodyId, title, body] of cards) {
    html = editBox(html,titleId,'<div class="hajji-how-card-copy"><h3>' + title + '</h3><p>' + body + '</p></div>');
    html = editBox(html,bodyId,null);
  }
  const style = '<style id="hajji-how-copy-style">'
    + '#boxe2b3ab2b-97b8-2acf-0093-7eeb07edbd21 :is(p,p *){color:#171717!important}'
    + '.main-page .hajji-how-card-copy{position:absolute;inset:0 0 auto;display:grid;gap:8px;text-align:center;color:#171717!important}'
    + '.main-page .hajji-how-card-copy h3{margin:0!important;color:inherit!important;font:800 28px/1.14 system-ui,sans-serif!important;text-wrap:balance}'
    + '.main-page .hajji-how-card-copy p{margin:0!important;color:inherit!important;font:500 19px/1.35 system-ui,sans-serif!important}'
    + '@media(max-width:959px){.main-page .hajji-how-card-copy{gap:8px}.main-page .hajji-how-card-copy h3{font-size:26px!important}}'
    + '</style>';
  return html.replace('</head>',style + '</head>');
};
const renderHowItWorksScreenshots = (html) => {
  const shots = [
    ['boxe28ebb0f-3329-47c2-a4ef-24ea189d551e','lp3-media/autojualan-lobi.webp','Lobi AUTOJUALAN','Lobi AUTOJUALAN dengan loket WhatsApp dan Threads'],
    ['box604c5796-0ff4-2580-4c0f-4647dcb6333e','lp3-media/autojualan-aktivasi.webp','Menu aktivasi','Tampilan aktivasi untuk menghubungkan kanal WhatsApp atau Threads'],
    ['boxb5e767e2-cb53-711e-a7a4-e7b2c7332957','lp3-media/panel-autojualan.webp','Panel AUTOJUALAN','Panel AUTOJUALAN untuk kanal promosi'],
    ['boxa19d7f56-46a8-449f-f81c-f1ed1524b557','lp2-media/simulasi-mataf.webp','Gameplay manasik 3D','Tampilan latihan tawaf dalam Game Manasik Haji Digital 3D'],
    ['boxacc39dae-8592-741d-bbd7-c725b722eb12','lp2-media/area-oleh-oleh.webp','Menu bonus di game','Area bonus dan menu latihan di Game Manasik Haji Digital 3D'],
    ['box6369903f-e42b-3b7b-efd9-bad16434d4df','lp3-media/autojualan-grup-wa-menu.webp','Menu Grup WA','Tampilan menu Grup WhatsApp Member di lobi AUTOJUALAN'],
  ];
  for (const [id,path,label,alt] of shots) {
    const marker = 'id="' + id + '">';
    const start = html.indexOf(marker);
    const after = html.indexOf('<div class=" cvt-1568371626-box',start + marker.length);
    if (start < 0 || after < 0 || after - start > 1800 || !html.slice(start,after).includes('data-hajji-square-photo="slot"')) {
      throw Error('Unexpected Autojualan screenshot slot: ' + id);
    }
    const figure = '<figure class="hajji-how-shot"><img src="./' + path + '" alt="' + alt + '" loading="lazy" decoding="async"><figcaption>' + label + '</figcaption></figure>';
    html = html.slice(0,start + marker.length) + figure + '</div>' + html.slice(after);
  }
  const ids = shots.map(([id])=>'#' + id).join(',');
  const styles = '<style id="hajji-how-screenshot-style">'
    + '.main-page.page-section>.cvt-1568371626-box:is(' + ids + '){filter:none!important}'
    + '.main-page .hajji-how-shot{position:absolute;top:0;left:50%;transform:translateX(-50%);margin:0;width:218px;height:100%;display:grid;grid-template-rows:minmax(0,1fr) 16px;gap:3px;text-align:center}'
    + '.main-page .hajji-how-shot img{display:block!important;visibility:visible!important;opacity:1!important;width:100%!important;height:100%!important;min-height:0;object-fit:contain;background:#ffffff;border-radius:8px}'
    + '.main-page .hajji-how-shot figcaption{margin:0;color:#202020;font:650 12px/16px system-ui,sans-serif;white-space:nowrap}'
    + '@media(max-width:959px){.main-page .hajji-how-shot{width:170px;grid-template-rows:minmax(0,1fr) 13px;gap:2px}.main-page .hajji-how-shot figcaption{font-size:11px;line-height:13px}}'
    + '</style>';
  const paths = ['https://autojualan.biz.id','https://hajji.digital','http://127.0.0.1:5207']
    .flatMap(origin => shots.map(([,path])=>origin + '/' + path));
  return html.replace('</head>',styles + '</head>')
    .replace(/<meta http-equiv="Content-Security-Policy"[^>]*>/i,policy=>policy.replace('img-src data: ','img-src data: ' + paths.join(' ') + ' '));
};
const renderHowItWorksCheckout = (html) => {
  // Reuse the disabled reference button's slot at the end of the six-card white panel.
  const id = 'boxe659f3e5-d3e1-3786-396d-f0199b4d96e3';
  const marker = 'id="' + id + '">';
  const start = html.indexOf(marker);
  const end = html.indexOf('<div class=" cvt-1568371626-box',start + marker.length);
  if (start < 0 || end < 0 || end - start > 1800
    || !html.slice(start,end).includes('data-hajji-legacy-action')) throw Error('Unexpected Autojualan section checkout slot');
  const action = '<div class="hajji-how-register"><button id="autojualan-how-register" type="button" data-hajji-checkout="1">Daftar Sekarang Juga</button></div></div>';
  const style = '<style id="hajji-how-register-style">'
    + '.main-page.page-section>#' + id + '{filter:none!important}'
    + '.main-page .hajji-how-register{position:absolute;inset:0;display:grid;place-items:center}'
    + '.main-page .hajji-how-register button{appearance:none;display:block;width:100%;min-height:52px;box-sizing:border-box;margin:0;padding:12px 18px;border:0;border-radius:10px;background:#ffde59;color:#111111;text-align:center;font:850 18px/1.2 system-ui,sans-serif;cursor:pointer}'
    + '.main-page .hajji-how-register button:hover{background:#ffeb8a}.main-page .hajji-how-register button:focus-visible{outline:3px solid #6c6c6c;outline-offset:3px}'
    + '@media(max-width:959px){.main-page .hajji-how-register button{min-height:58px;font-size:20px}}'
    + '</style>';
  return (html.slice(0,start + marker.length) + action + html.slice(end)).replace('</head>',style + '</head>');
};
const renderLegacyBrandPalette = (html) => {
  // Keep the owner-approved introduction, how-it-works cards, and checkout appearance intact.
  const keep = new Set([
    'boxc52de7a4-202a-f79a-2a43-4a7eda9693a1','boxf903ffbf-6348-dd6c-e293-c4f1798553f0','boxf5adb1eb-9dfa-966c-6d97-c20ba105dea2','box603b7d89-8883-938e-bd50-7ef8951bb941',
    'box1ca939b7-331b-d128-b410-d137a64f5042','box9b920d7c-6ff9-229d-1166-7dca62338c39',
    'boxd46ca3cc-03a1-9022-a8f6-e0fed58596fd','box485c1c5f-5970-eec7-50a6-2e83f5f8cff8','box898fb66f-7f03-9755-1e09-97d19cd6d9fb','boxbba9ce97-abbe-815f-69f6-e4f382b5b281','boxfdbe561c-e0b0-3f2d-0134-663877aca52c',
    'box19e45a12-84e3-2668-cc28-32a25803c221','box042382ff-58b0-8a10-c281-273c8d671e2e','box542d76b8-523a-4f36-7e3a-4cf0fe1ad1a4','box1faba56b-b344-8d1e-0697-c754d9727cd9',
    'boxe2b3ab2b-97b8-2acf-0093-7eeb07edbd21','boxe659f3e5-d3e1-3786-396d-f0199b4d96e3',
    'box4d76aa72-fd8a-1445-a9f2-da3255256402','box628d92fa-8173-1ebe-0b89-e9d0292ce347','box7632ba25-b359-db3b-31e5-71e9c65a0e89','box8b9439f7-19af-00da-a8f5-0c7510f9f543','boxb3aa7d66-2139-7774-fc15-6383db15820c','box20d213ed-05b9-678e-20dd-e20b2782b805',
    'box21261836-cb6d-0da6-b88f-32a5f09bdf06','box3b03f229-607b-8c9b-aa8f-97e3eeb30448','box753dea1d-8e95-a788-47de-417863f7cd55','box68c13e8f-e260-bae5-43f2-559246495bcf','boxe2cc1c17-106d-6a0b-5c09-215dfa2b796c','box817448f5-38ec-27c6-ff0a-6e8d9de528b4',
    'boxe28ebb0f-3329-47c2-a4ef-24ea189d551e','box604c5796-0ff4-2580-4c0f-4647dcb6333e','boxb5e767e2-cb53-711e-a7a4-e7b2c7332957','boxa19d7f56-46a8-449f-f81c-f1ed1524b557','boxacc39dae-8592-741d-bbd7-c725b722eb12','box6369903f-e42b-3b7b-efd9-bad16434d4df',
    'boxd8e1e4d3-01b2-74c7-b6a2-3edf804bee6e','boxc8cf0aba-b12b-eb71-8a7a-b5e754aa9cdf','box987ddc89-2bbb-342f-7017-4587c454573f','boxb1c5d2ed-de31-8d5a-3aaf-54aab8b954b8','box68fdc3c5-4940-bf3a-bb93-a134736dcd03','box5e076141-ca20-5bde-fed1-d0d59b53bf5f',
  ]);
  const colors = {
    ink:'#111111', body:'#303030', cream:'#ffffff', linen:'#ffffff', lightInk:'#ffffff',
    charcoal:'#151515', deep:'#0b0b0b', bronze:'#665200', deepBronze:'#242424',
    gold:'#ffde59', paleGold:'#ffde59', line:'#d9d9d9', softLine:'#d9d9d9',
  };
  const textColors = {
    'rgb(129,129,130)':'ink','rgba(0,0,0,0.73)':'body','rgb(43,42,42)':'ink','rgb(73,73,73)':'body','rgb(64,64,64)':'body',
    'rgb(24,164,26)':'bronze','rgb(14,141,16)':'bronze','rgb(255,112,0)':'bronze','#18a41a':'bronze','#03a3fe':'bronze',
    'rgb(255,211,10)':'gold','rgb(246,198,46)':'gold','rgb(209,209,209)':'lightInk','rgb(5,13,34)':'deep','rgb(5,12,35)':'deep',
  };
  const surfaceColors = {
    'rgb(17,18,41)':'charcoal','rgb(48,37,225)':'charcoal','rgb(229,232,245)':'linen','rgb(5,13,34)':'deep','rgb(5,12,35)':'deep',
    'rgb(239,242,245)':'cream','#efefef':'cream','rgb(243,253,244)':'cream',
    'rgb(24,164,26)':'deepBronze','rgb(9,122,10)':'deepBronze','rgb(9,100,10)':'deepBronze','rgb(14,141,16)':'bronze',
    'rgb(255,112,0)':'bronze','rgb(222,99,2)':'deepBronze','rgb(242,89,62)':'bronze','rgb(153,22,22)':'deepBronze',
    'rgb(255,10,81)':'bronze','rgb(255,113,1)':'bronze','rgb(222,99,5)':'deepBronze',
    'rgb(252,177,2)':'gold','rgb(252,207,2)':'paleGold','#03a3fe':'bronze',
  };
  const borderColors = {
    ...surfaceColors,'rgb(244,241,241)':'softLine','rgb(224,224,224)':'softLine','rgb(228,228,228)':'softLine','rgb(208,208,208)':'line',
    'rgb(139,139,139)':'line','rgb(248,153,42)':'line','rgb(94,167,163)':'line','#757575':'line','#d7d7d7':'softLine',
  };
  // Wrap only legacy declarations in opt-in custom properties. Unmarked boxes resolve the exact original color.
  let authoredSheets=0;
  html=html.replace(/<style>([\s\S]*?)<\/style>/gi,(tag,css)=>{
    if(!css.includes('.c19.lazy-bg-loaded')||!css.includes('.cvt-1568371626-main-page-background'))return tag;
    authoredSheets++;
    const recolored=css.replace(/([a-z][a-z-]*)(\s*:\s*)([^;{}]+)(?=[;}])/gi,(original,property,separator,value)=>{
      const p=property.toLowerCase();
      const map=p==='color'?textColors:/^background(?:-|$)/.test(p)?surfaceColors:/^(?:border(?:-|$)|box-shadow$|outline(?:-|$))/.test(p)?borderColors:null;
      if(!map)return original;
      return property+separator+value.replace(/#[a-f\d]{3,8}\b|rgba?\([^)]*\)/gi,token=>{
        const name=map[token.replace(/\s+/g,'').toLowerCase()];
        return name?'var(--aj-legacy-'+name+','+token+')':token;
      });
    });
    return '<style>'+recolored+'</style>';
  });
  if(authoredSheets!==1)throw Error('Unexpected reference palette stylesheet');
  let boxes=0;
  html=html.replace(/<div\b(?=[^>]*\bclass="[^"]*\bcvt-1568371626-box\b)[^>]*\bid="(box[a-f0-9-]+)"[^>]*>/gi,(tag,id)=>{
    if(keep.has(id))return tag;
    boxes++;return tag.slice(0,-1)+' data-aj-legacy-palette="">';
  });
  if(boxes<200)throw Error('Missing legacy reference panels');
  const palette=Object.entries(colors).map(([key,value])=>'--aj-legacy-'+key+':'+value).join(';');
  const prefix='.main-page.page-section>.cvt-1568371626-box[data-aj-legacy-palette]';
  const style='<style id="hajji-legacy-palette">'+prefix+'{'+palette+';filter:none!important}'
    +prefix+' .c19.c21{background:#151515!important;box-shadow:inset 0 0 0 1px #6c6c6c!important}'
    +'</style>';
  return html.replace('</head>',style+'</head>');
};
const renderThreeAutojualanSteps = (html) => {
  const headingId = 'box77d5ef20-a6cf-fb6f-f3fd-fa45ff2fa354';
  const steps = [
    { titleId: 'box71318fff-4f0f-e2d7-28bf-c82dad11b395', copyId: 'box10226626-253c-021a-0158-ae68804a3d48', imageId: 'box81ae00de-48f1-dd44-f71b-f87c51aeeddc', title: 'Siapkan Kolam', copy: 'Pilih Status WhatsApp atau Threads sebagai tempat membangun audiens.', image: 'autojualan-lobi.webp', alt: 'Lobi AUTOJUALAN dengan loket Status WhatsApp dan Threads' },
    { titleId: 'boxdfe47e8d-49be-1da0-6617-51e08d234545', copyId: 'box9ef949d5-06a7-bd93-02e5-073591079d2a', imageId: 'box35b128e4-faa5-722c-0186-4b9d0d3885ec', title: 'Aktifkan AUTOJUALAN', copy: 'Daftar, hubungkan akun di area member, lalu aktifkan AUTOJUALAN.', image: 'autojualan-aktivasi.webp', alt: 'Menu untuk menghubungkan akun dan mengaktifkan AUTOJUALAN' },
    { titleId: 'box2d3b092b-a2d4-16ab-ab38-8e49a2da8756', copyId: 'box3652a3b4-4e33-5646-3d59-a28a5424684e', imageId: 'box80998161-0a2f-c152-5b47-67a3c1cd5721', title: 'Pantau Komisi', copy: 'Sistem menjadwalkan promosi. Komisi datang dari penjualan yang memenuhi syarat.', image: 'panel-autojualan.webp', alt: 'Panel AUTOJUALAN untuk memantau promosi' },
  ];

  const replaceContent = (source, id, check, replacement) => {
    const start = source.indexOf('id="' + id + '"');
    const open = source.indexOf('>', start) + 1;
    const end = source.indexOf('<div class=" cvt-1568371626-box', open);
    if (start < 0 || open <= 0 || end <= open || end - open > 2500) throw Error('Missing three-step slot: ' + id);
    const old = source.slice(open, end);
    if (!check.test(old) || !old.endsWith('</div>')) throw Error('Unexpected three-step content: ' + id);
    return source.slice(0, open) + replacement + '</div>' + source.slice(end);
  };

  html = replaceContent(html, headingId, /3 Langkah Mudah untuk Anda/, '<h2 class="aj-three-title">3 Langkah Mudah Memulai <strong>AUTOJUALAN</strong></h2>');
  for (const step of steps) {
    html = replaceContent(html, step.titleId, /<p\b/, '<h3 class="aj-three-step">' + step.title + '</h3>');
    html = replaceContent(html, step.copyId, /<p\b/, '<p class="aj-three-description">' + step.copy + '</p>');
    html = replaceContent(html, step.imageId, /data-hajji-square-photo=/, '<img class="aj-three-shot" src="./lp3-media/' + step.image + '" alt="' + step.alt + '" loading="lazy" decoding="async">');
  }

  const css = '<style id="aj-three-steps-style">'
    + '.main-page .aj-three-title{max-width:585px;margin:0 auto;text-align:center;color:#0b0b0b;font:800 36px/1.36 var(--aj-heading-font)}.aj-three-title strong{color:#6b5700}'
    + '.main-page .aj-three-step{margin:0;text-align:center;color:#0b0b0b;font:800 27px/1.18 var(--aj-heading-font)}'
    + '.main-page .aj-three-description{margin:0;text-align:center;color:#0b0b0b;font:400 19px/1.32 var(--aj-body-font)}'
    + '.main-page .aj-three-shot{display:block;box-sizing:border-box;width:100%;height:100%;object-fit:contain;border-radius:8px;border:1px solid #d9d9d9;background:#0b0b0b}'
    + '@media(max-width:959px){.main-page .aj-three-title{max-width:none;font-size:30px;line-height:1.22}.main-page .aj-three-step{font-size:27px}.main-page .aj-three-description{font-size:21px}}'
    + '</style>';
  return html.replace('</head>', css + '</head>');
};
const renderAboutOfferActions = (html, deadline = autojualanOfferDeadlineWib) => {
  // Reuse only the dormant countdown box under the dark preview heading.
  const id = 'box9c179a64-3ea1-dcb6-58cd-69f48a2d69d8';
  const start = html.indexOf('id="' + id + '"');
  const body = html.indexOf('>', start) + 1;
  const end = html.indexOf('<div class=" cvt-1568371626-box', body);
  if (start < 0 || body < 1 || end < 0 || end - body > 4500
    || !html.slice(body, end).includes('data-countdown-id="' + id.slice(3) + '"')) throw Error('Missing countdown slot in AUTOJUALAN preview');
  const controls = '<div class="aj-about-offer-actions">'
    + (deadline ? buildOfferTimer('aj-about-offer-time-label', deadline) : '')
    + '<button id="aj-about-register" type="button" data-hajji-checkout="1">Daftar</button></div>';
  const style = '<style id="aj-about-offer-style">'
    + '.main-page>#' + id + '{top:5878px!important;height:auto!important;z-index:600!important}'
    + '#boxe30e3830-b6ba-2c59-20a6-8eea471427a2{display:none!important}'
    + '.aj-about-offer-actions{display:flex;flex-direction:column;align-items:center;gap:13px;text-align:center;color:#ffffff;font-size:16px;line-height:1.3}'
    + '.aj-about-offer-actions p{margin:0;color:#ffffff}'
    + '.aj-about-offer-actions .hajji-offer-timer{width:min(100%,330px)}'
    + '.aj-about-offer-actions button{width:min(100%,330px);min-height:54px;padding:10px 18px;border:0;border-radius:9px;background:#ffde59;color:#111111;cursor:pointer;font:850 19px/1.2 var(--aj-heading-font)}'
    + '.aj-about-offer-actions button:hover{background:#ffeb8a}.aj-about-offer-actions button:focus-visible{outline:3px solid #ffde59;outline-offset:3px}'
    + '@media(max-width:959px){.main-page>#' + id + '{top:6236px!important;transform-origin:-10px -6236px!important}.aj-about-offer-actions button{min-height:66px;font-size:22px}.aj-about-offer-actions p{font-size:20px}.aj-about-offer-actions .hajji-offer-timer span{font-size:16px}}'
    + '</style>';
  return (html.slice(0, body) + controls + '</div>' + html.slice(end)).replace('</head>', style + '</head>');
};
const renderAboutPreview = (html) => {
  const ids = {
    heading: 'box33c1d9ac-8cb1-3fe7-1de5-0f451ffbbd1d',
    logo: 'box8960d896-048f-42fd-aef3-ee4623934113',
    question: 'box19399ba3-c49e-567c-a49a-a8f2fc16c738',
    copy: 'box943ea96e-c63b-73d1-9edf-f19949bcce22',
  };
  const logo = '/lp3-media/autojualan-about-logo.png';
  const copy = 'Dengan AUTOJUALAN, Anda bisa punya kolam uang sebagai aset digital yang jalan sendiri setiap hari. Tinggal terima komisi. Mantap, kan?';
  const start = html.indexOf('id="' + ids.heading + '"');
  const end = html.indexOf('<div class=" cvt-1568371626-box', html.indexOf('id="' + ids.copy + '"', start));
  if (start < 0 || end < 0 || end - start > 3500) throw Error('Missing AUTOJUALAN preview introduction');
  const section = html.slice(start, end);
  const before = 'Kenali fitur promosi AUTOJUALAN sebelum mendaftar.';
  const headerEnd = section.indexOf('>', section.indexOf('id="' + ids.heading + '"')) + 1;
  const bodyStart = section.lastIndexOf('<div class=" cvt-1568371626-box', section.indexOf('id="' + ids.copy + '"'));
  if (!section.includes('id="' + ids.logo + '"') || !section.includes('id="' + ids.question + '"')
    || !section.includes('>Apa itu</span>') || bodyStart < headerEnd || section.slice(bodyStart).split(before).length !== 2) {
    throw Error('Unexpected AUTOJUALAN preview introduction');
  }
  const header = '<h2 class="aj-about-preview-heading">Apa itu <img src=".' + logo + '" alt="AUTOJUALAN" width="700" height="250" decoding="async" loading="lazy">?</h2>';
  html = html.slice(0, start) + section.slice(0, headerEnd) + header + '</div>'
    + section.slice(bodyStart).replace(before, copy) + html.slice(end);

  const css = '<style id="aj-about-preview-style">'
    + '#' + ids.heading + '{left:calc(50% - 358px)!important;width:715px!important}'
    + '.main-page .aj-about-preview-heading{margin:0;display:flex;justify-content:center;align-items:center;gap:.27em;color:#fff;font:800 40px/1.15 var(--aj-heading-font);white-space:nowrap}'
    + '.aj-about-preview-heading img{display:block;width:176px;height:auto;border-radius:5px;mix-blend-mode:lighten}'
    + '#' + ids.copy + ' span{color:#fff!important;font:400 24px/1.38 var(--aj-body-font)!important}'
    + '@media(max-width:959px){#' + ids.heading + '{left:10px!important;width:460px!important;transform-origin:-10px -5937px!important}'
    + '.main-page .aj-about-preview-heading{font-size:36px}.aj-about-preview-heading img{width:158px}'
    + '#' + ids.copy + '{top:6011px!important;transform-origin:-10px -6011px!important}'
    + '#' + ids.copy + ' span{font-size:22px!important;line-height:1.34!important}}'
    + '</style>';
  const sources = ['https://autojualan.biz.id', 'https://hajji.digital', 'http://127.0.0.1:5207'].map(origin => origin + logo);
  return html.replace('</head>', css + '</head>')
    .replace(/<meta http-equiv="Content-Security-Policy"[^>]*>/i, policy => policy.replace('img-src data: ', 'img-src data: ' + sources.join(' ') + ' '));
};
const memberGalleryLayout = {
  d: { before: 20261, after: 23251, height: 870 },
  m: { before: 22590, after: 24112, height: 915 },
};
const renderMemberGallery = (html) => {
  const backdrop = 'box9e574385-d15f-664c-b1cb-ddfdf1670b23';
  const obsolete = [
    ['box2c61599b-5d80-dadc-dd3e-8f59bea3f67c', /Gambar dari Jualagi/],
    ['box1f9bafd8-261a-af53-8e9a-b36eb3874c36', /element-body/],
    ['box5501af36-d971-2a67-03b7-491f3ca6a5cc', /cvt-1568371626-carousel/],
    ['box13265836-56a0-ed8b-e3e6-f1e760b715ab', /data-hajji-square-photo/],
    ['boxef72c34d-59b4-ba55-53d5-d9cab9422366', /data-hajji-square-photo/],
    ['box1d732eed-c613-8331-2cae-73ef0a96f9c0', /data-hajji-square-photo/],
  ];
  const box = '<div class=" cvt-1568371626-box';
  const locate = id => {
    const at = html.indexOf('id="' + id + '"');
    const start = at < 0 ? -1 : html.lastIndexOf(box,at);
    const end = at < 0 ? -1 : html.indexOf(box,at);
    if (start < 0 || end <= at) throw Error('Missing gallery slot: '+id);
    return {start, at, end};
  };
  for (const [id, check] of obsolete) {
    const {start,end} = locate(id);
    if (!check.test(html.slice(start,end))) throw Error('Unexpected legacy proof slot: '+id);
    html = html.slice(0,start)+html.slice(end);
  }
  // There is no published AUTOJUALAN testimonial to show. Do not republish Jualagi's
  // messages, identities or result claims as AUTOJUALAN social proof.
  const cards = [
    ['01','Hubungkan akun','Pilih Status WhatsApp atau Threads untuk mulai mengaktifkan program.','autojualan-aktivasi.webp','Pilihan platform di panel aktivasi AUTOJUALAN'],
    ['02','Atur link Affiliate','Temukan kode, tautan promosi, dan kupon di area member.','bonus-affiliate.webp','Menu Affiliate Saya menggunakan kode contoh'],
    ['03','Buka Bank Konten','Cari dan salin bahan promosi untuk dibagikan ke grup WhatsApp.','bonus-bank.webp','Tampilan Bank Konten dengan contoh bahan promosi'],
  ];
  const section = '<section class="aj-phone-gallery" aria-labelledby="aj-phone-gallery-title">'
    + '<header><p class="aj-phone-gallery-kicker">CUPLIKAN AREA MEMBER</p><h2 id="aj-phone-gallery-title">Lihat <strong>AUTOJUALAN</strong> dari Dekat</h2>'
    + '<p>Dari hubungkan akun sampai ambil bahan promosi, begini tampilan menunya.</p></header>'
    + '<div class="aj-phone-stage"><div class="aj-phone-nav" hidden>'
    + '<button type="button" data-aj-gallery-dir="-1" aria-controls="aj-phone-gallery-track" aria-label="Cuplikan sebelumnya">‹</button><span>Geser untuk lihat menu lain</span>'
    + '<button type="button" data-aj-gallery-dir="1" aria-controls="aj-phone-gallery-track" aria-label="Cuplikan berikutnya">›</button></div>'
    + '<ul class="aj-phone-track" id="aj-phone-gallery-track" tabindex="0" aria-label="Tiga cuplikan fitur AUTOJUALAN">'
    + cards.map(([num,title,copy,src,alt])=>'<li><div class="aj-phone-frame"><div class="aj-phone-screen"><span class="aj-phone-camera" aria-hidden="true"></span>'
      +'<div class="aj-phone-brand">AUTOJUALAN</div><img src="./lp3-media/'+src+'" alt="'+alt+'" loading="lazy" decoding="async">'
      +'<div class="aj-phone-copy"><p class="aj-phone-index">'+num+' / CUPLIKAN FITUR</p><h3>'+title+'</h3><p>'+copy+'</p></div></div></div></li>').join('')
    + '</ul><p class="aj-phone-note">Cuplikan fitur dengan data contoh, bukan testimoni member.</p></div></section>';
  const {at,end} = locate(backdrop);
  const open = html.indexOf('>',at)+1;
  if (open <= at || !html.slice(open,end).includes('element-body')) throw Error('Missing gallery backdrop body');
  html = html.slice(0,open)+section+'</div>'+html.slice(end);
  const style = `<style id="aj-phone-gallery-style">
.main-page.page-section>#${backdrop}{height:${memberGalleryLayout.d.height}px!important;background:#ffffff;filter:none!important}
.main-page .aj-phone-gallery{box-sizing:border-box;max-width:1140px;margin:0 auto;padding:181px 24px 30px;color:#111111}
.aj-phone-gallery header{text-align:center;margin:0 auto 25px}
.main-page .aj-phone-gallery-kicker{display:inline-block;margin:0 0 8px;padding:5px 12px;border:1px solid #d9d9d9;border-radius:99px;color:#6b5700;font:850 13px/1.2 var(--aj-heading-font)!important;letter-spacing:.14em}
.main-page #aj-phone-gallery-title{margin:0;font:800 38px/1.16 var(--aj-heading-font)}
.main-page #aj-phone-gallery-title strong{color:#6b5700}
.main-page .aj-phone-gallery header>p:last-child{margin:10px 0 0;font:400 18px/1.3 var(--aj-body-font);color:#303030}
.aj-phone-stage{max-width:1050px;margin:0 auto;background:#ffffff;border:1px solid #d9d9d9;border-radius:32px;padding:27px 27px 14px;box-shadow:0 12px 32px #00000019}
.aj-phone-track{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:20px;list-style:none;margin:0;padding:0}
.aj-phone-track>li{min-width:0}
.aj-phone-frame{max-width:258px;margin:0 auto;border:2px solid #8c7625;border-radius:28px;padding:6px;background:#0b0b0b;box-shadow:0 9px 17px #00000019}
.aj-phone-screen{position:relative;overflow:hidden;background:#ffffff;border-radius:21px;min-height:366px}
.aj-phone-camera{position:absolute;top:8px;left:50%;width:56px;height:10px;background:#0b0b0b;border-radius:20px;transform:translateX(-50%)}
.main-page .aj-phone-brand{margin:24px 0 0;padding:10px 13px;color:#f5f5f5;background:#211a12;font:850 14px/1 var(--aj-heading-font);letter-spacing:.08em}
.aj-phone-screen img{display:block;width:100%;height:145px;object-fit:cover;object-position:center;background:#ffffff}
.aj-phone-copy{padding:13px 15px 16px}
.main-page .aj-phone-copy .aj-phone-index{margin:0 0 7px;color:#6b5700;font:850 10px/1.2 var(--aj-heading-font)!important;letter-spacing:.09em}
.main-page .aj-phone-copy h3{margin:0;font:800 19px/1.2 var(--aj-heading-font);text-align:left}
.main-page .aj-phone-copy p{margin:7px 0 0;font:400 15px/1.35 var(--aj-body-font);color:#303030}
.aj-phone-note{margin:13px 0 0;text-align:center;font:400 14px/1.3 var(--aj-body-font);color:#303030}
.aj-phone-nav{display:none}
.aj-phone-track:focus-visible,.aj-phone-nav button:focus-visible{outline:2px solid #6b5700;outline-offset:2px}
@media(max-width:959px){
.main-page.page-section>#${backdrop}{height:${memberGalleryLayout.m.height}px!important}
.main-page .aj-phone-gallery{width:480px;padding:114px 18px 17px}
.aj-phone-gallery header{margin-bottom:18px}.main-page .aj-phone-gallery-kicker{font-size:16px}
.main-page #aj-phone-gallery-title{font-size:33px}.main-page .aj-phone-gallery header>p:last-child{font-size:21px}
.aj-phone-stage{padding:10px 13px 12px;border-radius:24px}
.aj-phone-track{grid-template-columns:none;grid-auto-flow:column;grid-auto-columns:83%;gap:14px;overflow-x:auto;overscroll-behavior-inline:contain;scroll-snap-type:x mandatory;padding:0 2px 8px;scrollbar-color:#8c7625 #ffffff}
.aj-phone-track>li{scroll-snap-align:start}
.aj-phone-frame{max-width:300px;margin:0 auto}
.aj-phone-screen{min-height:370px}.aj-phone-screen img{height:166px}.main-page .aj-phone-brand{font-size:17px}
.main-page .aj-phone-copy h3{font-size:22px}.main-page .aj-phone-copy p{font-size:19px}.main-page .aj-phone-copy .aj-phone-index{font-size:13px!important}
.aj-phone-note{font-size:17px;margin-top:9px}.aj-phone-nav:not([hidden]){display:flex;justify-content:space-between;align-items:center;gap:6px;margin:0 0 8px;color:#303030;font-weight:750;font-size:18px}
.aj-phone-nav button{display:grid;place-content:center;width:66px;height:66px;border-radius:50%;background:#151515;color:#ffffff;border:1px solid #6c6c6c;font:750 34px/1 var(--aj-heading-font);cursor:pointer}.aj-phone-nav button:disabled{opacity:.45;cursor:default}}
</style>`;
  const controls = `<script>(function(){
    var track=document.getElementById('aj-phone-gallery-track'), box=track.parentElement,
      nav=box.querySelector('.aj-phone-nav'), controls=nav.querySelectorAll('button');
    function refresh(){nav.hidden=track.scrollWidth-track.clientWidth<2;controls[0].disabled=track.scrollLeft<2;controls[1].disabled=track.scrollLeft+track.clientWidth>=track.scrollWidth-2;}
    controls.forEach(function(el){el.addEventListener('click',function(){
      var stride=track.children[1].offsetLeft-track.children[0].offsetLeft;
      track.scrollBy({left:Number(el.dataset.ajGalleryDir)*stride,behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth'});
    });});
    track.addEventListener('scroll',refresh,{passive:true});window.addEventListener('resize',refresh);refresh();
  })();</script>`;
  const sources=['https://autojualan.biz.id','https://hajji.digital','http://127.0.0.1:5207'].flatMap(base=>cards.map(row=>base+'/lp3-media/'+row[3]));
  return html.replace('</head>',style+'</head>').replace(/<\/body><\/html>\s*$/i, controls+'</body></html>')
    .replace(/<meta http-equiv="Content-Security-Policy"[^>]*>/i, policy=>policy.replace('img-src data: ','img-src data: '+sources.join(' ')+' '));
};
const testimonialPreviewLayout = {
  d: { before: 19736, after: 20261, height: 1290 },
  m: { before: 22306, after: 22590, height: 1270 },
};
const renderTestimonialPreview = (html) => {
  // This band immediately follows the five cards. Keep the separate live member
  // feature gallery after it, but replace the old empty reference intro.
  const backdrop = 'box005b6f7a-450c-f83f-f2c8-636fe247a4ab';
  const shell = '<div class=" cvt-1568371626-box';
  const locate = id => {
    const at = html.indexOf('id="'+id+'"');
    const start = at < 0 ? -1 : html.lastIndexOf(shell,at);
    const end = at < 0 ? -1 : html.indexOf(shell,at);
    if (start < 0 || end <= at) throw Error('Missing testimonial preview slot: '+id);
    return {start,at,end};
  };
  for (const [id,expected] of [
    ['box10829a24-8c4d-9290-ecc7-72e0bf7eddbf',/Galeri Referensi/],
    ['boxa8bf15ca-24cb-71ff-951f-e832e8b14eb2',/src="data:image\/svg\+xml,/],
  ]) {
    const {start,end}=locate(id);
    if (!expected.test(html.slice(start,end))) throw Error('Unexpected testimonial reference intro: '+id);
    html=html.slice(0,start)+html.slice(end);
  }
  // These are design slots, not testimonials or results. The source reference
  // has 10 + 5 + 5 + 7 photos. No third-party chats or names are included.
  const groups=[10,5,5,7];
  let nextSlot=0;
  const rail=(count,index)=>{
    const id='aj-testimonial-track-'+index;
    const items=Array.from({length:count},()=>{
      const n=String(++nextSlot).padStart(2,'0');
      return '<li><figure class="aj-testimonial-frame"><div class="aj-testimonial-screen"><div class="aj-testimonial-reserve">'
        +'<span class="aj-testimonial-photo-icon" aria-hidden="true"></span><span>Tempat foto testimoni</span>'
        +'<small>Slot '+n+'</small></div></div></figure></li>';
    }).join('');
    const name='Galeri '+(index+1);
    return '<div class="aj-testimonial-rail'+(index===0?' aj-testimonial-main':'')+'">'
      +'<div class="aj-testimonial-controls" hidden><button type="button" data-aj-testimonial-dir="-1" aria-controls="'+id+'" aria-label="'+name+' sebelumnya">‹</button>'
      +'<button type="button" data-aj-testimonial-dir="1" aria-controls="'+id+'" aria-label="'+name+' berikutnya">›</button></div>'
      +'<ul class="aj-testimonial-track" id="'+id+'" tabindex="0" aria-label="'+name+', '+count+' tempat foto">'+items+'</ul></div>';
  };
  const section='<section class="aj-testimonial-preview" aria-labelledby="aj-testimonial-preview-title"><header>'
    +'<p class="aj-testimonial-kicker">PRATINJAU TATA LETAK</p>'
    +'<h2 id="aj-testimonial-preview-title">Galeri <strong>Testimoni</strong></h2>'
    +'<p>Tempat foto masih kosong. Testimoni asli member AUTOJUALAN belum ditampilkan.</p></header>'
    +'<div class="aj-testimonial-stage">'+groups.map(rail).join('')+'</div></section>';
  const {at,end}=locate(backdrop);
  const open=html.indexOf('>',at)+1;
  if (open<=at||!html.slice(open,end).includes('element-body')) throw Error('Missing testimonial backdrop body');
  html=html.slice(0,open)+section+'</div>'+html.slice(end);
  const style=`<style id="aj-testimonial-preview-style">
.main-page.page-section>#${backdrop}{height:${testimonialPreviewLayout.d.height}px!important;background:#ffffff;filter:none!important;z-index:589!important}
.aj-testimonial-preview{box-sizing:border-box;width:min(1130px,calc(100% - 56px));margin:0 auto;padding:53px 0 30px;color:#151515}
.aj-testimonial-preview header{text-align:center;margin:0 auto 23px}
.main-page .aj-testimonial-kicker{display:inline-block;margin:0 0 8px;border:1px solid #8c7625;border-radius:999px;padding:5px 11px;color:#6b5700;font:850 13px/1.2 var(--aj-heading-font)!important;letter-spacing:.12em}
.main-page #aj-testimonial-preview-title{margin:0;font:800 40px/1.2 var(--aj-heading-font);color:#151515}
.main-page #aj-testimonial-preview-title strong{color:#6b5700}
.main-page .aj-testimonial-preview header>p:last-child{margin:9px auto 0;font:400 18px/1.36 var(--aj-body-font);color:#303030}
.aj-testimonial-stage{box-sizing:border-box;background:#ffffff;border:1px solid #d9d9d9;border-radius:32px;padding:24px 42px 27px;box-shadow:0 11px 32px #00000019}
.aj-testimonial-rail{position:relative;margin-top:18px}.aj-testimonial-rail:first-child{margin-top:0}
.aj-testimonial-track{display:grid;grid-auto-flow:column;grid-auto-columns:calc((100% - 16px)/2);gap:16px;list-style:none;margin:0;padding:0 0 4px;overflow-x:auto;overscroll-behavior-inline:contain;scroll-snap-type:x mandatory;scrollbar-width:none}
.aj-testimonial-track::-webkit-scrollbar{display:none}
.aj-testimonial-main .aj-testimonial-track{grid-auto-columns:calc((100% - 32px)/3)}
.aj-testimonial-track li{min-width:0;scroll-snap-align:start}
.aj-testimonial-frame{box-sizing:border-box;margin:0 auto;max-width:350px;padding:6px;border:2px solid #8c7625;border-radius:24px;background:#151515;box-shadow:0 5px 14px #00000019}
.aj-testimonial-main .aj-testimonial-frame{max-width:252px;border-radius:29px}
.aj-testimonial-screen{position:relative;box-sizing:border-box;min-height:154px;padding:20px 14px 13px;background:#ffffff;border-radius:17px}
.aj-testimonial-main .aj-testimonial-screen{min-height:314px;padding:47px 15px 19px;border-radius:22px}
.aj-testimonial-main .aj-testimonial-screen::before{content:"";position:absolute;left:50%;top:9px;transform:translateX(-50%);width:62px;height:11px;border-radius:30px;background:#151515}
.aj-testimonial-reserve{box-sizing:border-box;min-height:118px;display:flex;flex-direction:column;justify-content:center;align-items:center;gap:6px;padding:10px;border:1px dashed #d9d9d9;border-radius:10px;color:#303030;text-align:center}
.aj-testimonial-main .aj-testimonial-reserve{min-height:245px}
.main-page .aj-testimonial-reserve span:not(.aj-testimonial-photo-icon){font:800 15px/1.2 var(--aj-heading-font)!important}
.main-page .aj-testimonial-reserve small{font:700 13px/1.25 var(--aj-body-font);color:#6c6c6c}
.aj-testimonial-photo-icon{display:block;box-sizing:border-box;width:29px;height:23px;border:1.5px solid #8c7625;border-radius:4px;position:relative;margin:0 0 4px;overflow:hidden}
.aj-testimonial-photo-icon::before{content:"";position:absolute;left:5px;top:4px;width:4px;height:4px;background:#8c7625;border-radius:50%}
.aj-testimonial-photo-icon::after{content:"";position:absolute;left:8px;bottom:-6px;width:19px;height:17px;border:1.5px solid #8c7625;transform:rotate(45deg)}
.aj-testimonial-controls:not([hidden]){position:absolute;inset:0 -32px;z-index:1;display:flex;justify-content:space-between;align-items:center;pointer-events:none}
.aj-testimonial-controls button{pointer-events:auto;display:grid;place-items:center;width:44px;height:44px;padding:0;border:1px solid #8c7625;border-radius:50%;background:#151515;color:#ffffff;cursor:pointer;font:800 27px/1 var(--aj-heading-font)!important}
.aj-testimonial-controls button:disabled{opacity:.4;cursor:default}
.aj-testimonial-track:focus-visible,.aj-testimonial-controls button:focus-visible{outline:2px solid #6b5700;outline-offset:2px}
@media(max-width:959px){
 .main-page.page-section>#${backdrop}{height:${testimonialPreviewLayout.m.height}px!important}
 .aj-testimonial-preview{width:452px;padding:40px 0 22px}.aj-testimonial-preview header{margin-bottom:18px;padding:0 12px}
 .main-page .aj-testimonial-kicker{font-size:17px}.main-page #aj-testimonial-preview-title{font-size:34px}
 .main-page .aj-testimonial-preview header>p:last-child{font-size:20px}
 .aj-testimonial-stage{padding:19px 38px 21px;border-radius:24px}.aj-testimonial-rail{margin-top:17px}
 .aj-testimonial-track,.aj-testimonial-main .aj-testimonial-track{grid-auto-columns:100%}
 .aj-testimonial-main .aj-testimonial-frame{max-width:260px}.aj-testimonial-frame{max-width:312px}
 .aj-testimonial-controls:not([hidden]){inset:0 -33px}.aj-testimonial-controls button{width:66px;height:66px;font-size:36px!important}
 .main-page .aj-testimonial-reserve span:not(.aj-testimonial-photo-icon){font-size:20px!important}.main-page .aj-testimonial-reserve small{font-size:17px}
}
</style>`;
  const script=`<script>(function(){
    document.querySelectorAll('.aj-testimonial-rail').forEach(function(rail){
      var track=rail.querySelector('.aj-testimonial-track'),box=rail.querySelector('.aj-testimonial-controls'),b=box.querySelectorAll('button');
      function refresh(){box.hidden=track.scrollWidth-track.clientWidth<2;b[0].disabled=track.scrollLeft<2;b[1].disabled=track.scrollLeft+track.clientWidth>=track.scrollWidth-2;}
      b.forEach(function(el){el.addEventListener('click',function(){
        var stride=track.children[1].offsetLeft-track.children[0].offsetLeft;
        track.scrollBy({left:Number(el.dataset.ajTestimonialDir)*stride,behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth'});
      });});
      track.addEventListener('scroll',refresh,{passive:true});window.addEventListener('resize',refresh);refresh();
    });
  })();</script>`;
  return html.replace('</head>',style+'</head>').replace(/<\/body><\/html>\s*$/i,script+'</body></html>');
};
const removeMarkedClosingSection = (html) => {
  // Remove the closing profile and crossed-out legacy copyright strip, not the FAQ.
  const slots = [
    ['box2ece6fa0-908f-389d-10de-0d5deff8b0df', /element-body/],
    ['boxd87c9793-e6d2-5616-6d6c-94a7f0c970f6', /Copyright 2026/],
    ['box6869a27f-e6c7-69b6-d4b8-e8b438b01015', /element-body/],
    ['box952288a9-1f93-86b1-39a7-5d66465f44c0', /src="data:image\/svg\+xml,/],
    ['box1b5dba10-3ebe-c4f8-e042-2b8b6b3e636b', /Sampai Jumpa di Member Area/],
    ['box4bedda04-55f5-20fa-e002-dbfcff07a695', />Adhitya Tri A\.<\/span>/],
    ['boxb73e1a47-dafc-9eb5-4635-7457f2e530dc', /button hidden data-hajji-legacy-action/],
  ];
  const boxTag = '<div class=" cvt-1568371626-box';
  for (const [id, expected] of slots) {
    const at = html.indexOf('id="' + id + '"');
    const start = html.lastIndexOf(boxTag, at);
    const end = html.indexOf(boxTag, at);
    if (at < 0 || start < 0 || end <= at || end - start > 2400 || !expected.test(html.slice(start,end))) {
      throw Error('Unexpected closing section box: ' + id);
    }
    html = html.slice(0,start) + html.slice(end);
  }
  return html;
};
const emptyDemoBand = {
  d: { start: 23535, end: 26007 },
  m: { start: 24328, end: 26315 },
};
const removeEmptyLegacyDemoBand = (html) => {
  // Isolate the illustrated band with four orphaned Video Demo links.
  // Earlier course demos, offer and FAQ are outside these slots.
  const boxes = {
    'element-body': ['box2b1a30bd-7390-b35c-3d53-16cb750f7677'],
    'src="data:image/svg+xml,': [
      'box802e2a30-5378-4aa3-d621-ba0ad39026ad',
      'box49c3baa3-ae7d-47e6-e2a8-820ab50e3bf3','boxe254f702-f880-dc6a-3b7b-8643275ac3c9',
      'boxee972a8e-cd07-392a-987d-0177e365656c','boxe17b1a67-732a-1122-0556-532ebe151790',
      'box96d212b6-35a7-895e-14a2-7b6ff9348fb0','box882c85d9-171b-3799-47b3-e3b18e613fbd',
      'boxfd5f421b-f731-0727-145b-de3c6d68151c','boxfbdc4064-857b-c6d2-8356-2ffbddefe9b7',
      'box6a98daf4-466d-b402-d4d0-b3f034442b4d','box6d2dfc5d-1420-a0eb-2b1f-60a4ded059c3',
      'box0715ff3b-0549-e255-ece1-99dd934dc4f5','box0451b7d3-c995-e20d-3917-bde9555f1d3a',
    ],
    '>Video Demo</a>': [
      'box75a81ba4-bba4-06ba-a162-d0de50a74e94','box457f7347-c441-7c8f-db2e-f4b4f7f0b5d1',
      'boxcc728ecc-f40a-a10b-1c62-924897f5aeff','box53565f21-1755-5451-fd36-b1728e6beac8',
    ],
  };
  const prefix = '<div class=" cvt-1568371626-box';
  for (const [expected, ids] of Object.entries(boxes)) for (const id of ids) {
    const at = html.indexOf('id="' + id + '"');
    const start = html.lastIndexOf(prefix, at);
    const end = html.indexOf(prefix, at);
    if (at < 0 || start < 0 || end <= at || end - start > 10000 || !html.slice(start,end).includes(expected)) {
      throw Error('Unexpected legacy demo band box: ' + id);
    }
    html = html.slice(0,start) + html.slice(end);
  }
  return html;
};
const legacyFaqIds = new Set([
  'box5e4a1926-e461-8a2d-6317-1db244c81387','box3cfbbe43-9872-07e6-f34a-acaf6121f814',
  'box9580d828-1167-c435-85eb-6c0208a19738','box5c8fbc2c-965e-0b1a-2b39-4bc3ba5c9c0e',
  'box08c30cc7-6249-3bb4-a5ca-739e0292558a','boxfbdc5161-cf0d-2497-2476-3932468614ff',
  'box18a2f6a7-4ab5-c7d7-4971-f63605fed40c','box669f7bcc-861f-0667-8443-b8c9c2594d80',
  'boxaf95bdd2-05e1-6d9c-71b1-05b7221bb4ac','box876d0c91-a945-90be-1f37-b062650281a6',
  'boxc3ca5d2d-3765-5d16-2c74-05b160d7def7','box614f364d-8607-bb6d-b00f-51d3e034649a',
  'boxe5ca1694-2de0-d7d7-7f1c-056ef96d5757','box4e9388b7-01c7-3da4-2e79-78c20aaffa4a',
  'box220166f6-06ae-8036-7e5f-46b5184672c1','box6e24b33a-4b99-dadf-7480-dea21d88c245',
  'box0dfde1ba-001e-739a-c32d-899d8fccee99','box95633d18-ab18-39e7-858f-cf77ae2c4d01',
  'box3cf1f653-7bc3-2668-63ef-aa4920530e70','box14e34d71-6026-1ca7-f3bd-450e479f13a8',
  'boxac27f884-cff3-fe2e-bbf4-67b0cdf69973','box719c90c0-4a11-a448-65ea-18bcd2590bfb',
  'box59457087-6540-e366-ca61-89ec3b6c8328','box4764114d-75e0-4dd1-bd6e-cd1fe5234c5b',
  'boxb3fc7b29-dcbf-a811-de54-25625b7ed4b3','box750908ed-6235-bf6d-b574-0544486f9f3e',
  'boxb02e103d-dea5-8bd2-33cb-a0ba76127936','box9dcd1191-e349-2460-5b27-984b2f7f212e',
  'box50976216-1e4a-8da8-1b12-e0abcf58d594','box056a088f-e706-68a2-9490-6eed0ab112f2',
  'boxe44d0e37-8588-80ee-3873-60b35846fbcb','boxc933846d-abbf-6b3e-773c-1e2bdff89e06',
  'box15672bee-2b30-8e2a-bf2d-8502b348f64e','box99b05bbf-56ce-eba6-7b70-bb683a9b5a2e',
  'boxd78cc0d5-fb2c-6edf-4881-b2c8fdd78a9c','box47800237-90f8-072e-34ba-79c710402f68',
  'box24b2d4fc-c47e-8525-ae37-ee9d054876de','box26ba54d8-4dd9-b261-ac0b-9f8edabfe676',
  'box8c199d38-c958-5d3e-4bf7-181dd9d0e0b6','box295b5033-a275-5aa0-fab0-a0e3d125df13',
  'box1a080f6e-c346-6cf2-a873-26e246eb265b','boxce11c4e7-46a9-5e71-5d21-f1ab484a52a7',
  'box48f8c6a7-5469-b304-f3d4-39de3bf03538','box1c6a1fe6-4345-5ee4-512a-441c2952de76',
  'boxe123429a-eb66-1585-0907-2e06933332e2','box088aa2a4-07d1-ad57-04b6-0e178cd7d91f',
  'box96f6e252-a3c5-1b3b-dddb-9dd1e1c1ed3f','box21430479-6cc9-d7db-6555-f0513449447b',
  'box918496b9-9341-7ed7-7028-1ce555e53f6d'
]);
const aiCourses = [
  {
    id: 'kelas-ai-chatgpt-plus', titleId: 'aj-ai-class-one-title', number: '01',
    banner: 'kelas-ai-01-chatgpt-plus.webp', title: 'Cara Dapat ChatGPT Plus Gratis?',
    descriptions: [
      'Belajar cek promo atau undangan uji coba resmi ChatGPT Plus, lihat apakah akun Anda memenuhi syarat, dan pastikan totalnya Rp0 sebelum konfirmasi.',
      'Cek juga kapan harga normal mulai berlaku dan cara membatalkan. Kalau tidak ada promo, mulai belajar pakai ChatGPT Free.',
    ],
  },
  {
    id: 'kelas-ai-karyawan-chatgpt', titleId: 'aj-ai-class-six-title', number: '02',
    banner: 'kelas-ai-02-karyawan-chatgpt.webp', title: 'Cara Bikin Karyawan AI Pake ChatGPT',
    descriptions: [
      'Bikin asisten di ChatGPT untuk satu tugas yang sering berulang, misalnya menulis caption produk atau menyiapkan balasan untuk calon pembeli.',
      'Tentukan tugas dan batasannya, beri contoh gaya bahasa Anda, lalu uji dengan tiga contoh sebelum dipakai sehari-hari.',
    ],
  },
  {
    id: 'kelas-ai-web-membership', titleId: 'aj-ai-class-two-title', number: '03',
    banner: 'kelas-ai-03-web-membership.webp', title: 'Cara Bikin Web Membership dengan Pembayaran Otomatis',
    descriptions: [
      'Pakai bantuan AI untuk bikin halaman daftar, checkout, dan area member dalam satu website.',
      'Belajar menghubungkan pembayaran dan membuka akses member setelah transaksi terverifikasi. Coba dulu alur pembayaran berhasil, tertunda, dan gagal sebelum menerima pembayaran sungguhan.',
    ],
  },
  {
    id: 'kelas-ai-baca-bales-email', titleId: 'aj-ai-class-three-title', number: '04',
    banner: 'kelas-ai-04-baca-bales-email.webp', title: 'Baca & Bales Email Dikerjain AI',
    descriptions: [
      'Belajar pakai AI untuk merangkum email yang masuk dan memilah mana yang perlu dibalas dulu, seperti pertanyaan pembeli atau revisi dari klien.',
      'Praktik bikin draf balasan dengan gaya bahasa sendiri dan atur ringkasan harian dari Gmail yang terhubung. Balasan baru dikirim setelah Anda cek dan setujui.',
    ],
  },
  {
    id: 'kelas-ai-ngonten-tiap-hari', titleId: 'aj-ai-class-four-title', number: '05',
    banner: 'kelas-ai-05-ngonten-tiap-hari.webp', title: 'Cara Nyuruh AI Ngonten Terus Tiap Hari',
    descriptions: [
      'Pakai AI untuk bikin kalender 7 hari. Ubah satu ide jadi pesan untuk Channel dan Grup WA, tulisan untuk Threads dan Facebook, atau naskah video untuk Instagram, TikTok, dan YouTube.',
      'Cek hasilnya, jadwalkan di kanal yang mendukung, dan posting manual di kanal lainnya.',
    ],
  },
  {
    id: 'kelas-ai-berita-tiap-hari', titleId: 'aj-ai-class-five-title', number: '06',
    banner: 'kelas-ai-06-berita-tiap-hari.webp', title: 'Nyuruh AI Kirimin Berita Tiap Hari',
    descriptions: [
      'Pilih topik yang ingin Anda ikuti, seperti AI, bisnis online, atau kabar lokal. Atur jam kirim agar ringkasan berita masuk ke chat tanpa perlu minta ulang.',
      'Praktik bikin briefing pagi berisi tiga kabar penting, alasan kenapa perlu tahu, dan tautan sumber untuk dicek.',
    ],
  },
  {
    id: 'kelas-ai-gambar-promosi', titleId: 'aj-ai-class-seven-title', number: '07',
    banner: 'kelas-ai-07-gambar-promosi.webp', title: 'Cara Nyuruh AI Buatin Gambar Promosi',
    descriptions: [
      'Ubah satu foto produk dari HP jadi poster promosi yang siap dipakai. Beri AI arahan soal warna, teks, dan bagian foto yang harus tetap sama.',
      'Praktik bikin dua versi: vertikal untuk Status WhatsApp dan kotak untuk feed Instagram. Cek nama produk, harga, dan tulisannya sebelum diposting.',
    ],
  },
  {
    id: 'kelas-ai-artikel-carousel', titleId: 'aj-ai-class-eight-title', number: '08',
    banner: 'kelas-ai-08-artikel-carousel.webp', title: 'Suruh AI Ubah Artikel Jadi Carousel Instagram',
    descriptions: [
      'Ubah satu artikel jadi carousel Instagram: satu cover yang menarik dan lima slide yang merangkum poin penting dengan bahasa yang gampang dipahami.',
      'Praktik pilih ide utama, ringkas tiap slide tanpa mengubah fakta, cantumkan sumber, lalu tambahkan watermark brand. Hasilnya enam gambar 4:5 siap diunggah.',
    ],
  },
  {
    id: 'kelas-ai-kloning-website', titleId: 'aj-ai-class-nine-title', number: '09',
    banner: 'kelas-ai-09-kloning-website.webp', title: 'Nyuruh Karyawan AI Mengkloning Website Orang',
    descriptions: [
      'Punya contoh website yang disukai? Belajar kasih arahan ke karyawan AI untuk memetakan susunan halaman, dari bagian pembuka sampai tombol daftar.',
      'Praktik bikin landing page versi bisnis Anda dengan teks, foto, dan logo sendiri. Pakai referensi yang diizinkan, lalu cek hasilnya di HP sebelum tayang.',
    ],
  },
];
const aiClassBand = { d: { from: 8712, height: 310 * aiCourses.length }, m: { from: 8839, height: 505 * aiCourses.length } };
// The original course catalogue has been replaced with AUTOJUALAN's own AI classes.
const retiredBonusLayout = {
  d: { nextSection: 12843, cut: 3990, backdropCut: 3389 },
  m: { nextSection: 12050, cut: 3155, backdropCut: 2883 },
};
const stripRetiredBonusSlider = (html) => {
  const oldBoxes = [
    ['box736fa56d-3ee5-a3df-4574-04116465003f', /EMAIL MASTERCLASS[\s\S]*TELEGRAM FORMULA/],
    ['boxdc3f026c-1e96-06a4-39fb-b9f69b55df78', /data-hajji-square-photo="slot"/],
    ['box04b4e9c2-bb3c-9db6-4dbc-75e47725b703', /data-hajji-square-photo="slot"/],
  ];
  const opening = '<div class=" cvt-1568371626-box';
  for (const [id, expected] of oldBoxes) {
    const at = html.indexOf('id="' + id + '"');
    const begin = html.lastIndexOf(opening, at);
    const end = html.indexOf(opening, at);
    if (at < 0 || begin < 0 || end <= at || !expected.test(html.slice(begin, end))) {
      throw Error('Unexpected retired bonus content: ' + id);
    }
    html = html.slice(0, begin) + html.slice(end);
  }
  const controls = '<!-- Tombol Arrow Kanan -->';
  const from = html.indexOf(controls);
  const modal = '<!-- MODAL POPUP: LIST MATERI -->';
  const data = html.indexOf('const courseData = {', from);
  const finish = data < 0 ? -1 : html.indexOf('</script>', data);
  if (from < 0 || data <= from || finish <= data
    || html.indexOf(controls, from + controls.length) !== -1
    || !html.slice(from, data).includes(modal)
    || !html.slice(data, finish).includes('function openListModal(')) {
    throw Error('Unexpected retired bonus modal block');
  }
  return html.slice(0, from) + html.slice(finish + '</script>'.length);
};
// Retire the old business-template catalogue, not the current AI or Manasik bonuses.
const oldBusinessBand = {
  d: { start: 12843, next: 15747, gutter: 104 },
  m: { start: 12050, next: 16736, gutter: 386 },
};
const authoredBoxValues = (rules, classes, type) => {
  const names = new Set(classes.trim().split(/\s+/));
  return rules.filter(([name]) => name.startsWith(type) && names.has(name)).map(([, val]) => val).join(';');
};
const authoredTop = values => [...values.matchAll(/(?:^|;)\s*top:\s*(-?\d+(?:\.\d+)?)px/g)].at(-1)?.[1];
const removeOldBusinessBonus = (html, boxes, rules) => {
  const ids = new Set(boxes.filter(([, classes, id]) => {
    const inside = Object.entries(oldBusinessBand).map(([type, {start, next}]) => {
      const top = Number(authoredTop(authoredBoxValues(rules, classes, type)));
      return top >= start && top < next;
    });
    if (inside[0] !== inside[1]) throw Error('Ambiguous business bonus box: ' + id);
    return inside[0];
  }).map(([, , id]) => id));
  if (ids.size !== 64 || !ids.has('box32d467bd-e55c-30db-e830-6a7f92b2093f')) {
    throw Error('Unexpected old business bonus catalogue');
  }
  return {html: removeCanvasBoxes(html, ids), ids};
};
const removeCanvasBoxes = (html, ids) => {
  const ranges = [];
  const walk = node => {
    const id = node.attrs?.find(a => a.name === 'id')?.value;
    if (ids.has(id)) {
      const parent = node.parentNode?.attrs?.find(a => a.name === 'class')?.value;
      const loc = node.sourceCodeLocation;
      if (parent !== 'main-page page-section funnel-entry-page' || !loc?.endTag) {
        throw Error('Unexpected landing panel node: ' + id);
      }
      ranges.push([loc.startOffset, loc.endOffset]);
      return;
    }
    for (const child of node.childNodes ?? []) walk(child);
  };
  walk(parse(html, {sourceCodeLocationInfo: true}));
  if (ranges.length !== ids.size) throw Error('Incomplete landing panel removal');
  for (const [a,b] of ranges.sort((x,y) => y[0]-x[0])) html = html.slice(0,a) + html.slice(b);
  return html;
};
const oldLicenseIds = new Set([
  'boxbc31ef06-6d02-6381-a8d9-2af35b06c73d',
  'box8c8bdb5c-c451-c916-fce3-2d681b2f3447',
  'box5938951e-007b-ced0-f851-e54218d293c1',
]);
const removeEmptyLegacyMediaSection = (html) => {
  html = stripRetiredBonusSlider(removeEmptyLegacyDemoBand(html));
  // This isolated light panel had no copy or functioning media; keep the hero video slot.
  const ids = [
    ['boxceb90730-ffaa-ab59-a8a1-533392e6978b', /class="[^"]*element-body[^"]*"/],
    ['box1f371e9a-4d57-4578-364b-80c8e8202526', /<img\b[^>]*src="data:image\/svg\+xml,/],
    ['box4a9691dc-8d96-d3a6-63dd-e9494d8f8547', /data-empty-media="true"/],
  ];
  for (const [id, check] of ids) {
    const at = html.indexOf('id="' + id + '"');
    const start = html.lastIndexOf('<div class=" cvt-1568371626-box', at);
    const end = html.indexOf('<div class=" cvt-1568371626-box', at);
    if (at < 0 || start < 0 || end <= at || end - start > 1400 || !check.test(html.slice(start, end))) {
      throw Error('Unexpected empty media section box: ' + id);
    }
    html = html.slice(0, start) + html.slice(end);
  }

  const authored = [...html.matchAll(/<style>([\s\S]*?)<\/style>/g)].find(([, css]) =>
    /\.d315\s*\{[^{}]*top:7699px/.test(css) && /\.m341\s*\{[^{}]*top:8285px/.test(css))?.[1];
  if (!authored) throw Error('Missing empty panel desktop/mobile geometry');
  const rules = [...authored.matchAll(/\.(d\d+|m\d+)\s*\{([^{}]+)\}/g)].map(([, name, val]) => [name, val]);
  const scopeStart = html.indexOf('<div class="main-page page-section funnel-entry-page">');
  if (scopeStart < 0) throw Error('Missing landing page canvas');
  const boxes = [...html.slice(scopeStart).matchAll(/<div class=" cvt-1568371626-box ([^"]*)" id="(box[a-f0-9-]+)"[^>]*>/g)];
  const business = removeOldBusinessBonus(html, boxes, rules);
  html = removeCanvasBoxes(business.html, oldLicenseIds);
  // Strip the original FAQ only; the replacement is a normal-flow section.
  for (const [, , id] of boxes) if (legacyFaqIds.has(id)) {
    const at = html.indexOf('id="' + id + '"', scopeStart);
    const prefix = '<div class=" cvt-1568371626-box';
    const begin = html.lastIndexOf(prefix, at);
    const end = html.indexOf(prefix, at);
    if (begin < scopeStart || end <= at) throw Error('Unexpected old FAQ slot: ' + id);
    html = html.slice(0,begin) + html.slice(end);
  }
  const geometry = (type, start, height) => {
    const unit = type === 'm' ? 'vw' : 'px';
    const scale = type === 'm' ? 100 / 480 : 1;
    const end = start + height;
    // Keep both purchase actions above the removed license panel.
    const faqStart = type === 'm' ? 27928 : 27673;
    const demo = emptyDemoBand[type];
    const demoCut = demo.end - demo.start;
    const gallery = memberGalleryLayout[type];
    const galleryCut = gallery.after - gallery.before - gallery.height;
    const preview = testimonialPreviewLayout[type];
    const previewGrowth = preview.height - (preview.after - preview.before);
    const aiClass = aiClassBand[type];
    const retiredBonus = retiredBonusLayout[type];
    const band = oldBusinessBand[type];
    const businessCut = band.next - band.start - band.gutter;
    let shifted = 0;
    const styles = boxes.flatMap(([, classes, id]) => {
      const values = authoredBoxValues(rules, classes, type);
      const top = authoredTop(values);
      const boxHeight = [...values.matchAll(/(?:^|;)\s*height:\s*(\d+(?:\.\d+)?)px/g)].at(-1)?.[1];
      if (top == null || legacyFaqIds.has(id) || business.ids.has(id) || oldLicenseIds.has(id)) return [];
      const selector = '.main-page.page-section>#' + id;
      const faqTrim = id === 'boxd8930a1a-d87f-95bc-d64d-8dad26dba051'
        ? ';height:' + (faqStart - +top) + 'px!important' : '';
      const demoOverlap = +top < demo.start && boxHeight
        ? Math.max(0, Math.min(+top + +boxHeight, demo.end) - demo.start) : 0;
      if (+top < start && boxHeight && +top + +boxHeight >= end) {
        // The long ivory backdrop spans the removed panel and the new bonus.
        const insertion = +top + +boxHeight >= bonusLayout[type].before ? bonusLayout[type].height : 0;
        return [selector + '{height:' + (+boxHeight - height + insertion - demoOverlap) + 'px!important}'];
      }
      if (+top < end) return [];
      shifted++;
      const nextTop = +top - height + (+top >= bonusLayout[type].before ? bonusLayout[type].height : 0)
        - (+top >= gallery.after ? galleryCut : 0) + (+top >= preview.after ? previewGrowth : 0)
        - (+top >= demo.end ? demoCut : 0) + (+top >= aiClass.from ? aiClass.height : 0)
        - (+top >= retiredBonus.nextSection ? retiredBonus.cut : 0)
        - (+top >= band.next ? businessCut : 0);
      let origin = '';
      if (type === 'm') {
        const parts = [...values.matchAll(/transform-origin:\s*(-?\d+(?:\.\d+)?px|0)\s+-?\d+(?:\.\d+)?px/g)].at(-1);
        if (!parts) throw Error('Missing mobile transform origin: ' + id);
        origin = ';transform-origin:' + parts[1] + ' ' + (-nextTop) + 'px!important';
      }
      return [selector + '{top:' + nextTop + 'px!important' + origin + (id === 'boxd1c67a01-f111-785f-3b41-1037c515f21e' ? ';height:' + (+boxHeight + aiClass.height - retiredBonus.backdropCut) + 'px!important' : demoOverlap ? ';height:' + (+boxHeight - demoOverlap) + 'px!important' : faqTrim) + '}'];
    });
    if (shifted < 100) throw Error('Incomplete reflow after removing the empty media section');
    return '.main-page.page-section{height:' + ((faqStart + bonusLayout[type].height - height - galleryCut + previewGrowth - demoCut + aiClass.height - retiredBonus.cut - businessCut) * scale) + unit + '!important}' + styles.join('');
  };
  return html.replace('</head>', '<style id="aj-collapse-empty-media">'
    + '@media(min-width:960px){' + geometry('d', 7562, 894) + '}'
    + '@media(max-width:959px){' + geometry('m', 8243, 325) + '}'
    + '</style></head>');
};
const clarifyReferenceGallery = (html) => {
  // Keep the temporary reference artwork visible without presenting it as AUTOJUALAN customer evidence.
  const headings = [
    ['box10829a24-8c4d-9290-ecc7-72e0bf7eddbf', /Para Expert/i, 'Galeri Referensi'],
    ['box2c61599b-5d80-dadc-dd3e-8f59bea3f67c', /6500\+ Member/, 'Gambar dari Jualagi. Bukan testimoni AUTOJUALAN.'],
  ];
  for (const [id, original, replacement] of headings) {
    const start = html.indexOf('id="' + id + '"');
    const end = html.indexOf('</p>', start);
    if (start < 0 || end < 0 || end - start > 1500 || !original.test(html.slice(start,end))) throw Error('Missing reference gallery heading: ' + id);
    const previous = html.slice(start,end);
    let written = false;
    const next = previous.replace(/(<span\b[^>]*>)[^<]*(<\/span>)/g,(_all,open,close)=>{
      if (written) return '';
      written = true;
      return open + replacement + close;
    });
    if (!written) throw Error('Missing reference gallery text: ' + id);
    html = html.slice(0,start) + next + html.slice(end);
  }
  return html;
};
const renderBrandTypography = (html) => {
  const directory = './jualagi-assets/webfonts/';
  const faces = ['Raleway','Nunito'].flatMap(family => ['normal','italic'].map(style =>
    '@font-face{font-family:"' + family + '";src:url("' + directory + 'aj-' + family.toLowerCase() + '-' + style + '.woff2") format("woff2");font-style:' + style + ';font-weight:200 900;font-display:swap}'
  )).join('');
  const preload = ['raleway','nunito'].map(family =>
    '<link rel="preload" href="' + directory + 'aj-' + family + '-normal.woff2" as="font" type="font/woff2" crossorigin>'
  ).join('');
  const style = '<style id="hajji-brand-typography">' + faces + `
:root{--aj-heading-font:"Raleway",system-ui,sans-serif;--aj-body-font:"Nunito",system-ui,sans-serif}
body,.main-page,.main-page .cvt-1568371626-element-body,#hajji-brand-hero,.hajji-offer-card,.hajji-flaticon-credit{font-family:var(--aj-body-font)!important}
.main-page :is(p,li,a,label,summary,span,strong,b,small,del,em,figcaption,input,textarea,select):where(:not([class*="fa-"],.fas,.fab,.far,.material-icons)){font-family:var(--aj-body-font)!important}
.main-page :is(h1,h2,h3,h4,h5,h6,b,strong,button),.main-page :is(h1,h2,h3,h4,h5,h6,b,strong,button) :where(:not(svg,svg *,[class*="fa-"],.fas,.fab,.far,.material-icons)){font-family:var(--aj-heading-font)!important}
@media(min-width:960px){.main-page :is(.d16,.d16 *){font-family:var(--aj-heading-font)!important}}
@media(max-width:959px){.main-page :is(.m15,.m15 *){font-family:var(--aj-heading-font)!important}}
#hajji-brand-hero :is(h1,h1 span,.benefits li,.aj-hero-steps li,.promise,button),.hajji-offer-card :is(h2,button,strong),.main-page .hajji-intro-badge,.main-page .hajji-intro-name,.main-page .hajji-how-card-copy h3,.main-page .hajji-how-shot figcaption{font-family:var(--aj-heading-font)!important}
#hajji-brand-hero .promise small,.hajji-offer-card p,.hajji-offer-timer span,.main-page .hajji-how-card-copy p,.hajji-flaticon-credit a{font-family:var(--aj-body-font)!important}
.hajji-offer-timer strong{font-variant-numeric:lining-nums tabular-nums}
</style>`;
  return html.replace('</head>',preload+style+'</head>');
};
const html = renderConfirmedOfferPanel(renderBrandedPage(populateSquareImages(updateAboutAutojualan(rebrandReferenceCopy(replaceActivationSteps(snapshot.html))))
  // Relative assets are served on either production alias. Leave the sandbox and all other CSP directives intact.
  .replace(/<meta http-equiv="Content-Security-Policy"[^>]*>/i, (policy) =>
    policy.replaceAll('https://hajji.digital http://127.0.0.1:5207', 'https://hajji.digital https://autojualan.biz.id/jualagi-assets/ http://127.0.0.1:5207')
      .replace("img-src data:;", "img-src data: https://autojualan.biz.id/lp3-media/autojualan-square-placeholder-v1.jpg https://hajji.digital/lp3-media/autojualan-square-placeholder-v1.jpg http://127.0.0.1:5207/lp3-media/autojualan-square-placeholder-v1.jpg;"))
  .replace(/<script\s+src="\.\/jualagi-assets\/external\/2b0c71283684a80b19\.js"[^>]*><\/script>/gi, '')
  .replace(/(<[a-z][^>]* class=")([^"]*\bpresto-player\b[^"]*)"/gi, (_all, open, names) => open + names.replace(/\bpresto-player\b/g, 'media-placeholder') + '"')
  .replace(/<div class="play-overlay\s*">\s*<button[^>]*><\/button>\s*<\/div>/gi, '')));
const renderContentsHeading = (html) => {
  const heading = 'box8856b6a6-9ebf-2551-cdf0-39b6c9d21935';
  const blank = 'box5c4d87de-aabb-9aab-78be-a51cea608c70';
  const subtitle = 'boxc7b7ee36-7503-1666-5561-8bcfaef81b1d';
  const title = 'Apa saja yang ada di dalam';
  const copy = 'AUTOJUALAN membantu menyiapkan dan menjadwalkan konten promosi untuk Status WhatsApp atau Threads.';
  const boxStart = (id) => {
    const at = html.indexOf('id="' + id + '"');
    return at < 0 ? -1 : html.lastIndexOf('<div class=" cvt-1568371626-box', at);
  };
  const a = boxStart(heading), b = boxStart(blank), c = boxStart(subtitle);
  const end = html.indexOf('<div class=" cvt-1568371626-box', c + 1);
  if (a < 0 || !(a < b && b < c && c < end) || end - a > 2600
      || !html.slice(a, b).includes('>' + title + '</span>')
      || !html.slice(b, c).includes('src="data:image/svg+xml,')
      || !html.slice(c, end).includes('>' + copy + '</span>')) throw Error('Unexpected AUTOJUALAN contents heading');
  const open = html.indexOf('>', a) + 1;
  const courseCards = aiCourses.map(({id,titleId,number,banner,title,descriptions}) =>
    '<article id="'+id+'" class="aj-ai-class" aria-labelledby="'+titleId+'">'
    + '<img src="./lp3-media/'+banner+'" width="1280" height="720" loading="lazy" decoding="async" alt="">'
    + '<div class="aj-ai-class-copy"><p class="aj-ai-class-kicker">Kelas AI '+number+'</p>'
    + '<h3 id="'+titleId+'">'+title+'</h3>'
    + descriptions.map(description=>'<p>'+description+'</p>').join('')
    + '</div></article>').join('');
  html = html.slice(0, open) + '<div class="aj-contents-intro">'
    + '<h2 id="aj-contents-heading">Bonus Tambahan Lagi</h2>'
    + '<p>Kelas-kelas pembelajaran AI</p></div>'
    + courseCards + '</div>' + html.slice(end);
  const slot = '.main-page.page-section>#' + heading;
  // Keep the introduction and class cards in one uninterrupted section.
  const style = '<style id="aj-contents-heading-style">'
    + slot + `{left:calc(50% - 420px)!important;width:840px!important;top:calc(7658px + ${bonusLayout.d.height}px)!important;height:${140+aiClassBand.d.height}px!important;--aj-ai-intro-height:140px}`
    + '.main-page .aj-contents-intro{box-sizing:border-box;height:var(--aj-ai-intro-height);display:grid;align-content:end;justify-items:center;gap:12px;padding:0 12px;text-align:center;color:#0b0b0b}'
    + '.main-page #aj-contents-heading{margin:0;font:800 36px/1.36 var(--aj-heading-font)}'
    + '.main-page .aj-contents-intro p{margin:0;max-width:660px;font:400 20px/1.42 var(--aj-body-font)}'
    + '@media(max-width:959px){' + slot + `{left:24px!important;width:432px!important;top:calc(8276px + ${bonusLayout.m.height}px)!important;height:${210+aiClassBand.m.height}px!important;--aj-ai-intro-height:210px;transform-origin:-24px calc(-8276px - ${bonusLayout.m.height}px)!important}`
    + '.main-page .aj-contents-intro{gap:10px;padding:0}.main-page #aj-contents-heading{font-size:30px;line-height:1.22}.main-page .aj-contents-intro p{font-size:21px;line-height:1.35}}'
    + '.main-page .aj-ai-class{box-sizing:border-box;display:grid;grid-template-columns:minmax(0,1.1fr) minmax(0,1fr);align-items:center;gap:20px;margin:18px 0 0;padding:14px;border:1px solid #ccc;border-radius:17px;background:#fff;color:#0b0b0b}'
    + '.main-page .aj-ai-class img{width:100%;height:auto;aspect-ratio:16/9;display:block;object-fit:cover;border-radius:10px;background:#0b0b0b}'
    + '.main-page .aj-ai-class-copy{padding:0 2px}.main-page .aj-ai-class-copy h3{margin:5px 0 9px;font:850 28px/1.08 var(--aj-heading-font);color:#0b0b0b}'
    + '.main-page .aj-ai-class-copy p{margin:0 0 6px;font:500 16px/1.36 var(--aj-body-font);color:#202020}'
    + '.main-page .aj-ai-class-copy .aj-ai-class-kicker{display:inline-block;padding:4px 8px;border-radius:5px;background:#ffde59;color:#111;font-weight:900}'
    + '@media(max-width:959px){.main-page .aj-ai-class{grid-template-columns:minmax(0,1fr);gap:10px;margin:14px 0 0;padding:11px}.main-page .aj-ai-class-copy h3{font-size:27px}.main-page .aj-ai-class-copy p{font-size:17px;line-height:1.3}}'
    + '</style>';
  const assets = ['https://autojualan.biz.id','https://hajji.digital','http://127.0.0.1:5207']
    .flatMap(origin=>aiCourses.map(({banner})=>origin+'/lp3-media/'+banner)).join(' ');
  return html.replace('</head>', style + '</head>')
    .replace(/<meta http-equiv="Content-Security-Policy"[^>]*>/i,policy=>policy.replace('img-src data: ','img-src data: '+assets+' '));
};
const renderProblemSolutionStyle = (html) => {
  // This reference panel has ten rows of seven absolute-positioned boxes.
  // Reuse the original painted cards and the original (now empty) label slots.
  const startsAt = 'boxc14dd59f-af35-5540-881a-c3cc61fba28d';
  const endsAt = 'box93982204-8b0e-a983-539f-7e96f5f6145a';
  const boxPrefix = '<div class=" cvt-1568371626-box';
  const start = html.lastIndexOf(boxPrefix, html.indexOf('id="' + startsAt + '"'));
  const end = html.lastIndexOf(boxPrefix, html.indexOf('id="' + endsAt + '"'));
  const comparison = html.slice(start, end);
  const tag = /<div class=" cvt-1568371626-box [^"]*" id="(box[a-f0-9-]+)"[^>]*>/g;
  const slots = [...comparison.matchAll(tag)];
  if (start < 0 || end <= start || slots.length !== 70 || slots[0]?.[1] !== startsAt) throw Error('Unexpected problem/solution panel');
  const labels = {
    problem: '<span class="aj-ps-tag"><span aria-hidden="true">🙁</span> Masalah:</span>',
    solution: '<span class="aj-ps-tag"><span aria-hidden="true">😄</span> Solusi:</span>',
  };
  const group = ['backdrop','problem-card','problem-label','problem-copy','solution-card','solution-label','solution-copy'];
  const styled = slots.map((slot, i) => {
    const role = group[i % group.length];
    const part = comparison.slice(slot.index + slot[0].length, slots[i + 1]?.index ?? comparison.length);
    const box = slot[0].slice(0, -1) + ' data-aj-ps="' + role + '">';
    if (role.endsWith('-label')) {
      if (!part.endsWith('</div>') || !part.includes('src="data:image/svg+xml,')) throw Error('Expected an empty problem/solution label: '+slot[1]);
      return box + labels[role.split('-')[0]] + '</div>';
    }
    if (role.endsWith('-copy') && !part.includes('<p ')) throw Error('Missing problem/solution copy');
    if (role.endsWith('-card') && !part.includes('c44')) throw Error('Missing problem/solution card');
    return (role === 'backdrop' ? slot[0] : box) + part;
  }).join('');
  html = html.slice(0,start) + styled + html.slice(end);
  const introId = 'boxc7328e1c-4cc3-1237-9fae-9e2868e5ed77';
  const introStart = html.indexOf('id="' + introId + '"');
  const introEnd = html.indexOf(boxPrefix,introStart);
  const intro = html.slice(introStart,introEnd);
  const original = 'AUTOJUALAN adalah sebuah solusi instan untuk anda yang ingin memiliki produk digital dan tahu cara menjualnya...';
  if (introStart < 0 || introEnd <= introStart || !intro.includes('>' + original + '</span>')) throw Error('Missing problem/solution intro');
  html = html.slice(0,introStart) + intro.replace('>' + original + '</span>','><span class="aj-ps-brush">' + original + '</span></span>') + html.slice(introEnd);
  const style = `<style id="aj-problem-solution-style">
.main-page.page-section>[data-aj-ps="problem-card"]>.cvt-1568371626-element-body{background:#c2183e!important}
.main-page.page-section>[data-aj-ps="solution-card"]>.cvt-1568371626-element-body{background:#ffde59!important}
.main-page.page-section>[data-aj-ps="problem-copy"] :is(p,span,b,strong,em,u){color:#fff!important}
.main-page.page-section>[data-aj-ps="solution-copy"] :is(p,span,b,strong,em,u){color:#111111!important}
.main-page.page-section>[data-aj-ps$="-label"]{z-index:593!important;pointer-events:none;overflow:visible!important}
.main-page.page-section .aj-ps-tag{box-sizing:border-box;width:182px;min-height:51px;margin-top:13px;padding:0 24px 0 14px;display:flex;align-items:center;gap:12px;clip-path:polygon(0 0,89% 0,100% 50%,89% 100%,0 100%);background:#ffffff;color:#262626;font:800 21px/1 var(--aj-heading-font)!important;white-space:nowrap}
.main-page.page-section [data-aj-ps="problem-label"] .aj-ps-tag{color:#a70b2f}
.main-page.page-section [data-aj-ps="solution-label"] .aj-ps-tag{background:#111111;color:#ffde59}
.main-page.page-section .aj-ps-tag span{font-family:"Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji",sans-serif!important;font-size:25px;line-height:1}
.main-page.page-section #${introId} .aj-ps-brush{color:#111111!important;padding:1px 12px 3px;background:#ffeba0;border-radius:4px 15px 5px 13px;box-decoration-break:clone;-webkit-box-decoration-break:clone}
@media(max-width:959px){.main-page.page-section .aj-ps-tag{width:155px;min-height:46px;margin-top:8px;padding:0 23px 0 11px;gap:9px;font-size:21px!important}.main-page.page-section .aj-ps-tag span{font-size:24px}.main-page.page-section #${introId} .aj-ps-brush{padding:1px 8px 3px}}
</style>`;
  return html.replace('</head>',style+'</head>');
};
const renderAutojualanFaq = (html) => {
  const questions = [
    ['Apa itu AUTOJUALAN?', 'AUTOJUALAN membantu menyiapkan dan menjadwalkan konten promosi untuk kolam yang Anda hubungkan. Kolamnya bisa berupa Status WhatsApp atau Threads.'],
    ['Bagaimana cara mulai?', 'Daftar terlebih dulu. Setelah mendapat akses Member Area, hubungkan akun WhatsApp atau Threads, lalu aktifkan AUTOJUALAN.'],
    ['Apakah saya harus bisa jualan atau punya website?', 'Tidak perlu punya website sendiri. Anda bisa mulai dengan akun WhatsApp atau Threads dan mengikuti panduan di Member Area.'],
    ['Apakah bisa digunakan dari HP?', 'Bisa. Buka Member Area dari browser HP untuk mengikuti panduan dan menghubungkan akun.'],
    ['Bagaimana cara mendapatkan komisi?', 'Bagikan link affiliate Anda. Komisi berasal dari penjualan yang tercatat melalui link itu dan memenuhi ketentuan program. Aktivasi AUTOJUALAN saja tidak otomatis menghasilkan komisi.'],
    ['Apa saja yang saya dapatkan?', 'Anda mendapat akses AUTOJUALAN. Bonusnya mencakup Game Manasik Haji Digital 3D, kelas AI, kelas Bisnis &amp; Digital Marketing, ebook bisnis, dan grup WhatsApp support.'],
    ['Kapan bonus Game Manasik Haji Digital 3D bisa diakses?', 'Setelah AUTOJUALAN aktif, temui Pak Haji di loket Produk dalam Member Area.'],
    ['Di mana saya bisa cek harga dan rincian paket?', 'Klik tombol Daftar AUTOJUALAN di halaman ini untuk melihat rincian dan total pembayaran sebelum melanjutkan.'],
  ];
  const list = questions.map(([q, a]) => '<details><summary>' + q + '</summary><p>' + a + '</p></details>').join('');
  const tail = '<div style="clear:both"></div></div><div id="box72b8d1e2-54f4-171d-0c62-a054ea2aa965"';
  if (html.split(tail).length !== 2) throw Error('Unexpected landing end before FAQ');
  const section = '<section id="faq" class="aj-faq" aria-labelledby="aj-faq-title"><div class="aj-faq-inner"><header><p>FAQ</p><h2 id="aj-faq-title">Pertanyaan yang Sering Ditanyakan</h2></header>' + list + '</div></section>';
  const anchor = '<div id="box72b8d1e2-54f4-171d-0c62-a054ea2aa965"';
  const style = `<style id="aj-faq-style">
.aj-faq{position:relative;box-sizing:border-box;padding:clamp(36px,6vw,78px) 16px;color:#ffffff;background:#0b0b0b;border-top:1px solid #6c6c6c}
.aj-faq-inner{max-width:760px;margin-inline:auto}
.aj-faq header{text-align:center;margin:0 0 clamp(22px,4vw,38px)}
.aj-faq header p{margin:0 0 8px;color:#ffde59;letter-spacing:.15em;font:800 .8rem/1.3 var(--aj-heading-font)}
.aj-faq h2{margin:0;font:800 clamp(1.55rem,3.8vw,2.35rem)/1.2 var(--aj-heading-font);text-wrap:balance}
.aj-faq details{box-sizing:border-box;margin:10px 0 0;border:1px solid #6c6c6c;border-radius:12px;background:#151515}
.aj-faq details[open]{border-color:#8c7625}
.aj-faq summary{box-sizing:border-box;list-style:none;display:grid;grid-template-columns:minmax(0,1fr) 1.7rem;align-items:center;gap:12px;min-height:56px;padding:14px clamp(13px,3vw,22px);font:800 clamp(1rem,2.3vw,1.12rem)/1.36 var(--aj-heading-font);cursor:pointer}
.aj-faq summary::-webkit-details-marker{display:none}
.aj-faq summary::after{content:"";display:block;justify-self:center;width:.58rem;height:.58rem;border-right:2px solid #ffde59;border-bottom:2px solid #ffde59;transform:translateY(-2px) rotate(45deg)}
.aj-faq details[open] summary::after{transform:translateY(2px) rotate(225deg)}
.aj-faq summary:focus-visible{outline:2px solid #ffde59;outline-offset:3px;border-radius:10px}
.aj-faq details p{margin:0;padding:0 clamp(13px,3vw,22px) 17px;color:#ffffff;font:500 1rem/1.55 var(--aj-body-font)}
</style>`;
  return html.replace(tail, '<div style="clear:both"></div></div>' + section + anchor)
    .replace('</head>',style+'</head>');
};
const landing = renderBrandTypography(renderContentsHeading(clarifyReferenceGallery(removeEmptyLegacyMediaSection(removeMarkedClosingSection(renderThreeAutojualanSteps(renderAboutOfferActions(renderAboutPreview(renderLegacyBrandPalette(renderHowItWorksCheckout(renderHowItWorksScreenshots(renderHowItWorksCopy(renderProductIntroduction(html)))))))))))));
const editorialStyle = "\n<style id=\"aj-editorial-bento-style\">\n/* Presentation only: leave all text, checkout hooks, screenshots and scripts in place. */\n#hajji-brand-hero{background:#0b0b0b;gap:clamp(10px,2vw,20px);padding-inline:max(16px,calc((100% - 1140px)/2))}\n#hajji-brand-hero h1{font-size:clamp(28px,5.6vw,70px);font-weight:900;letter-spacing:-.048em;line-height:.99;color:#fff;text-wrap:balance}\n#hajji-brand-hero h1 span{margin-top:.2em;font-size:.61em;letter-spacing:-.025em;line-height:1.08}\n#hajji-brand-hero h1 .hero-title-main{color:#ffde59;font-size:.94em;line-height:1.02}\n#hajji-brand-hero .benefits li{background:transparent;border-color:#666;border-radius:6px;text-align:center;letter-spacing:.015em}\n#hajji-brand-hero .promise{background:transparent;border:0;border-top:1px solid #676767;border-radius:0;padding:13px 0 0}\n#hajji-brand-hero .aj-motion-demo{border-radius:14px;border-color:#646464;background:#151515}\n#hajji-brand-hero .aj-demo-stage{background:#0b0b0b}\n#hajji-brand-hero .aj-hero-steps{max-width:none}\n#hajji-brand-hero .aj-hero-steps li{border-color:#565656;background:transparent}\n#hajji-brand-hero button[data-hajji-checkout]{box-shadow:none}\n#hajji-brand-hero button[data-hajji-checkout]:hover{box-shadow:0 0 22px #ffde5938}\n@media(min-width:960px){\n #hajji-brand-hero{grid-template-columns:minmax(0,1fr) minmax(0,1.1fr);grid-template-areas:\"title demo\" \"benefits demo\" \"promise steps\" \"promise checkout\";align-items:center;text-align:left;column-gap:clamp(26px,4vw,60px);padding-top:clamp(42px,7vw,110px);padding-bottom:clamp(38px,6vw,90px)}\n #hajji-brand-hero h1{grid-area:title;align-self:end;text-wrap:wrap}\n #hajji-brand-hero .benefits{grid-area:benefits;justify-content:flex-start;align-self:start}\n #hajji-brand-hero .promise{grid-area:promise;align-self:start}\n #hajji-brand-hero .aj-motion-demo{grid-area:demo;align-self:end}\n #hajji-brand-hero .aj-hero-steps{grid-area:steps}\n #hajji-brand-hero button[data-hajji-checkout]{grid-area:checkout;width:100%}\n}\n@media(max-width:959px){\n #hajji-brand-hero{max-width:100%;padding-block:clamp(24px,5vw,55px);padding-inline:max(16px,calc((100% - 720px)/2))}\n #hajji-brand-hero h1{font-size:clamp(28px,7.4vw,53px)}\n #hajji-brand-hero .promise{justify-self:center;width:min(100%,460px)}\n}\n/* Bento hierarchy inside the existing member-feature band. */\n.main-page .aj-phone-stage{padding:12px 12px 14px;border:1px solid #d9d9d9;border-radius:22px;box-shadow:none;background:#fff}\n.main-page .aj-phone-track{grid-template-columns:minmax(0,1.55fr) repeat(2,minmax(0,1fr));gap:12px}\n.main-page .aj-phone-frame{max-width:none;height:100%;padding:0;border:1px solid #d9d9d9;border-radius:16px;box-shadow:none;background:#fff}\n.main-page .aj-phone-track>li:first-child .aj-phone-frame{border-color:#0b0b0b;background:#0b0b0b}\n.main-page .aj-phone-screen{min-height:0;height:100%;background:transparent;border-radius:15px}\n.main-page .aj-phone-camera{display:none}\n.main-page .aj-phone-brand{margin:0;background:#0b0b0b;color:#fff}\n.main-page .aj-phone-track>li:first-child .aj-phone-brand{color:#ffde59}\n.main-page .aj-phone-screen img{height:clamp(155px,16vw,208px);object-fit:contain;background:#fff}\n.main-page .aj-phone-track>li:first-child .aj-phone-copy :is(h3,p){color:#fff}\n.main-page .aj-phone-track>li:first-child .aj-phone-copy .aj-phone-index{color:#ffde59}\n.main-page .aj-phone-copy{padding:10px 12px 14px;text-align:left}\n@media(max-width:959px){\n .main-page .aj-phone-track{grid-template-columns:repeat(2,minmax(0,1fr));grid-auto-flow:row;grid-auto-columns:auto;overflow:visible;scroll-snap-type:none;padding:0}\n .main-page .aj-phone-track>li:first-child{grid-column:1/-1}\n .main-page .aj-phone-track>li:first-child img{height:154px}\n .main-page .aj-phone-track>li:not(:first-child) img{height:100px}\n .main-page .aj-phone-brand{font-size:13px;padding:7px 9px}\n .main-page .aj-phone-copy h3{font-size:17px;line-height:1.18}\n .main-page .aj-phone-copy p{font-size:14px;line-height:1.25}\n .main-page .aj-phone-copy .aj-phone-index{font-size:11px!important}\n}\n</style>";
const doodleStyle = "\n<style id=\"aj-section-doodle-style\">\n:root{\n --aj-doodle-dark:url(\"data:image/svg+xml,%3Csvg%20xmlns%3D%22http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg%22%20width%3D%22420%22%20height%3D%22306%22%20viewBox%3D%220%200%20420%20306%22%3E%3Cg%20fill%3D%22none%22%20stroke%3D%22%23ffde59%22%20stroke-opacity%3D%22.15%22%20stroke-width%3D%221.55%22%20stroke-linecap%3D%22round%22%20stroke-linejoin%3D%22round%22%3E%3Cpath%20d%3D%22M51%2042c-14%200-24%208-24%2018s10%2017%2024%2017h3l8%206-1-8c9-3%2014-8%2014-15%200-10-10-18-24-18Z%20M41%2060h1m8%200h1m8%200h1%22%2F%3E%3Cpath%20d%3D%22m155%2098%207-17%206%2017%2017%206-17%206-6%2017-7-17-17-6%2017-6Z%22%2F%3E%3Cpath%20d%3D%22M306%2034c20-7%2038-8%2046%203%205%207%202%2015-9%2019-13%206-29%206-37%2012m30-22c-11-2-32%204-39%2012-12%2012%205%2021%2024%2021%22%2F%3E%3Cpath%20d%3D%22m361%20144%2016-17%2013%208%2014-18m-14%200%2014%200%200%2013%22%2F%3E%3Cpath%20d%3D%22M82%20229c11-17%2020-17%2032%200m-24%2010c7-11%2012-11%2019%200m-11%2010h3%22%2F%3E%3Cpath%20d%3D%22M218%20252c0-10%209-18%2020-18%2012%200%2021%208%2021%2018s-9%2018-21%2018c-11%200-20-8-20-18Zm12%200%206%206%2011-12%22%2F%3E%3Cpath%20d%3D%22m295%20188%2031-9-14%2027-3-12-14-6Zm14%206%2017-15%22%2F%3E%3Cpath%20d%3D%22M24%20176v13m-6-6h12m203-128v12m-6-6h12m130%20191v13m-6-6h12%22%2F%3E%3Ccircle%20cx%3D%22116%22%20cy%3D%2251%22%20r%3D%222.4%22%2F%3E%3Ccircle%20cx%3D%22218%22%20cy%3D%22157%22%20r%3D%222.5%22%2F%3E%3Ccircle%20cx%3D%22350%22%20cy%3D%22101%22%20r%3D%222.2%22%2F%3E%3Ccircle%20cx%3D%22158%22%20cy%3D%22278%22%20r%3D%222.3%22%2F%3E%3C%2Fg%3E%3C%2Fsvg%3E\");\n --aj-doodle-light:url(\"data:image/svg+xml,%3Csvg%20xmlns%3D%22http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg%22%20width%3D%22420%22%20height%3D%22306%22%20viewBox%3D%220%200%20420%20306%22%3E%3Cg%20fill%3D%22none%22%20stroke%3D%22%23111111%22%20stroke-opacity%3D%22.10%22%20stroke-width%3D%221.55%22%20stroke-linecap%3D%22round%22%20stroke-linejoin%3D%22round%22%3E%3Cpath%20d%3D%22M51%2042c-14%200-24%208-24%2018s10%2017%2024%2017h3l8%206-1-8c9-3%2014-8%2014-15%200-10-10-18-24-18Z%20M41%2060h1m8%200h1m8%200h1%22%2F%3E%3Cpath%20d%3D%22m155%2098%207-17%206%2017%2017%206-17%206-6%2017-7-17-17-6%2017-6Z%22%2F%3E%3Cpath%20d%3D%22M306%2034c20-7%2038-8%2046%203%205%207%202%2015-9%2019-13%206-29%206-37%2012m30-22c-11-2-32%204-39%2012-12%2012%205%2021%2024%2021%22%2F%3E%3Cpath%20d%3D%22m361%20144%2016-17%2013%208%2014-18m-14%200%2014%200%200%2013%22%2F%3E%3Cpath%20d%3D%22M82%20229c11-17%2020-17%2032%200m-24%2010c7-11%2012-11%2019%200m-11%2010h3%22%2F%3E%3Cpath%20d%3D%22M218%20252c0-10%209-18%2020-18%2012%200%2021%208%2021%2018s-9%2018-21%2018c-11%200-20-8-20-18Zm12%200%206%206%2011-12%22%2F%3E%3Cpath%20d%3D%22m295%20188%2031-9-14%2027-3-12-14-6Zm14%206%2017-15%22%2F%3E%3Cpath%20d%3D%22M24%20176v13m-6-6h12m203-128v12m-6-6h12m130%20191v13m-6-6h12%22%2F%3E%3Ccircle%20cx%3D%22116%22%20cy%3D%2251%22%20r%3D%222.4%22%2F%3E%3Ccircle%20cx%3D%22218%22%20cy%3D%22157%22%20r%3D%222.5%22%2F%3E%3Ccircle%20cx%3D%22350%22%20cy%3D%22101%22%20r%3D%222.2%22%2F%3E%3Ccircle%20cx%3D%22158%22%20cy%3D%22278%22%20r%3D%222.3%22%2F%3E%3C%2Fg%3E%3C%2Fsvg%3E\");\n}\n#hajji-brand-hero,.main-page.page-section,#aj-game-bonus,.aj-faq,.hajji-offer-card,.hajji-flaticon-credit,\n.main-page.page-section>:is(#box469b85d0-a229-3c04-0701-91c7e682c887,#box17ed92ab-25ee-cdc4-c819-67f462144b1f)>.cvt-1568371626-element-body{\n background-image:var(--aj-doodle-dark)!important;\n background-size:360px auto!important;background-repeat:repeat!important;background-position:center 8px!important;\n}\n.main-page.page-section>:is(#box9e574385-d15f-664c-b1cb-ddfdf1670b23,#box005b6f7a-450c-f83f-f2c8-636fe247a4ab),\n#box9b920d7c-6ff9-229d-1166-7dca62338c39::after,\n#box9b920d7c-6ff9-229d-1166-7dca62338c39>.cvt-1568371626-element-body,\n.main-page.page-section>[data-aj-legacy-palette]>:is(.c25,.c37,.c46,.c48,.c52).cvt-1568371626-element-body:empty{\n background-image:var(--aj-doodle-light)!important;\n background-size:345px auto!important;background-repeat:repeat!important;background-position:center -26px!important;\n}\n.main-page.page-section>:is(#box469b85d0-a229-3c04-0701-91c7e682c887,#box17ed92ab-25ee-cdc4-c819-67f462144b1f)>.cvt-1568371626-element-body{\n background-image:var(--aj-doodle-dark)!important;\n}\n#aj-game-bonus,.aj-faq{background-position:left 12px!important}\n@media(max-width:600px){\n #hajji-brand-hero,.main-page.page-section,#aj-game-bonus,.aj-faq{background-size:285px auto!important}\n}\n</style>";
const mobileHeroStyle = "\n<style id=\"aj-mobile-hero-fix\">\n/* Keep the mobile hero independent of the old fixed-size canvas and desktop grid. */\n@media(max-width:959px){\n #hajji-brand-hero{\n   display:flex;flex-direction:column;align-items:stretch;justify-content:flex-start;\n   width:100%;min-width:0;max-width:none;height:auto;min-height:0;max-height:none;\n   gap:clamp(10px,3vw,18px);overflow:visible;text-align:center;\n   padding-block:clamp(20px,5vw,46px);\n   padding-inline:max(16px,calc((100% - 660px)/2));\n }\n #hajji-brand-hero > :is(h1,.benefits,.promise,.aj-motion-demo,.aj-hero-steps,button[data-hajji-checkout]){\n   width:100%;min-width:0;max-width:100%;height:auto;max-height:none;flex:none;align-self:auto;\n }\n #hajji-brand-hero h1{font-size:clamp(27px,8.2vw,53px);line-height:1.04;white-space:normal;text-wrap:balance}\n #hajji-brand-hero h1 .hero-title-main{font-size:.92em;line-height:1.07}\n #hajji-brand-hero .benefits{gap:6px}\n #hajji-brand-hero .benefits li{padding:5px 8px;font-size:clamp(10px,2.7vw,14px)}\n #hajji-brand-hero .promise{padding-top:9px;line-height:1.2;white-space:normal;overflow:visible}\n #hajji-brand-hero .promise small{margin-top:4px;line-height:1.3}\n #hajji-brand-hero .aj-demo-screen{min-width:0}\n #hajji-brand-hero .aj-demo-controls label{min-width:0}\n #hajji-brand-hero .aj-hero-steps{grid-template-columns:repeat(2,minmax(0,1fr))}\n #hajji-brand-hero button[data-hajji-checkout]{min-height:54px;padding:11px 14px}\n}\n</style>";
const styledLanding = renderAutojualanFaq(await renderGameBonus(renderTestimonialPreview(renderMemberGallery(renderProblemSolutionStyle(landing))),root));
const generatedReference = styledLanding.replace('<meta id="viewport-meta" name="viewport" content="width=device-width">', '<meta id="viewport-meta" name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">').replace('</head>',editorialStyle+doodleStyle+mobileHeroStyle+'</head>');
await fs.writeFile(new URL('public/jualagi-reference.html',root),generatedReference);
const directPath = new URL('public/home-jualagi.html',root);
await fs.writeFile(directPath,renderDirectHome(generatedReference,await fs.readFile(directPath,'utf8')));
console.log('Jualagi layout and '+files.length+' local style/font/runtime files ready. Square placeholders use one same-site image.');
