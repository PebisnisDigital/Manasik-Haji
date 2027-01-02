import {readMemberCookie,verifyMember} from './server/member-session.js';
export {readMemberCookie,verifyMember};
import {pilotCookie,pilotMarker} from './server/cityOwnerPilot.js';
/** Server-side paid member gate. Never trust browser progress, query flags or a cookie's mere presence. */
const publicPages=new Set(['lp1','lp2','landing-v2','lp3','landing-v3','landing-autojualan','home-jualagi','autojualan-lp','autojualan-lp2','jualagi-reference','kulwa','materikulwa','kulwa-privasi','tukangbubur','akses-member','index','checkout','affiliate','account','admin','studio','50juta','kontes50juta','panduan50juta','kontes','daftar-affiliate','peserta','certificate-admin','voice-admin','verify','offline']);
const arenaPages=new Set(['autojualan','member-area','affiliasi','uji-kota','member-city','member-lite','bankkonten','district','manasik','player','sai','umrah','hajj','explore','legacy','adventure','adventure-map','avatar-preview','oleh-oleh','hajj-adventure','tawaf-adventure','sai-adventure','tahallul-adventure','mina-adventure','arafah-adventure','muzdalifah-adventure','aqabah-adventure','ifadah-adventure','tasyrik-adventure','wada-adventure']);
// Keep old names reserved. They must never become new affiliate codes.
const retiredSales = new Set(['lp1','lp2','lp3','landing-v2','landing-v3','landing-autojualan','home-jualagi','jualagi-reference','index']);
const oldChapters = new Map([
 ['mina-adventure','ihram'],['arafah-adventure','arafah'],['muzdalifah-adventure','muzdalifah'],
 ['aqabah-adventure','aqabah'],['ifadah-adventure','ifadah'],['tasyrik-adventure','mina'],['wada-adventure','wada']
]);
const cacheHeaders={'Cache-Control':'private, no-store, max-age=0','CDN-Cache-Control':'no-store','Vercel-CDN-Cache-Control':'no-store','Referrer-Policy':'no-referrer','X-Content-Type-Options':'nosniff'};
// The manual promo bank has 30 public-format images; every other file in
// this asset directory (video, video poster, story) requires a paid session.
// Treat unknown filenames under this prefix as premium, never as public.
const freePromotionImages=new Set(["nggak-capek-jualan.jpg","kesel-kelas-terus.jpg","paket-autojualan.jpg","poster-hp-sudah-ada.jpg","poster-waktu-keluarga.jpg","poster-bingung-ngonten.jpg","poster-mulai-tak-harus-ahli.jpg","poster-tak-perlu-stok.jpg","poster-komisi-lima-puluh.jpg","poster-satu-kanal-dulu.jpg","poster-link-unik.jpg","poster-jadwal-teratur.jpg","poster-tanpa-tampil-kamera.jpg","poster-mulai-dari-status.jpg","poster-threads-ide.jpg","poster-instagram-kreatif.jpg","poster-kelas-ai.jpg","poster-perpustakaan-bisnis.jpg","poster-manasik-digital.jpg","poster-satu-paket.jpg","poster-ingin-belajar-langsung.jpg","poster-jangan-tunggu-sempurna.jpg","poster-waktu-terbatas.jpg","poster-pensiunan-belajar.jpg","poster-affiliate-atau-jual-sendiri.jpg","poster-pemasaran-tanpa-ribet.jpg","poster-konten-siap-pakai.jpg","poster-data-tercatat.jpg","poster-transaksi-valid.jpg","poster-kolam-yang-dipahami.jpg"]);
export function isPremiumPromotionMedia(url){
 let pathname;try{pathname=decodeURIComponent(url.pathname).replace(/\\/g,'/').replace(/\/+/g,'/').toLowerCase();}catch{return /^\/promo-bank(?:\/|$)/i.test(url.pathname);}
 if(!pathname.startsWith('/promo-bank/'))return false;
 return !freePromotionImages.has(pathname.slice('/promo-bank/'.length));
}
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
// Public links can move permanently. Cookies, invoice recovery and tenant
// handoffs are origin-bound. Never copy a raw query string across domains.
const canonicalOrigin='https://autojualan.biz.id';
const legacyHosts=new Set(['hajji.digital','www.hajji.digital']);
function moved(dest){
 return new Response(null,{status:308,headers:{...cacheHeaders,Location:dest.href}});
}
function migratePublicLink(url,route,request){
 const q=url.searchParams;
 const kulwa=/^\/kulwa(?:\.html|\/[a-z0-9][a-z0-9-]{2,29})?\/?$/i.test(url.pathname);
 const dest=new URL(canonicalOrigin);
 if(kulwa||route.name==='kulwa-privasi'){
  dest.pathname=kulwa?url.pathname.replace(/^\/kulwa\.html\/?$/i,'/kulwa.html'):'/kulwa-privasi.html';
  for(const [key,value] of q)if(marketingKey(key))dest.searchParams.append(key,value);
  return moved(dest);
 }
 if(['access','resume-payment','mitra'].some(k=>q.has(k)))return null;
 if(route.name==='verify'){
  dest.pathname='/verify.html';
  if(q.has('c'))dest.searchParams.set('c',q.get('c'));
  return moved(dest);
 }
 if(route.name==='materikulwa'){
  dest.pathname='/admin.html';dest.hash='settings';
  return moved(dest);
 }
 if(['admin','certificate-admin','voice-admin','account','studio','peserta','tukangbubur'].includes(route.name)){
  dest.pathname=route.name==='tukangbubur'?'/tukangbubur':'/'+route.name+'.html';
  return moved(dest);
 }
 const slug=referralSlug(url);
 if(!slug&&!retiredSales.has(route.name)&&!['checkout','autojualan-lp'].includes(route.name))return null;
 if(q.has('member')&&readMemberCookie(request))return null;
 if(slug)dest.pathname='/'+slug;
 for(const [key,value] of q){
  if(key==='ref'&&(slug||/^lp[123]$/i.test(value)))continue;
  if(marketingKey(key)||key==='open-checkout'||key==='animasi')dest.searchParams.append(key,value);
 }
 if(q.get('member')==='required'){
  dest.searchParams.set('member','required');
  if(q.get('tujuan')==='district'||q.get('tujuan')==='autojualan')dest.searchParams.set('tujuan',q.get('tujuan'));
  else if(url.pathname!=='/'&&retiredSales.has(route.name))dest.searchParams.set('tujuan','district');
 }
 return moved(dest);
}
// Preserve short links on the public domain. Redirect old sales links before counting visits.
function affiliateDestination(url, target) {
 if(target?.channel!=='game' || ['access','mitra','open-checkout','token','resume-payment','member'].some(key=>url.searchParams.has(key)))return null;
 if(!autojualanHost(url.hostname))return null;
 const slug=referralSlug(url);
 if(!slug && url.pathname!=='/'){
  const dest=new URL(url.origin);
  for(const [key,value] of url.searchParams)if(marketingKey(key)&&key!=='ref')dest.searchParams.append(key,value);
  dest.searchParams.set('ref',target.code);
  return new Response(null,{status:307,headers:{...cacheHeaders,Location:dest.href}});
 }
 const dest=new URL(url.href);
 dest.pathname='/autojualan-lp.html';
 dest.searchParams.set('ref',target.code);
 return new Response(null,{headers:{...cacheHeaders,'x-middleware-rewrite':dest.href}});
}
// Carry only known destinations across old links. Fragments never enter the server.
function memberPath(url,access=false){
 const view=url.searchParams.get('view');
 const dest=new URL('/member-area',url.origin);
 if(access)dest.searchParams.set('access','1');
 // Preserve only the explicit game request through the safe login shell.
 if(url.pathname==='/member-area'&&url.searchParams.getAll('mode').length===1&&url.searchParams.get('mode')==='3d')dest.searchParams.set('mode','3d');
 if(['affiliate','link','commission','komisi','jaringan','promosi','tugas','kelas','ebook','game','profile','rekening'].includes(view))dest.searchParams.set('view',view);
 return dest.pathname+dest.search;
}
export default async function middleware(request,event){
 const url=new URL(request.url),route=classify(url);
 const navigation=request.method==='GET'||request.method==='HEAD';
 const memberArea=route.name==='member-area';
 // Enforce premium media before public-file routing, including direct links,
 // Range requests, HEAD, query strings and legacy/custom host aliases.
 if(isPremiumPromotionMedia(url)){
  const verdict=await verifyMember(readMemberCookie(request));
  const headers={...cacheHeaders,'Vary':'Cookie','X-Robots-Tag':'noindex, nofollow'};
  if(verdict==='approved')return new Response(null,{headers:{...headers,'x-middleware-next':'1'}});
  return new Response(verdict==='unavailable'?'Akses belum dapat diperiksa.':'Khusus member AUTOJUALAN.',{status:verdict==='unavailable'?503:403,headers:{...headers,'Content-Type':'text/plain; charset=utf-8'}});
 }
 const send=(path,ref)=>{const target=new URL(url.href);target.pathname=path;target.hash='';if(ref)target.searchParams.set('ref',ref.toUpperCase());return new Response(null,{status:307,headers:{...cacheHeaders,Location:target.href}});};
 // Standalone, network-isolated UI fixture. It never authorizes a real session.
 if(navigation&&['/area/preview','/area/preview/'].includes(url.pathname)&&process.env.VERCEL_ENV==='preview'&&process.env.VERCEL_GIT_COMMIT_REF==='feature/member-area-v3'){
  return new Response(null,{headers:{...cacheHeaders,'X-Robots-Tag':'noindex, nofollow','x-middleware-rewrite':new URL('/area/preview/index.html',url.origin).href}});
 }
 // Standalone public group guide; never interpret this path as an affiliate code.
 if(navigation&&/^\/(?:kontes50juta|panduan50juta)(?:\.html)?\/?$/i.test(url.pathname)){
  const target=new URL('/panduan50juta',legacyHosts.has(url.hostname)?canonicalOrigin:url.origin);
  if(url.pathname!=='/panduan50juta'||legacyHosts.has(url.hostname)||url.search)return new Response(null,{status:307,headers:{...cacheHeaders,Location:target.href}});
  target.pathname='/kontes50juta.html';
  return new Response(null,{headers:{...cacheHeaders,'X-Robots-Tag':'noindex, nofollow','x-middleware-rewrite':target.href}});
 }
 // 50juta is a separate public signup funnel, not a normal paid referral slug.
 const contestPreview=process.env.VERCEL_ENV==='preview'&&/^manasik-haji-[a-z0-9-]+-jualdigital\.vercel\.app$/.test(url.hostname);
 const contestLive=process.env.AUTOJUALAN_CONTEST_DIRECT_SIGNUP_ENABLED==='1'&&(url.hostname==='autojualan.biz.id'||legacyHosts.has(url.hostname));
 const nextContest=url.pathname.match(/^\/50juta(?:\.html|\/([a-z0-9][a-z0-9-]{2,29}))?\/?$/i);
 const previousKulwa=url.pathname.match(/^\/kulwa(?:\.html|\/([a-z0-9][a-z0-9-]{2,29}))?\/?$/i);
 const contestAlias=/^\/(?:kontes|daftar-affiliate)(?:\.html)?\/?$/i.test(url.pathname);
 const previewTypo=contestPreview&&/^\/kula(?:\.html)?\/?$/i.test(url.pathname);
 // Root and old campaign codes retain their exact attribution. Keep the old
 // KULWA funnel available when the new direct-signup flag is disabled.
 if(navigation&&(nextContest||contestAlias||previewTypo||((contestLive||contestPreview)&&previousKulwa))){
  const code=nextContest?.[1]??previousKulwa?.[1];
  const canonicalPath='/50juta'+(code?'/'+code:'');
  const moveHost=legacyHosts.has(url.hostname);
  const target=new URL(canonicalPath,moveHost?canonicalOrigin:url.origin);
  for(const [key,value] of url.searchParams)if(marketingKey(key)||(contestPreview&&key==='preview-success'))target.searchParams.append(key,value);
  // Reject demo/private query strings at the document boundary, not just in the rewrite URL.
  if(moveHost||url.pathname!==canonicalPath||(!contestPreview&&url.searchParams.has('preview-success'))){
   return new Response(null,{status:moveHost?308:307,headers:{...cacheHeaders,Location:target.href}});
  }
  target.pathname='/kontes.html';
  return new Response(null,{headers:{...cacheHeaders,'X-Robots-Tag':'noindex, nofollow','x-middleware-rewrite':target.href}});
 }
 // The nested campaign document sets its HTML base before assets. Repair only
 // public asset preloads that a browser may have speculatively resolved earlier.
 const contestAsset=url.pathname.match(/^\/50juta\/(assets\/[A-Za-z0-9._-]+\.(?:js|css|woff2|png|webp|svg|jpg|jpeg)|brand\/autojualan\.webp|kontes-media\/50-juta\.png|favicon\.png)$/i);
 if(navigation&&contestAsset){
  const target=new URL(url.href);target.pathname='/'+contestAsset[1];return new Response(null,{headers:{'x-middleware-rewrite':target.href}});
 }
 // Keep the legacy embedded tools inside the paid game only.
 if(navigation&&route.name==='affiliate'&&url.searchParams.get('embedded')!=='1'){
  const path=memberPath(url,url.searchParams.get('access')==='1');
  // An old paid affiliate link may carry a fragment without ?access=1.
  return redirect(url,path+(url.searchParams.has('access')?'':(path.includes('?')?'&':'?')+'legacy=affiliate'));
 }
 // Old contest bookmarks are session-only. Never send them through paid redemption.
 if(navigation&&memberArea&&(url.searchParams.get('kontes')==='1'||url.searchParams.get('verify')==='affiliate'||url.searchParams.get('affiliate')==='1'))return redirect(url,'/affiliasi');
 if(navigation&&route.name==='affiliasi'&&url.pathname!=='/affiliasi')return redirect(url,'/affiliasi');
 // A contest session cannot open other member or legacy login shells; admin and
 // studio still have independent authentication for their own sessions.
 const contestRestrictedShell=['affiliate','admin','studio','account','peserta','certificate-admin','voice-admin','materikulwa'].includes(route.name)||(route.name==='bankkonten'&&url.searchParams.get('admin')==='1');
 if(navigation&&contestRestrictedShell&&readMemberCookie(request)){
  const verified=await verifyMember(readMemberCookie(request));
  if(verified==='unavailable')return new Response('Layanan verifikasi member belum tersedia.',{status:503,headers:cacheHeaders});
  if(verified==='affiliate_only')return redirect(url,'/affiliasi');
 }
 // The separate owner preview has ended; keep its slug reserved and send it
 // to the official member area. Do not forward any pilot-specific flags.
 if(navigation&&route.name==='uji-kota')return redirect(url,'/member-area');
 // Retire the old business URL without treating it as an affiliate code.
 // The obsolete document is no longer a Member Area route.
 if(route.name==='autojualan')return new Response('Halaman lama sudah ditutup. Buka https://autojualan.biz.id/member-area atau gunakan Magic Link pribadi.',{status:410,headers:{...cacheHeaders,'Content-Type':'text/plain; charset=utf-8','X-Robots-Tag':'noindex, nofollow'}});
 if(navigation&&memberArea&&(url.pathname!=='/member-area'||url.searchParams.has('uji-kota'))){url.searchParams.delete('uji-kota');return send('/member-area');}
 // A fragment token is intentionally absent from HTTP requests. Only the
 // empty access shell may be public; the actual 3D page still needs approval.
 if(navigation&&memberArea&&url.searchParams.getAll('access').length===1&&url.searchParams.get('access')==='1'){
  const target=new URL(url.href);target.pathname='/akses-member.html';target.hash='';
  return new Response(null,{headers:{...cacheHeaders,'X-Robots-Tag':'noindex, nofollow','x-middleware-rewrite':target.href,...(pilotMarker(request.headers.get('cookie'))?{'Set-Cookie':pilotCookie(false)}:{})}});
 }
 if(navigation&&!route.protected){
  if(legacyHosts.has(url.hostname)){
   const migration=migratePublicLink(url,route,request);
   if(migration)return migration;
  }
  if(route.name==='checkout'){
   if(url.searchParams.has('access'))return send('/akses-member.html');
   if(['resume-payment','mitra','member'].some(k=>url.searchParams.has(k)))return send('/');
   const dest=new URL('/',url.origin);
   for(const [key,value] of url.searchParams)if(marketingKey(key)||key==='open-checkout')dest.searchParams.append(key,value);
   return new Response(null,{status:307,headers:{...cacheHeaders,Location:dest.href}});
  }
  // LP2 is an independent experiment; existing affiliate short URLs and
  // session/invoice/tenant handoffs still use the established primary flow.
  if(autojualanHost(url.hostname)&&/^\/lp2\/?$/.test(url.pathname)
     &&!['access','resume-payment','mitra','member','token'].some(k=>url.searchParams.has(k))){
   if(/^lp[123]$/i.test(url.searchParams.get('ref')||''))url.searchParams.delete('ref');
   if(url.pathname.endsWith('/'))return send('/lp2');
   const target=trafficTarget(url);
   if(target&&request.method==='GET'){
    const task=recordTraffic(request,target);
    if(typeof event?.waitUntil==='function')event.waitUntil(task);else await task;
   }
   const dest=new URL(url.href);dest.pathname='/autojualan-lp2.html';dest.hash='';
   return new Response(null,{headers:{...cacheHeaders,'X-Robots-Tag':'noindex, nofollow','x-middleware-rewrite':dest.href}});
  }
  // Canonicalize before recording traffic. Session and invoice links stay on the issuing origin.
  if(retiredSales.has(route.name)){
   if(url.searchParams.has('access'))return send('/akses-member.html');
   const alias=/^lp[123]$/i.test(url.searchParams.get('ref')||'');
   if(alias)url.searchParams.delete('ref');
   if(url.pathname!=='/'||alias){
    if(url.pathname!=='/'&&url.searchParams.get('member')==='required'&&!url.searchParams.has('tujuan'))url.searchParams.set('tujuan','district');
    return send('/');
   }
  }
  const target=trafficTarget(url);
  const affiliate=affiliateDestination(url,target);
  if(affiliate?.status===307)return affiliate;
  if(target&&request.method==='GET'){
   const task=recordTraffic(request,target);
   if(typeof event?.waitUntil==='function')event.waitUntil(task);else await task;
  }
  if(affiliate)return affiliate;
 }
 // Keep the session gate above and serve the same shell for the short affiliate URL.
 if(navigation&&url.pathname==='/affiliate'){
  const target=new URL(url.href);target.pathname='/affiliate.html';
  return new Response(null,{headers:{...cacheHeaders,'X-Robots-Tag':'noindex, nofollow','x-middleware-rewrite':target.href}});
 }
 // The exact extensionless admin URL serves the existing authenticated console shell.
 if(navigation&&url.pathname==='/admin'){
  const target=new URL(url.href);target.pathname='/admin.html';
  return new Response(null,{headers:{...cacheHeaders,'X-Robots-Tag':'noindex, nofollow','x-middleware-rewrite':target.href}});
 }
 // Keep original game entry, ticket handoffs, tenant URLs and private routes intact.
 if(navigation&&/^\/materikulwa(?:\.html)?\/?$/i.test(url.pathname))return redirect(url,'/admin.html#settings');
 // Browsers can preload these before the nested campaign page sets its base URL.
 const preload=url.pathname.match(/^\/kulwa\/(?:[a-z0-9-]+\/)?(lp3-media\/kulwa\.(?:js|css)|brand\/autojualan\.webp|favicon\.png)$/i);
 if(navigation&&preload){
  const target=new URL(url.href);
  target.pathname='/'+preload[1].toLowerCase();
  return new Response(null,{headers:{'x-middleware-rewrite':target.href}});
 }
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
  const target=new URL(url.href);target.pathname='/autojualan-lp.html';target.hash='';target.searchParams.set('ref',slug.toUpperCase());
  return new Response(null,{headers:{...cacheHeaders,'x-middleware-rewrite':target.href}});
 }
 if(navigation&&!route.protected&&url.pathname==='/'){
  const target=new URL(url.href);
  target.pathname='/autojualan-lp.html';
  return new Response(null,{headers:{...cacheHeaders,'x-middleware-rewrite':target.href}});
 }
 if(!route.protected)return next(route.name==='akses-member');
 // Admin preview serves only the empty HTML shell; its RPC independently verifies superadmin.
 if(route.name==='bankkonten'&&url.searchParams.get('admin')==='1'&&!route.demo)return next(true);
 const verdict=await verifyMember(readMemberCookie(request));
 if(verdict==='unavailable')return new Response('Layanan verifikasi member belum tersedia. Muat ulang beberapa saat lagi.',{status:503,headers:{...cacheHeaders,'Content-Type':'text/plain; charset=utf-8','Retry-After':'15'}});
 if(route.name==='affiliasi'){
  if(verdict==='approved'||verdict==='affiliate_only')return redirect(url,memberPath(url));
  return new Response(null,{headers:{...cacheHeaders,'x-middleware-rewrite':new URL('/akses-member.html',url.origin).href}});
 }
 if(memberArea&&(verdict==='affiliate_only'||verdict==='approved')){
  const city=verdict==='approved'&&url.searchParams.get('mode')==='3d';
  const target=new URL(city?'/member-city.html':'/member-area.html',url.origin);
  return new Response(null,{headers:{...cacheHeaders,'X-Robots-Tag':'noindex, nofollow','x-middleware-rewrite':target.href,...(pilotMarker(request.headers.get('cookie'))?{'Set-Cookie':pilotCookie(false)}:{})}});
 }
 // A verified free affiliate may only open the manual promotion library; the
 // legacy schedule/admin view and all other paid pages retain their original gate.
 const manualBank=route.name==='bankkonten'&&!route.demo&&!['admin','embedded','jadwal'].some(k=>url.searchParams.getAll(k).includes('1'));
 if(manualBank&&verdict==='affiliate_only')return next(true);
 if(manualBank&&verdict==='denied')return redirect(url,'/member-area?access=1');
 // A contest-only session must never load the city, including via a saved URL.
 if(verdict==='affiliate_only')return redirect(new URL(url.origin),'/affiliasi');
 if(verdict==='admin'){
  // Superadmins without a personal ticket may visit the read-only District.
  if(url.pathname==='/district.html'&&url.search==='?board=preview')return next(true);
  if(!memberArea||route.demo)return redirect(url,'/member-area');
  const target=new URL('/member-city.html',url.origin);
  return new Response(null,{headers:{...cacheHeaders,'X-Robots-Tag':'noindex, nofollow','x-middleware-rewrite':target.href}});
 }
 if(verdict!=='approved')return redirect(url,memberArea?memberPath(url,true):'/?member=required&tujuan=district');
 if(navigation&&oldChapters.has(route.name)){
  url.searchParams.set('campaign','hajj');
  url.searchParams.set('chapter',oldChapters.get(route.name));
  return send('/hajj-adventure.html');
 }
 if(navigation&&['member-city','member-lite'].includes(route.name))return redirect(url,'/member-area');
 if(route.demo)return redirect(url,'/district.html?board=magic');
 if(route.name==='district'&&!url.searchParams.has('transfer')&&url.searchParams.get('board')!=='magic')return redirect(url,'/district.html?board=magic');
 return next(true);
}
// Every HTML/root/extensionless request is evaluated, including HEAD and direct fetch.
// API and hashed assets do not use this page gate; their own authorization is separate.
export const config={matcher:['/','/((?!api/|assets/).*)']};
