/** Server-side paid member gate. Never trust browser progress, query flags or a cookie's mere presence. */
const publicPages=new Set(['lp1','lp2','landing-v2','lp3','landing-v3','landing-autojualan','home-jualagi','autojualan-lp','jualagi-reference','kulwa','materikulwa','kulwa-privasi','tukangbubur','akses-member','index','checkout','affiliate','account','admin','studio','peserta','certificate-admin','voice-admin','verify','offline']);
const arenaPages=new Set(['autojualan','member-lite','bankkonten','district','manasik','player','sai','umrah','hajj','explore','legacy','adventure','adventure-map','avatar-preview','oleh-oleh','hajj-adventure','tawaf-adventure','sai-adventure','tahallul-adventure','mina-adventure','arafah-adventure','muzdalifah-adventure','aqabah-adventure','ifadah-adventure','tasyrik-adventure','wada-adventure']);
const cacheHeaders={'Cache-Control':'private, no-store, max-age=0','CDN-Cache-Control':'no-store','Vercel-CDN-Cache-Control':'no-store','Referrer-Policy':'no-referrer','X-Content-Type-Options':'nosniff'};
function next(privatePage=false){return new Response(null,{headers:{'x-middleware-next':'1',...(privatePage?cacheHeaders:{})}});}
function redirect(url,path){const target=new URL(path,url.origin);const tenant=url.searchParams.get('mitra');if(tenant&&/^[a-z0-9-]{1,64}$/i.test(tenant))target.searchParams.set('mitra',tenant);return new Response(null,{status:303,headers:{...cacheHeaders,Location:target.href}});}
export function classify(url){
 let path;try{path=decodeURIComponent(url.pathname).replace(/\/+/g,'/').replace(/\/$/,'').toLowerCase();}catch{return {protected:true,name:'invalid',demo:false};}
 const name=path.replace(/^\//,'').replace(/\.html$/,'')||'index';
 const q=url.searchParams;
 const demo=q.has('demo')||q.has('contoh')||['preview','demo','contoh'].includes(q.get('board')??'')||q.get('boarding')==='demo';
 const root=name==='index';
 const protectedPage=root?demo||['play','legacyLobby','board','transfer','lobby'].some(k=>q.has(k)):arenaPages.has(name)||(!publicPages.has(name)&&path.endsWith('.html'));
 return {protected:protectedPage,name,demo};
}
export function readMemberCookie(request){
 const values=(request.headers.get('cookie')??'').split(';').map(x=>x.trim()).filter(x=>x.startsWith('manasik_registration=')).map(x=>x.slice('manasik_registration='.length));
 return values.length===1&&/^[a-f0-9]{64}$/.test(values[0])?values[0]:null;
}
export async function verifyMember(secret,env=process.env,fetcher=fetch){
 if(!secret)return 'denied';
 const url=env.VITE_SUPABASE_URL,key=env.VITE_SUPABASE_PUBLISHABLE_KEY,cap=env.HAJJI_TICKET_GATEWAY;
 if(!url||!key||!cap)return 'unavailable';
 try{
  const response=await fetcher(url.replace(/\/$/,'')+'/rest/v1/rpc/hajji_ticket_gateway',{method:'POST',headers:{apikey:key,'Content-Type':'application/json'},body:JSON.stringify({k:cap,op:'get',secret,ip:'member-page',data:{}}),cache:'no-store',signal:AbortSignal.timeout(7000)});
  if(!response.ok)return 'unavailable';
  const data=await response.json(),r=data.registration;
  if(data.error)return 'unavailable';
  return r?.status==='approved'&&r.access_suspended===false&&['hajj','umrah'].includes(r.program)?'approved':'denied';
 }catch{return 'unavailable';}
}
export function referralSlug(url){
 const slug=url.pathname.match(/^\/([a-z0-9][a-z0-9-]{2,29})\/?$/i)?.[1]?.toLowerCase();
 if(!slug||slug.startsWith('hj-')||publicPages.has(slug)||arenaPages.has(slug)||['api','assets','public','character-preview'].includes(slug))return null;
 return slug;
}
// Count attributed landing visits, never payment events. No raw IP/UA is persisted.
export function trafficTarget(url){
 const path=url.pathname.replace(/\/$/,'').toLowerCase();
 const kulwa=path.match(/^\/kulwa\/([a-z0-9][a-z0-9-]{2,29})$/i);
 if(kulwa)return {code:kulwa[1].toUpperCase(),channel:'kulwa'};
 if(path==='/kulwa'||path==='/kulwa.html'){const ref=url.searchParams.get('ref')||'';return /^[a-z0-9][a-z0-9-]{2,29}$/i.test(ref)?{code:ref.toUpperCase(),channel:'kulwa'}:null;}
 const slug=referralSlug(url);if(slug&&!url.pathname.endsWith('/'))return {code:slug.toUpperCase(),channel:'game'};
 if(['','/index','/index.html','/lp1','/lp2','/lp3','/landing-v2.html','/landing-v3.html','/landing-autojualan.html'].includes(path)&&!url.searchParams.has('access')){
  const ref=url.searchParams.get('ref')||'';if(/^[a-z0-9][a-z0-9-]{2,29}$/i.test(ref)&&!/^lp[123]$/i.test(ref))return {code:ref.toUpperCase(),channel:'game'};
 }
 return null;
}
async function recordTraffic(request,target){
 try{
  const url=process.env.VITE_SUPABASE_URL,key=process.env.VITE_SUPABASE_PUBLISHABLE_KEY,cap=process.env.HAJJI_TICKET_GATEWAY;
  if(!url||!key||!cap){console.warn('[affiliate-traffic] configuration unavailable');return;}
  const ua=request.headers.get('user-agent')||'',ip=(request.headers.get('x-vercel-forwarded-for')||request.headers.get('x-forwarded-for')||'').split(',')[0].trim();
  const purpose=(request.headers.get('sec-purpose')||'')+' '+(request.headers.get('purpose')||'');
  if(!ua||!ip||/bot|crawl|spider|preview|facebookexternalhit|whatsapp|telegrambot|slackbot|discordbot|headless/i.test(ua)||/prefetch|prerender/i.test(purpose)||request.headers.get('sec-fetch-mode')==='cors')return;
  const raw=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(cap+'|'+Math.floor(Date.now()/1800000)+'|'+ip+'|'+ua.slice(0,400)));
  const visitor_hash=Array.from(new Uint8Array(raw),x=>x.toString(16).padStart(2,'0')).join('');
  const response=await fetch(url.replace(/\/$/,'')+'/rest/v1/rpc/hajji_affiliate_traffic',{method:'POST',headers:{apikey:key,'Content-Type':'application/json'},body:JSON.stringify({k:cap,op:'visit',secret:'',data:{...target,visitor_hash}}),signal:AbortSignal.timeout(1500)});
  if(!response.ok)console.warn('[affiliate-traffic] RPC rejected:',response.status);
 }catch{console.warn('[affiliate-traffic] recording unavailable');/* Analytics must never block member access or checkout. */}
}
function autojualanHost(host) {
 return ['autojualan.biz.id','www.autojualan.biz.id'].includes(host)
   || (process.env.VERCEL_ENV==='preview' && /^manasik-haji-[a-z0-9-]+-jualdigital\.vercel\.app$/.test(host));
}
function marketingKey(key) {
 return key==='ref'||/^utm_[a-z_]+$/i.test(key)||['fbclid','gclid','ttclid','msclkid'].includes(key);
}
// Preserve short links on the public domain. Redirect old sales links before counting visits.
function affiliateDestination(url, target) {
 if(target?.channel!=='game' || ['access','mitra','open-checkout','token'].some(key=>url.searchParams.has(key)))return null;
 const legacy=['hajji.digital','www.hajji.digital'].includes(url.hostname);
 if(!legacy&&!autojualanHost(url.hostname))return null;
 const slug=referralSlug(url);
 if(legacy || (!slug && url.pathname!=='/')){
  const dest=new URL(legacy?'https://autojualan.biz.id':url.origin);
  dest.pathname=slug?'/'+slug:'/';
  for(const [key,value] of url.searchParams)if(marketingKey(key)&&key!=='ref')dest.searchParams.append(key,value);
  if(!slug)dest.searchParams.set('ref',target.code);
  return new Response(null,{status:307,headers:{...cacheHeaders,Location:dest.href}});
 }
 const dest=new URL(url.href);
 dest.pathname='/autojualan-lp.html';
 dest.searchParams.set('ref',target.code);
 return new Response(null,{headers:{...cacheHeaders,'x-middleware-rewrite':dest.href}});
}
export default async function middleware(request,event){
 const url=new URL(request.url),route=classify(url);
 const navigation=request.method==='GET'||request.method==='HEAD';
 if(navigation&&!route.protected){
  const target=trafficTarget(url);
  const affiliate=affiliateDestination(url,target);
  if(affiliate?.status===307)return affiliate;
  if(target&&request.method==='GET'){
   const task=recordTraffic(request,target);
   if(typeof event?.waitUntil==='function')event.waitUntil(task);else await task;
  }
  if(affiliate)return affiliate;
 }
 // Keep original game entry, ticket handoffs, tenant URLs and private routes intact.
 if(navigation&&/^\/materikulwa(?:\.html)?\/?$/i.test(url.pathname))return redirect(url,'/admin.html#materikulwa');
 const send=(path,ref)=>{const target=new URL(url.href);target.pathname=path;target.hash='';if(ref)target.searchParams.set('ref',ref.toUpperCase());return new Response(null,{status:307,headers:{...cacheHeaders,Location:target.href}});};
 // Retire the old public entrance; preserve its private gameplay routes (e.g. Level 1 Miqat).
 if(navigation&&(/^\/(?:index(?:\.html)?|lp1)\/?$/i.test(url.pathname)||url.pathname==='/')&&!route.protected&&url.searchParams.has('access'))return send('/akses-member.html');
 if(navigation&&/^\/(?:index(?:\.html)?|lp1)\/?$/i.test(url.pathname)&&!route.protected){
  if(/^lp2$/i.test(url.searchParams.get('ref')||''))return send('/lp2');
  if(/^lp1$/i.test(url.searchParams.get('ref')||''))url.searchParams.delete('ref');
  return send('/lp3');
 }
 if(navigation&&/^\/lp3\/$/i.test(url.pathname))return send('/lp3');
 if(navigation&&/^\/kulwa(?:\/[a-z0-9][a-z0-9-]{2,29})?\/?$/i.test(url.pathname)){
  const target=new URL(url.href);target.pathname='/kulwa.html';target.hash='';
  return new Response(null,{headers:{...cacheHeaders,'x-middleware-rewrite':target.href}});
 }
 if(navigation&&/^\/tukangbubur\/$/i.test(url.pathname))return send('/tukangbubur');
 if(navigation&&/^\/tukangbubur$/i.test(url.pathname)){const target=new URL(url.href);target.pathname='/tukangbubur.html';return new Response(null,{headers:{...cacheHeaders,'x-middleware-rewrite':target.href}});}
 const slug=referralSlug(url);
 if(navigation&&!route.protected&&slug){
  // Canonicalize only a trailing slash, so relative sales-page assets resolve at the site root.
  if(url.pathname.endsWith('/'))return send(url.pathname.slice(0,-1));
  const target=new URL(url.href);target.pathname='/landing-autojualan.html';target.hash='';target.searchParams.set('ref',slug.toUpperCase());
  return new Response(null,{headers:{...cacheHeaders,'x-middleware-rewrite':target.href}});
 }
 const marketingOnly=[...url.searchParams.keys()].every(marketingKey);
 const ref=url.searchParams.get('ref')||'';
 if(navigation&&!route.protected&&marketingOnly){
  if(url.pathname==='/'&&/^lp2$/i.test(ref))return send('/lp2');
  if(url.pathname==='/'&&/^lp1$/i.test(ref)){url.searchParams.delete('ref');return send('/lp3');}
  if(url.pathname==='/'){
   const target=new URL(url.href);
   target.pathname=autojualanHost(url.hostname) && !ref ? '/autojualan-lp.html' : '/home-jualagi.html';
   target.hash='';
   return new Response(null,{headers:{...cacheHeaders,'x-middleware-rewrite':target.href}});
  }

 }
 if(navigation&&url.pathname==='/'&&!route.protected){const target=new URL(url.href);target.pathname='/home-jualagi.html';return new Response(null,{headers:{...cacheHeaders,'x-middleware-rewrite':target.href}});}
 if(!route.protected)return next(route.name==='akses-member');
 // Admin preview serves only the empty HTML shell; its RPC independently verifies superadmin.
 if(route.name==='bankkonten'&&url.searchParams.get('admin')==='1'&&!route.demo)return next(true);
 const verdict=await verifyMember(readMemberCookie(request));
 if(verdict==='unavailable')return new Response('Layanan verifikasi member belum tersedia. Muat ulang beberapa saat lagi.',{status:503,headers:{...cacheHeaders,'Content-Type':'text/plain; charset=utf-8','Retry-After':'15'}});
 if(verdict!=='approved')return redirect(url,route.name==='autojualan'?'/akses-member.html?tujuan=autojualan':'/lp3?member=required');
 if(route.name==='autojualan'){
  if(navigation&&url.pathname!=='/autojualan')return send('/autojualan');
  const target=new URL(url.href);target.pathname='/autojualan.html';target.hash='';
  return new Response(null,{headers:{...cacheHeaders,'X-Robots-Tag':'noindex, nofollow','x-middleware-rewrite':target.href}});
 }
 if(route.demo)return redirect(url,'/district.html?board=magic');
 if(route.name==='district'&&!url.searchParams.has('transfer')&&url.searchParams.get('board')!=='magic')return redirect(url,'/district.html?board=magic');
 return next(true);
}
// Every HTML/root/extensionless request is evaluated, including HEAD and direct fetch.
// API and hashed assets do not use this page gate; their own authorization is separate.
export const config={matcher:['/','/((?!api/|assets/).*)']};
