import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {record,summary,mockRegistration,hex} from './conversion-preview.mjs';
import { isLandingV3 } from './landing-v3-local.mjs';

const project = fileURLToPath(new URL('..', import.meta.url));
const output = path.join(project, 'dist');
const qaDirectory = path.join(project, 'docs', 'lp3', 'qa');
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
const previewNotice = '<aside class="preview-note"><p>CONVERSION ENGINE V1 · TESTING ONLY · Jangan bayar atau gunakan data pribadi.</p></aside>';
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

async function previewCheckout(req,res,url){
 const get=['GET','HEAD'].includes(req.method);
 if(!get&&req.method!=='POST')return sendJson(res,405,{error:'Metode tidak tersedia.'});
 if(!get&&req.headers.origin!=='https://'+req.headers.host&&req.headers.origin!=='http://'+req.headers.host)return sendJson(res,403,{error:'Origin tidak diizinkan.'});
 const origin=(req.headers['x-forwarded-proto']==='https'?'https':'http')+'://'+req.headers.host;
 let session=String(req.headers.cookie||'').match(/(?:^|;\s*)hajji_mock=([a-f0-9]{32})(?:;|$)/)?.[1];
 if(!session){session=hex();res.setHeader('Set-Cookie','hajji_mock='+session+'; HttpOnly; SameSite=Strict; Path=/'+(origin.startsWith('https:')?'; Secure':''));}
 const op=get?'get':url.pathname.slice(registrationApi.length+1)||'create';
 const body=get?{}:await readJson(req);
 if(!body)return sendJson(res,400,{error:'Data tidak valid.'});
 const result=mockRegistration(op,body,session,origin);
 return sendJson(res,result.status,result.data,req.method==='HEAD');
}

const server = createServer(async (req, res) => {
  const url = new URL(req.url ?? '/', 'http://preview.local');
  const pathname = url.pathname;

  if(pathname==='/api/conversion/event'&&req.method==='POST'){
    if(req.headers.origin!=='https://'+req.headers.host&&req.headers.origin!=='http://'+req.headers.host)return sendJson(res,403,{error:'Origin tidak diizinkan.'});
    const body=await readJson(req);return sendJson(res,body&&record(body)?200:400,{ok:!!body});
  }
  if(pathname==='/api/conversion/summary'&&req.method==='GET')return sendJson(res,200,summary());
  if(pathname==='/conversion-analytics'&&req.method==='GET'){
    const html=await readFile(path.join(project,'tools','conversion-dashboard.html'));res.writeHead(200,{...headers,'Cache-Control':'no-store','Content-Type':'text/html; charset=utf-8'}).end(html);return;
  }
  if(pathname==='/index.html'&&url.searchParams.get('access')==='1'&&req.method==='GET'){
    res.writeHead(200,{...headers,'Cache-Control':'no-store','Content-Type':'text/html; charset=utf-8'}).end('<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1"><h1>Magic link mock</h1><p>Simulasi selesai. Tidak membuka akses game produksi.</p><a href="/lp3">Kembali ke preview</a>');return;
  }
  if (pathname === registrationApi || pathname.startsWith(registrationApi + '/')) {
    return previewCheckout(req, res, url);
  }
  if (!['GET', 'HEAD'].includes(req.method)) {
    return sendJson(res, 405, { error: 'Metode tidak tersedia.' });
  }
  if (pathname === '/') {
    res.writeHead(302, { ...headers, Location: '/lp3' + url.search }).end();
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

  const landing = isLandingV3(pathname);
  if (landing && pathname.endsWith('/')) {
    res.writeHead(308, { ...headers, Location: pathname.slice(0, -1) + url.search }).end();
    return;
  }
  const review = /^\/lp3-qa\/(desktop|tablet|mobile|mobile-sempit|mobile-360)\.jpg$/.test(pathname);
  const file = landing ? path.join(output, 'landing-v3.html')
    : review ? path.join(qaDirectory, path.basename(pathname))
    : publicFiles.has(pathname) || checkoutChunks.test(pathname) || /^\/lp3-media\/[a-z0-9.-]+\.(css|js|svg|webp)$/.test(pathname) ? path.join(output, pathname)
    : null;
  if (!file) return sendJson(res, 404, { error: 'Halaman tidak tersedia di preview LP3.' }, req.method === 'HEAD');

  try {
    const raw = await readFile(file);
    const content = landing ? raw.toString()
      .replace('<!-- LP3_PREVIEW_NOTICE -->', previewNotice)
      .replace('Harga akses saat ini</span>', 'Harga contoh preview</span>')
      .replace('<!-- LP3_CHECKOUT_NOTICE -->', previewOrderNote)
      .replace('<!-- LP3_MEMBER_NOTICE -->', previewMemberNote) : raw;
    res.writeHead(200, {
      ...headers,
      'Content-Type': types[path.extname(file)],
      'Cache-Control': landing ? 'no-store' : 'public, max-age=3600',
    }).end(req.method === 'HEAD' ? undefined : content);
  } catch (error) {
    if (error.code !== 'ENOENT') console.error('LP3 preview could not read', path.basename(file));
    sendJson(res, error.code === 'ENOENT' ? 404 : 500, { error: 'Berkas tidak tersedia.' }, req.method === 'HEAD');
  }
});

server.listen(Number(process.env.PORT ?? 4183), '0.0.0.0', () => {
  console.log('HAJJI.DIGITAL LP3 isolated preview ready');
});
