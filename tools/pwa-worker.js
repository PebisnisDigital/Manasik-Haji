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
 if(req.mode==='navigate'){if(!corePages.has(relative))return;event.respondWith(fetch(req,{cache:'no-store'}).catch(async()=>{const saved=await (await caches.open(CACHE)).match(urlFor('offline.html'));return saved||new Response('Koneksi terputus. Hubungkan kembali internet.',{status:503,headers:{'Content-Type':'text/plain; charset=utf-8'}});}));return;}
 if(url.search||(!STATIC.has(relative)&&!SHELL.includes(relative)))return;
 event.respondWith((async()=>{const cache=await caches.open(CACHE),key=urlFor(relative),cached=await cache.match(key);if(cached)return cached;const response=await fetch(req);if(response.ok&&response.type==='basic'&&!response.redirected){try{await cache.put(key,response.clone());}catch{/* quota: still serve network response */}}return response;})());
});

/* Push reception only; no subscription prompt or live delivery in stage 01. */
const pushRoutes=new Set(['','district.html','account.html','checkout.html','affiliate.html','lp3','kulwa','bankkonten','tukangbubur.html']);
function safePushUrl(value){
 if(typeof value!=='string')return urlFor('');
 try{
  const u=new URL(value,base);
  if(u.origin!==base.origin||!u.pathname.startsWith(base.pathname)||u.search||u.hash||!pushRoutes.has(u.pathname.slice(base.pathname.length)))return urlFor('');
  return u.href;
 }catch{return urlFor('');}
}
function pushText(value,max){return typeof value==='string'?value.trim().slice(0,max):'';}
self.addEventListener('push',event=>{
 if(!event.data)return;
 let payload;
 try{payload=event.data.json();}catch{return;}
 if(!payload||payload.version!==1)return;
 const title=pushText(payload.title,80),body=pushText(payload.body,180);
 if(!title||!body)return;
 event.waitUntil(self.registration.showNotification(title,{body,icon:urlFor('pwa-icon-192.png'),badge:urlFor('pwa-icon-192.png'),data:{url:safePushUrl(payload.url)}}));
});
self.addEventListener('notificationclick',event=>{
 event.notification.close();
 const url=safePushUrl(event.notification.data?.url);
 event.waitUntil((async()=>{
  const windows=await self.clients.matchAll({type:'window',includeUncontrolled:true});
  const existing=windows.find(client=>client.url===url);
  if(existing)return existing.focus();
  return self.clients.openWindow(url);
 })());
});
