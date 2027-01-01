import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import assert from 'node:assert/strict';
import {PUBLIC_GAME_PAGES,MEMBER_GAME_PAGES,pwaVersion} from './pwa-policy.mjs';
if(process.argv[2]==='prepare'){
 // Share the exact landing-page assets. Platform PNGs are shipped at their native sizes.
 fs.mkdirSync('public/brand',{recursive:true});
 fs.copyFileSync('landing/autojualan/public/brand/autojualan.webp','public/brand/autojualan.webp');
 fs.copyFileSync('landing/autojualan/public/icon.png','public/favicon.png');
}
else if(process.argv[2]==='finish'){
 const dir='dist';const assets=fs.readdirSync(path.join(dir,'assets')).filter(x=>/^[A-Za-z0-9_.-]+\.(?:js|css|woff2?|png|webp|svg|jpg|jpeg|avif|wasm)$/.test(x)).map(x=>'assets/'+x).sort();
 const shell=['offline.html','manifest.webmanifest','pwa-icon-192.png','pwa-icon-512.png','pwa-maskable-512.png','pwa-apple-180.png','hajji-brand.css','brand/autojualan.webp','favicon.png'];
 const pages=fs.readdirSync(dir).filter(f=>f.endsWith('.html'));
 // Fail the build if visible legacy branding is reintroduced. Old URLs remain valid inputs.
 for(const file of [...pages,...assets.filter(f=>f.endsWith('.js')),'manifest.webmanifest']){
  const text=fs.readFileSync(path.join(dir,file),'utf8');
  assert.doesNotMatch(text,/HAJJI\.DIGITAL|UMROH\.DIGITAL|(?:HAJJI|UMROH)<span>\.DIGITAL|hajji-logo|hajji-emblem/,'Legacy brand in '+file);
 }
 const version=pwaVersion(dir,[...shell,...assets,...pages]);
 const source=fs.readFileSync('tools/pwa-worker.js','utf8').replace('__CACHE_NAME__',JSON.stringify(version)).replace('__STATIC_ASSETS__',JSON.stringify(assets)).replace('__SHELL_FILES__',JSON.stringify(shell)).replace('__PUBLIC_GAME_PAGES__',JSON.stringify(PUBLIC_GAME_PAGES));
 new vm.Script(source);fs.writeFileSync(path.join(dir,'sw.js'),source);
 const manifest=JSON.parse(fs.readFileSync(path.join(dir,'manifest.webmanifest'),'utf8'));assert.equal(manifest.short_name,'AUTOJUALAN');assert.equal(manifest.display,'standalone');assert.equal(manifest.scope,'./');assert.equal(manifest.start_url,'./');for(const f of [...manifest.icons,{src:'pwa-apple-180.png',sizes:'180x180'}]){const b=fs.readFileSync(path.join(dir,f.src));assert.equal(b.subarray(1,4).toString(),'PNG');assert.equal(b.readUInt32BE(16),Number(f.sizes.split('x')[0]));assert.equal(b.readUInt32BE(20),Number(f.sizes.split('x')[1]));}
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
 for(const page of [...MEMBER_GAME_PAGES,'member-area','member-area.html','member-area?uji-kota=1','uji-kota','uji-kota?refresh=1','member-city.html','autojualan','account.html','admin.html','studio.html','peserta.html','certificate-admin.html','voice-admin.html','verify.html'])assert.equal(await request(scope+page,{mode:'navigate'}),false);
 assert.equal(cacheWrites.length,before);
 // Push payloads stay local and cannot select an external click destination.
 let shown,opened;
 context.self.registration.showNotification=async(title,options)=>{shown={title,options};};
 context.self.clients.matchAll=async()=>[];
 context.self.clients.openWindow=async url=>{opened=url;};
 let eventTask;
 handlers.push({data:{json:()=>({title:'Komisi',body:'Buka member area',destination:'komisi'})},waitUntil:p=>eventTask=p});await eventTask;
 assert.equal(shown.title,'Komisi');assert.equal(shown.options.data.destination,'komisi');
 handlers.notificationclick({notification:{data:{destination:'https://evil.invalid/'},close(){}},waitUntil:p=>eventTask=p});await eventTask;
 assert.equal(opened,scope+'member-area');
 handlers.notificationclick({notification:{data:{destination:'komisi'},close(){}},waitUntil:p=>eventTask=p});await eventTask;
 assert.equal(opened,scope+'member-area#komisi');
 for(const [destination,path] of [['lp','?aj-push=1'],['contest','50juta?aj-push=1']]){
  handlers.push({data:{json:()=>({title:'Info',body:'Info program',destination})},waitUntil:p=>eventTask=p});await eventTask;
  assert.equal(shown.options.data.destination,destination);
  handlers.notificationclick({notification:{data:{destination},close(){}},waitUntil:p=>eventTask=p});await eventTask;
  assert.equal(opened,new URL(path,scope).href);
 }
 // A stale promotional notification must not replace an authenticated member window.
 let memberNavigated=false,publicOpened='';
 context.self.clients.matchAll=async()=>[{url:scope+'member-area',navigate:async()=>{memberNavigated=true;},focus:async()=>{}}];
 context.self.clients.openWindow=async url=>{publicOpened=url;};
 handlers.notificationclick({notification:{data:{destination:'contest'},close(){}},waitUntil:p=>eventTask=p});await eventTask;
 assert.equal(memberNavigated,false);assert.equal(publicOpened,scope+'50juta?aj-push=1');
 console.log('PWA QA: manifest, 4 icon sizes, worker syntax, '+PUBLIC_GAME_PAGES.length+' public game routes online/offline and private-route/cache isolation passed. '+assets.length+' build assets eligible for lazy cache.');
}else throw new Error('Use prepare or finish');
