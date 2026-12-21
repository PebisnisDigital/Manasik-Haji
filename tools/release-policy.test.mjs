import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {pwaVersion,PUBLIC_GAME_PAGES,MEMBER_GAME_PAGES} from './pwa-policy.mjs';
import {auditRelease,RELEASE_PAGES} from './release-check.mjs';

function fixture(run){const root=fs.mkdtempSync(path.join(os.tmpdir(),'manasik-release-test-'));try{return run(root);}finally{assert.equal(path.dirname(path.resolve(root)),path.resolve(os.tmpdir()));assert(path.basename(root).startsWith('manasik-release-test-'));fs.rmSync(root,{recursive:true,force:true});}}
function validTree(root){
 for(const page of [...RELEASE_PAGES,'offline.html'])fs.writeFileSync(path.join(root,page),'<!doctype html><a href="./adventure-map.html">Peta</a>');
 for(const file of ['sw.js','manifest.webmanifest','pwa-icon-192.png','pwa-icon-512.png','pwa-maskable-512.png','pwa-apple-180.png','pwa-icon.svg'])fs.writeFileSync(path.join(root,file),'fixture');
 fs.mkdirSync(path.join(root,'assets'));fs.writeFileSync(path.join(root,'assets','game.js'),'import "./shared.js";');fs.writeFileSync(path.join(root,'assets','shared.js'),'export const value=1;');
}
test('an HTML-only chapter update changes the static worker version deterministically',()=>fixture(root=>{
 fs.writeFileSync(path.join(root,'game.js'),'fixed');fs.writeFileSync(path.join(root,'adventure-map.html'),'map v1');
 const before=pwaVersion(root,['game.js','adventure-map.html']);assert.equal(before,pwaVersion(root,['adventure-map.html','game.js','game.js']));fs.writeFileSync(path.join(root,'adventure-map.html'),'map v2');assert.notEqual(before,pwaVersion(root,['game.js','adventure-map.html']));
}));
test('campaign entries are member only; account/admin routes remain private',()=>{
 for(const page of ['district.html','adventure-map.html','hajj-adventure.html','tawaf-adventure.html','sai-adventure.html','tahallul-adventure.html'])assert(MEMBER_GAME_PAGES.includes(page)&&!PUBLIC_GAME_PAGES.includes(page));
 for(const page of ['oleh-oleh.html','account.html','admin.html','studio.html','peserta.html','certificate-admin.html','voice-admin.html','verify.html'])assert(!PUBLIC_GAME_PAGES.includes(page));
});
test('release integrity accepts local subdirectory links and ignores external navigation origins',()=>fixture(root=>{
 validTree(root);fs.appendFileSync(path.join(root,'index.html'),'<a href="./hajj-adventure.html?campaign=hajj&amp;chapter=miqat">Bab 1</a><a href="https://hajj.nusuk.sa/Journey">Sumber</a>');
 const result=auditRelease(root);assert.equal(result.passed,true,result.issues.join('\n'));assert.equal(result.entryPoints.length,RELEASE_PAGES.length);assert.deepEqual(result.externalOrigins,['https://hajj.nusuk.sa']);assert(result.files.every(f=>f.sha256.length===64));
}));
test('release integrity rejects missing chapter assets, root-relative links and private/dev files',()=>fixture(root=>{
 validTree(root);fs.appendFileSync(path.join(root,'index.html'),'<img src="./missing.png"><a href="/player.html">Absolute</a>');fs.writeFileSync(path.join(root,'.env'),'fixture only');fs.writeFileSync(path.join(root,'assets','game.js'),'window.__districtDebug={};');
 const result=auditRelease(root);assert.equal(result.passed,false);for(const expected of ['Missing local target','not subdirectory-safe','Development/private file','Development diagnostics'])assert(result.issues.some(s=>s.includes(expected)));
}));
test('release integrity checks JS module references and required chapter entries',()=>fixture(root=>{
 validTree(root);fs.unlinkSync(path.join(root,'hajj-adventure.html'));fs.unlinkSync(path.join(root,'assets','shared.js'));const result=auditRelease(root);assert.equal(result.passed,false);assert(result.issues.some(s=>s==='Missing required file: hajj-adventure.html'));assert(result.issues.some(s=>s.includes('assets/shared.js')));
}));

import middleware,{classify,readMemberCookie,verifyMember,referralSlug,trafficTarget} from '../middleware.js';
const base='https://hajidigital.vercel.app';
const token='a'.repeat(64);
const env={VITE_SUPABASE_URL:'https://example.invalid',VITE_SUPABASE_PUBLISHABLE_KEY:'test',HAJJI_TICKET_GATEWAY:'test'};
test('every member entry and root gameplay alias requires access',()=>{
 for(const page of MEMBER_GAME_PAGES){
  for(const suffix of ['', '?board=preview','?board=contoh','?demo=1','?transfer=mina']){
   assert(classify(new URL('/'+page+suffix,base)).protected,page+suffix);
  }
  assert(classify(new URL('/'+page.replace('.html',''),base)).protected);
 }
 for(const route of ['/?play=miqat','/index.html?play=miqat&access=1','/?legacyLobby=1','/?demo=magic','/?contoh=1','/district.html?boarding=demo','/%64istrict.html'])assert(classify(new URL(route,base)).protected,route);
 for(const route of ['/','/index.html?access=1','/index.html?access=resume','/index.html?setup=1','/index.html?guide=1','/checkout.html','/admin.html'])assert(!classify(new URL(route,base)).protected,route);
});
test('anonymous visitors are redirected before the arena is served',async()=>{
 for(const page of MEMBER_GAME_PAGES){const r=await middleware(new Request(base+'/'+page));assert.equal(r.status,303);assert.equal(new URL(r.headers.get('location')).pathname,page==='autojualan.html'?'/akses-member.html':'/lp3');assert.match(r.headers.get('cache-control'),/no-store/);}
 const r=await middleware(new Request(base+'/district.html',{headers:{cookie:'manasik_registration=fake'}}));assert.equal(r.status,303);
 const head=await middleware(new Request(base+'/district.html',{method:'HEAD'}));assert.equal(head.status,303);
 assert.equal(readMemberCookie(new Request(base,{headers:{cookie:'manasik_registration='+token+'; manasik_registration='+token}})),null);
});
test('member verification uses database status rather than client claims and fails closed',async()=>{
 const check=r=>verifyMember(token,env,async(url,options)=>{assert.equal(url,'https://example.invalid/rest/v1/rpc/hajji_ticket_gateway');assert.equal(JSON.parse(options.body).secret,token);assert.equal(JSON.parse(options.body).op,'get');return Response.json({registration:r});});
 assert.equal(await check({status:'approved',access_suspended:false,program:'hajj'}),'approved');
 assert.equal(await check({status:'approved',access_suspended:false,program:'umrah'}),'approved');
 for(const r of [null,{status:'pending',access_suspended:false,program:'hajj'},{status:'reported',access_suspended:false,program:'hajj'},{status:'approved',access_suspended:true,program:'hajj'},{status:'approved',program:'hajj'}])assert.equal(await check(r),'denied');
 assert.equal(await verifyMember(token,{},async()=>{throw Error('must not fetch')}),'unavailable');
 assert.equal(await verifyMember(token,env,async()=>{throw Error('network')}),'unavailable');
 assert.equal(await verifyMember(token,env,async()=>new Response('',{status:500})),'unavailable');
});


test('LP2 and its static file are public, never interpreted as affiliate codes',async()=>{
 for(const route of ['/lp2','/LP2','/Lp2/','/landing-v2.html','/LANDING-V2.HTML','/landing-v2.html?view=lp2']){
  const url=new URL(route,base);assert.equal(classify(url).protected,false,route);assert.equal(referralSlug(url),null,route);
  for(const method of ['GET','HEAD']){const response=await middleware(new Request(url,{method}));assert.equal(response.headers.get('x-middleware-next'),'1',route);assert.equal(response.headers.get('location'),null,route);}
 }
 const ref=await middleware(new Request(base+'/vini'));assert.equal(ref.status,200);assert.equal(ref.headers.get('location'),null);assert.equal(new URL(ref.headers.get('x-middleware-rewrite')).searchParams.get('ref'),'VINI');assert.equal(new URL(ref.headers.get('x-middleware-rewrite')).pathname,'/landing-autojualan.html');
 const locked=await middleware(new Request(base+'/district.html'));assert.equal(locked.status,303);
});

test('district release rejects legacy blocking orientation overlay',()=>fixture(root=>{validTree(root);fs.appendFileSync(path.join(root,'district.html'),'<section id="districtRotate">Perjalanan lebih nyaman dalam landscape.</section>');assert.ok(auditRelease(root).issues.includes('Blocking rotation overlay in district release'));}));

test('LP3 stays public and preserves referral query values without claiming its route as a code', async () => {
 for (const route of ['/lp3', '/LP3', '/landing-v3.html', '/LP3?ref=MITRA-DEMO']) {
  const url = new URL(route, base);
  assert.equal(classify(url).protected, false, route);
  assert.equal(referralSlug(url), null, route);
  for (const method of ['GET', 'HEAD']) {
   const response = await middleware(new Request(url, { method }));
   assert.equal(response.headers.get('x-middleware-next'), '1', route);
   assert.equal(response.headers.get('location'), null, route);
  }
 }
 const referral = await middleware(new Request(base + '/mitra-demo'));
 assert.equal(referral.status, 200);
 assert.equal(referral.headers.get('location'), null);
 assert.equal(new URL(referral.headers.get('x-middleware-rewrite')).searchParams.get('ref'), 'MITRA-DEMO');
 const policy = JSON.parse(fs.readFileSync(new URL('../vercel.json', import.meta.url), 'utf8'));
 const lp3 = policy.rewrites.find(rule => rule.destination === '/landing-v3.html');
 assert.ok(!policy.redirects.some(rule => rule.destination === '/lp3?ref=:code'));
 const alias = new RegExp('^/' + lp3.source.slice('/:lp('.length, -1) + '$');
 for (const route of ['/lp3', '/LP3', '/Lp3']) {
  assert.match(route, alias);
  assert.equal(referralSlug(new URL(route,base)),null);
 }
 assert.equal(referralSlug(new URL('/mitra-demo',base)),'mitra-demo');
});

test('bank konten is not a referral slug and admin preview serves only private noncacheable shell',async()=>{for(const p of ['/bankkonten','/bankkonten.html']){const url=new URL(p,base);assert.equal(referralSlug(url),null);assert.equal(classify(url).protected,true);assert.equal((await middleware(new Request(url))).status,303);}const response=await middleware(new Request(base+'/bankkonten?admin=1'));assert.equal(response.headers.get('x-middleware-next'),'1');assert.match(response.headers.get('cache-control'),/no-store/);});

test('Jualagi reference layout is the homepage; retired LP1 links preserve attribution and magic links use the lightweight access page',async()=>{
 for(const [route,destination,ref] of [['/index.html?ref=MITRA-DEMO','/lp3','MITRA-DEMO'],['/lp3/?ref=MITRA-DEMO','/lp3','MITRA-DEMO'],['/lp1','/lp3',null]]){
  for(const method of ['GET','HEAD']){
   const response=await middleware(new Request(base+route,{method}));
   assert.equal(response.status,307,route);const target=new URL(response.headers.get('location'));assert.equal(target.pathname,destination,route);assert.equal(target.searchParams.get('ref'),ref,route);assert.match(response.headers.get('cache-control'),/no-store/);
   if(route.includes('utm_source'))assert.equal(target.searchParams.get('utm_source'),'wa');
  }
 }
 for(const route of ['/','/?ref=MITRA-DEMO&utm_source=wa','/?gclid=test']){
  for(const method of ['GET','HEAD']){
   const response=await middleware(new Request(base+route,{method}));
   assert.equal(response.status,200,route);assert.equal(response.headers.get('location'),null,route);
   const target=new URL(response.headers.get('x-middleware-rewrite'));assert.equal(target.pathname,'/home-jualagi.html');assert.equal(target.search,new URL(base+route).search);assert.match(response.headers.get('cache-control'),/no-store/);
  }
 }
 for(const route of ['/index.html','/index.html?member=required','/index.html?setup=1','/index.html?guide=1']){
  const r=await middleware(new Request(base+route));assert.equal(r.status,307,route);assert.equal(new URL(r.headers.get('location')).pathname,'/lp3',route);
 }
 for(const route of ['/index.html?access=1&ref=MITRA-DEMO','/index.html?access=resume','/?access=1']){
  const r=await middleware(new Request(base+route));assert.equal(r.status,307,route);const target=new URL(r.headers.get('location'));assert.equal(target.pathname,'/akses-member.html');assert.equal(target.search,new URL(base+route).search);
 }
 const tenant=await middleware(new Request(base+'/?mitra=travel'));assert.equal(new URL(tenant.headers.get('x-middleware-rewrite')).pathname,'/home-jualagi.html');
 const shell=await middleware(new Request(base+'/akses-member.html?access=1'));assert.equal(shell.headers.get('x-middleware-next'),'1');assert.match(shell.headers.get('cache-control'),/no-store/);
 const protectedGame=await middleware(new Request(base+'/?play=miqat'));assert.equal(protectedGame.status,303);
});

