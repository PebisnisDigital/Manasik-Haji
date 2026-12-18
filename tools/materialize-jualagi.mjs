import fs from 'node:fs/promises';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { gunzipSync } from 'node:zlib';
const root = new URL('../', import.meta.url);
const bundle = JSON.parse(gunzipSync(await fs.readFile(new URL('./jualagi-reference.json.gz', import.meta.url))));
const files = bundle.assets;
const allowed = new Set(['jualagi6.digitalproductsale.co.id','media.publit.io','assets3.lottiefiles.com','cdnjs.cloudflare.com','maxcdn.bootstrapcdn.com','ajax.googleapis.com','unpkg.com','i.ytimg.com','img.youtube.com']);
const limit = 10 * 1024 * 1024;
const digest = data => createHash('sha256').update(data).digest('hex');
const same = (data, expected) => data.length <= limit && digest(data) === expected;
const cache = process.env.JUALAGI_SNAPSHOT_CACHE;
let cursor = 0;
await Promise.all(Array.from({length:16}, async () => {
  for (let i=cursor++; i<files.length; i=cursor++) {
    const [name,url,expected] = files[i];
    const u = new URL(url);
    if (!/^(?:(?:assets|external|webfonts)\/[a-zA-Z0-9_.-]+|yt\/[A-Za-z0-9_-]{11}\/hqdefault\.jpg)$/.test(name) || u.protocol !== 'https:' || !allowed.has(u.hostname)) throw Error('Unexpected snapshot asset');
    let data;
    if (cache) { try { const b=await fs.readFile(path.join(cache,name)); if(same(b,expected))data=b; } catch{} }
    if (!data) {
      let error;
      for (let tryNo=0; tryNo<3; tryNo++) {
        try {
          const res=await fetch(u,{redirect:'follow',signal:AbortSignal.timeout(16000)});
          if (!allowed.has(new URL(res.url).hostname) || !res.ok) throw Error('source unavailable: '+res.status);
          if (Number(res.headers.get('content-length') || 0)>limit) throw Error('asset too large');
          const bytes=Buffer.from(await res.arrayBuffer());
          if (!same(bytes,expected)) throw Error('asset changed or too large');
          data=bytes; break;
        } catch(e){ error=e; }
      }
      if(!data)throw Error(name+': '+error?.message);
    }
    const out=new URL('public/jualagi-assets/'+name,root);
    await fs.mkdir(new URL('./',out),{recursive:true});
    await fs.writeFile(out,data);
  }
}));
await fs.writeFile(new URL('public/jualagi-reference.html',root),bundle.html);
console.log('Jualagi: '+files.length+' snapshot assets verified and copied.');
