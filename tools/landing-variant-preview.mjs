import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { isLandingVariant } from './landing-variant-local.mjs';

const project = fileURLToPath(new URL('..', import.meta.url));
const output = path.join(project, 'dist');
const publicFiles = new Set([
  '/pwa-icon.svg',
  '/lp2-media/dm-sans.woff2',
  '/lp2-media/icons.svg',
  '/lp2-media/hajji-logo.png',
  '/lp2-media/checkout.js',
  '/lp2-media/member-login.js',
  '/lp2-media/simulasi-mataf.webp',
  '/lp2-media/area-mina.webp',
  '/lp2-media/area-arafah.webp',
  '/lp2-media/area-muzdalifah.webp',
]);
const checkoutChunks = /^\/assets\/(?:requestTimeout|registrationHandoff)-[a-zA-Z0-9_-]+\.js$/;
const types = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.webp': 'image/webp',
  '.jpg': 'image/jpeg',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.woff2': 'font/woff2',
};
const headers = {
  'X-Robots-Tag': 'noindex, nofollow, noarchive',
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'no-referrer',
};
const previewOrderNote = '<p class="preview-note">Simulasi checkout. Gunakan data fiktif.</p>';
const previewMemberNote = '<p class="preview-note">Simulasi masuk game. Gunakan data fiktif.</p>';
const previewNotice = '<aside class="preview-note"><p>Preview desain · Harga dan pembayaran hanya contoh. Gunakan data fiktif.</p></aside>';
const ticket = {
  amount: 300000, enabled: true, manual_enabled: true, qris_enabled: true,
  bank_options: [{ id: 'demo', bank: 'Bank Demo' }],
};
const registrationApi = '/api/registration';

function sendJson(res, code, value, head = false) {
  res.writeHead(code, { ...headers, 'Cache-Control': 'no-store', 'Content-Type': 'application/json' });
  res.end(head ? undefined : JSON.stringify(value));
}

async function readJson(req) {
  let body = '';
  for await (const chunk of req) {
    body += chunk;
    if (body.length > 4096) return null;
  }
  try {
    const data = JSON.parse(body);
    return data && typeof data === 'object' && !Array.isArray(data) ? data : null;
  } catch {
    return null;
  }
}

async function previewCheckout(req, res, url) {
  if (url.pathname === registrationApi && ['GET', 'HEAD'].includes(req.method)) {
    return sendJson(res, 200, { ticket }, req.method === 'HEAD');
  }
  if (req.method !== 'POST') return sendJson(res, 405, { error: 'Metode tidak tersedia.' });
  if (url.pathname === registrationApi + '/coupon') {
    const data = await readJson(req);
    if (!data) return sendJson(res, 400, { error: 'Kode kupon tidak valid.' });
    const code = String(data.code ?? '').trim().toUpperCase();
    if (code === 'DEMO10') {
      return sendJson(res, 200, { ticket, coupon: { code, amount: 270000, discount: 30000, notice: 'Kupon demo berhasil diterapkan.' } });
    }
    const referral = String(data.reward_ref ?? '').trim().toUpperCase();
    if (code === 'DEMO' || Object.hasOwn(data, 'reward_ref') && (!referral || /^[A-Z0-9][A-Z0-9-]{2,29}$/.test(referral))) {
      return sendJson(res, 200, { ticket, coupon: { code: 'DEMO', amount: 150000, discount: 150000, notice: 'Penawaran demo. Coba kupon DEMO10 untuk melihat perubahan total.' } });
    }
    return sendJson(res, 400, { error: 'Kupon demo yang tersedia adalah DEMO atau DEMO10.' });
  }
  if (url.pathname === registrationApi + '/lookup') {
    req.resume();
    return sendJson(res, 200, { lookup: 'new' });
  }
  req.resume();
  return sendJson(res, 403, { error: 'Ini preview desain. Transaksi dan login akun asli tidak tersedia.' });
}

export function startLandingPreview(version, additionalVersion) {
  const name = 'lp' + version;
  const versions = additionalVersion ? [version, additionalVersion] : [version];
  const qaPath = /^\/lp([34])-qa\/(desktop|tablet|mobile|mobile-sempit|mobile-360)\.jpg$/;

  const server = createServer(async (req, res) => {
    const url = new URL(req.url ?? '/', 'http://preview.local');
    const pathname = url.pathname;

    if (pathname === registrationApi || pathname.startsWith(registrationApi + '/')) {
      return previewCheckout(req, res, url);
    }
    if (!['GET', 'HEAD'].includes(req.method)) {
      return sendJson(res, 405, { error: 'Metode tidak tersedia.' });
    }
    if (pathname === '/') {
      res.writeHead(302, { ...headers, Location: '/' + name + url.search }).end();
      return;
    }
    if (pathname === '/healthz') {
      return sendJson(res, 200, { ok: true }, req.method === 'HEAD');
    }
    if (pathname === '/robots.txt') {
      res.writeHead(200, { ...headers, 'Content-Type': 'text/plain' }).end(
        req.method === 'HEAD' ? undefined : 'User-agent: *\nDisallow: /\n',
      );
      return;
    }

    const landing = versions.find(candidate => isLandingVariant(pathname, candidate));
    if (landing && pathname.endsWith('/')) {
      res.writeHead(308, { ...headers, Location: pathname.slice(0, -1) + url.search }).end();
      return;
    }
    const review = Number(pathname.match(qaPath)?.[1]);
    const includesV4 = versions.includes(4);
    const mediaVersion = pathname.match(/^\/lp([34])-media\/[a-z0-9.-]+\.(css|js|svg|webp)$/)?.[1];
    const allowedAsset = publicFiles.has(pathname) || checkoutChunks.test(pathname)
      || (mediaVersion && (Number(mediaVersion) === 3 || includesV4))
      || (includesV4 && pathname === '/lp2-media/simulasi-broadcast.webp');
    const file = landing ? path.join(output, 'landing-v' + landing + '.html')
      : versions.includes(review) ? path.join(project, 'docs', 'lp' + review, 'qa', path.basename(pathname))
      : allowedAsset ? path.join(output, pathname)
      : null;
    if (!file) return sendJson(res, 404, { error: 'Halaman tidak tersedia di preview ' + name.toUpperCase() + '.' }, req.method === 'HEAD');

    try {
      const marker = 'LP' + landing;
      const raw = await readFile(file);
      const content = landing ? raw.toString()
        .replace('<!-- ' + marker + '_PREVIEW_NOTICE -->', landing === 3 ? previewNotice.replace('<aside ', '<aside data-lp3-preview ') : previewNotice)
        .replace('Harga akses saat ini</span>', 'Harga contoh preview</span>')
        .replace('<!-- ' + marker + '_CHECKOUT_NOTICE -->', previewOrderNote)
        .replace('<!-- ' + marker + '_MEMBER_NOTICE -->', previewMemberNote) : raw;
      res.writeHead(200, {
        ...headers,
        'Content-Type': types[path.extname(file)],
        'Cache-Control': landing ? 'no-store' : 'public, max-age=3600',
      }).end(req.method === 'HEAD' ? undefined : content);
    } catch (error) {
      if (error.code !== 'ENOENT') console.error(name.toUpperCase() + ' preview could not read', path.basename(file));
      sendJson(res, error.code === 'ENOENT' ? 404 : 500, { error: 'Berkas tidak tersedia.' }, req.method === 'HEAD');
    }
  });

  server.listen(Number(process.env.PORT ?? 4180 + version), '0.0.0.0', () => {
    console.log('HAJJI.DIGITAL ' + name.toUpperCase() + ' isolated preview ready');
  });
}