import { landingReferral } from '../src/landingReferral.js';
test('short affiliate URLs are rewritten without changing the browser URL or losing checkout attribution',async()=>{
 for(const [path,code] of [['/viniju','VINIJU'],['/ViNiJu?utm_source=wa&ref=OTHER','VINIJU'],['/mitra-demo?utm_source=wa','MITRA-DEMO']]){
  const url=new URL(path,base);
  for(const method of ['GET','HEAD']){
   const response=await middleware(new Request(url,{method}));
   assert.equal(response.status,200,path);assert.equal(response.headers.get('location'),null,path);
   const target=new URL(response.headers.get('x-middleware-rewrite'));
   assert.equal(target.pathname,'/landing-autojualan.html');assert.equal(target.searchParams.get('ref'),code);
   assert.equal(target.searchParams.get('utm_source'),url.searchParams.get('utm_source'));
   assert.match(response.headers.get('cache-control'),/no-store/);
   assert.equal(landingReferral(url),code);
  }
 }
 const slash=await middleware(new Request(base+'/viniju/?utm_source=wa'));
 assert.equal(slash.status,307);assert.equal(new URL(slash.headers.get('location')).pathname,'/viniju');
 for(const [path,code] of [['/',''],['/lp3',''],['/LP2',''],['/landing-v3.html',''],['/lp3?ref=viniju','VINIJU'],['/?ref=viniju','VINIJU']])assert.equal(landingReferral(new URL(path,base)),code);
});


