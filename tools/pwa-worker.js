/* Generated into dist/sw.js; only versioned public static files are cacheable. */
const CACHE=__CACHE_NAME__,STATIC=new Set(__STATIC_ASSETS__),SHELL=__SHELL_FILES__;
const base=new URL(self.registration.scope),urlFor=p=>new URL(p,base).href;
const corePages=new Set(__PUBLIC_GAME_PAGES__);
self.addEventListener('install',event=>{event.waitUntil(caches.open(CACHE).then(cache=>cache.addAll(SHELL.map(urlFor))).then(()=>self.skipWaiting()));});
self.addEventListener('activate',event=>{event.waitUntil((async()=>{for(const key of await caches.keys())if(key.startsWith('umroh-static-')&&key!==CACHE)await caches.delete(key);await self.clients.claim();})());});
self.addEventListener('fetch',event=>{
 const req=event.request;if(req.method!=='GET'||req.headers.has('authorization'))return;
 const url=new URL(req.url);if(url.origin!==base.origin||!url.pathname.startsWith(base.pathname))return;
 const relative=url.pathname.slice(base.pathname.length);
 // Private owner route and legacy alias always go directly to the network.
 if(['uji-kota','member-area','member-city.html'].includes(relative.replace(/\/$/,'')))return;
 if(req.mode==='navigate'){if(!corePages.has(relative))return;event.respondWith(fetch(req,{cache:'no-store'}).catch(async()=>{const saved=await (await caches.open(CACHE)).match(urlFor('offline.html'));return saved||new Response('Koneksi terputus. Hubungkan kembali internet.',{status:503,headers:{'Content-Type':'text/plain; charset=utf-8'}});}));return;}
 if(url.search||(!STATIC.has(relative)&&!SHELL.includes(relative)))return;
 event.respondWith((async()=>{const cache=await caches.open(CACHE),key=urlFor(relative),cached=await cache.match(key);if(cached)return cached;const response=await fetch(req);if(response.ok&&response.type==='basic'&&!response.redirected){try{await cache.put(key,response.clone());}catch{/* quota: still serve network response */}}return response;})());
});


// Device push: no private record or payment amount in the payload; route locally.
const pushTargets=new Set(['home','jaringan','komisi','kelas','ebook','profile','lp','contest']);
self.addEventListener('push',event=>{
 let data={};try{data=event.data?.json()||{};}catch{}
 const title=typeof data.title==='string'&&data.title.length<=80?data.title:'AUTOJUALAN';
 const body=typeof data.body==='string'&&data.body.length<=180?data.body:'Ada kabar baru. Buka Member Area.';
 const destination=pushTargets.has(data.destination)?data.destination:'home';
 const tag=typeof data.tag==='string'&&/^autojualan-[a-f0-9-]{36}$/.test(data.tag)?data.tag:undefined;
 event.waitUntil(self.registration.showNotification(title,{body,icon:urlFor('pwa-icon-192.png'),badge:urlFor('pwa-icon-192.png'),tag,data:{destination}}));
});
self.addEventListener('notificationclick',event=>{
 event.notification.close();
 const dest=pushTargets.has(event.notification.data?.destination)?event.notification.data.destination:'home';
 const publicDestination=dest==='lp'||dest==='contest';
 const target=new URL(dest==='lp'?'?aj-push=1':dest==='contest'?'50juta?aj-push=1':'member-area'+(dest==='home'?'':'#'+dest),base).href;
 event.waitUntil((async()=>{
  for(const client of await self.clients.matchAll({type:'window',includeUncontrolled:true})){
   const u=new URL(client.url);if(u.origin===base.origin&&(publicDestination?['/','/50juta'].includes(u.pathname):u.pathname==='/member-area')){await client.navigate(target);return client.focus();}
  }
  return self.clients.openWindow(target);
 })());
});
