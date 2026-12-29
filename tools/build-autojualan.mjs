import {applyTypography} from './build-typography.mjs';
import {build} from 'vite';
import {cpSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {tmpdir} from 'node:os';
import {dirname, join, resolve} from 'node:path';
import assert from 'node:assert/strict';

const root = resolve('landing/autojualan');
const dest = resolve('dist');
const temp = mkdtempSync(join(tmpdir(), 'autojualan-'));
const read = file => readFileSync(file, 'utf8');

// The base layout, section clipping and theme must arrive together. Keep
// their original cascade order, including on direct referral navigation.
function landingHtml(dir) {
  const html = read(join(dir,'index.html')).replaceAll('href="/','href="./');
  let embedded = 0;
  const page = html.replace(/<link\b[^>]*href="\.\/([\w./-]+\.css)"[^>]*>/g, (link, path) => {
    if (!link.includes('data-aj-layout') && !/^autojualan-lp2?\//.test(path)) return link;
    const css = read(join(dir,path));
    // Moving CSS into the document would change the base for relative URLs.
    assert.doesNotMatch(css, /<\/style|@import|url\((?!["']?data:)/i, path);
    embedded++;
    return '<style data-aj-layout>' + css + '</style>';
  });
  assert.equal(embedded,3,'Expected both layout stylesheets and the landing theme');
  return page;
}
try {
  await build({
    root, configFile: false, envDir: false, base: './',
    build: {cssCodeSplit:false, outDir:temp, emptyOutDir:true, assetsDir:'autojualan-lp'}
  });
  // Assemble the two large videos from lossless chunks kept in Git.
  const parts = join(root,'video-parts');
  for (const [file, spec] of Object.entries(JSON.parse(read(join(parts,'manifest.json'))))) {
    assert.match(file, /^[a-z0-9/-]+\.mp4$/i);
    const bytes = Buffer.concat(Array.from({length:spec.parts}, (_,i) =>
      readFileSync(join(parts,file+'.part'+String(i).padStart(2,'0')))));
    assert.equal(createHash('sha256').update(bytes).digest('hex'), spec.sha256);
    mkdirSync(dirname(join(temp,file)),{recursive:true});
    writeFileSync(join(temp,file),bytes);
  }
  const cssDir = join(temp,'_next/static/css');
  for (const file of readdirSync(cssDir)) {
    const path = join(cssDir,file);
    writeFileSync(path,read(path).replaceAll('url(/_next/static/media/','url(../media/'));
  }
  const html = landingHtml(temp);
  assert.ok(html.includes('id="landing"'));
  for (const file of readdirSync(temp)) {
    if (file !== 'index.html') cpSync(join(temp,file),join(dest,file),{recursive:true});
  }
  writeFileSync(join(dest,'autojualan-lp.html'),html);
} finally {
  rmSync(temp, {recursive:true,force:true});
}

// Preserve the primary landing page verbatim; compile a separate independent
// LP2 source tree and bundle. Shared static asset URLs avoid duplicating videos.
const lp2Root = resolve('landing/autojualan-lp2');
const lp2Temp = mkdtempSync(join(tmpdir(), 'autojualan-lp2-'));
try {
  await build({
    root:lp2Root, configFile:false, envDir:false, base:'./',
    publicDir:join(root,'public'),
    build:{cssCodeSplit:false,outDir:lp2Temp,emptyOutDir:true,assetsDir:'autojualan-lp2'}
  });
  const html = landingHtml(lp2Temp);
  assert.ok(html.includes('id="landing"') && html.includes('autojualan-lp2/'));
  cpSync(join(lp2Temp,'autojualan-lp2'),join(dest,'autojualan-lp2'),{recursive:true});
  writeFileSync(join(dest,'autojualan-lp2.html'),html);
} finally {
  rmSync(lp2Temp,{recursive:true,force:true});
}

applyTypography(dest);