test('LP2 and LP3 checkout do not ask for an avatar; legacy API receives starter value',()=>{
 for(const page of ['landing-v2.html','landing-v3.html']){
  const html=fs.readFileSync(new URL('../public/'+page,import.meta.url),'utf8');
  assert.doesNotMatch(html,/<(?:select|input)\b[^>]*\bid=["']avatar["']/i);
  assert.doesNotMatch(html,/<label\b[^>]*\bfor=["']avatar["']/i);
 }
 const js=fs.readFileSync(new URL('../src/lp2Checkout.js',import.meta.url),'utf8');
 assert.ok(!js.includes("el('avatar')"));
 assert.ok(js.includes("avatar: 'male'"));
});


test('member login removes pasted token fields but keeps verified session gate',()=>{
 for(const page of ['landing-v2.html','landing-v3.html']){
  const html=fs.readFileSync(new URL('../public/'+page,import.meta.url),'utf8');
  assert.ok(!html.includes('id="member-link"'));
  assert.ok(!html.includes('id="member-link-area"'));
 }
 const js=fs.readFileSync(new URL('../public/lp2-media/member-login.js',import.meta.url),'utf8');
 assert.ok(js.includes("data.lookup==='verified'&&r&&matches(identity,r)"));
 assert.ok(js.includes("if(r.access_suspended)"));
 assert.ok(js.includes("if(r.status==='approved')"));
 assert.ok(js.includes("location.assign(memberDestination)")&&js.includes("autoDestination?'/autojualan':'/district.html?board=magic'"));
 assert.ok(!js.includes("request('/redeem'"));
});


import { manualInvoicePrices } from '../src/manualInvoicePrices.js';
test('manual transfer invoice uses stored amount and discount and removes redundant transfer reporting',()=>{
 assert.deepEqual(manualInvoicePrices({amount:150000,discount:50000}),{total:150000,normal:200000});
 assert.deepEqual(manualInvoicePrices({amount:75000,discount:425000}),{total:75000,normal:500000});
 assert.deepEqual(manualInvoicePrices({amount:150000}),{total:150000,normal:null});
 assert.throws(()=>manualInvoicePrices({amount:0,discount:50000}));
 const js=fs.readFileSync(new URL('../src/lp2Checkout.js',import.meta.url),'utf8');
 assert.ok(!js.includes("'Referensi transfer'"));
 assert.ok(!js.includes("'Saya sudah transfer'"));
 assert.ok(!js.includes("'Periksa status pembayaran'"));
 assert.ok(js.includes("'Kirim bukti transfer ke admin'"));
 assert.ok(js.includes("'Periksa status QRIS'"));
 assert.ok(js.includes('Tidak perlu transfer ulang'));
});


test('manual invoice has selectable account and clipboard fallback',()=>{
 const js=fs.readFileSync(new URL('../src/lp2Checkout.js',import.meta.url),'utf8');
 assert.ok(js.includes('bankAccountCard(bank)'));
 assert.ok(js.includes('navigator.clipboard.writeText(account)'));
 assert.ok(js.includes("document.execCommand('copy')"));
 assert.ok(js.includes("img.referrerPolicy = 'no-referrer'"));
 assert.ok(js.includes('brand.hidden = false'));
 for(const page of ['landing-v2.html','landing-v3.html'])assert.ok(fs.readFileSync(new URL('../public/'+page,import.meta.url),'utf8').includes('manual-invoice.css'));
});


import vm from 'node:vm';
test('hero parallax has visible scroll and pointer movement and respects accessibility',()=>{
 const code=fs.readFileSync(new URL('../public/lp3-media/hero-parallax.js',import.meta.url),'utf8');
 function simulate({mobile=false,reduced=false,memory=8,saveData=false}={}){
  const classes=new Set(),properties=new Map(),events={},heroEvents={},docEvents={};
  let scroll=0,queue=[],observer;
  const rect=()=>({top:73-scroll,bottom:73-scroll+(mobile?600:650),height:mobile?600:650,width:mobile?390:1200,left:0});
  const art={classList:{add:x=>classes.add(x),remove:x=>classes.delete(x),toggle:(x,v)=>v?classes.add(x):classes.delete(x)},style:{setProperty:(k,v)=>properties.set(k,v),removeProperty:k=>properties.delete(k)},getBoundingClientRect:rect};
  const hero={getBoundingClientRect:rect,addEventListener:(k,fn)=>heroEvents[k]=fn};
  const document={hidden:false,querySelector:s=>s==='.hero'?hero:art,addEventListener:(k,fn)=>docEvents[k]=fn};
  const window={innerHeight:800,innerWidth:1200,get scrollY(){return scroll;},navigator:{deviceMemory:memory,hardwareConcurrency:8,connection:{saveData}},matchMedia:q=>({matches:q.includes('reduced')?reduced:q.includes('max-width')?mobile:!mobile}),requestAnimationFrame:fn=>{queue.push(fn);return 1;},addEventListener:(k,fn)=>events[k]=fn,IntersectionObserver:class{constructor(fn){observer=fn;}observe(){}}};
  vm.runInNewContext(code,{window,document});
  const flush=()=>{const batch=queue;queue=[];batch.forEach(fn=>fn());assert.equal(queue.length,0);};
  flush();
  return {classes,properties,scroll(t){scroll=t;events.scroll();events.scroll();assert.ok(queue.length<=1);flush();},pointer(x,y){heroEvents.mousemove({clientX:x,clientY:y});flush();},leave(){heroEvents.mouseleave();flush();},visible(v){observer([{isIntersecting:v}]);flush();},hidden(v){document.hidden=v;docEvents.visibilitychange();flush();}};
 }
 const desktop=simulate();assert.ok(desktop.classes.has('is-ambient'));desktop.scroll(100);assert.equal(desktop.properties.get('--hero-parallax-y'),'42px');desktop.scroll(350);assert.equal(desktop.properties.get('--hero-parallax-y'),'104px');desktop.scroll(0);assert.equal(desktop.properties.get('--hero-parallax-y'),'0px');
 desktop.pointer(1200,73+325);assert.equal(desktop.properties.get('--hero-parallax-x'),'28px');desktop.leave();assert.equal(desktop.properties.get('--hero-parallax-x'),'0px');
 desktop.visible(false);assert.ok(!desktop.classes.has('is-ambient'));desktop.visible(true);desktop.hidden(true);assert.ok(!desktop.classes.has('is-ambient'));
 for(const opts of [{mobile:true},{mobile:true,memory:0},{mobile:true,memory:3}]){
  const phone=simulate(opts);phone.scroll(100);assert.equal(phone.properties.get('--hero-parallax-y'),'20px');assert.ok(!phone.classes.has('is-ambient'));
 }
 const low=simulate({memory:3});low.scroll(100);assert.equal(low.properties.get('--hero-parallax-y'),'42px');assert.ok(!low.classes.has('is-ambient'));
 for(const opts of [{reduced:true},{saveData:true}]){
  const limited=simulate(opts);limited.scroll(100);assert.ok(!limited.classes.has('is-parallax'));assert.ok(!limited.classes.has('is-ambient'));
 }
 const html=fs.readFileSync(new URL('../public/landing-v3.html',import.meta.url),'utf8');assert.ok(html.includes('hero-parallax.js'));
});

test('LP3 continuous orbit loops all twelve levels with no visible controls and pauses offscreen',()=>{
 const html=fs.readFileSync(new URL('../public/landing-v3.html',import.meta.url),'utf8');
 const css=fs.readFileSync(new URL('../public/lp3-media/landing.css',import.meta.url),'utf8');
 const section=html.match(/<section\b[^>]*id="game"[^>]*>[\s\S]*?<\/section>/)?.[0];
 assert.ok(section,'Game section exists');
 assert.equal((section.match(/class="level-number"/g)||[]).length,12);
 assert.ok(!section.includes('data-slide'));assert.ok(!section.includes('<button'));
 assert.ok(html.includes('level-carousel.js'));assert.ok(!html.includes('level-motion-control'));
 assert.ok(css.includes('main #game {'));assert.ok(css.includes('height:clamp(180px,34vh,430px)'));
 assert.ok(css.includes('animation:level-orbit 36s linear infinite'));
 const delays=Array.from(css.matchAll(/nth-child\((\d+)\)\{animation-delay:-(\d+)s\}/g),m=>Number(m[2]));
 assert.equal(delays.length,12);assert.deepEqual(delays.sort((a,b)=>a-b),Array.from({length:12},(_,i)=>i*3));
 const code=fs.readFileSync(new URL('../public/lp3-media/level-carousel.js',import.meta.url),'utf8');
 assert.ok(!code.includes('setTimeout'));assert.ok(!code.includes('requestAnimationFrame'));
 function simulate(reduce=false){
  const classes=new Set(),events={},docEvents={};let observe=null;
  const gallery={children:Array(12).fill({}),classList:{add(x){classes.add(x);},remove(x){classes.delete(x);}},setAttribute(){},addEventListener(k,fn){events[k]=fn;}};
  const document={hidden:false,getElementById:()=>gallery,addEventListener(k,fn){docEvents[k]=fn;}};
  const window={matchMedia:()=>({matches:reduce}),IntersectionObserver:class{constructor(fn){observe=fn;}observe(){}}};
  vm.runInNewContext(code,{window,document});
  return {classes,events,document,docEvents,visible(v){observe([{isIntersecting:v}]);}};
 }
 const sim=simulate();assert.ok(sim.classes.has('is-coverflow'));assert.ok(sim.classes.has('is-running'));sim.visible(true);assert.ok(sim.classes.has('is-running'));
 sim.events.keydown({key:' ',preventDefault(){}});assert.ok(!sim.classes.has('is-running'));
 sim.events.keydown({key:' ',preventDefault(){}});assert.ok(sim.classes.has('is-running'));
 assert.equal(sim.events.click,undefined);
 sim.visible(false);assert.ok(!sim.classes.has('is-running'));sim.visible(true);sim.document.hidden=true;sim.docEvents.visibilitychange();assert.ok(!sim.classes.has('is-running'));
 const still=simulate(true);still.visible(true);assert.ok(!still.classes.has('is-running'));assert.ok(!still.classes.has('is-coverflow'));
});

test('LP3 centers all section headings without altering hero or checkout headings',()=>{
 const html=fs.readFileSync(new URL('../public/landing-v3.html',import.meta.url),'utf8');
 const css=fs.readFileSync(new URL('../public/lp3-media/landing.css',import.meta.url),'utf8');
 const main=html.slice(html.indexOf('<main'),html.indexOf('</main>'));
 const headings=Array.from(main.matchAll(/<h2 id="([^"]+)">/g),m=>m[1]);
 assert.deepEqual(headings.filter(id=>!id.startsWith("proof-title-")),["problem-title","danger-title","solution-title","game-title","souvenir-title","affiliate-title","autojualan-title","komisi-title","audience-title","price-title","faq-title","closing-title"]);
 assert.ok(css.includes('main section:not(.hero) h2[id]'));
 assert.ok(css.includes('main .faq { grid-template-columns:minmax(0,1fr)'));
 assert.ok(css.includes('main .closing-copy { text-align:center; }'));
 assert.match(html,/lp3-media\/landing\.css\?v=[^"\s]+/);
});

test('LP3 hero fills the first viewport while keeping registration CTA and carousel',()=>{
 const html=fs.readFileSync(new URL('../public/landing-v3.html',import.meta.url),'utf8');
 const css=fs.readFileSync(new URL('../public/lp3-media/landing.css',import.meta.url),'utf8');
 const hero=html.slice(html.indexOf('<section class="hero"'),html.indexOf('<div class="wrap opening">'));
 assert.ok(hero.includes('data-checkout'));assert.ok(hero.includes('class="pillars wrap"'));
 assert.ok(html.includes('hero-viewport.js'));assert.ok(html.includes('hero-parallax.js'));
 assert.ok(css.includes('min-height:calc(100svh - var(--hero-header-height) - var(--hero-footer-height))'));
 const code=fs.readFileSync(new URL('../public/lp3-media/hero-viewport.js',import.meta.url),'utf8');
 const values=new Map(),events={};
 const heroEl={style:{setProperty:(k,v)=>values.set(k,v)}};
 const header={getBoundingClientRect:()=>({height:73})},footer={getBoundingClientRect:()=>({height:65})};
 vm.runInNewContext(code,{document:{querySelector:s=>({'.hero':heroEl,'.site-header':header,'.sticky-actions':footer})[s]},window:{addEventListener:(k,fn)=>events[k]=fn}});
 assert.equal(values.get('--hero-header-height'),'73px');assert.equal(values.get('--hero-footer-height'),'65px');
 assert.equal(typeof events.resize,'function');
});

test('opening problem and danger section fills viewport and shares navigation measurements',()=>{
 const css=fs.readFileSync(new URL('../public/lp3-media/landing.css',import.meta.url),'utf8');
 const html=fs.readFileSync(new URL('../public/landing-v3.html',import.meta.url),'utf8');
 const rule=css.slice(css.lastIndexOf('/* Section two:'));
 assert.ok(rule.includes('min-height:calc(100svh - var(--hero-header-height) - var(--hero-footer-height))'));
 assert.ok(rule.includes('align-items:center'));assert.ok(rule.includes('align-content:center'));
 assert.ok(rule.includes('grid-template-columns:minmax(0,1fr)'));
 assert.ok(rule.includes('min-height:calc(100svh - var(--hero-header-height) - var(--hero-footer-height))'));
 const opening=html.slice(html.indexOf('<div class="wrap opening">'),html.indexOf('id="solusi"'));
 assert.ok(opening.includes('id="problem"'));assert.ok(opening.includes('id="bahaya"'));
 const code=fs.readFileSync(new URL('../public/lp3-media/hero-viewport.js',import.meta.url),'utf8');
 const a=new Map(),b=new Map();
 let h=73,f=65;const events={};
 const elements={'.hero':{style:{setProperty:(k,v)=>a.set(k,v)}},'.opening':{style:{setProperty:(k,v)=>b.set(k,v)}},'.site-header':{getBoundingClientRect:()=>({height:h})},'.sticky-actions':{getBoundingClientRect:()=>({height:f})}};
 vm.runInNewContext(code,{document:{querySelector:s=>elements[s]},window:{addEventListener:(k,fn)=>events[k]=fn}});
 assert.deepEqual([...a],[...b]);assert.equal(b.get('--hero-header-height'),'73px');assert.equal(b.get('--hero-footer-height'),'65px');
 h=89;f=70;events.resize();assert.equal(b.get('--hero-header-height'),'89px');assert.equal(b.get('--hero-footer-height'),'70px');
});

test('premium opening uses a single column, original local illustration and three points above the warning',()=>{
 const html=fs.readFileSync(new URL('../public/landing-v3.html',import.meta.url),'utf8');
 const css=fs.readFileSync(new URL('../public/lp3-media/landing.css',import.meta.url),'utf8');
 const opening=html.slice(html.indexOf('<div class="wrap opening">'),html.indexOf('id="solusi"'));
 assert.equal((opening.match(/<li>/g)||[]).length,6);
 assert.ok(opening.indexOf('opening-emotion')<opening.indexOf('opening-points'));
 assert.ok(opening.indexOf('opening-points')<opening.indexOf('opening-danger'));
 assert.ok(opening.includes('menanti-baitullah.svg'));
 assert.ok(fs.readFileSync(new URL('../public/lp3-media/menanti-baitullah.svg',import.meta.url),'utf8').startsWith('<svg'));
 assert.ok(css.slice(css.lastIndexOf('/* Section two:')).includes('grid-template-columns:minmax(0,1fr)'));
});

test('solution is a full-width viewport section with gradient over original gameplay and centered CTA',()=>{
 const html=fs.readFileSync(new URL('../public/landing-v3.html',import.meta.url),'utf8');
 const css=fs.readFileSync(new URL('../public/lp3-media/landing.css',import.meta.url),'utf8');
 const section=html.slice(html.indexOf('<section class="solution-screen"'),html.indexOf('<section class="wrap section-space" id="game"'));
 assert.ok(section.includes('id="solusi"'));assert.ok(section.includes('class="solution-art"'));
 assert.ok(section.includes('simulasi-mataf.webp'));assert.ok(section.includes('class="wrap solution-copy"'));
 assert.ok(section.includes('href="#game"'));assert.ok(!section.includes('class="green-banner"'));
 const rule=css.slice(css.lastIndexOf('/* Section three:'));
 assert.ok(rule.includes('min-height:calc(100svh - var(--hero-header-height) - var(--hero-footer-height))'));
 assert.ok(rule.includes('text-align:center'));assert.ok(rule.includes('linear-gradient(180deg'));
 const values=new Map();
 const solution={style:{setProperty:(k,v)=>values.set(k,v)}};
 const header={getBoundingClientRect:()=>({height:73})},footer={getBoundingClientRect:()=>({height:65})};
 const code=fs.readFileSync(new URL('../public/lp3-media/hero-viewport.js',import.meta.url),'utf8');
 vm.runInNewContext(code,{document:{querySelector:s=>({'.hero':{style:{setProperty(){}}},'.solution-screen':solution,'.site-header':header,'.sticky-actions':footer})[s]},window:{addEventListener(){}}});
 assert.equal(values.get('--hero-header-height'),'73px');assert.equal(values.get('--hero-footer-height'),'65px');
});

test('removed redundant sections leave no dead internal navigation links',()=>{
 const html=fs.readFileSync(new URL('../public/landing-v3.html',import.meta.url),'utf8');
 assert.ok(!html.includes('id="kendala"'));assert.ok(!html.includes('id="tentang"'));
 assert.ok(!html.includes('href="#kendala"'));assert.ok(!html.includes('href="#tentang"'));
 const ids=new Set(Array.from(html.matchAll(/\sid="([^"]+)"/g),m=>m[1]));
 for(const m of html.matchAll(/\shref="#([^"]+)"/g))assert.ok(ids.has(m[1]),'Missing anchor '+m[1]);
});

test('level showcase receives measured header and footer heights',()=>{
 const code=fs.readFileSync(new URL('../public/lp3-media/hero-viewport.js',import.meta.url),'utf8');
 const values=new Map(),game={style:{setProperty:(k,v)=>values.set(k,v)}};
 const els={'.hero':{style:{setProperty(){}}},'#game':game,'.site-header':{getBoundingClientRect:()=>({height:72})},'.sticky-actions':{getBoundingClientRect:()=>({height:64})}};
 vm.runInNewContext(code,{document:{querySelector:s=>els[s]},window:{addEventListener(){}}});
 assert.equal(values.get('--hero-header-height'),'72px');assert.equal(values.get('--hero-footer-height'),'64px');
});

test('continuous orbit keeps a downward tilted arc and closes its full rotation seamlessly',()=>{
 const css=fs.readFileSync(new URL('../public/lp3-media/landing.css',import.meta.url),'utf8');
 const orbit=css.slice(css.lastIndexOf('/* Continuous tilted orbit:'));
 assert.ok(orbit.includes('--orbit-tilt:-40deg'));assert.ok(orbit.includes('@keyframes level-orbit'));
 assert.ok(orbit.includes('rotateX(var(--orbit-tilt)) rotateY(-360deg) translateZ(var(--orbit-radius)) rotateY(360deg) rotateX(var(--orbit-untilt))'));
 const r=600,tilt=40*Math.PI/180;
 const point=deg=>{const a=deg*Math.PI/180;return {x:r*Math.sin(a),y:r*Math.sin(tilt)*(Math.cos(a)-1),z:r*Math.cos(tilt)*(Math.cos(a)-1)}};
 const center=point(0),left=point(-40),right=point(40),end=point(360);
 assert.equal(center.y,0);assert.ok(left.y<0&&right.y<0);assert.ok(left.z<0&&right.z<0);
 assert.ok(left.x<0&&right.x>0);assert.ok(Math.abs(left.y-right.y)<1e-9);
 assert.ok(Math.abs(end.x-center.x)<1e-9&&Math.abs(end.y-center.y)<1e-9&&Math.abs(end.z-center.z)<1e-9);
});

test('LP3 public landing copy no longer uses the former product terminology',()=>{
 for(const path of ['../public/landing-v3.html','../public/lp3-media/level-carousel.js','../src/lp2Checkout.js','../public/lp2-media/member-login.js']){
  const source=fs.readFileSync(new URL(path,import.meta.url),'utf8');
  assert.doesNotMatch(source,/manasik/i,path);
 }
 const html=fs.readFileSync(new URL('../public/landing-v3.html',import.meta.url),'utf8');
 assert.ok(html.includes('Bimbingan dan latihan haji resmi tetap perlu diikuti.'));
});

test('LP3 cinematic section backgrounds use neutral black gradients while retaining gold CTA and red warning',()=>{
 const css=fs.readFileSync(new URL('../public/lp3-media/landing.css',import.meta.url),'utf8');
 const gradients=css.split('\n').filter(line=>/linear-gradient\(/.test(line));
 const cinematic=gradients.filter(line=>/\.hero::after|\.closing::after|\.green-banner|rgba\(0,0,0,\.10\)/.test(line));
 assert.ok(cinematic.length>=8);
 for(const line of cinematic){
  assert.doesNotMatch(line,/#(?:052a21|082c24|0b3028|082b24|06281e|083b2e|082f25|0a392c|0b352b|087353|064432|092d23|06382c)/i);
  assert.match(line,/#(?:000000|050505|080808|090909|101010|272727)/i);
 }
 assert.ok(css.includes('linear-gradient(180deg,#ffe992'));
 assert.ok(css.includes('linear-gradient(135deg,#a92232,#7e1724)'));
});

test('LP3 closing subtitle is centered and the redundant footer is removed with navigation consolidated in the header',()=>{
 const html=fs.readFileSync(new URL('../public/landing-v3.html',import.meta.url),'utf8');
 const css=fs.readFileSync(new URL('../public/lp3-media/landing.css',import.meta.url),'utf8');
 assert.ok(css.includes('.closing-copy p{margin:12px auto 20px;font-weight:650;text-align:center}'));
 assert.ok(!html.includes('class="site-footer"'));
 assert.ok(!html.includes('class="sticky-actions"'));
 assert.ok(html.includes('Mulai kenali perjalanan haji dari rumah, sesuai waktumu.'));
});

test('LP3 celebration contains one ihram character and all 23 unique gifts in the same fullscreen section',()=>{
 const html=fs.readFileSync(new URL('../public/landing-v3.html',import.meta.url),'utf8');
 const css=fs.readFileSync(new URL('../public/lp3-media/landing.css',import.meta.url),'utf8');
 const section=html.slice(html.indexOf('<section class="souvenir-screen"'),html.indexOf('id="affiliate"'));
 assert.equal((section.match(/class="souvenir-card"/g)||[]).length,23);
 assert.equal((section.match(/class="coming">Segera hadir/g)||[]).length,12);
 const expected=["Sertifikat Haji Digital","Medali Emas Virtual","Piala Kelulusan Virtual","Badge 12 Bintang","Kartu Alumni","Dinding Lulusan","Foto Kenangan Virtual","Video Ucapan Kelulusan","Akses Ulang Game","Buku Saku Doa","E-book Panduan Haji","Checklist Perlengkapan","Planner Tabungan Baitullah","Audio Doa &amp; Talbiyah","Tasbih Digital","Wallpaper Baitullah","Stiker WhatsApp Islami","Kupon Referral Pribadi","Komisi Affiliate","Dompet Komisi","Mystery Gift Box","Bioskop Motion","Bioskop Stickman"];
 for(const name of expected)assert.ok(section.includes('<h3>'+name+'</h3>'));
 const images=Array.from(section.matchAll(/src="\.\/lp3-media\/gifts\/([^"]+)"/g),m=>m[1]);
 assert.equal(new Set(images).size,23);
 for(const image of images)assert.ok(fs.readFileSync(new URL('../public/lp3-media/gifts/'+image,import.meta.url),'utf8').startsWith('<svg'));
 assert.ok(section.includes('class="souvenir-winner"'));assert.ok(section.includes('class="souvenir-panels"'));assert.ok(section.includes('id="koleksi"'));
 assert.ok(!section.includes('souvenir-track'));assert.ok(!html.includes('gift-marquee.js'));
 assert.ok(css.includes('.souvenir-fullscreen {'));assert.ok(css.includes('grid-template-columns:repeat(6,minmax(0,1fr))'));
});

test('LP3 hero starts its cinematic background without a motion toggle, with gentler reduced-motion playback',()=>{
 const html=fs.readFileSync(new URL('../public/landing-v3.html',import.meta.url),'utf8');
 const css=fs.readFileSync(new URL('../public/lp3-media/landing.css',import.meta.url),'utf8');
 assert.ok(!html.includes('id="motion-preference"'));
 assert.ok(!html.includes('Aktifkan animasi'));
 assert.ok(!html.includes('motion-preference.js'));
 assert.ok(css.includes('animation:background-cinematic-pan 12s ease-in-out infinite alternate'));
 assert.ok(css.includes('html body main .hero-art:not(.is-background-limited) img{animation-duration:28s!important}'));
 assert.ok(css.includes('.is-background-offscreen img{animation-play-state:paused}'));
 assert.ok(css.includes('.is-background-limited img{animation:none!important;transform:none!important}'));
 assert.ok(!css.includes('html:not(.motion-enabled) .hero-art img,'));
 assert.ok(css.includes('html:not(.motion-enabled) .solution-art img,html:not(.motion-enabled) .souvenir-scene img{animation:none!important;transform:none!important}'));
});

test('LP3 affiliate is a black single-column fullscreen section with game-style avatars and registration CTA',()=>{
 const html=fs.readFileSync(new URL('../public/landing-v3.html',import.meta.url),'utf8');
 const css=fs.readFileSync(new URL('../public/lp3-media/landing.css',import.meta.url),'utf8');
 const section=html.slice(html.indexOf('<section class="affiliate-screen"'),html.indexOf('id="autojualan"'));
 assert.ok(section.includes('Dapat Bisnisnya,<br><em>Dapat Cuannya</em>'));
 assert.ok(section.includes('data-checkout>GABUNG AFFILIATE'));
 assert.ok(section.includes('affiliate-game-avatars.svg'));
 assert.ok(!section.includes('affiliate-characters.webp'));assert.ok(!section.includes('affiliate-float'));assert.ok(!section.includes('affiliate-visual'));
 assert.ok(!section.includes('id="commission-base"'));assert.ok(section.includes('Penghasilan tidak dijamin.'));
 const art=fs.readFileSync(new URL('../public/lp3-media/affiliate-game-avatars.svg',import.meta.url),'utf8');
 assert.ok(art.startsWith('<svg'));
 const rule=css.slice(css.lastIndexOf('/* Affiliate:'));
 assert.ok(rule.includes('background:#080808'));assert.ok(rule.includes('flex-direction:column;align-items:center;justify-content:center;text-align:center'));
 assert.ok(rule.includes('min-height:calc(100svh - var(--hero-header-height) - var(--hero-footer-height))'));
});

test('LP3 Autojualan is a fullscreen story with registration CTA and explicit activation conditions',()=>{
 const html=fs.readFileSync(new URL('../public/landing-v3.html',import.meta.url),'utf8');
 const css=fs.readFileSync(new URL('../public/lp3-media/landing.css',import.meta.url),'utf8');
 const section=html.slice(html.indexOf('<section class="autojualan-screen"'),html.indexOf('id="untuk-siapa"'));
 assert.ok(section.includes('GAK BISA JUALAN?<br><em>PAKAI AUTOJUALAN</em>'));
 assert.ok(section.includes('Gak bisa buat konten'));assert.ok(section.includes('Jarang posting di sosmed'));
 assert.ok(section.includes('Enak atau Enak Banget?'));assert.ok(section.includes('data-checkout>Daftar Sekarang'));
 assert.ok(section.includes('penjualan terverifikasi'));assert.ok(section.includes('beri izin'));
 assert.ok(!section.includes('panel-autojualan.webp'));assert.ok(!section.includes('auto-steps'));
 assert.ok(css.includes('main .autojualan-screen {'));
 assert.ok(fs.readFileSync(new URL('../public/lp3-media/autojualan-game.svg',import.meta.url),'utf8').startsWith('<svg'));
});

test('LP3 commission section shows a clearly labelled 30 percent example and existing checkout action',()=>{
 const html=fs.readFileSync(new URL('../public/landing-v3.html',import.meta.url),'utf8');
 const css=fs.readFileSync(new URL('../public/lp3-media/landing.css',import.meta.url),'utf8');
 const section=html.slice(html.indexOf('<section class="komisi-screen"'),html.indexOf('id="untuk-siapa"'));
 assert.ok(html.indexOf('id="autojualan"')<html.indexOf('id="komisi"'));
 assert.ok(section.includes('KOMISINYA GEDE BANGET'));assert.ok(section.includes('Rp200.000'));assert.ok(section.includes('Rp60.000'));
 assert.ok(section.includes('CONTOH 1 PENJUALAN'));assert.ok(section.includes('data-checkout>GABUNG AFFILIATE'));
 assert.ok(section.includes('CONTOH 1 PENJUALAN TERVERIFIKASI'));assert.ok(css.includes('@keyframes komisi-bob'));
 assert.ok(fs.readFileSync(new URL('../public/lp3-media/komisi-game.svg',import.meta.url),'utf8').startsWith('<svg'));
});

test('LP3 uses black marketing backgrounds and high-contrast cards without changing checkout colors',()=>{
 const html=fs.readFileSync(new URL('../public/landing-v3.html',import.meta.url),'utf8');
 const css=fs.readFileSync(new URL('../public/lp3-media/landing.css',import.meta.url),'utf8');
 const theme=css.slice(css.lastIndexOf('/* LP3 Black & Gold design system.'));
 assert.ok(html.includes('landing.css?v=20261206-hero-autoplay'));
 assert.ok(theme.includes('body{background:#080808;color:#f8f7f4}'));
 assert.ok(theme.includes('main#konten{'));assert.ok(theme.includes('--muted:#d0cbc1'));
 for(const selector of ['.site-header{','.header-actions','main .opening-points li{','main .level-gallery li{','main .souvenir-card{','main .audience-grid li{','main .pricing{','main .price-box{','main .disclosure{']){
  assert.ok(theme.includes(selector),selector);
 }
 assert.ok(css.includes('background:#080808;color:#fff;padding-block:clamp(18px,3vh,38px)'));
 assert.ok(css.includes('linear-gradient(135deg,#a92232,#7e1724)'));
 assert.ok(css.includes('linear-gradient(180deg,#ffe992'));
 assert.ok(css.includes('color-scheme:light'));assert.ok(theme.includes('dialog{color:#18231e}'));
 assert.ok(!theme.includes('dialog input'));assert.ok(!theme.includes('#invoice'));
});


test('LP3 renders 36 title-only audience profiles in a single pre-rendered seamless track',()=>{
 const html=fs.readFileSync(new URL('../public/landing-v3.html',import.meta.url),'utf8');
 const source=fs.readFileSync(new URL('../public/landing-v2.html',import.meta.url),'utf8');
 const section=html.slice(html.indexOf('id="untuk-siapa"'),html.indexOf('id="harga"'));
 const lists=Array.from(section.matchAll(/<ul class="audience-grid audience-grid-expanded[^"]*"[^>]*>([\s\S]*?)<\/ul>/g),m=>m[1]);
 assert.equal(lists.length,2);assert.equal(lists[0],lists[1]);
 const matches=Array.from(lists[0].matchAll(/src="\.\/lp2-media\/(audience-\d+\.svg)\?v=1"/g),m=>m[1]);
 assert.equal(matches.length,36);assert.equal(new Set(matches).size,36);
 for(const asset of matches){assert.ok(source.includes(asset));assert.ok(fs.existsSync(new URL('../public/lp2-media/'+asset,import.meta.url)));}
 const copies=Array.from(lists[0].matchAll(/<div class="audience-card-copy">([\s\S]*?)<\/div>/g),m=>m[1]);
 assert.equal(copies.length,36);for(const copy of copies)assert.match(copy,/^<strong>[^<]+<\/strong>$/);
 assert.equal((section.match(/class="audience-marquee-track"/g)||[]).length,1);
 assert.ok(section.includes('audience-marquee-clone" aria-hidden="true" inert'));
 assert.ok(!section.includes('audience-category-heading'));assert.ok(!section.includes('class="audience-category"'));
 assert.ok(section.includes('data-checkout>Daftar Sekarang'));assert.ok(!/manasik/i.test(section));
});
test('LP3 audience row starts automatically without buttons or persisted pause state',()=>{
 const html=fs.readFileSync(new URL('../public/landing-v3.html',import.meta.url),'utf8');
 const css=fs.readFileSync(new URL('../public/lp3-media/landing.css',import.meta.url),'utf8');
 const js=fs.readFileSync(new URL('../public/lp3-media/landing.js',import.meta.url),'utf8');
 assert.ok(html.includes('landing.js?v=20261205-feature-autoplay'));
 const start=css.lastIndexOf('/* Audience:');
 const end=css.indexOf('/* One vertical pricing card',start);
 assert.ok(start>=0&&end>start,'Audience CSS block must exist');
 const rule=css.slice(start,end);
 // Check later overrides targeting the audience track too, not unrelated animations.
 const later=css.slice(end);
 const overrides=Array.from(later.matchAll(/([^{}]+)\{([^{}]*)\}/g)).filter(m=>/\.audience-marquee-track\b/.test(m[1]));
 for(const [,selector,body] of overrides)assert.ok(!/animation\s*:\s*none\b/.test(body),selector);
 assert.ok(rule.includes('animation:audience-marquee-right 138s linear infinite'));
 assert.ok(rule.includes('@keyframes audience-marquee-right{from{transform:translate3d(-50%,0,0)}to{transform:translate3d(0,0,0)}}'));
 assert.ok(rule.includes('overflow:hidden;scrollbar-width:none'));
 assert.equal(36*(218+12),8280);assert.equal(36*(180+10),6840);
 assert.ok(rule.includes('width:16560px'));assert.ok(rule.includes('width:13680px'));
 assert.ok(rule.includes('width:8280px'));assert.ok(rule.includes('width:6840px'));
 assert.ok(rule.includes('flex-wrap:nowrap'));assert.ok(!rule.includes('display:grid'));
 assert.ok(!rule.includes('animation:none'));
 assert.ok(rule.includes('min-height:calc(100svh - var(--hero-header-height) - var(--hero-footer-height))'));
 assert.ok(rule.includes('animation-play-state:running'));
 assert.ok(rule.includes('animation-duration:138s!important'));
 assert.ok(rule.includes('animation-duration:114s!important'));
 assert.ok(!rule.includes('.is-offscreen'));
 assert.ok(!html.includes('audience-motion-toggle'));
 assert.ok(!js.includes('hajji-audience-motion'));
 assert.ok(!rule.includes('.is-paused'));
 assert.ok(rule.includes('html body main .audience-marquee-track{animation-duration:138s!important;animation-play-state:running}'));
 assert.ok(rule.includes('.audience-marquee-viewport:focus .audience-marquee-track'));
});

test('LP3 audience heading omits the introductory tagline',()=>{
 const html=fs.readFileSync(new URL('../public/landing-v3.html',import.meta.url),'utf8');
 const section=html.slice(html.indexOf('id="untuk-siapa"'),html.indexOf('id="harga"'));
 assert.ok(!section.includes('audience-expanded-intro'));
 assert.ok(!section.includes('Tidak harus sudah punya jadwal berangkat haji.'));
 assert.ok(!section.includes('Tidak harus sudah jago jualan.'));
 assert.ok(section.includes('SIAPA SAJA YANG COCOK IKUTAN HAJJI.DIGITAL?'));
});

test('LP3 pricing is a single vertical card with existing dynamic pricing and checkout hooks',()=>{
 const html=fs.readFileSync(new URL('../public/landing-v3.html',import.meta.url),'utf8');
 const css=fs.readFileSync(new URL('../public/lp3-media/landing.css',import.meta.url),'utf8');
 const section=html.slice(html.indexOf('id="harga"'),html.indexOf('id="faq"'));
 assert.ok(section.includes('class="pricing pricing-single"'));
 for(const key of ['normal','promo','percent','saving'])assert.ok(section.includes('data-amount="'+key+'"'));
 assert.ok(section.includes('data-checkout>Daftar sekarang'));
 const rules=css.slice(css.lastIndexOf('/* One vertical pricing card'));
 assert.ok(rules.includes('display:flex;flex-direction:column;align-items:stretch'));
 assert.ok(rules.includes('width:min(100%,540px)'));
 assert.ok(rules.includes('background:none;border:0;border-top:'));
 assert.ok(rules.includes('box-shadow:none'));
});

test('LP3 uses only sticky header navigation and preserves registration and member login',()=>{
 const html=fs.readFileSync(new URL('../public/landing-v3.html',import.meta.url),'utf8');
 const css=fs.readFileSync(new URL('../public/lp3-media/landing.css',import.meta.url),'utf8');
 const header=html.match(/<header class="site-header">[\s\S]*?<\/header>/)[0];
 assert.ok(header.includes('id="open-member-login">MASUK'));
 assert.ok(header.includes('data-checkout>DAFTAR'));
 assert.equal((html.match(/id="open-member-login"/g)||[]).length,1);
 assert.ok(!header.includes('<nav'));assert.ok(!html.includes('class="sticky-actions"'));
 assert.ok(css.includes('body{padding-bottom:0}'));
 const code=fs.readFileSync(new URL('../public/lp3-media/hero-viewport.js',import.meta.url),'utf8');
 const values=new Map(),hero={style:{setProperty:(k,v)=>values.set(k,v)}};
 vm.runInNewContext(code,{document:{querySelector:s=>({'.hero':hero,'.site-header':{getBoundingClientRect:()=>({height:61})}})[s]},window:{addEventListener(){}}});
 assert.equal(values.get('--hero-header-height'),'61px');assert.equal(values.get('--hero-footer-height'),'0px');
});

test('LP3 feature shortcuts slide automatically right with pre-rendered equal groups, and backgrounds animate on mobile',()=>{
 const html=fs.readFileSync(new URL('../public/landing-v3.html',import.meta.url),'utf8');
 const css=fs.readFileSync(new URL('../public/lp3-media/landing.css',import.meta.url),'utf8');
 const nav=html.match(/<nav class="pillars wrap"[\s\S]*?<\/nav>/)[0];
 assert.equal((nav.match(/<a (?:tabindex="-1" )?href=/g)||[]).length,10);
 assert.ok(nav.includes('class="pillar-group" aria-hidden="true"'));
 assert.ok(css.includes('animation:pillar-loop 22s linear infinite'));
 assert.ok(css.includes('width:2620px'));assert.equal(5*(250+12)*2,2620);
 assert.ok(css.includes('width:1840px'));assert.equal(5*(174+10)*2,1840);
 assert.ok(css.includes('html body main .pillar-track{animation-duration:22s!important;animation-play-state:running}'));
 assert.ok(!css.includes('@supports (translate: 1px 1px)'));
 assert.ok(css.includes('animation:background-cinematic-pan 12s ease-in-out infinite alternate'));
 assert.ok(css.includes('.hero-art img,.solution-art img,.souvenir-scene img{animation-duration:16s}'));
 assert.ok(html.includes('hero-parallax.js?v=20261205-4'));
});

test('LP3 audience is followed by social proof and pricing without redundant start steps',()=>{
 const html=fs.readFileSync(new URL('../public/landing-v3.html',import.meta.url),'utf8');
 assert.ok(!html.includes('id="cara-main"'));
 assert.ok(!html.includes('Tiga langkah untuk mulai.'));
 assert.match(html,/<section[^>]*id="untuk-siapa"[\s\S]*?<\/section>\s*<section[^>]*id="proof-utama"[\s\S]*?<\/section>\s*<section[^>]*id="harga"/);
});

test('LP3 commission celebration animates both original avatars, coins and medal without the crossed-out fine print',()=>{
 const html=fs.readFileSync(new URL('../public/landing-v3.html',import.meta.url),'utf8');
 const css=fs.readFileSync(new URL('../public/lp3-media/landing.css',import.meta.url),'utf8');
 const art=fs.readFileSync(new URL('../public/lp3-media/komisi-game.svg',import.meta.url),'utf8');
 const section=html.slice(html.indexOf('<section class="komisi-screen"'),html.indexOf('id="untuk-siapa"'));
 assert.ok(!section.includes('komisi-fine'));
 assert.ok(section.includes('CONTOH 1 PENJUALAN TERVERIFIKASI'));
 assert.ok(section.includes('Harga bersih (contoh)'));
 assert.ok(section.includes('komisi-game.svg?v=2'));
 assert.ok(art.includes('jemaah-celebrate-man'));assert.ok(art.includes('jemaah-celebrate-woman'));
 assert.ok(art.includes('@keyframes celebrate-hop'));assert.ok(art.includes('animation-delay:-1.4s'));
 assert.ok(css.includes('animation-duration:3.2s!important;animation-play-state:running'));
 assert.ok(css.includes('animation-duration:4.2s!important;animation-play-state:running'));
 assert.ok(css.includes('@keyframes komisi-shine'));
});

test('LP3 Autojualan animates its headline, character, content card, calendar, coins and CTA automatically',()=>{
 const html=fs.readFileSync(new URL('../public/landing-v3.html',import.meta.url),'utf8');
 const css=fs.readFileSync(new URL('../public/lp3-media/landing.css',import.meta.url),'utf8');
 const art=fs.readFileSync(new URL('../public/lp3-media/autojualan-game.svg',import.meta.url),'utf8');
 const section=html.match(/<section class="autojualan-screen"[\s\S]*?<\/section>/)[0];
 assert.ok(section.includes('autojualan-game.svg?v=2'));
 assert.ok(section.includes('data-checkout>Daftar Sekarang'));
 for(const name of ['auto-content-card','auto-calendar-card','auto-avatar','auto-flow','auto-coins','auto-calendar-check'])assert.ok(art.includes('class="'+name+'"'),name);
 for(const keyframe of ['auto-card-float','auto-avatar-hop','auto-dash-flow','auto-coins-float','auto-check'])assert.ok(art.includes('@keyframes '+keyframe),keyframe);
 for(const keyframe of ['autojualan-headline','autojualan-gold','autojualan-float','autojualan-problem','autojualan-cta-pulse','autojualan-arrow'])assert.ok(css.includes('@keyframes '+keyframe),keyframe);
 assert.ok(css.includes('html body main .autojualan-cta::after{animation:cta-gold-sweep 7s linear infinite!important}'));
});

test('LP3 affiliate celebration animates individual character expressions, laptop, phone and fast coins',()=>{
 const html=fs.readFileSync(new URL('../public/landing-v3.html',import.meta.url),'utf8');
 const css=fs.readFileSync(new URL('../public/lp3-media/landing.css',import.meta.url),'utf8');
 const art=fs.readFileSync(new URL('../public/lp3-media/affiliate-game-avatars.svg',import.meta.url),'utf8');
 const section=html.match(/<section class="affiliate-screen"[\s\S]*?<\/section>/)[0];
 assert.ok(section.includes('affiliate-game-avatars.svg?v=2'));
 assert.ok(section.includes('data-checkout>GABUNG AFFILIATE'));
 assert.ok(section.includes('Penghasilan tidak dijamin.'));
 for(const name of ['aff-man','aff-head','aff-eyes','aff-smile','aff-hand-left','aff-hand-right','aff-laptop','aff-laptop-light','aff-woman','aff-phone','aff-sparkles'])assert.ok(art.includes('class="'+name+'"'),name);
 assert.equal((art.match(/class="aff-coin-flight aff-flight-/g)||[]).length,5);
 assert.ok(art.includes('animation:aff-coins-fly 1.35s ease-in-out infinite'));
 assert.ok(art.includes('animation:aff-coin-spin .88s ease-in-out infinite'));
 assert.ok(art.includes('translate(0,-25px)'));
 assert.ok(css.includes('@keyframes affiliate-title-breathe'));
 assert.ok(css.includes('@keyframes affiliate-cta-shine'));
});

test('LP3 reward celebration animates the original character, trophy, stars and all 23 cards without changing availability',()=>{
 const html=fs.readFileSync(new URL('../public/landing-v3.html',import.meta.url),'utf8');
 const css=fs.readFileSync(new URL('../public/lp3-media/landing.css',import.meta.url),'utf8');
 const section=html.match(/<section class="souvenir-screen"[\s\S]*?<\/section>/)[0];
 for(const name of ['winner-celebration','winner-trophy','winner-medal','winner-eyes','winner-smile','winner-sparkles'])assert.ok(section.includes('class="'+name+'"'),name);
 assert.equal((section.match(/class="souvenir-card"/g)||[]).length,23);
 assert.equal((section.match(/class="coming"/g)||[]).length,12);
 assert.ok(css.includes('animation:souvenir-reward-wave 4.6s ease-in-out infinite'));
 for(let i=1;i<=23;i++)assert.ok(css.includes('.souvenir-card:nth-child('+i+'){animation-delay:'));
 assert.ok(css.includes('@keyframes winner-celebrate'));
 assert.ok(css.includes('@keyframes winner-trophy-lift'));
 assert.ok(css.includes('@keyframes winner-twinkle'));
});

test('LP3 social proof has four hidden placements and never fetches video before click',()=>{
 const html=fs.readFileSync(new URL('../public/landing-v3.html',import.meta.url),'utf8');
 const js=fs.readFileSync(new URL('../public/lp3-media/social-proof.js',import.meta.url),'utf8');
 for(const slot of ['game','autojualan','komisi','utama'])assert.match(html,new RegExp('data-proof-slot="'+slot+'"[^>]* hidden>'));
 assert.ok(html.indexOf('id="proof-utama"')<html.indexOf('id="harga"'));
 assert.ok(js.includes("play.addEventListener('click'"));assert.ok(js.includes("v.preload='none'"));assert.ok(js.includes('if(!rows.length)return'));
 const admin=fs.readFileSync(new URL('../admin.html',import.meta.url),'utf8');assert.ok(admin.includes('id="proofForm"'));assert.ok(admin.includes('name="consent"'));
 const api=fs.readFileSync(new URL('../api/social-proof.js',import.meta.url),'utf8');assert.ok(api.includes('published=eq.true&consent=eq.true'));assert.ok(api.includes('expiresIn:3600'));
});

test('KULWA referral landing is public, separate from the paid game and linked inside affiliate dashboard',async()=>{
 const html=fs.readFileSync(new URL('../public/kulwa.html',import.meta.url),'utf8');
 const aff=fs.readFileSync(new URL('../affiliate.html',import.meta.url),'utf8');
 const js=fs.readFileSync(new URL('../src/affiliatePage.ts',import.meta.url),'utf8');
 const admin=fs.readFileSync(new URL('../admin.html',import.meta.url),'utf8');
 assert.ok(html.includes('id="kulwaForm"'));assert.ok(html.includes('name="consent"'));
 assert.ok(aff.includes('id="copyKulwa"'));assert.ok(js.includes('https://hajji.digital/kulwa/'));
 assert.ok(admin.includes('id="kulwaAdminForm"'));
});

test('KULWA nested public route resolves static assets from the site root while release paths stay relative',()=>{
 const html=fs.readFileSync(new URL('../public/kulwa.html',import.meta.url),'utf8');
 assert.ok(html.includes('b.href=location.origin+"/"'));
 assert.ok(html.includes('href="./lp3-media/kulwa.css?v=1"'));
 assert.ok(/src="\.\/lp3-media\/kulwa\.js\?v=\d+"/.test(html));
 assert.ok(!/(?:src|href)="\/lp[23]-media/.test(html));
});

test('KULWA direct and affiliate routes use one registration page and preserve the original source code',()=>{
 const js=fs.readFileSync(new URL('../public/lp3-media/kulwa.js',import.meta.url),'utf8');
 for(const [path,code,search=''] of [['/kulwa',''],['/kulwa/',''],['/kulwa.html',''],['/kulwa/vini','vini'],['/kulwa/mitra-01/','mitra-01'],['/kulwa','VINI','?ref=VINI'],['/kulwa.html','MITRA-01','?ref=MITRA-01'],['/kulwa/vini','vini','?ref=OTHER']]){
  const calls=[],nodes={};
  for(const id of ['kulwaForm','status','group','submit','eventLabel'])nodes[id]={addEventListener(){}};
  vm.runInNewContext(js,{location:{pathname:path,search},URLSearchParams,document:{getElementById:id=>nodes[id]},fetch:url=>{calls.push(url);return Promise.resolve({ok:true,json:()=>Promise.resolve({open:false})})},encodeURIComponent});
  assert.deepEqual(calls,['/api/kulwa?code='+code]);
 }
 const admin=fs.readFileSync(new URL('../src/kulwaAdmin.ts',import.meta.url),'utf8');
 assert.ok(admin.includes('Langsung / pusat'));
});

test('Magic links use verified sessions for Autojualan or legacy District; pending recovery opens LP3 invoice',()=>{
 const js=fs.readFileSync(new URL('../public/lp3-media/member-access.js',import.meta.url),'utf8');
 assert.ok(js.includes("resume?'/resume':'/redeem'"));
 assert.ok(js.includes("history.replaceState(null,'',location.pathname+location.search)"));
 assert.ok(js.includes("r.status==='approved'&&r.access_suspended===false"));
 assert.ok(js.includes("location.replace(destination)")&&js.includes("lobby?'/autojualan':'/district.html?board=magic'"));
 assert.ok(js.includes("location.replace('/lp3?resume-payment=1')"));
 const admin=fs.readFileSync(new URL('../src/ticketAdmin.ts',import.meta.url),'utf8');assert.ok(admin.includes("url.pathname='/akses-member.html'"));
 const login=fs.readFileSync(new URL('../public/lp2-media/member-login.js',import.meta.url),'utf8');assert.ok(login.includes("get('member')==='required'"));
});

test('Tukang Bubur has its own public game route, original 3D lobby, independent progress and no paid-arena bypass',async()=>{
 const route=new URL('/tukangbubur',base);assert.equal(classify(route).protected,false);assert.equal(referralSlug(route),null);
 const response=await middleware(new Request(route));assert.equal(new URL(response.headers.get('x-middleware-rewrite')).pathname,'/tukangbubur.html');
 const direct=await middleware(new Request(base+'/tukangbubur.html'));assert.equal(direct.headers.get('x-middleware-next'),'1');
 assert.equal((await middleware(new Request(base+'/district.html?ref=tukangbubur'))).status,303);
 const page=fs.readFileSync(new URL('../tukangbubur.html',import.meta.url),'utf8');assert.ok(page.includes('Tukang Bubur Naik Haji'));assert.ok(page.includes('id="buburLedger"'));assert.ok(page.includes('/src/tukangbubur.ts'));
 const entry=fs.readFileSync(new URL('../src/tukangbubur.ts',import.meta.url),'utf8');assert.ok(entry.includes("import('./lobby.ts')"));
 const market=fs.readFileSync(new URL('../src/buburMarket.ts',import.meta.url),'utf8');assert.ok(market.includes('hajji-tukangbubur-sales-v1'));
 const lobby=fs.readFileSync(new URL('../src/lobby.ts',import.meta.url),'utf8');assert.ok(lobby.includes('if(buburLead)return;'));assert.ok(lobby.includes('Belum ada file yang bisa diunduh.'));assert.ok(lobby.includes("sales.job='bubur'"));
});


test('Tukang Bubur seats customers before cooking and accepts payment only after dining',()=>{
 const market=fs.readFileSync(new URL('../src/buburMarket.ts',import.meta.url),'utf8');
 const lobby=fs.readFileSync(new URL('../src/lobby.ts',import.meta.url),'utf8');
 assert.ok(market.includes('if(playerVendor){vendor.visible=false;vendor.userData.noCollision=true;}'));
 assert.ok(market.includes('if(!playerVendor)updateVendor(dt)'));
 assert.ok(market.includes("const freeSeat=playerVendor&&job==='bubur'&&!restored?seats.findIndex(s=>s.busy===null):-1"));
 assert.ok(market.includes("if(playerVendor&&job==='bubur'&&!restored&&freeSeat<0)return;"));
 assert.match(market,/seat\.busy=id;buy\.seat=freeSeat;buy\.stage='seat-walk'/);
 assert.match(market,/function leadCook\([^\n]+buy\.stage!=='seated'[^\n]+seats\[buy\.seat\]\?\.busy!==id/);
 assert.ok(market.includes("buy.stage='cooking'"));
 assert.ok(market.includes("buy.stage='ready-to-serve'"));
 assert.match(market,/a\.position\.copy\(seat\.point\);[^\n]+buy\.stage='seated'/);
 assert.match(market,/buy\.stage==='eat'[^\n]+buy\.time>=5\.0[^\n]+seats\[buy\.seat\]!\.busy=null;[^\n]+buy\.stage='pay-walk'/);
 assert.ok(market.includes("buy.stage!=='pay-ready'||payLine[0]!==id"));
 assert.ok(market.includes('payLine.shift();markServed(id,buy)'));
 assert.ok(lobby.includes('const BUBUR_BATCH=3'));
 assert.ok(lobby.includes("button('Silakan duduk'"));
 assert.ok(!lobby.includes("button('Silakan antre'"));
 assert.ok(lobby.includes("label:'MULAI MELAYANI'"));
 assert.ok(lobby.includes("label:'BUAT BUBUR'"));
 assert.ok(lobby.includes("?'BERIKAN BUBUR':'ANTAR BUBUR'"));
 assert.ok(lobby.includes("label:'TERIMA BAYARAN'"));
 assert.ok(lobby.includes('if(buburLead&&!buburMarket.leadOrders().length)buburServingBatch=false'));
 assert.ok(lobby.includes('if(buburServingBatch||orders.length>=BUBUR_BATCH||!buburMarket?.leadAvailable(p.id))'));
});

test('Tukang Bubur walks to the seated customer and serves the bowl at the table',()=>{
 const market=fs.readFileSync(new URL('../src/buburMarket.ts',import.meta.url),'utf8');
 const lobby=fs.readFileSync(new URL('../src/lobby.ts',import.meta.url),'utf8');
 const serve=market.slice(market.indexOf(' function leadServe('),market.indexOf(' function leadPay('));
 assert.ok(serve.includes('player.position.distanceTo(customer.actor.position)>1.25'));
 assert.ok(!serve.includes('>3.5'));
 assert.ok(serve.includes('if(!seat||seat.busy!==id)return false;'));
 assert.ok(serve.includes('meal.prop.position.copy(seat.table)'));
 assert.ok(serve.includes('customer.actor.rotation.y=seat.yaw'));
 assert.ok(serve.includes("buy.stage='eat'"));
 assert.ok(!serve.includes('markServed('));
 assert.ok(lobby.includes('buburDelivery={id:ready.id,route:[],retry:0,elapsed:0,faceTime:0}'));
 assert.ok(lobby.includes('if(dist<=1.15)'));
 assert.ok(lobby.includes('planMarketRoute(pos,goal,clear)'));
 assert.ok(lobby.includes('if(delivery.faceTime>=.42)'));
 assert.ok(lobby.includes('buburMarket.leadServe(delivery.id,hero.root)'));
 assert.ok(lobby.includes('delivery.elapsed>12'));
});


test('Tukang Bubur approaches and faces the pot before cooking',()=>{
 const market=fs.readFileSync(new URL('../src/buburMarket.ts',import.meta.url),'utf8');
 const lobby=fs.readFileSync(new URL('../src/lobby.ts',import.meta.url),'utf8');
 assert.ok(market.includes('BUBUR_LEAD_POINT.x-.70,0,BUBUR_LEAD_POINT.z+1.04'));
 assert.ok(market.includes('player.position.distanceTo(BUBUR_COOK_POINT)>.18'));
 assert.ok(lobby.includes('cook.route=planMarketRoute(pos,goal,clear)'));
 assert.ok(lobby.includes('heading=BUBUR_COOK_YAW;hero.root.rotation.y=heading'));
 assert.ok(lobby.includes('buburMarket.leadCook(cook.id,hero.root)'));
});


test('Tukang Bubur keeps selling after the first milestone and recycles customers',()=>{
 const market=fs.readFileSync(new URL('../src/buburMarket.ts',import.meta.url),'utf8');
 const lobby=fs.readFileSync(new URL('../src/lobby.ts',import.meta.url),'utf8');
 assert.ok(market.includes('Math.max(accepted.length,s.totalPaid)'));
 assert.ok(market.includes('playerVendor&&buy.time>=45'));
 assert.ok(market.includes('purchases.delete(id)'));
 assert.ok(lobby.includes('if(buburLead)sales.totalPaid++'));
 assert.ok(lobby.includes('if(!buburLead)for(const id of sales.accepted)'));
 assert.ok(lobby.includes('buburMarket?.leadAvailable(p.id)'));
 assert.ok(!lobby.includes('if(sales.accepted.length>=SALES_TARGET)return null;'));
});


test('Tukang Bubur walk-in customers queue, order portions, and pay per portion',()=>{
 const market=fs.readFileSync(new URL('../src/buburMarket.ts',import.meta.url),'utf8');
 const lobby=fs.readFileSync(new URL('../src/lobby.ts',import.meta.url),'utf8');
 assert.ok(market.includes('line.length>=3'));
 assert.ok(market.includes('line[0]!==id'));
 assert.ok(market.includes('function callWaiting('));
 assert.ok(market.includes('function leadAdmit('));
 assert.ok(lobby.includes("label:'TERIMA PESANAN'"));
 assert.ok(lobby.includes('sales.totalPortions+=portions'));
});

test('affiliate traffic recognizes all canonical and legacy referral links but not member and checkout routes',()=>{
 const base='https://hajji.digital';
 for(const route of ['/vini','/lp3?ref=VINI','/?ref=VINI','/index.html?ref=VINI','/lp1?ref=VINI','/lp2?ref=VINI','/landing-v3.html?ref=VINI'])assert.deepEqual(trafficTarget(new URL(base+route)),{code:'VINI',channel:'game'},route);
 for(const route of ['/kulwa/vini','/kulwa?ref=VINI','/kulwa.html?ref=VINI'])assert.deepEqual(trafficTarget(new URL(base+route)),{code:'VINI',channel:'kulwa'},route);
 for(const route of ['/','/lp3','/lp3?ref=LP2','/index.html?access=1&ref=VINI','/checkout?ref=VINI','/district.html?ref=VINI','/vini/','/api/kulwa'])assert.equal(trafficTarget(new URL(base+route)),null,route);
});

test('KULWA signup does not opt into affiliate contact and links to privacy outside the card',()=>{
 const html=fs.readFileSync(new URL('../public/kulwa.html',import.meta.url),'utf8');
 const js=fs.readFileSync(new URL('../public/lp3-media/kulwa.js',import.meta.url),'utf8');
 assert.ok(!/name="affiliate_contact_consent"/.test(html),'no consent field can opt visitors in');
 assert.ok(js.includes("affiliate_contact_consent:d.get('affiliate_contact_consent')==='on'"),'absent consent field must serialize to false');
 const form=html.match(/<form id="kulwaForm">[\s\S]*?<\/form>/)?.[0]||'';
 assert.ok(form.includes('aria-describedby="kulwaPrivacyLink"'));
 assert.ok(!form.includes('id="kulwaPrivacyLink"'),'privacy link stays outside the form');
 assert.doesNotMatch(html,/class="data-use"|id="kulwaDataNotice"/);
 assert.match(html,/<footer class="page-footer"><a id="kulwaPrivacyLink" href="\.\/kulwa-privasi\.html"/);
 const privacy=fs.readFileSync(new URL('../public/kulwa-privasi.html',import.meta.url),'utf8');
 assert.match(privacy,/pendaftaran Kuliah Whatsapp serta pencatatan affiliate/);
});

test('KULWA Vol. 02 has one hero with the existing registration flow',()=>{const html=fs.readFileSync(new URL('../public/kulwa.html',import.meta.url),'utf8');for(const value of ['VOL. 02','id="kulwaHeroTitle"','Cara Membangun <em>Kolam Uang</em>','class="event-tagline"','min-height:100svh','id="kulwaForm"','id="kulwaPopup"','id="eventLabel"','id="openKulwaSignup"','<dialog id="kulwaSignupDialog"'])assert.ok(html.includes(value),value);assert.doesNotMatch(html,/poster-lessons|Yang akan dipelajari/);assert.doesNotMatch(html.split('</main>')[0],/id="kulwaForm"/);});

test('Materi KULWA is reserved, redirects to admin, and is not a public file',async()=>{
 assert.equal(fs.existsSync(new URL('../public/materikulwa.html',import.meta.url)),false);
 for(const p of ['/materikulwa','/materikulwa/','/materikulwa.html']){
  const url=new URL(base+p);assert.equal(referralSlug(url),null);assert.equal(trafficTarget(url),null);
  const r=await middleware(new Request(url));assert.equal(r.status,303);assert.equal(new URL(r.headers.get('location')).pathname,'/admin.html');assert.equal(new URL(r.headers.get('location')).hash,'#materikulwa');
 }
 const html=fs.readFileSync(new URL('../admin.html',import.meta.url),'utf8');assert.match(html,/id="materikulwa"/);assert.match(html,/href="#materikulwa"/);
 const js=fs.readFileSync(new URL('../src/admin.ts',import.meta.url),'utf8');assert.match(js,/\/api\/kulwa\?op=host-kit/);
});
test('host kit API denies anonymous and non-admin requests and returns private material only to verified admin',async()=>{
 const {default:handler}=await import('../api/kulwa.js');
 const orig=globalThis.fetch,oldUrl=process.env.VITE_SUPABASE_URL,oldKey=process.env.VITE_SUPABASE_PUBLISHABLE_KEY;
 process.env.VITE_SUPABASE_URL='https://example.supabase.co';process.env.VITE_SUPABASE_PUBLISHABLE_KEY='fixture';
 let calls=0,admin=false;
 globalThis.fetch=async(url,options)=>{calls++;assert.equal(url,'https://example.supabase.co/auth/v1/user');assert.equal(options.headers.Authorization,'Bearer aaa.bbb.ccc');return Response.json({app_metadata:{manasik_superadmin:admin}});};
 async function request(authorization){const res={code:0,body:null,headers:{},setHeader(k,v){this.headers[k]=v},status(n){this.code=n;return this},json(d){this.body=d;return this}};await handler({method:'GET',url:'/api/kulwa?op=host-kit',headers:{authorization}},res);return res;}
 try{const anon=await request(undefined);assert.equal(anon.code,401);assert.equal(calls,0);const member=await request('Bearer aaa.bbb.ccc');assert.equal(member.code,403);assert.equal(member.body.html,undefined);admin=true;const host=await request('Bearer aaa.bbb.ccc');assert.equal(host.code,200);assert.match(host.body.html,/kulwa02-host-v1/);assert.equal(host.headers['Cache-Control'],'no-store');}
 finally{globalThis.fetch=orig;if(oldUrl===undefined)delete process.env.VITE_SUPABASE_URL;else process.env.VITE_SUPABASE_URL=oldUrl;if(oldKey===undefined)delete process.env.VITE_SUPABASE_PUBLISHABLE_KEY;else process.env.VITE_SUPABASE_PUBLISHABLE_KEY=oldKey;}
});

test('KULWA has its own primary admin menu, not a duplicate in Lainnya',()=>{
 const html=fs.readFileSync(new URL('../admin.html',import.meta.url),'utf8');
 const nav=html.match(/<nav class="adminBottomNav"[\s\S]*?<\/nav>/)?.[0]||'';
 assert.match(nav,/href="#kulwa" data-admin-nav="kulwa"/);
 for(const id of ['kulwa','kulwa-peserta','materikulwa']){assert.match(html,new RegExp('id="'+id+'"'));assert.match(html,new RegExp('data-kulwa-nav="'+id+'"'));}
 const other=html.match(/<section id="settings"[\s\S]*?<\/section>/)?.[0]||'';
 assert.ok(!other.includes('href="#kulwa"'));assert.ok(!other.includes('href="#materikulwa"'));
 for(const id of ['kulwaAdminForm','kulwaAdminLeads','hostKitFrame'])assert.equal(html.split('id="'+id+'"').length,2);
});

test('KULWA material is a compact sequence of 21 copy-ready WhatsApp messages',async()=>{
 const {hostKitHtml}=await import('../server/kulwaHostKit.js');
 assert.equal((hostKitHtml.match(/<button type="button" data-copy>Salin<\/button>/g)||[]).length,21);
 assert.equal((hostKitHtml.match(/class="message"/g)||[]).length,21);
 assert.match(hostKitHtml,/navigator\.clipboard\.writeText\(value\)/);
 assert.doesNotMatch(hostKitHtml,/id="(leads|attend|conv|proofpanel|followup|settings|present|print)"/);
 const script=hostKitHtml.match(/<script>([\s\S]*?)<\/script>/)?.[1];assert.ok(script);new Function(script);
 const html=fs.readFileSync(new URL('../admin.html',import.meta.url),'utf8');assert.doesNotMatch(html,/id="hostKitFullscreen"/);
});

test('KULWA opens directly in focus view and navigates each of the 21 bubbles without changing text',async()=>{
 const {hostKitHtml}=await import('../server/kulwaHostKit.js');
 assert.equal((hostKitHtml.match(/<article hidden>/g)||[]).length,20);
 assert.equal((hostKitHtml.match(/<section hidden>/g)||[]).length,4);
 const nodes=Array.from({length:21},()=>({hidden:true}));
 const groups=[nodes.slice(0,4),nodes.slice(4,9),nodes.slice(9,13),nodes.slice(13,17),nodes.slice(17)].map(arr=>({hidden:true,contains:n=>arr.includes(n)}));
 const controls=Object.fromEntries(['prev','next','position','copyStatus'].map(k=>[k,{disabled:false,textContent:'',addEventListener(type,fn){this[type]=fn;}}]));
 const document={querySelectorAll:s=>s==='article'?nodes:s==='main > section'?groups:[],getElementById:id=>controls[id]};
 const script=hostKitHtml.match(/<script>([\s\S]*?)<\/script>/)?.[1];
 new Function('document','window',script)(document,{scrollTo(){}});
 assert.equal(controls.position.textContent,'1 / 21');assert.equal(controls.prev.disabled,true);
 for(let i=0;i<21;i++){assert.equal(nodes.filter(n=>!n.hidden).length,1);assert.equal(nodes[i].hidden,false);assert.equal(groups.filter(g=>!g.hidden).length,1);if(i<20)controls.next.click();}
 assert.equal(controls.next.disabled,true);assert.equal(controls.position.textContent,'21 / 21');controls.prev.click();assert.equal(controls.position.textContent,'20 / 21');
 const html=fs.readFileSync(new URL('../admin.html',import.meta.url),'utf8');assert.match(html,/id="materikulwa" class="panel kulwaFocus"/);assert.match(html,/id="materikulwa"[\s\S]*?aria-label="Menu KULWA"/);const css=fs.readFileSync(new URL('../src/admin.css',import.meta.url),'utf8');assert.doesNotMatch(css,/#materikulwa\.kulwaFocus[^\n]*position:fixed/);
});

test('Autojualan is not available to signed-out visitors at any page alias',async()=>{
 for(const path of ['/autojualan','/autojualan/','/autojualan.html','/AUTOJUALAN','/%61utojualan','/autojualan?akses=1&aktivasi=1','/autojualan.html?demo=1']){
  const url=new URL(base+path);
  assert.equal(classify(url).protected,true,path);assert.equal(referralSlug(url),null,path);
  const r=await middleware(new Request(url,{headers:{cookie:'manasik_registration=fake'}}));
  assert.equal(r.status,303,path);assert.equal(r.headers.get('x-middleware-rewrite'),null,path);
  const dest=new URL(r.headers.get('location'));assert.equal(dest.pathname,'/akses-member.html',path);assert.equal(dest.searchParams.get('tujuan'),'autojualan',path);
 }
 assert.equal(classify(new URL(base+'/akses-member.html?tujuan=autojualan')).protected,false);
});

test('Autojualan uses the verified member session; suspended tickets cannot enter',async()=>{
 const env=['VITE_SUPABASE_URL','VITE_SUPABASE_PUBLISHABLE_KEY','HAJJI_TICKET_GATEWAY'];
 const old=env.map(k=>process.env[k]);const originalFetch=globalThis.fetch;let suspended=false,calls=0;
 try{
  process.env[env[0]]='https://fixture.supabase.test';process.env[env[1]]='test-key';process.env[env[2]]='test-gate';
  globalThis.fetch=async(url,options)=>{calls++;assert.equal(url,'https://fixture.supabase.test/rest/v1/rpc/hajji_ticket_gateway');const data=JSON.parse(options.body);assert.equal(data.op,'get');assert.equal(data.secret,'a'.repeat(64));return Response.json({registration:{status:'approved',access_suspended:suspended,program:'hajj'}});};
  const request=()=>new Request(base+'/autojualan?aktivasi=1',{headers:{cookie:'manasik_registration='+'a'.repeat(64)}});
  const live=await middleware(request());assert.equal(live.status,200);assert.equal(new URL(live.headers.get('x-middleware-rewrite')).pathname,'/autojualan.html');assert.match(live.headers.get('cache-control'),/no-store/);
  suspended=true;const locked=await middleware(request());assert.equal(locked.status,303);assert.equal(new URL(locked.headers.get('location')).pathname,'/akses-member.html');assert.equal(calls,2);
 }finally{globalThis.fetch=originalFetch;env.forEach((k,i)=>{if(old[i]===undefined)delete process.env[k];else process.env[k]=old[i];});}
});

test('AUTOJUALAN homepage leads with the program, keeps game a bonus and retains checkout contracts',async()=>{
 const p='/landing-autojualan.html',page=fs.readFileSync(new URL('../public'+p,import.meta.url),'utf8');
 assert.equal(classify(new URL(p,base)).protected,false);
 assert.equal(referralSlug(new URL('/landing-autojualan',base)),null);
 assert.equal(landingReferral(new URL('/landing-autojualan',base)),'');
 assert.match(page,/<title>AUTOJUALAN/);
 assert.match(page,/data-member-destination="autojualan"/);
 assert.ok(page.indexOf('id="cara-kerja"') < page.indexOf('id="bonus"'));
 assert.match(page,/Game Haji Digital/);
 for(const id of ['checkout','member-login','order-form','invoice','open-member-login','full-name','email','whatsapp','method']) assert.equal(page.split('id="'+id+'"').length,2,id);
 assert.equal((page.match(/\bdata-checkout\b(?=[\s>])/g)||[]).length,1);
 assert.match(page,/id="autojualan-hero-video"/);
 assert.doesNotMatch(page,/JUALAGI|lisensi PLR/i);
 for(const attr of ['normal','promo','percent','saving'])assert.ok(page.includes('data-amount="'+attr+'"'),attr);
 const access=await middleware(new Request(base+'/autojualan'));
 assert.equal(access.status,303);
 assert.match(access.headers.get('location'),/akses-member\.html\?tujuan=autojualan$/);
});

test('the AUTOJUALAN homepage uses the direct landing and keeps one real checkout',()=>{
 const shell=fs.readFileSync(new URL('../public/home-jualagi.html',import.meta.url),'utf8');
 const bridge=fs.readFileSync(new URL('../public/lp3-media/jualagi-entry.js',import.meta.url),'utf8');
 assert.match(shell,/AJ_NATIVE_CONTENT_START/);
 assert.doesNotMatch(shell,/<iframe\b/i);
 assert.match(shell,/script-src 'self';/);
 assert.ok(!shell.includes('allow-same-origin'));
 assert.equal((shell.match(/<dialog id="checkout"/g)||[]).length,1);
 assert.match(shell,/<button id="autojualan-checkout-trigger"[^>]*data-checkout[^>]*hidden/);
 assert.doesNotMatch(shell,/<iframe[^>]*allow-same-origin/);
 const builder=fs.readFileSync(new URL('../tools/materialize-jualagi.mjs',import.meta.url),'utf8');
 assert.doesNotMatch(builder,/hajji-checkout-note/);
 assert.match(builder,/id="autojualan-hero-video"/);
 assert.match(builder,/Komisi dari penjualan yang memenuhi syarat\./);
 assert.doesNotMatch(builder,/hajji-square-preview-label/);
 assert.match(builder,/oldMemberGalleryIds/);
 assert.doesNotMatch(builder,/aj-phone-gallery-title/);
 assert.match(builder,/MEMBANGUN KOLAM UANG/);
 assert.match(builder,/<button id="autojualan-how-register" type="button" data-hajji-checkout="1">Daftar Sekarang Juga<\/button>/);
 assert.match(builder,/<button id="aj-about-register" type="button" data-hajji-checkout="1">Daftar<\/button>/);
 assert.match(builder,/buildOfferTimer\('aj-about-offer-time-label', deadline\)/);
 assert.equal((builder.match(/data-hajji-checkout="1"/g)||[]).length,4);
 assert.ok(shell.includes('./landing-autojualan.html?open-checkout=1'));
 assert.match(bridge,/button\[data-hajji-checkout="1"\]/);
 assert.doesNotMatch(bridge,/postMessage|contentWindow/);
 assert.match(bridge,/if \(checkout\.origin !== location\.origin\) return/);
 assert.match(bridge,/trigger\.click\(\)/);
 assert.ok(bridge.includes('location.assign(checkout.href)'));
});

test('the native landing has the new section order and never carries over old behavior',async()=>{
 const {renderDirectHome}=await import('./autojualan-direct.mjs');
 const btn='<button data-hajji-checkout="1" onclick="preview()">Daftar</button>';
 const cards=Array.from({length:9},(_,i)=>'<article class="aj-ai-class">Kelas '+(i+1)+'</article>').join('');
 const reference='<!doctype html><html><head><style>section{color:white}</style></head><body>'
  +'<section id="hajji-brand-hero"><h1 id="hajji-brand-heading">AUTOJUALAN</h1><section id="autojualan-hero-video">'
  +'<img src="./lp3-media/demo.webp" onload="preview()"><a href="https://example.test">Outside</a>'
  +'<iframe src="/old"></iframe><script>console.log("OLD")</script><form><p>Old form</p></form></section>'+btn+'</section>'
  +'<div class="main-page page-section"><section id="aj-game-bonus">Game</section><h2 id="aj-contents-heading">Kelas AI</h2>'
  +cards+btn+btn+btn+'<section id="bonus-ebook">E-books</section></div>'
  +'<section id="faq">FAQ</section></body></html>';
 const shell='<!-- AJ_NATIVE_STYLES_START --><!-- AJ_NATIVE_STYLES_END --><!-- AJ_NATIVE_CONTENT_START --><!-- AJ_NATIVE_CONTENT_END -->';
 const output=renderDirectHome(reference,shell);
 assert.match(output,/aj-motion-landing-style/);
 assert.match(output,/src="\.\/lp3-media\/demo.webp"/);
 assert.doesNotMatch(output,/<script|<iframe|<form|onclick=|onload=|https:\/\/example\.test|section\{color:white\}/);
 const landmarks=['hajji-brand-hero','demo','fitur','cara-pakai','paket','aj-game-bonus','aj-contents-heading','bonus-ebook','faq','mp-last-title'];
 const indices=landmarks.map(id=>output.indexOf('id="'+id+'"'));
 assert(indices.every((x,i)=>x>=0&&(!i||x>indices[i-1])));
 assert.match(output,/<button class="mp-nav-cta" type="button" data-hajji-checkout="1">Daftar Sekarang/);
 assert.equal((output.match(/data-hajji-checkout="1"/g)||[]).length,5);
 assert.equal((output.match(/class="aj-ai-class"/g)||[]).length,9);
 assert.equal(renderDirectHome(reference,output),output);
});

test('the AUTOJUALAN Manasik bonus inserts game features, Affiliate menus and 12 distinct level screenshots before the course catalog',async()=>{
 const {renderGameBonus}=await import('./jualagi-game-bonus.mjs');
 const base='<head><meta http-equiv="Content-Security-Policy" content="img-src data:; connect-src \'none\'"></head><main>'
   + '<div class=" cvt-1568371626-box d431" id="boxd1c67a01-f111-785f-3b41-1037c515f21e"></div>'
   + '<h2 id="aj-contents-heading">Apa saja yang ada di dalam</h2></main>';
 const html=await renderGameBonus(base,new URL('../',import.meta.url));
 assert.match(html,/BONUS EXTRA/);
 assert.match(html,/Dapat Game Manasik Haji Digital 3D/);
 assert(html.indexOf('id="aj-game-bonus"')<html.indexOf('id="aj-contents-heading"'));
 const shots=[...html.matchAll(/<img src="\.\/([^"]+)" alt="[^"]+"[^>]*loading="lazy"/g)].map(([,asset])=>asset);
 assert.equal(shots.length,25);assert.equal(new Set(shots).size,shots.length);
 assert.deepEqual([...html.matchAll(/<figcaption>Level (\d+)<\/figcaption>/g)].map(([,level])=>Number(level)),Array.from({length:12},(_,i)=>i+1));
 assert.match(html,/Menu Affiliate &amp; member/);
 assert.match(html,/Dashboard Affiliate Lengkap/);
 assert.match(html,/Komisi Saya/);
 assert.match(html,/connect-src 'none'/);assert.doesNotMatch(html,/data-hajji-checkout|<iframe/);
});

test('AUTOJUALAN homepage serves direct and affiliate visits, preserving other routes', async () => {
  for (const [route, expected] of [
    ['https://autojualan.biz.id/', '/autojualan-lp.html'],
    ['https://autojualan.biz.id/?utm_source=wa', '/autojualan-lp.html'],
    ['https://autojualan.biz.id/?ref=MITRA-DEMO', '/autojualan-lp.html'],
    ['https://autojualan.biz.id/MITRA-DEMO', '/autojualan-lp.html'],
    ['https://autojualan.biz.id/?open-checkout=1', '/home-jualagi.html'],
    ['https://hajji.digital/', '/home-jualagi.html'],
  ]) {
    const response = await middleware(new Request(route, { method: 'HEAD' }));
    assert.equal(new URL(response.headers.get('x-middleware-rewrite')).pathname, expected, route);
  }
});

test('AUTOJUALAN shares one homepage for both link formats and counts only the final visit',async()=>{
 const origin='https://autojualan.biz.id';
 for(const [link,code] of [
   [origin+'/ViNiJu?ref=OTHER&utm_source=wa','VINIJU'],
   [origin+'/mitra-demo/?utm_source=wa','MITRA-DEMO'],
   [origin+'/?ref=viniju&utm_source=wa','VINIJU'],
   [origin+'/?ref=HJ-123456789ABC&utm_source=wa','HJ-123456789ABC'],
   ['https://hajji.digital/mitra-demo?utm_source=wa&ref=OTHER','MITRA-DEMO'],
   ['https://hajji.digital/?ref=viniju&utm_source=wa','VINIJU'],
   ['https://hajji.digital/index.html?ref=HJ-123456789ABC&utm_source=wa','HJ-123456789ABC'],
   ['https://hajji.digital/lp3?ref=HJ-123456789ABC&utm_source=wa','HJ-123456789ABC'],
   [origin+'/lp3?ref=mitra-demo&utm_source=wa','MITRA-DEMO']
 ]){
  for(const method of ['GET','HEAD']){
   let url=new URL(link),visits=0;
   for(let i=0;i<4;i++){
    const response=await middleware(new Request(url,{method,headers:{'user-agent':'TestBot'}}),{waitUntil(){visits++}});
    if(response.status===307){
     assert.equal(visits,0,link);url=new URL(response.headers.get('location'));continue;
    }
    assert.equal(response.status,200,link);
    assert.equal(url.origin,origin,link);
    assert.equal(landingReferral(url),code,link);
    assert.equal(url.searchParams.get('utm_source'),'wa',link);
    const target=new URL(response.headers.get('x-middleware-rewrite'));
    assert.equal(target.pathname,'/autojualan-lp.html',link);
    assert.equal(target.searchParams.get('ref'),code,link);
    assert.equal(visits,method==='GET'?1:0,link);
    break;
   }
   assert.ok(!url.pathname.endsWith('/') || url.pathname==='/',link);
   assert.equal(url.origin,origin);
   assert.equal(new URL((await middleware(new Request(url,{method:'HEAD'}))).headers.get('x-middleware-rewrite')).pathname,'/autojualan-lp.html');
  }
 }
});
test('Affiliate routing leaves KULWA, checkout and member access on their own routes', async()=>{
 for(const origin of ['https://autojualan.biz.id','https://hajji.digital']){
  const request=path=>middleware(new Request(origin+path,{method:'HEAD'}));
  assert.equal(new URL((await request('/kulwa/viniju')).headers.get('x-middleware-rewrite')).pathname,'/kulwa.html');
  assert.equal(new URL((await request('/?access=1&ref=viniju')).headers.get('location')).pathname,'/akses-member.html');
  assert.equal((await request('/landing-autojualan.html?open-checkout=1&ref=viniju')).headers.get('x-middleware-next'),'1');
  assert.equal((await request('/autojualan?ref=viniju')).status,303);
 }
});

import { paymentOptions, checkoutSnapshot } from '../src/inlinePayments.js';
test('AUTOJUALAN inline checkout shows only real methods enabled by the admin', () => {
  const first = {id:'primary', bank:'BCA', account:'00123', holder:'Test'};
  const second = {...first, id:'other', bank:'Mandiri', account:'00456'};
  const ticket = {manual_enabled:true,bank_options:[first,second,{id:'bad'}],qris_enabled:false};
  assert.deepEqual(paymentOptions(ticket).map(o=>o.value),['bank:primary','bank:other']);
  assert.equal(paymentOptions(ticket)[0].account,'00123');
  assert.deepEqual(paymentOptions({...ticket,manual_enabled:false}),[]);
  assert.equal(paymentOptions({...ticket,qris_enabled:true,qris_test:true}).length,2);
  assert.equal(paymentOptions({...ticket,qris_enabled:true,qris_test:false}).at(-1).value,'qris');
  assert.equal(paymentOptions({...first,manual_enabled:true})[0].value,'bank:primary');
});
test('AUTOJUALAN rechecks price, referral coupon and the selected destination before registration', () => {
  const bank = {id:'x',bank:'BCA',account:'00123',holder:'Test'};
  const ticket = {amount:250000,manual_enabled:true,bank_options:[bank]};
  const quote = {code:'MITRA',amount:200000};
  const key = checkoutSnapshot(ticket,quote,'bank:x');
  assert.notEqual(key,checkoutSnapshot(ticket,{...quote,code:'PUSAT'},'bank:x'));
  assert.notEqual(key,checkoutSnapshot(ticket,{...quote,amount:150000},'bank:x'));
  assert.notEqual(key,checkoutSnapshot({...ticket,amount:260000},quote,'bank:x'));
  assert.notEqual(key,checkoutSnapshot({...ticket,manual_enabled:false},quote,'bank:x'));
  assert.notEqual(key,checkoutSnapshot({...ticket,bank_options:[{...bank,account:'999'}]},quote,'bank:x'));
});
test('AUTOJUALAN native registration form has no simulated order, embedded price or static QRIS', () => {
  const html = fs.readFileSync(new URL('../landing/autojualan/src/bagian/18-harga.html',import.meta.url),'utf8');
  assert.match(html,/id="checkout" data-inline/);
  for(const id of ['order-form','coupon','full-name','email','whatsapp','payment-options','base','total','invoice'])assert.ok(html.includes('id="'+id+'"'));
  assert.doesNotMatch(html, /<dialog|simulasi|Rp\s*\d|QRIS/i);
  assert.match(html, /id="accept" type="checkbox" required/);
});
