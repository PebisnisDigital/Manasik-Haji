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
  ['>GRATIS UPDATE KELAS SETIAP BULAN 10 PRODUK BARU</span>','>Duduk, Diam, Duit Datang</span><small class="hajji-commission-note">Komisi dari penjualan yang memenuhi syarat.</small>']
];
let updatedCopy = snapshot.html;
for(const [before,after] of changes){
  if (updatedCopy.split(before).length !== 2) throw Error('Unexpected hero copy: '+before);
  updatedCopy = updatedCopy.replace(before,after);
}
const html = updatedCopy
  .replace('</head>', headerlessCss + heroCopyCss + '</head>')
  .replace(/<script\s+src="\.\/jualagi-assets\/external\/2b0c71283684a80b19\.js"[^>]*><\/script>/gi, '')
  .replace(/(<[a-z][^>]* class=")([^"]*\bpresto-player\b[^"]*)"/gi, (_all, open, names) => open + names.replace(/\bpresto-player\b/g, 'media-placeholder') + '"')
  .replace(/<div class="play-overlay\s*">\s*<button[^>]*><\/button>\s*<\/div>/gi, '');
await fs.writeFile(new URL('public/jualagi-reference.html',root),html);
console.log('Jualagi layout and '+files.length+' local style/font/runtime files ready. No network media.');
