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
const html = snapshot.html
  .replace('</head>', headerlessCss + '</head>')
  .replace(/<script\s+src="\.\/jualagi-assets\/external\/2b0c71283684a80b19\.js"[^>]*><\/script>/gi, '')
  .replace(/(<[a-z][^>]* class=")([^"]*\bpresto-player\b[^"]*)"/gi, (_all, open, names) => open + names.replace(/\bpresto-player\b/g, 'media-placeholder') + '"')
  .replace(/<div class="play-overlay\s*">\s*<button[^>]*><\/button>\s*<\/div>/gi, '');
await fs.writeFile(new URL('public/jualagi-reference.html',root),html);
console.log('Jualagi layout and '+files.length+' local style/font/runtime files ready. No network media.');
