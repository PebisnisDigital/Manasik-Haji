import { build } from 'vite';
import { readFileSync, writeFileSync, mkdirSync, readdirSync } from 'node:fs';
import { fixture } from './member-fixtures.mjs';

// Never ship simulated sessions in the normal app. Preview has no network access to APIs.
const local = process.argv.includes('--local');
if (
  !local &&
  (process.env.VERCEL_ENV !== 'preview' || process.env.VERCEL_GIT_COMMIT_REF !== 'feature/member-area-v3')
)
  process.exit(0);
const [{ output }] = await build({
  configFile: false,
  publicDir: false,
  build: {
    write: false,
    target: 'es2022',
    lib: { entry: 'src/area/main.ts', name: 'MemberPreview', formats: ['iife'] },
    cssCodeSplit: false,
  },
  define: { 'import.meta.env.PROD': 'false' },
});
const code = output
  .find((f) => f.type === 'chunk')
  .code.replaceAll('src="/', 'data-preview="/')
  .replaceAll('src="${', 'data-preview="${');
// Keep the isolated preview offline, including the dashboard typeface.
const font = readFileSync('public/lp2-media/dm-sans.woff2').toString('base64');
const css = output.find((f) => f.fileName.endsWith('.css')).source
  .replace('/lp2-media/dm-sans.woff2', 'data:font/woff2;base64,' + font);
const files = [
  'pwa-icon-192.png',
  'area/threads.svg',
  'area/whatsapp.svg',
  'area/instagram.svg',
  'lp3-media/game-bonus/simulasi-mataf.webp',
  ...readdirSync('public/lp3-media')
    .filter((x) => /^kelas-ai.*webp$/.test(x))
    .map((x) => 'lp3-media/' + x),
  ...readdirSync('public/lp3-media/library-cover-fronts').map((x) => 'lp3-media/library-cover-fronts/' + x),
];
const images = Object.fromEntries(
  files.map((file) => [
    '/' + file,
    'data:image/' +
      (file.endsWith('svg') ? 'svg+xml' : file.split('.').pop()) +
      ';base64,' +
      readFileSync('public/' + file).toString('base64'),
  ]),
);
function demo() {
  const current = new URLSearchParams(location.search).get('tier') || 'free';
  const respond = fixture(current);
  const toggle = document.querySelector('#demo select');
  toggle.value = current;
  toggle.onchange = () => {
    location.search = 'tier=' + toggle.value;
  };
  window.fetch = async (path, options = {}) => {
    const data = respond(String(path), JSON.parse(options.body || '{}'));
    return new Response(JSON.stringify(data), { status: data.error ? 403 : 200 });
  };
  const disabled = () => alert('Simulasi saja. Aksi eksternal, unduhan, video dan transaksi dinonaktifkan.');
  window.open = disabled;
  document.addEventListener(
    'click',
    (e) => {
      if (e.target.closest('a:not([href^="#"]),.memberLogout') || (current==="paid" && e.target.closest('.game button,[data-action="bank"]'))) {
        e.preventDefault();
        e.stopImmediatePropagation();
        disabled();
      }
    },
    true,
  );
  new MutationObserver(() => {
    for (const el of document.querySelectorAll('img[data-preview]')) {
      const src = images[el.dataset.preview];
      delete el.dataset.preview;
      if (src) el.src = src;
    }
  }).observe(document.body, { childList: true, subtree: true });
}
const html = readFileSync('member-area.html', 'utf8')
  .replace(/<link [^>]+>/g, '')
  .replace(
    '</head>',
    `<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; script-src 'unsafe-inline'; img-src data:; font-src data:; form-action 'none'; base-uri 'none'">
 <style>${css}#demo{display:flex;align-items:center;justify-content:center;gap:12px;padding:4px 12px;background:#ffea00;color:#111;font-size:14px;font-weight:700}#demo select{width:auto;max-width:53%;border:1px solid #111;padding:4px 10px;background:transparent}@media(min-width:354px) and (max-width:899px){#demo{position:absolute;right:max(70px,calc((100% - 460px)/2));top:calc(6px + var(--top));z-index:2;background:none;padding:0}#demo span{display:none}#demo select{max-width:min(122px,calc(100vw - 264px));background:#ffea00;border:0;font-size:13px;border-radius:24px;padding:6px 8px}}@media(min-width:354px) and (max-width:389px){#area .word{font-size:1.04rem}#demo select{max-width:112px}}@media(max-width:353px){#area .notify{top:calc(62px + var(--top))}}</style></head>`,
  )
  .replace(
    '<body>',
    '<body><div id="demo"><span>Simulasi · Data uji</span><select aria-label="Jenis simulasi"><option value="free">Uji · Gratis</option><option value="pending">Uji · Pending</option><option value="paid">Uji · Berbayar</option></select></div>',
  )
  .replace(
    /<script type="module".*<\/script>/,
    () =>
      `<script>const images=${JSON.stringify(images)};\n${fixture}\n(${demo})();\n${code.replaceAll('</script', '<\\/script')}</script>`,
  );
const dir = local ? 'qa-output' : 'dist/area/preview';
mkdirSync(dir, { recursive: true });
writeFileSync(dir + '/index.html', html);
