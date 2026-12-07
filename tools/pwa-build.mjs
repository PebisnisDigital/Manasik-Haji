import fs from 'node:fs';
import {createHash} from 'node:crypto';
import path from 'node:path';
import zlib from 'node:zlib';
import vm from 'node:vm';
import assert from 'node:assert/strict';
import {PUBLIC_GAME_PAGES,MEMBER_GAME_PAGES,pwaVersion} from './pwa-policy.mjs';
const crcTable=Array.from({length:256},(_,n)=>{let c=n;for(let k=0;k<8;k++)c=c&1?0xedb88320^(c>>>1):c>>>1;return c>>>0;});
function chunk(type,data){const t=Buffer.from(type),b=Buffer.alloc(12+data.length);b.writeUInt32BE(data.length,0);t.copy(b,4);data.copy(b,8);let c=0xffffffff;for(const x of Buffer.concat([t,data]))c=crcTable[(c^x)&255]^(c>>>8);b.writeUInt32BE((c^0xffffffff)>>>0,8+data.length);return b;}
// Local approved black-and-gold emblem; no network dependency.
const ICON_DATA='eNrtl8tx3DAMhkXioT5cTopIIZlJM6klZ3eRCnJzZnaCB0mBEqXV0pccwvHBu+aHHwQBEH48Hn8+fv96//7zx5dvX98Qc1p0rf/yYvoU/jmaeSWkleddR4BZXmgCmOVFnBAyAM6KCy248FPuk9NTPDNhzo1/+Q55hRx4nuQN38LPYd3hHR+nz7WJwGPjmYjQF5FtuuYL3vG2io0LC8pDlR94KiaCYxd8pxKjJ6kJ5wYqLzsQBw3AyrIdbRMIvNMECwzTh/0MNL4G46VuUPrjSfqRVvZZbjGb63lZkvE18tyluLnIp8UL1psXpQfdjK96g5wKvbUvSWltBDkjBgOFH5+O1rwslZeNxdaSt+0XvF5wJZbcPLHV9p/zrD9NH1CDuDfAGn9JkXzk5U8U+BxhO4/nUynxQ/wMD+c3JtqA6oB1CD7gmpTc8zsHVJJcfu++5rvFL/IJEFIfAT39wH3DqYufOKwSlCMvrcD7Yy/veB9/Oa82jpVSCECT746vV+rfcMwfTUCJKMQAOt6fXiui1FPgyx5ibDwXHDp5zflajpH36xbJoC/dRfG19x7bNxvvt8Udb4kLR++xVfOe7/RrZ+1jr/Ktm9zgDziFhnzBp9qY+8zV4N3hE5zg9JxPVRyQd2X3nCds4hqnnbq5vzl1uD/Shpjt1QLc42bA3sSxPlN5r3QNX63yHDUHlC/1Qt5/EbC+3YOOXXlt0F4/qVwWFm3Aq1e78bZdV5ZQ+ydEiPjJ3FF4Z9qXprzh5yODx7+Tkt+3GciDs/L5wECN99EtbwOc8/Rk4ml4MACVp2va3qxKH3D0lvhsZK0Gevc9oMx3hk7Cjs4vwOXh9Ns25Tol0v3ptwhRGziIXhyduRL6ZvDsv02z4P81t/4CWJpizQ==';
async function prepareLogo(){
 const raw=zlib.inflateSync(Buffer.from(ICON_DATA,'base64'));assert.equal(raw.length,24+64*64);
 const data=Buffer.alloc(64*64*3);for(let i=0;i<64*64;i++)for(let k=0;k<3;k++)data[i*3+k]=raw[raw[24+i]*3+k];
 return {w:64,h:64,data};
}
function brandPNG(image,n,maskable,circular=false){
 const channels=circular?4:3,raw=Buffer.alloc((n*channels+1)*n),scale=maskable?.72:circular?.88:1;
 for(let y=0;y<n;y++)for(let x=0;x<n;x++){
  const u=((x+.5)/n-.5)/scale+.5,v=((y+.5)/n-.5)/scale+.5;
  const i=y*(n*channels+1)+1+x*channels;
  if(circular){const radius=n/2-0.5,d=Math.hypot(x+0.5-n/2,y+0.5-n/2);raw[i+3]=Math.round(255*Math.max(0,Math.min(1,radius+0.5-d)));}
  if(u<0||u>=1||v<0||v>=1){raw[i]=0;raw[i+1]=0;raw[i+2]=0;continue;}
  const xx=Math.max(0,Math.min(image.w-1,u*image.w-.5)),yy=Math.max(0,Math.min(image.h-1,v*image.h-.5)),x0=Math.floor(xx),y0=Math.floor(yy),x1=Math.min(x0+1,image.w-1),y1=Math.min(y0+1,image.h-1),dx=xx-x0,dy=yy-y0;
  for(let k=0;k<3;k++){const a=image.data[(y0*image.w+x0)*3+k],b=image.data[(y0*image.w+x1)*3+k],c=image.data[(y1*image.w+x0)*3+k],d=image.data[(y1*image.w+x1)*3+k];raw[i+k]=Math.round((a*(1-dx)+b*dx)*(1-dy)+(c*(1-dx)+d*dx)*dy);}
 }
 const h=Buffer.alloc(13);h.writeUInt32BE(n,0);h.writeUInt32BE(n,4);h[8]=8;h[9]=circular?6:2;
 return Buffer.concat([Buffer.from([137,80,78,71,13,10,26,10]),chunk('IHDR',h),chunk('IDAT',zlib.deflateSync(raw,{level:9})),chunk('IEND',Buffer.alloc(0))]);
}
if(process.argv[2]==='prepare'){
 fs.mkdirSync('public',{recursive:true});const image=await prepareLogo();
 for(const [n,name,mask] of [[192,'pwa-icon-192.png',false],[512,'pwa-icon-512.png',false],[512,'pwa-maskable-512.png',true],[180,'pwa-apple-180.png',false]])fs.writeFileSync(path.join('public',name),brandPNG(image,n,mask));
 const favicon=brandPNG(image,64,false,true);
 assert.equal(favicon[25],6,'Favicon must be RGBA PNG');
 fs.writeFileSync('public/favicon.png',favicon);
 fs.copyFileSync('public/hajji-emblem.svg','public/pwa-icon.svg');
 console.log('PWA: new black/white/gold emblem and four matching PNG icons generated');
}
else if(process.argv[2]==='finish'){
 const dir='dist';const assets=fs.readdirSync(path.join(dir,'assets')).filter(x=>/^[A-Za-z0-9_.-]+\.(?:js|css|woff2?|png|webp|svg|jpg|jpeg|avif|wasm)$/.test(x)).map(x=>'assets/'+x).sort();
 const shell=['offline.html','manifest.webmanifest','pwa-icon-192.png','pwa-icon-512.png','pwa-maskable-512.png','pwa-apple-180.png','pwa-icon.svg','hajji-brand.css','hajji-logo-v2.svg','hajji-emblem.svg','favicon.png'];
 const pages=fs.readdirSync(dir).filter(f=>f.endsWith('.html'));
 const version=pwaVersion(dir,[...shell,...assets,...pages]);
 const source=fs.readFileSync('tools/pwa-worker.js','utf8').replace('__CACHE_NAME__',JSON.stringify(version)).replace('__STATIC_ASSETS__',JSON.stringify(assets)).replace('__SHELL_FILES__',JSON.stringify(shell)).replace('__PUBLIC_GAME_PAGES__',JSON.stringify(PUBLIC_GAME_PAGES));
 new vm.Script(source);fs.writeFileSync(path.join(dir,'sw.js'),source);
 const manifest=JSON.parse(fs.readFileSync(path.join(dir,'manifest.webmanifest'),'utf8'));assert.equal(manifest.display,'standalone');assert.equal(manifest.scope,'./');assert.equal(manifest.start_url,'./');for(const f of [...manifest.icons,{src:'pwa-apple-180.png',sizes:'180x180'}]){const b=fs.readFileSync(path.join(dir,f.src));assert.equal(b.subarray(1,4).toString(),'PNG');assert.equal(b.readUInt32BE(16),Number(f.sizes.split('x')[0]));assert.equal(b.readUInt32BE(20),Number(f.sizes.split('x')[1]));}
 // Run the actual worker routing with mocked browser primitives, verifying no API or authenticated navigation caching.
 const handlers={},cacheWrites=[],networkRequests=[];let skipWaitingCalled=false;const navigationCacheModes=[];const scope='https://qa.example/';const response={ok:true,type:'basic',redirected:false,clone(){return this;}};
 const cache={addAll:async urls=>{cacheWrites.push(...urls);},match:async key=>key.endsWith('offline.html')?response:undefined,put:async key=>cacheWrites.push(key)};
 const context={URL,Set,Promise,Response,console,caches:{open:async()=>cache,keys:async()=>[],delete:async()=>true},fetch:async (req,options)=>{networkRequests.push(req.url);if(req.mode==='navigate')navigationCacheModes.push(options?.cache);return response;},self:{skipWaiting:async()=>{skipWaitingCalled=true;},registration:{scope},location:new URL(scope),addEventListener:(name,handler)=>handlers[name]=handler,clients:{claim:async()=>{}}}};
 vm.runInNewContext(source,context);let installing;handlers.install({waitUntil:p=>installing=p});await installing;assert.equal(skipWaitingCalled,true);assert.ok(cacheWrites.some(x=>x.endsWith('/offline.html')));assert.ok(!cacheWrites.some(x=>/account\.html|admin\.html/.test(x)));
 async function request(url,opts={}){let result;handlers.fetch({request:{url,method:'GET',mode:'cors',headers:{has:()=>false},...opts},respondWith:p=>result=p,waitUntil:()=>{}});if(result)await result;return !!result;}
 assert.equal(await request('https://api.example/rest/v1/runs'),false);assert.equal(await request(scope+'account.html',{mode:'navigate'}),false);assert.equal(await request(scope+'admin.html',{mode:'navigate'}),false);assert.equal(await request(scope+'rest/v1/runs'),false);assert.equal(await request(scope+'index.html?mitra=travel',{mode:'navigate'}),true);assert.equal(await request(scope+assets[0]),true);assert.equal(await request(scope+assets[0]+'?secret=1'),false);assert.equal(await request(scope+assets[0],{method:'POST'}),false);assert.equal(await request(scope+assets[0],{headers:{has:()=>true}}),false);assert.ok(networkRequests.every(u=>u.startsWith(scope)));
 const before=cacheWrites.length;
 for(const page of PUBLIC_GAME_PAGES)assert.equal(await request(scope+page+'?mitra=travel',{mode:'navigate'}),true);
 assert.equal(cacheWrites.length,before,'Navigation HTML must never enter the static cache');assert.ok(navigationCacheModes.length>0&&navigationCacheModes.every(mode=>mode==='no-store'),'Public game navigation bypasses browser HTTP cache');
 // The same actual worker must recover game navigation when the network is gone.
 context.fetch=async()=>{throw new Error('offline');};
 for(const page of PUBLIC_GAME_PAGES)assert.equal(await request(scope+page,{mode:'navigate'}),true);
 for(const page of [...MEMBER_GAME_PAGES,'account.html','admin.html','studio.html','peserta.html','certificate-admin.html','voice-admin.html','verify.html'])assert.equal(await request(scope+page,{mode:'navigate'}),false);
 assert.equal(cacheWrites.length,before);
 console.log('PWA QA: manifest, 4 icon sizes, worker syntax, '+PUBLIC_GAME_PAGES.length+' public game routes online/offline and private-route/cache isolation passed. '+assets.length+' build assets eligible for lazy cache.');
}else throw new Error('Use prepare or finish');
