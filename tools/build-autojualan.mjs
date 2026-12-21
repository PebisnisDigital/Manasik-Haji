import { readFileSync, writeFileSync, readdirSync, mkdirSync, existsSync } from 'node:fs';
import { createHash } from 'node:crypto';
import assert from 'node:assert/strict';

const read = path => readFileSync(path, 'utf8');
const out = 'dist/aj-gold';
const manifest = JSON.parse(read('tools/aj-video/manifest.json'));
for (const [path, {parts, sha256}] of Object.entries(manifest)) {
  assert.match(path, /^[a-z0-9/-]+\.mp4$/i);
  const bytes = Buffer.concat(Array.from({length: parts}, (_, i) =>
    readFileSync('tools/aj-video/' + path + '.part' + String(i).padStart(2, '0'))));
  assert.equal(createHash('sha256').update(bytes).digest('hex'), sha256, path);
  mkdirSync(out + '/' + path.slice(0, path.lastIndexOf('/')), {recursive: true});
  writeFileSync(out + '/' + path, bytes);
}

// Share the original form markup and coupon, login and payment modules across both entry points.
const source = read('public/landing-autojualan.html');
const dialogs = source.match(/<dialog\b[^>]*>[\s\S]*?<\/dialog>/g);
assert.equal(dialogs?.length, 2);
const css = read('public/lp3-media/autojualan-sales.css');
const start = css.indexOf('\ndialog{');
assert.ok(start > 0);
writeFileSync(out + '/style/dialog.css', css.slice(start));
const phone = read('src/registrationHandoff.ts').match(/const ADMIN_WHATSAPP\s*=\s*['"](\d+)['"]/)[1];
const body = readdirSync('tools/aj-gold').filter(f=>f.endsWith('.html')).sort()
  .map(f=>read('tools/aj-gold/' + f)).join('\n').replaceAll('{{ADMIN_WHATSAPP}}',phone);
const styles = ['reset','fonts','components','layout','branding','dialog','sales'];
// Never give an unconfigured preview access to production registrations.
const review = process.env.VERCEL_ENV === 'preview' &&
  !(process.env.HAJJI_TICKET_GATEWAY && process.env.VITE_SUPABASE_URL && process.env.VITE_SUPABASE_PUBLISHABLE_KEY);
let reviewPrice = 0;
if (review) {
  // Read only the public base price. Never forward a visitor's cookies or store the response.
  try {
    const response = await fetch('https://autojualan.biz.id/api/registration', {
      credentials: 'omit', redirect: 'error', signal: AbortSignal.timeout(5000)
    });
    const price = response.ok && (await response.json()).ticket?.amount;
    if (Number.isSafeInteger(price) && price > 0) reviewPrice = price;
  } catch { console.warn('Base price unavailable for preview'); }
}
const forms = dialogs.join('\n');
const scripts = review ? '<script type="module" src="./aj-gold/review.js"></script>' :
  '<script type="module" src="./lp2-media/checkout.js"></script>\n<script defer src="./lp2-media/member-login.js"></script>';
const html = `<!doctype html>
<html lang="id" ${review ? 'data-review-price="' + reviewPrice + '"' : ''} class="__variable_b2b8b6 __variable_b70d07 __variable_2147f8 __variable_d91d10" data-checkout-title="DAFTAR AUTOJUALAN" data-member-destination="autojualan">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="theme-color" content="#090909">
${process.env.VERCEL_ENV === 'production' ? '' : '<meta name="robots" content="noindex,nofollow">'}
<meta http-equiv="Content-Security-Policy" content="default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob: https:; font-src 'self' data:; connect-src 'self'; media-src 'self' blob:; object-src 'none'; base-uri 'none'; form-action 'self'">
<title>AUTOJUALAN | Promosi terjadwal di WhatsApp dan Threads</title>
<meta name="description" content="Pilih Status WhatsApp atau Threads. Cek konten promosi, setujui jadwal, dan pantau komisi dari area member AUTOJUALAN.">
<link rel="icon" href="./lp3-media/autojualan-favicon-v2.png">
<link rel="stylesheet" href="./lp2-media/manual-invoice.css">
${styles.map(name => '<link rel="stylesheet" href="./aj-gold/style/' + name + '.css">').join('\n')}
${scripts}
<script type="module" src="./aj-gold/gallery.js"></script>
</head>
<body>
<div id="landing" class="nlp __variable_bba1db __variable_01af27">${body}</div>
${review ? forms.replace(/<(input|select|button)\b(?![^>]*id="close-)/g, '<$1 disabled') : forms}
</body></html>\n`;
const ids = Array.from(html.matchAll(/\sid="([^"]+)"/g),m=>m[1]);
for (const id of ['checkout','order-form','member-login','open-member-login','harga','beli','bukti','fitur','faq']) {
  assert.equal(ids.filter(x=>x===id).length,1,id);
}
for (const [, path] of html.matchAll(/(?:src|href|poster)="\.\/([^"?#]+)/g)) {
  assert.ok(existsSync('dist/' + path), path);
}
for (const name of ['home-jualagi','landing-autojualan']) writeFileSync('dist/' + name + '.html',html);
console.log('AUTOJUALAN homepage and affiliate landing ready.');
