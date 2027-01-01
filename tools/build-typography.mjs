import {createHash} from 'node:crypto';
import {readFileSync, writeFileSync, readdirSync, mkdirSync} from 'node:fs';
import {join} from 'node:path';

// Run after both landing bundles, before the service worker hashes the pages.
// Some screens (including the access gate) are copied HTML, outside Vite.
export function applyTypography(dist) {
  const source = new URL('../src/typography/', import.meta.url);
  const assets = join(dist, 'assets');
  mkdirSync(assets, {recursive:true});
  function asset(name, ext, data) {
    const hash = createHash('sha256').update(data).digest('hex').slice(0,12);
    const file = name + '-' + hash + '.' + ext;
    writeFileSync(join(assets, file), data);
    return file;
  }
  const font = asset('AtkinsonNext', 'woff2', readFileSync(new URL('AtkinsonNext.woff2', source)));
  const css = readFileSync(new URL('readable.css', source), 'utf8').replace('AtkinsonNext.woff2', font);
  const sheet = asset('autojualan-type', 'css', css);
  const tags = '<link rel="preload" href="./assets/'+font+'" as="font" type="font/woff2" crossorigin>'+
    '<link rel="stylesheet" href="./assets/'+sheet+'">';
  let count = 0;
  for (const file of readdirSync(dist).filter(name => name.endsWith('.html'))) {
    if(file==='member-area.html')continue; // Member V3 uses scalable system typography.
    const path = join(dist,file);
    const html = readFileSync(path,'utf8');
    if (!/<\/head\s*>/i.test(html)) continue; // redirect fragments
    const cleaned = html.replace(/<link\b(?=[^>]*\bas=["']font["'])(?=[^>]*\brel=["']preload["'])[^>]*>/gi,'')
      .replace(/<link\b[^>]*href=["'].\/assets\/autojualan-type-[a-f0-9]+\.css["'][^>]*>/gi,'');
    writeFileSync(path, cleaned.replace(/<\/head\s*>/i, tags+'</head>'));
    count++;
  }
  console.log('Atkinson Hyperlegible Next on '+count+' pages, '+sheet);
}
