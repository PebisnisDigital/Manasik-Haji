import '../server/admin-connection.test.mjs';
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
 for(const file of ['sw.js','manifest.webmanifest','pwa-icon-192.png','pwa-icon-512.png','pwa-maskable-512.png','pwa-apple-180.png','favicon.png'])fs.writeFileSync(path.join(root,file),'fixture');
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
 for(const page of MEMBER_GAME_PAGES){const r=await middleware(new Request(base+'/'+page));assert.equal(r.status,page==='autojualan.html'?410:303);if(page==='bankkonten.html'){const dest=new URL(r.headers.get('location'));assert.equal(dest.pathname,'/member-area');assert.equal(dest.searchParams.get('access'),'1');}else if(page!=='autojualan.html')assert.equal(new URL(r.headers.get('location')).pathname,'/');assert.match(r.headers.get('cache-control'),/no-store/);}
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


test('district release rejects legacy blocking orientation overlay',()=>fixture(root=>{validTree(root);fs.appendFileSync(path.join(root,'district.html'),'<section id="districtRotate">Perjalanan lebih nyaman dalam landscape.</section>');assert.ok(auditRelease(root).issues.includes('Blocking rotation overlay in district release'));}));

test('bank konten is not a referral slug and admin preview serves only private noncacheable shell',async()=>{for(const p of ['/bankkonten','/bankkonten.html']){const url=new URL(p,base);assert.equal(referralSlug(url),null);assert.equal(classify(url).protected,true);assert.equal((await middleware(new Request(url))).status,303);}const response=await middleware(new Request(base+'/bankkonten?admin=1'));assert.equal(response.headers.get('x-middleware-next'),'1');assert.match(response.headers.get('cache-control'),/no-store/);});

import { landingReferral } from '../src/landingReferral.js';
test('short affiliate URLs are rewritten without changing the browser URL or losing checkout attribution',async()=>{
 for(const [path,code] of [['/viniju','VINIJU'],['/ViNiJu?utm_source=wa&ref=OTHER','VINIJU'],['/mitra-demo?utm_source=wa','MITRA-DEMO']]){
  const url=new URL(path,base);
  for(const method of ['GET','HEAD']){
   const response=await middleware(new Request(url,{method}));
   assert.equal(response.status,200,path);assert.equal(response.headers.get('location'),null,path);
   const target=new URL(response.headers.get('x-middleware-rewrite'));
   assert.equal(target.pathname,'/autojualan-lp.html');assert.equal(target.searchParams.get('ref'),code);
   assert.equal(target.searchParams.get('utm_source'),url.searchParams.get('utm_source'));
   assert.match(response.headers.get('cache-control'),/no-store/);
   assert.equal(landingReferral(url),code);
  }
 }
 const slash=await middleware(new Request(base+'/viniju/?utm_source=wa'));
 assert.equal(slash.status,307);assert.equal(new URL(slash.headers.get('location')).pathname,'/viniju');
 for(const [path,code] of [['/',''],['/lp3',''],['/LP2',''],['/landing-v3.html',''],['/lp3?ref=viniju','VINIJU'],['/?ref=viniju','VINIJU']])assert.equal(landingReferral(new URL(path,base)),code);
});


test('AUTOJUALAN checkout does not ask for an avatar; legacy API receives starter value',()=>{
 {
  const html=fs.readFileSync(new URL('../landing/autojualan/src/bagian/18-harga.html',import.meta.url),'utf8');
  assert.doesNotMatch(html,/<(?:select|input)\b[^>]*\bid=["']avatar["']/i);
  assert.doesNotMatch(html,/<label\b[^>]*\bfor=["']avatar["']/i);
 }
 const js=fs.readFileSync(new URL('../src/checkout.js',import.meta.url),'utf8');
 assert.ok(!js.includes("el('avatar')"));
 assert.ok(js.includes("avatar: 'male'"));
});


test('member login uses private Magic Link and keeps verified session gate',()=>{
 {
  const html=fs.readFileSync(new URL('../landing/autojualan/src/bagian/99-footer.html',import.meta.url),'utf8');
  assert.ok(html.includes('id="member-login-form"'));
  assert.ok(html.includes('id="member-magic-input" type="password"'));
  assert.ok(html.includes('Minta Magic Link ke Admin'));
  assert.ok(html.includes('id="member-payment-recovery"'));
  assert.ok(!html.includes('id="member-link-area"'));
 }
 const js=fs.readFileSync(new URL('../landing/autojualan/src/memberLogin.js',import.meta.url),'utf8');
 assert.ok(js.includes("data.lookup==='verified'&&r&&matches(identity,r)"));
 assert.ok(js.includes("if(r.access_suspended)"));
 assert.ok(js.includes("if(r.status==='approved')"));
 assert.ok(js.includes("location.assign(memberDestination)")&&js.includes("autoDestination?'/member-area':'/district.html?board=magic'"));
 assert.ok(js.includes('redeemMemberMagic(credential,fetch'));
 assert.ok(js.includes('parseMemberMagic(magicInput.value)'));
});


import { manualInvoicePrices } from '../src/manualInvoicePrices.js';
test('manual transfer invoice uses stored amount and discount and removes redundant transfer reporting',()=>{
 assert.deepEqual(manualInvoicePrices({amount:150000,discount:50000}),{total:150000,normal:200000});
 assert.deepEqual(manualInvoicePrices({amount:75000,discount:425000}),{total:75000,normal:500000});
 assert.deepEqual(manualInvoicePrices({amount:150000}),{total:150000,normal:null});
 assert.throws(()=>manualInvoicePrices({amount:0,discount:50000}));
 const js=fs.readFileSync(new URL('../src/checkout.js',import.meta.url),'utf8');
 assert.ok(!js.includes("'Referensi transfer'"));
 assert.ok(!js.includes("'Saya sudah transfer'"));
 assert.ok(!js.includes("'Periksa status pembayaran'"));
 assert.ok(js.includes("'Kirim bukti transfer ke admin'"));
 assert.ok(js.includes("'Periksa status QRIS'"));
 assert.ok(js.includes('Tidak perlu transfer ulang'));
});


test('manual invoice has selectable account and clipboard fallback',()=>{
 const js=fs.readFileSync(new URL('../src/checkout.js',import.meta.url),'utf8');
 assert.ok(js.includes('bankAccountCard(bank)'));
 assert.ok(js.includes('navigator.clipboard.writeText(account)'));
 assert.ok(js.includes("document.execCommand('copy')"));
 assert.ok(js.includes("img.referrerPolicy = 'no-referrer'"));
 assert.ok(js.includes('brand.hidden = false'));
 assert.ok(fs.readFileSync(new URL('../landing/autojualan/src/main.jsx',import.meta.url),'utf8').includes('manual-invoice.css'));
});


import vm from 'node:vm';
test('Legacy KULWA form is archived and contest referral is linked inside affiliate dashboard',async()=>{
 const html=fs.readFileSync(new URL('../public/kulwa.html',import.meta.url),'utf8');
 const aff=fs.readFileSync(new URL('../affiliate.html',import.meta.url),'utf8');
 const js=fs.readFileSync(new URL('../src/affiliatePage.ts',import.meta.url),'utf8');
 const admin=fs.readFileSync(new URL('../admin.html',import.meta.url),'utf8');
 assert.ok(html.includes('id="kulwaForm"'));assert.ok(html.includes('name="consent"'));
 assert.ok(aff.includes('id="copyKulwa"'));assert.ok(js.includes("APP_ORIGIN+'/50juta/'"));assert.ok(js.includes('contest_enabled'));assert.ok(js.includes('contest_code'));
 assert.doesNotMatch(admin,/kulwaAdminForm/);
});

test('KULWA affiliate URLs resolve preloaded AUTOJUALAN images before the document base is ready',async()=>{
 for(const prefix of ['/kulwa/', '/kulwa/mitra-01/']){
  for(const asset of ['brand/autojualan.webp','favicon.png?v=aj4','lp3-media/kulwa.css?v=1','lp3-media/kulwa.js?v=5']){
   const response=await middleware(new Request(base+prefix+asset));
   assert.equal(response.headers.get('x-middleware-rewrite'),base+'/'+asset);
  }
 }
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
});

test('Magic links use verified sessions for Autojualan or legacy District; pending recovery opens the inline invoice',()=>{
 const js=fs.readFileSync(new URL('../public/lp3-media/member-access.js',import.meta.url),'utf8');
 assert.ok(js.includes("resume?'/resume':'/redeem'"));
 assert.ok(js.includes("history.replaceState(null,'',location.pathname+location.search)"));
 assert.ok(js.includes("r.status==='approved'&&r.access_suspended===false"));
 assert.ok(js.includes("location.replace(destination)")&&js.includes("lobby?'/member-area':'/district.html?board=magic'"));
 assert.ok(js.includes("location.replace('/?resume-payment=1')"));
 const admin=fs.readFileSync(new URL('../src/ticketAdmin.ts',import.meta.url),'utf8');assert.ok(admin.includes("memberAccessUrl(result.href,resume)"));
 const login=fs.readFileSync(new URL('../landing/autojualan/src/memberLogin.js',import.meta.url),'utf8');assert.ok(login.includes("get('member')==='required'"));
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
  const r=await middleware(new Request(url));assert.equal(r.status,303);assert.equal(new URL(r.headers.get('location')).pathname,'/admin.html');assert.equal(new URL(r.headers.get('location')).hash,'#settings');
 }
 const js=fs.readFileSync(new URL('../src/admin.ts',import.meta.url),'utf8');
 assert.doesNotMatch(js,/hostKit|mountKulwaAdmin|data-kulwa-nav/i);
});

test('retired host kit returns no material for any session',async()=>{
 const {default:handler}=await import('../api/kulwa.js');
 for(const authorization of [undefined,'Bearer aaa.bbb.ccc']){
  const res={headers:{},setHeader(k,v){this.headers[k]=v},status(n){this.code=n;return this},json(d){this.body=d;return this}};
  await handler({method:'GET',url:'/api/kulwa?op=host-kit',headers:{authorization}},res);
  assert.equal(res.code,410);
  assert.equal(res.headers['Cache-Control'],'no-store');
  assert.equal(res.body.html,undefined);
 }
 assert.equal(fs.existsSync(new URL('../server/kulwaHostKit.js',import.meta.url)),false);
});

test('Contest is managed under Member with no KULWA archive or participant filter',()=>{
 const html=fs.readFileSync(new URL('../admin.html',import.meta.url),'utf8');
 const nav=html.match(/<nav class="adminBottomNav"[\s\S]*?<\/nav>/)?.[0]||'';
 assert.doesNotMatch(nav,/Kontes 50 Juta|href="#(?:kulwa|kontes)"|data-admin-nav="kulwa"/);
 assert.match(nav,/href="#tickets" data-admin-nav="tickets"/);
 assert.doesNotMatch(html,/data-admin-page="kulwa"|kulwa-archive|kulwa-peserta|materikulwa|data-kulwa-nav|hostKit|kulwaAdmin|Arsip KULWA/i);
 const tickets=fs.readFileSync(new URL('../src/ticketAdmin.ts',import.meta.url),'utf8');
 assert.doesNotMatch(tickets,/Arsip peserta KULWA|archiveOption/);
 assert.equal(fs.existsSync(new URL('../src/kulwaAdmin.ts',import.meta.url)),false);
});

test('Autojualan is not available to signed-out visitors at any page alias',async()=>{
 for(const path of ['/autojualan','/autojualan/','/autojualan.html','/AUTOJUALAN','/%61utojualan','/autojualan?akses=1&aktivasi=1','/autojualan.html?demo=1','/member-area','/member-area/','/member-area.html','/MEMBER-AREA','/%6dember-area']){
  const url=new URL(base+path);
  assert.equal(classify(url).protected,true,path);assert.equal(referralSlug(url),null,path);
  const first=await middleware(new Request(url,{headers:{cookie:'manasik_registration=fake'}}));
  if(classify(url).name==='autojualan'){assert.equal(first.status,410,path);assert.equal(first.headers.get('location'),null);assert.equal(first.headers.get('x-middleware-rewrite'),null);continue;}
  if(url.pathname!=='/member-area'){
   assert.equal(first.status,307,path);
   const canonical=new URL(first.headers.get('location'));
   assert.equal(canonical.pathname,'/member-area');
   assert.equal(canonical.search,url.search);
   assert.equal(first.headers.get('x-middleware-rewrite'),null);
  }
  const r=url.pathname==='/member-area'?first:await middleware(new Request(first.headers.get('location'),{headers:{cookie:'manasik_registration=fake'}}));
  assert.equal(r.status,303,path);assert.equal(r.headers.get('x-middleware-rewrite'),null,path);
  const dest=new URL(r.headers.get('location'));assert.equal(dest.pathname,'/member-area',path);assert.equal(dest.searchParams.get('access'),'1',path);
 }
 assert.equal(classify(new URL(base+'/akses-member.html?tujuan=autojualan')).protected,false);
});

test('Autojualan uses the verified member session; suspended tickets cannot enter',async()=>{
 const env=['VITE_SUPABASE_URL','VITE_SUPABASE_PUBLISHABLE_KEY','HAJJI_TICKET_GATEWAY'];
 const old=env.map(k=>process.env[k]);const originalFetch=globalThis.fetch;let suspended=false,calls=0;
 try{
  process.env[env[0]]='https://fixture.supabase.test';process.env[env[1]]='test-key';process.env[env[2]]='test-gate';
  globalThis.fetch=async(url,options)=>{calls++;assert.equal(url,'https://fixture.supabase.test/rest/v1/rpc/hajji_ticket_gateway');const data=JSON.parse(options.body);assert.equal(data.op,'get');assert.equal(data.secret,'a'.repeat(64));return Response.json({registration:{status:'approved',access_suspended:suspended,program:'hajj'}});};
  const request=()=>new Request(base+'/member-area?aktivasi=1',{headers:{cookie:'manasik_registration='+'a'.repeat(64)}});
  const live=await middleware(request());assert.equal(live.status,200);assert.equal(new URL(live.headers.get('x-middleware-rewrite')).pathname,'/member-area.html');assert.match(live.headers.get('cache-control'),/no-store/);
  const fallback=await middleware(new Request(base+'/member-area?mode=praktis',{headers:{cookie:'manasik_registration='+'a'.repeat(64)}}));assert.equal(new URL(fallback.headers.get('x-middleware-rewrite')).pathname,'/member-area.html');
  const direct=await middleware(new Request(base+'/member-city.html',{headers:{cookie:'manasik_registration='+'a'.repeat(64)}}));assert.equal(direct.status,303);assert.equal(new URL(direct.headers.get('location')).pathname,'/member-area');
  const anonymous=await middleware(new Request(base+'/member-city.html'));assert.equal(anonymous.status,303);assert.ok(!anonymous.headers.get('x-middleware-rewrite'));
  suspended=true;const locked=await middleware(request());assert.equal(locked.status,303);assert.equal(new URL(locked.headers.get('location')).pathname,'/member-area');assert.equal(calls,4);
 }finally{globalThis.fetch=originalFetch;env.forEach((k,i)=>{if(old[i]===undefined)delete process.env[k];else process.env[k]=old[i];});}
});

test('AUTOJUALAN homepage serves direct and affiliate visits, preserving other routes', async () => {
  for (const [route, expected] of [
    ['https://autojualan.biz.id/', '/autojualan-lp.html'],
    ['https://autojualan.biz.id/?utm_source=wa', '/autojualan-lp.html'],
    ['https://autojualan.biz.id/?ref=MITRA-DEMO', '/autojualan-lp.html'],
    ['https://autojualan.biz.id/MITRA-DEMO', '/autojualan-lp.html'],
    ['https://autojualan.biz.id/?open-checkout=1', '/autojualan-lp.html'],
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
    if(response.status===307||response.status===308){
     if(url.hostname==='hajji.digital')assert.equal(response.status,308,link);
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
 const previousDirect=process.env.AUTOJUALAN_CONTEST_DIRECT_SIGNUP_ENABLED;delete process.env.AUTOJUALAN_CONTEST_DIRECT_SIGNUP_ENABLED;
 try{
 for(const origin of ['https://autojualan.biz.id','https://hajji.digital']){
  const request=path=>middleware(new Request(origin+path,{method:'HEAD'}));
  const invitation=await request('/kulwa/viniju');
  if(origin==='https://hajji.digital')assert.equal(invitation.headers.get('location'),'https://autojualan.biz.id/kulwa/viniju');
  else assert.equal(new URL(invitation.headers.get('x-middleware-rewrite')).pathname,'/kulwa.html');
  assert.equal(new URL((await request('/?access=1&ref=viniju')).headers.get('location')).pathname,'/akses-member.html');
  const legacy=new URL((await request('/landing-autojualan.html?open-checkout=1&ref=viniju')).headers.get('location'));
  assert.equal(legacy.pathname,'/');
  assert.equal(legacy.search,'?open-checkout=1&ref=viniju');
  assert.equal(legacy.origin,'https://autojualan.biz.id');
  const old=await request('/autojualan?ref=viniju');assert.equal(old.status,410);assert.equal(old.headers.get('location'),null);
 }
 }finally{if(previousDirect===undefined)delete process.env.AUTOJUALAN_CONTEST_DIRECT_SIGNUP_ENABLED;else process.env.AUTOJUALAN_CONTEST_DIRECT_SIGNUP_ENABLED=previousDirect;}
});

import { paymentOptions, checkoutSnapshot, renderPayments } from '../src/inlinePayments.js';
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
  const orderForm = html.match(/<form[^>]*id="order-form"[\s\S]*?<\/form>/)?.[0] ?? '';
  assert.ok(orderForm);
  assert.doesNotMatch(orderForm, /<dialog|simulasi|Rp\s*\d|QRIS|id="accept"|id="payment-note"/i);
  assert.doesNotMatch(html, /id="ask-admin"/);
  assert.doesNotMatch(html, /<dialog id="registration-consent"/);
  assert.match(orderForm, /data-registration-consent="submit"/);
  assert.match(orderForm, /id="registration-data-notice"/);
  assert.match(orderForm, /aria-describedby="registration-data-notice"/);
  assert.match(html, /<dialog id="payment-confirmation"[\s\S]*?id="invoice"[\s\S]*?<\/dialog>/);
  assert.match(html, /id="reopen-payment-confirmation"/);
  assert.match(html, /id="payment-note"/);
  const lp2 = fs.readFileSync(new URL('../landing/autojualan-lp2/src/bagian/18-harga.html',import.meta.url),'utf8');
  assert.match(lp2, /id="accept" type="checkbox" required/);
  assert.match(html, /id="payment-options" data-picker="dropdown"/);
  assert.doesNotMatch(lp2, /data-picker="dropdown"/);
  const js = fs.readFileSync(new URL('../src/checkout.js',import.meta.url),'utf8');
  assert.match(js, /e\.submitter === el\('submit-order'\)/);
  assert.match(js, /if \(!consent \|\| busy/);
  assert.match(js, /\n      consent,\n/);
});

test('retired sales links preserve attribution and reach one checkout without counting twice',async()=>{
 const origin='https://autojualan.biz.id';
 for(const path of ['/lp1','/LP2','/lp3/','/landing-v2.html','/landing-v3.html','/landing-autojualan.html','/home-jualagi.html','/jualagi-reference.html','/index.html']){
  const url=new URL(path+'?ref=PARTNER&utm_source=wa',origin);
  assert.equal(referralSlug(url),null);
  let visits=0;
  const visit=address=>middleware(new Request(address,{headers:{'user-agent':'TestBot'}}),{waitUntil(){visits++;}});
  const old=await visit(url);
  assert.equal(old.status,307);assert.equal(visits,0);
  const landing=new URL(old.headers.get('location'));
  assert.equal(landing.pathname,'/');assert.equal(landing.search,url.search);
  const result=await visit(landing);
  assert.equal(new URL(result.headers.get('x-middleware-rewrite')).pathname,'/autojualan-lp.html');
  assert.equal(visits,1);
 }
});
test('old links keep session recovery, tenant and checkout flags on the same host',async()=>{
 const request=path=>middleware(new Request('https://hajji.digital'+path,{method:'HEAD'}));
 for(const path of ['/lp3?resume-payment=1','/lp2?open-checkout=1&mitra=travel','/index.html?access=resume','/lp1?access=1']){
   const result=new URL((await request(path)).headers.get('location'));
   assert.equal(result.origin,'https://hajji.digital');
   assert.equal(result.pathname,path.includes('access=')?'/akses-member.html':'/');
   assert.equal(result.search,path.slice(path.indexOf('?')));
 }
 const login=new URL((await request('/lp3?member=required')).headers.get('location'));
 assert.equal(login.searchParams.get('tujuan'),'district');
 assert.equal(new URL((await request('/?ref=lp2')).headers.get('location')).search,'');
 assert.equal(new URL((await request('/?mitra=travel')).headers.get('x-middleware-rewrite')).pathname,'/autojualan-lp.html');
 assert.equal((await request('/index.html?play=miqat')).status,303);
 assert.match((await request('/akses-member.html?access=1')).headers.get('cache-control'),/no-store/);
});
test('legacy level links require verification and point to chapters in the unified game',async()=>{
 const original=globalThis.fetch;
 const old=Object.fromEntries(Object.keys(env).map(k=>[k,process.env[k]]));
 try{
  Object.assign(process.env,env);
  globalThis.fetch=async()=>Response.json({registration:{status:'approved',access_suspended:false,program:'hajj'}});
  for(const [name,chapter] of Object.entries({mina:'ihram',arafah:'arafah',muzdalifah:'muzdalifah',aqabah:'aqabah',ifadah:'ifadah',tasyrik:'mina',wada:'wada'})){
   const url=base+'/'+name+'-adventure.html?mitra=travel';
   assert.equal((await middleware(new Request(url))).status,303);
   const r=await middleware(new Request(url,{headers:{cookie:'manasik_registration='+token}}));
   assert.equal(r.status,307);
   const to=new URL(r.headers.get('location'));
   assert.equal(to.pathname,'/hajj-adventure.html');assert.equal(to.searchParams.get('chapter'),chapter);
   assert.equal(to.searchParams.get('mitra'),'travel');assert.equal(to.searchParams.get('campaign'),'hajj');
   assert.ok(classify(to).protected);
  }
 }finally{globalThis.fetch=original;for(const [k,v] of Object.entries(old)){if(v===undefined)delete process.env[k];else process.env[k]=v;}}
});
test('KULWA nested speculative loads resolve the same local stylesheet and script',async()=>{
 for(const asset of ['kulwa.css','kulwa.js']){
  for(const prefix of ['/kulwa/','/kulwa/partner/']){
   const r=await middleware(new Request(base+prefix+'lp3-media/'+asset+'?v=1'));
   assert.equal(r.headers.get('x-middleware-rewrite'),base+'/lp3-media/'+asset+'?v=1');
  }
 }
});

test('old KULWA and checkout links move before attribution and keep the exact campaign',async()=>{
 const oldEnabled=process.env.AUTOJUALAN_CONTEST_DIRECT_SIGNUP_ENABLED;delete process.env.AUTOJUALAN_CONTEST_DIRECT_SIGNUP_ENABLED;
 try{
 for(const path of ['/kulwa/Teh-01/','/kulwa?ref=TEH-01','/kulwa.html?ref=TEH-01','/checkout.html?ref=TEH-01','/checkout?ref=TEH-01']){
  const url=new URL(path,'https://hajji.digital');
  url.searchParams.set('utm_source','wa');
  url.searchParams.set('token','private');
  let visits=0;
  const visit=u=>middleware(new Request(u,{headers:{'user-agent':'TestBot'}}),{waitUntil(){visits++}});
  const first=await visit(url);
  assert.equal(first.status,308);assert.equal(visits,0);
  const dest=new URL(first.headers.get('location'));
  assert.equal(dest.origin,'https://autojualan.biz.id');
  assert.equal(dest.searchParams.get('utm_source'),'wa');
  assert.equal(dest.searchParams.has('token'),false);
  const isKulwa=path.startsWith('/kulwa');
  assert.deepEqual(trafficTarget(dest),{code:'TEH-01',channel:isKulwa?'kulwa':'game'});
  const final=await visit(dest);
  assert.equal(visits,1);
  if(dest.pathname==='/kulwa.html')assert.equal(final.headers.get('x-middleware-next'),'1');
  else assert.equal(new URL(final.headers.get('x-middleware-rewrite')).pathname,isKulwa?'/kulwa.html':'/autojualan-lp.html');
 }
 for(const path of ['/kulwa','/kulwa/','/kulwa-privasi.html']){
  const response=await middleware(new Request('https://hajji.digital'+path));
  assert.equal(response.headers.get('location'),'https://autojualan.biz.id'+path);
 }
 }finally{if(oldEnabled===undefined)delete process.env.AUTOJUALAN_CONTEST_DIRECT_SIGNUP_ENABLED;else process.env.AUTOJUALAN_CONTEST_DIRECT_SIGNUP_ENABLED=oldEnabled;}
});

test('permanent public migration uses one canonical hop with no stale referral or private query',async()=>{
 const previousDirect=process.env.AUTOJUALAN_CONTEST_DIRECT_SIGNUP_ENABLED;delete process.env.AUTOJUALAN_CONTEST_DIRECT_SIGNUP_ENABLED;
 try{
 const origin='https://autojualan.biz.id';
 for(const [from,to] of [
  ['/','/'],['/index.html?ref=lp2','/'],['/autojualan-lp.html','/'],
  ['/?ref=HJ-123456789ABC&utm_medium=status&token=private&email=private','/?ref=HJ-123456789ABC&utm_medium=status'],
  ['/ViNiJu/?ref=OTHER&utm_source=wa&open-checkout=1','/viniju?utm_source=wa&open-checkout=1'],
  ['/lp3?ref=MITRA&open-checkout=1','/?ref=MITRA&open-checkout=1'],
  ['/checkout?ref=TEH-01&open-checkout=1','/?ref=TEH-01&open-checkout=1'],
  ['/kulwa/Teh-01?utm_campaign=vol%202&next=private','/kulwa/Teh-01?utm_campaign=vol+2'],
  ['/kulwa-privasi.html','/kulwa-privasi.html'],
  ['/?member=required&tujuan=autojualan','/?member=required&tujuan=autojualan'],
  ['/admin.html','/admin.html'],['/materikulwa','/admin.html#settings'],
  ['/tukangbubur/','/tukangbubur'],['/verify.html?c=demo&token=private','/verify.html?c=demo']
 ]){
  for(const host of ['hajji.digital','www.hajji.digital'])for(const method of ['GET','HEAD']){
   const first=await middleware(new Request('https://'+host+from,{method}),{waitUntil(){assert.fail('old visit counted')}});
   assert.equal(first.status,308,from);
   assert.equal(first.headers.get('location'),origin+to,from);
   assert.equal(first.headers.get('referrer-policy'),'no-referrer');
   assert.match(first.headers.get('cache-control'),/no-store/);
   const last=await middleware(new Request(origin+to,{method:'HEAD'}));
   assert.equal(last.status,200,to);
   assert.equal(last.headers.get('location'),null,to);
  }
 }
 }finally{if(previousDirect===undefined)delete process.env.AUTOJUALAN_CONTEST_DIRECT_SIGNUP_ENABLED;else process.env.AUTOJUALAN_CONTEST_DIRECT_SIGNUP_ENABLED=previousDirect;}
});
test('the public migration never redirects API requests, POST bodies or active private workflows across hosts',async()=>{
 const origin='https://hajji.digital';
 for(const path of ['/','/kulwa/viniju','/checkout','/api/registration','/api/buatqris-webhook','/api/threads']){
  const response=await middleware(new Request(origin+path,{method:'POST',body:'fixture'}));
  assert.equal(response.headers.get('location'),null,path);
 }
 for(const path of ['/?resume-payment=1','/?mitra=travel','/?access=1','/akses-member.html?access=resume','/affiliate.html?access=1','/api/registration','/api/buatqris-webhook','/autojualan','/member-area','/district.html','/sw.js','/brand/autojualan.webp']){
  const r=await middleware(new Request(origin+path,{method:'HEAD'}));
  assert.equal(new URL(r.headers.get('location')||path,origin).origin,origin,path);
 }
 const session=await middleware(new Request(origin+'/?member=required',{headers:{cookie:'manasik_registration='+token}}));
 assert.equal(session.status,200);
 assert.equal(new URL(session.headers.get('x-middleware-rewrite')).origin,origin);
 const config=JSON.parse(fs.readFileSync(new URL('../vercel.json',import.meta.url),'utf8'));
 for(const rule of config.redirects){
  assert.equal(rule.destination,'https://autojualan.biz.id/:path');
  assert.equal(rule.permanent,true);
  assert.match(rule.source,/!api/);
 }
});

test('LP2 is a separately editable public clone; root and affiliate routes remain unchanged',async()=>{
 const host='https://autojualan.biz.id';
 for(const method of ['GET','HEAD']){
  const r=await middleware(new Request(host+'/lp2',{method}));
  assert.equal(r.status,200);assert.equal(r.headers.get('location'),null);
  assert.equal(new URL(r.headers.get('x-middleware-rewrite')).pathname,'/autojualan-lp2.html');
  assert.match(r.headers.get('x-robots-tag'),/noindex/);
  assert.equal(referralSlug(new URL(host+'/lp2')),null);
  assert.equal(landingReferral(new URL(host+'/lp2')),'');
  assert.equal(new URL((await middleware(new Request(host+'/',{method}))).headers.get('x-middleware-rewrite')).pathname,'/autojualan-lp.html');
 }
 let visits=0;
 const ref=new URL(host+'/lp2?ref=VINI&utm_source=wa');
 const r=await middleware(new Request(ref,{headers:{'user-agent':'TestBot'}}),{waitUntil(){visits++}});
 const target=new URL(r.headers.get('x-middleware-rewrite'));
 assert.equal(target.pathname,'/autojualan-lp2.html');assert.equal(target.search,ref.search);assert.equal(visits,1);
 assert.equal(landingReferral(ref),'VINI');
 assert.equal(new URL((await middleware(new Request(host+'/lp2/'))).headers.get('location')).pathname,'/lp2');
 assert.equal(new URL((await middleware(new Request(host+'/lp2?access=1'))).headers.get('location')).pathname,'/akses-member.html');
 assert.equal(new URL((await middleware(new Request(host+'/lp2?resume-payment=1'))).headers.get('location')).pathname,'/');
 assert.ok(!classify(new URL(host+'/autojualan-lp2.html')).protected);
});


import { requestRegistrationConsent } from '../src/checkoutConsent.js';
test('checkout consent cannot be granted by dismissal, missing checkbox or repeated click', async () => {
  assert.equal(await requestRegistrationConsent(null, null, ()=>true),false);
  assert.equal(await requestRegistrationConsent(null, {checked:false},()=>true),false);
  assert.equal(await requestRegistrationConsent(null, {checked:true},()=>false),true);
  class Prompt extends EventTarget {
    open=false; returnValue='';
    showModal(){ this.open=true; }
    close(value){
      if(value!==undefined)this.returnValue=value;
      this.open=false;
      this.dispatchEvent(new Event('close'));
    }
  }
  const prompt=new Prompt();
  let result=requestRegistrationConsent(prompt,null,()=>true);
  assert.equal(await requestRegistrationConsent(prompt,null,()=>true),false);
  prompt.close(); assert.equal(await result,false);
  result=requestRegistrationConsent(prompt,null,()=>true);
  prompt.close('cancel'); assert.equal(await result,false);
  result=requestRegistrationConsent(prompt,null,()=>false);
  prompt.close('agree'); assert.equal(await result,true);
  assert.equal(await requestRegistrationConsent({},null,()=>false),false);
  assert.equal(await requestRegistrationConsent({},null,()=>true),true);
});


test('homepage dropdown preserves the enabled bank IDs and selected method across rerenders', () => {
  const prior = globalThis.document;
  const element = tag => ({ tag, children:[], dataset:{}, append(...kids){this.children.push(...kids)},
    replaceChildren(){this.children=[]}, setAttribute(k,v){this[k]=v}, cloneNode(){return this} });
  const nodes = Object.fromEntries(['payment-options','payment-logos','payment-methods','payment-note'].map(id=>[id,element('div')]));
  nodes['payment-options'].dataset.picker='dropdown';
  globalThis.document = {getElementById:id=>nodes[id],createElement:element};
  try {
    const ticket={manual_enabled:true,bank_options:[{id:'first',bank:'BCA',account:'0123',holder:'Test'},{id:'second',bank:'Mandiri',account:'0456',holder:'Test'}],qris_enabled:false};
    let chosen;
    renderPayments(ticket,'bank:second',value=>{chosen=value;});
    const picker=nodes['payment-options'].children[0];
    assert.equal(picker.tag,'select');
    assert.deepEqual(picker.children.map(x=>x.value),['bank:first','bank:second']);
    assert.deepEqual(picker.children.map(x=>x.textContent),['BCA','Mandiri']);
    assert.equal(picker.value,'bank:second');assert.equal(chosen,'bank:second');
    picker.value='bank:first';picker.onchange();assert.equal(chosen,'bank:first');
    assert.equal(nodes['payment-logos'].children.length,2);
    renderPayments(ticket,'missing',value=>{chosen=value;});assert.equal(chosen,'bank:first');
    renderPayments({...ticket,manual_enabled:false},chosen,value=>{chosen=value;});assert.equal(chosen,'');assert.equal(nodes['payment-methods'].hidden,true);
    nodes['payment-options'].dataset.picker='';
    renderPayments(ticket,'bank:second',value=>{chosen=value;});
    assert.equal(nodes['payment-options'].children.length,2);
    assert.equal(nodes['payment-options'].children[0].children[0].type,'radio');
    assert.equal(chosen,'bank:second');
  } finally {
    if (prior === undefined) delete globalThis.document; else globalThis.document=prior;
  }
});

test('exact /admin alias serves existing noncacheable admin shell; legacy links remain valid',async()=>{
 for(const method of ['GET','HEAD']){
  const response=await middleware(new Request(base+'/admin?source=existing',{method}));
  assert.equal(response.status,200);
  assert.equal(response.headers.get('x-middleware-rewrite'),base+'/admin.html?source=existing');
  assert.match(response.headers.get('cache-control'),/no-store/);
  assert.match(response.headers.get('x-robots-tag'),/noindex/);
  const direct=await middleware(new Request(base+'/admin.html',{method}));
  assert.equal(direct.headers.get('x-middleware-next'),'1');
  const old=await middleware(new Request('https://hajji.digital/admin',{method}));
  assert.equal(old.headers.get('location'),'https://autojualan.biz.id/admin.html');
 }
 const post=await middleware(new Request(base+'/admin',{method:'POST',body:'fixture'}));
 assert.equal(post.headers.get('x-middleware-rewrite'),null);
});

test('official member area preserves authentication; old route is retired, Magic Link serves only access shell',async()=>{
 for(const method of ['GET','HEAD']){
  const old=new URL('https://autojualan.biz.id/autojualan?aktivasi=1&mitra=demo');
  const response=await middleware(new Request(old,{method}));
  assert.equal(response.status,410);
  assert.equal(response.headers.get('location'),null);
  assert.equal(response.headers.get('x-middleware-rewrite'),null);
  assert.match(response.headers.get('cache-control'),/no-store/);
  const target=new URL('https://autojualan.biz.id/member-area');
  assert.equal(trafficTarget(target),null);assert.equal(referralSlug(target),null);
  const gate=await middleware(new Request(target,{method}));
  assert.equal(gate.status,303);assert.equal(gate.headers.get('x-middleware-rewrite'),null);
  assert.equal(gate.headers.get('location'),'https://autojualan.biz.id/member-area?access=1');
  const shell=await middleware(new Request(gate.headers.get('location'),{method}));
  assert.equal(shell.status,200);
  assert.equal(new URL(shell.headers.get('x-middleware-rewrite')).pathname,'/akses-member.html');
  assert.match(shell.headers.get('cache-control'),/no-store/);
  assert.match(shell.headers.get('x-robots-tag'),/noindex/);
  const invalid=await middleware(new Request(target.href+'?access=1&access=resume',{method}));
  assert.equal(invalid.status,303);assert.equal(invalid.headers.get('x-middleware-rewrite'),null);
 }
});

test('admin frame uses a wider workspace and preserves its dark theme at build',()=>{
 const css=fs.readFileSync(new URL('../src/admin.css',import.meta.url),'utf8');
 const brand=fs.readFileSync(new URL('../hajjiBrand.ts',import.meta.url),'utf8');
 assert.match(css,/--aj-admin-width:1440px/);
 const shared=fs.readFileSync(new URL('../src/typography/readable.css',import.meta.url),'utf8');
 assert.doesNotMatch(shared,/\.hajjiAdmin\b/);
 assert.match(shared,/\.affiliateDashboard/);
 assert.match(css,/body\.hajjiAdmin\{font-size:13px/);
 assert.match(css,/font-family:AJAdminText/);
 assert.ok(css.includes('/* AUTOJUALAN black, white and yellow admin theme'));
 assert.ok(brand.includes("code.indexOf('/* AUTOJUALAN black, white and yellow admin theme')"));
});

test('compact admin hides redundant decor but retains important operational labels',()=>{
 const html=fs.readFileSync(new URL('../admin.html',import.meta.url),'utf8');
 assert.doesNotMatch(html,/<div class="overline">(?:PUSAT KENDALI|PROGRAM AFFILIATE|LANDING PAGE|AUTOJUALAN MARKETING CENTER)<\/div>/);
 for(const id of ['ticketReload','ticketSettings','qrisSettings','referralSettings','autoCapacity','proofForm','bonusReload','lastSync'])assert.ok(html.includes('id="'+id+'"'),id);
 assert.match(html,/Sandbox tidak mengaktifkan tiket berbayar/);
 assert.doesNotMatch(html,/Buka website ↗/);
 const settings=html.split('id="settingsMenu"')[1].split('id="paymentSettings"')[0];
 const [main,more]=settings.split('<details class="settingsMore">');
 assert.match(main,/#settings\?section=payments/);
 assert.match(more,/#hajji-bonus/);
 assert.doesNotMatch(more,/#kulwa-archive/);
 assert.match(html,/Izin publikasi sudah diperoleh dan data sensitif sudah disamarkan/);
});

test('retired owner route and legacy query return to official member area; old readonly marker clears',async()=>{
 const canonical='https://autojualan.biz.id',cookie='manasik_registration='+'a'.repeat(64)+'; city_owner_pilot=1';
 for(const path of ['/uji-kota','/uji-kota.html','/uji-kota/']){
  const url=new URL(canonical+path);assert.equal(classify(url).protected,true);assert.equal(referralSlug(url),null);assert.equal(trafficTarget(url),null);
  const response=await middleware(new Request(url));assert.equal(response.status,303);assert.equal(new URL(response.headers.get('location')).pathname,'/member-area');
 }
 const prior=await middleware(new Request(canonical+'/member-area?uji-kota=1&access=1'));
 assert.equal(prior.status,307);assert.equal(new URL(prior.headers.get('location')).searchParams.get('access'),'1');assert.equal(new URL(prior.headers.get('location')).searchParams.has('uji-kota'),false);
 const keys=['VITE_SUPABASE_URL','VITE_SUPABASE_PUBLISHABLE_KEY','HAJJI_TICKET_GATEWAY','CITY_OWNER_TEST_MEMBER_ID'];
 const old=keys.map(k=>process.env[k]),originalFetch=globalThis.fetch;
 try{
  process.env[keys[0]]='https://fixture.supabase.test';process.env[keys[1]]='fixture';process.env[keys[2]]='fixture';delete process.env[keys[3]];
  let active=true;
  globalThis.fetch=async(url,options)=>Response.json({registration:{id:'HJ-FEDCBA987654',status:active?'approved':'pending',program:'hajj',access_suspended:false}});
  const city=await middleware(new Request(canonical+'/member-area',{headers:{cookie}}));assert.equal(new URL(city.headers.get('x-middleware-rewrite')).pathname,'/member-area.html');assert.match(city.headers.get('set-cookie'),/Max-Age=0/);
  const magic=await middleware(new Request(canonical+'/member-area?access=1',{headers:{cookie}}));assert.equal(new URL(magic.headers.get('x-middleware-rewrite')).pathname,'/akses-member.html');assert.match(magic.headers.get('set-cookie'),/Max-Age=0/);
  const fallback=await middleware(new Request(canonical+'/member-area?mode=praktis',{headers:{cookie}}));assert.equal(new URL(fallback.headers.get('x-middleware-rewrite')).pathname,'/member-area.html');
  active=false;const denied=await middleware(new Request(canonical+'/member-area',{headers:{cookie}}));assert.equal(denied.status,303);assert.equal(new URL(denied.headers.get('location')).searchParams.get('access'),'1');
 }finally{globalThis.fetch=originalFetch;keys.forEach((k,i)=>{if(old[i]===undefined)delete process.env[k];else process.env[k]=old[i];});}
});



test('50juta canonical contest preserves legacy referral codes and activation flag',async()=>{
 const keys=['VERCEL_ENV','AUTOJUALAN_CONTEST_DIRECT_SIGNUP_ENABLED'];
 const old=Object.fromEntries(keys.map(k=>[k,process.env[k]]));
 const live='https://autojualan.biz.id',preview='https://manasik-haji-test123-jualdigital.vercel.app';
 const get=(host,p,method='HEAD')=>middleware(new Request(host+p,{method}),{waitUntil(){assert.fail('contest must not count legacy KULWA traffic')}});
 const rewrite=async(host,p,method='HEAD')=>{
  const r=await get(host,p,method);assert.equal(r.status,200);assert.equal(new URL(r.headers.get('x-middleware-rewrite')).pathname,'/kontes.html');
  assert.match(r.headers.get('Cache-Control'),/no-store/);assert.equal(r.headers.get('X-Robots-Tag'),'noindex, nofollow');return new URL(r.headers.get('x-middleware-rewrite'));
 };
 const move=async(host,from,to,method='HEAD',code=307)=>{const r=await get(host,from,method);assert.equal(r.status,code,from);assert.equal(r.headers.get('location'),to,from);};
 try{
  process.env.VERCEL_ENV='production';delete process.env.AUTOJUALAN_CONTEST_DIRECT_SIGNUP_ENABLED;
  assert.equal(referralSlug(new URL(live+'/50juta')),null);assert.equal(referralSlug(new URL(live+'/50juta/Teh-01')),null);
  assert.equal(trafficTarget(new URL(live+'/50juta?ref=TEH-01')),null);assert.equal(trafficTarget(new URL(live+'/50juta/Teh-01')),null);
  for(const method of ['GET','HEAD'])for(const p of ['/50juta','/50juta/Teh-01','/50juta/HJ-123456789ABC'])await rewrite(live,p,method);
  for(const p of ['/kontes','/kontes.html','/daftar-affiliate','/50juta.html','/50juta/'])await move(live,p,live+'/50juta');
  await move(live,'/50juta/Teh-01/?ref=OTHER&utm_source=wa',live+'/50juta/Teh-01?ref=OTHER&utm_source=wa');
  await move(live,'/50juta?preview-success=1&ref=VINI',live+'/50juta?ref=VINI');
  await move(preview,'/kontes?preview-success=1&ref=VINI',preview+'/50juta?ref=VINI');
  for(const p of ['/kulwa','/kulwa/Teh-01']){
   const r=await get(live,p);assert.equal(new URL(r.headers.get('x-middleware-rewrite')).pathname,'/kulwa.html');
  }
  process.env.AUTOJUALAN_CONTEST_DIRECT_SIGNUP_ENABLED='1';
  for(const method of ['GET','HEAD']){
   for(const p of ['/kulwa','/kulwa.html','/kulwa/','/KULWA'])await move(live,p+'?ref=VINI&utm_source=wa',live+'/50juta?ref=VINI&utm_source=wa',method);
   for(const p of ['/kulwa/Teh-01','/kulwa/Teh-01/'])await move(live,p+'?ref=OTHER&utm_source=wa',live+'/50juta/Teh-01?ref=OTHER&utm_source=wa',method);
   const r=await rewrite(live,'/50juta/Teh-01?ref=OTHER&utm_source=wa',method);assert.equal(r.searchParams.get('ref'),'OTHER');assert.equal(r.searchParams.get('utm_source'),'wa');
   await move('https://hajji.digital','/kulwa/Teh-01?utm_source=wa&token=private',live+'/50juta/Teh-01?utm_source=wa',method,308);
   await move('https://hajji.digital','/50juta/Teh-01?ref=OTHER&email=private',live+'/50juta/Teh-01?ref=OTHER',method,308);
  }
  for(const host of [live,preview,'https://evil.example','https://manasik-haji-test123-jualdigital.vercel.app.evil.example']){
   const post=await get(host,'/kulwa/Teh-01','POST');assert.equal(post.headers.get('location'),null);
   const typo=await get(host,'/kula');assert.notEqual(typo.headers.get('location'),host+'/50juta');
  }
  const prodPreviewHost=await get(preview,'/kulwa');assert.equal(new URL(prodPreviewHost.headers.get('x-middleware-rewrite')).pathname,'/kulwa.html');
  process.env.VERCEL_ENV='preview';delete process.env.AUTOJUALAN_CONTEST_DIRECT_SIGNUP_ENABLED;
  await move(preview,'/kula?preview-success=1',preview+'/50juta?preview-success=1');
  await move(preview,'/kulwa/Teh-01?utm_source=test',preview+'/50juta/Teh-01?utm_source=test');
  const demo=await rewrite(preview,'/50juta?preview-success=1');assert.equal(demo.searchParams.get('preview-success'),'1');
  for(const p of ['assets/kontes-abc123.js','assets/kontes-abc123.css','brand/autojualan.webp','kontes-media/50-juta.png','favicon.png']){
   const r=await get(live,'/50juta/'+p);assert.equal(new URL(r.headers.get('x-middleware-rewrite')).pathname,'/'+p);
  }
  const legacyPrivacy=await get(live,'/kulwa-privasi.html');assert.equal(legacyPrivacy.headers.get('x-middleware-next'),'1');
  assert.equal(classify(new URL(live+'/member-area')).protected,true);
 }finally{for(const k of keys)if(old[k]===undefined)delete process.env[k];else process.env[k]=old[k];}
});


import {contestCheckoutProfile,canRecoverOwnReferral,applyCheckoutIdentity} from '../src/contestCheckoutProfile.js';
test('active contest checkout uses canonical identity and scoped invalid-link recovery',()=>{
 const id='HJ-111111111111', registration={id,name:'Original Name',email:'TEST@example.invalid',phone:'081234567890'};
 const profile=contestCheckoutProfile({registration,coupon:'OWN'},id);
 assert.deepEqual(profile.identity,{name:'Original Name',email:'test@example.invalid',phone:'081234567890'});
 assert.throws(()=>contestCheckoutProfile({registration,coupon:'OWN'},'HJ-222222222222'));
 const bad=new Error('Link affiliate tidak aktif atau tidak valid.');
 assert.equal(canRecoverOwnReferral({profile,code:null,ref:'OLD-LINK',error:bad}),true);
 assert.equal(canRecoverOwnReferral({profile,code:'MANUAL',ref:'OLD-LINK',error:bad}),false);
 assert.equal(canRecoverOwnReferral({profile,code:null,ref:'OLD-LINK',error:new Error('NETWORK')}),false);
 const elements=new Map(['full-name','email','whatsapp','contest-checkout-account'].map(key=>[key,{value:'wrong',readOnly:false}]));
 const doc={getElementById:id=>elements.get(id)};
 applyCheckoutIdentity(doc,profile.identity);
 assert.equal(elements.get('full-name').value,'Original Name');
 assert.equal(elements.get('full-name').readOnly,true);
 assert.equal(elements.get('contest-checkout-account').hidden,false);
 applyCheckoutIdentity(doc,null);
 assert.equal(elements.get('full-name').value,'');
 assert.equal(elements.get('full-name').readOnly,false);
 assert.equal(elements.get('contest-checkout-account').hidden,true);
 const js=fs.readFileSync(new URL('../src/checkout.js',import.meta.url),'utf8');
 assert.match(js,/guestUpgrade \? '\/contest-guest-checkout'/);
 assert.match(js,/r.status === 'approved' && data.guestInvoice/);
 assert.match(js,/staleGuestReferral && !guestUpgrade/);
});

test('Kontes 50 Juta guide is a standalone public page, never a referral link',async()=>{
 const origin='https://autojualan.biz.id';
 for (const method of ['GET','HEAD']){
  const path='/panduan50juta',url=new URL(path,origin);
  assert.equal(classify(url).protected,false);assert.equal(referralSlug(url),null);assert.equal(trafficTarget(url),null);
  const r=await middleware(new Request(url,{method}));
  assert.equal(r.status,200);assert.equal(new URL(r.headers.get('x-middleware-rewrite')).pathname,'/kontes50juta.html');
  for(const alias of ['/kontes50juta','/kontes50juta/','/KONTES50JUTA','/kontes50juta.html','/kontes50juta?ref=OTHER','/panduan50juta/','/PANDUAN50JUTA','/panduan50juta.html','/panduan50juta?ref=OTHER']){
   const result=await middleware(new Request(origin+alias,{method}));assert.equal(result.headers.get('location'),origin+path);
  }
 }
 assert.ok(fs.readFileSync('public/kontes50juta.html','utf8').includes('Dari link jadi komisi'));
});

import {parseMemberMagic} from '../public/lp3-media/member-magic-input.js';
test('private member input accepts only known administrator link modes and trusted origins',()=>{
 const token='a'.repeat(64),origin='https://autojualan.biz.id';
 assert.equal(parseMemberMagic(origin+'/member-area?access=1#token='+token).op,'redeem');
 assert.equal(parseMemberMagic(origin+'/akses-member.html?access=contest#token='+token).op,'contest-redeem');
 assert.equal(parseMemberMagic('https://hajji.digital/index.html?access=1#token='+token).path,'/member-area?access=1');
 assert.equal(parseMemberMagic(origin+'/akses-member.html?access=resume&tujuan=affiliasi#token='+token).contest,true);
 for(const bad of ['https://evil.invalid/member-area?access=1#token='+token,'https://autojualan.biz.id.evil.invalid/member-area?access=1#token='+token,origin+'/member-area?access=1&access=contest#token='+token,origin+'/member-area?access=1&token='+token,origin+'/member-area?access=1#token=abc',origin+'/admin?access=1#token='+token,'javascript:alert(1)',origin+'/member-area?access=contest#token='+token,'https://name@autojualan.biz.id/member-area?access=1#token='+token])assert.equal(parseMemberMagic(bad),null);
});

import {redeemMemberMagic} from '../public/lp3-media/member-magic-input.js';
test('PWA Magic Link stays in the same app and verifies exact cookie-bound account before navigation',async()=>{
 const id='HJ-ABCDEF123456',token='a'.repeat(64),credential={op:'contest-redeem',token};
 const expected={ok:true,next:'/affiliasi',memberAreaAccess:'affiliate_only',memberId:id};
 const session={memberAreaAccess:'affiliate_only',registration:{id,program:'affiliate_only',status:'affiliate_only',access_suspended:false}};
 function fixture(second){const calls=[];return {calls,fetcher:async(url,opt)=>{calls.push({url,opt});return {ok:true,json:async()=>calls.length===1?expected:second};}};}
 const valid=fixture(session);assert.deepEqual(await redeemMemberMagic(credential,valid.fetcher),{role:'affiliate_only',path:'/member-area'});
 assert.equal(valid.calls.length,2);assert.equal(valid.calls[0].url,'/api/registration/contest-redeem');assert.equal(valid.calls[0].opt.method,'POST');
 assert.equal(valid.calls[0].opt.body,JSON.stringify({token}));assert.equal(valid.calls[1].url,'/api/registration?session-check=1');
 assert.equal(valid.calls[1].opt.body,undefined);assert.ok(valid.calls.every(c=>c.opt.credentials==='same-origin'&&c.opt.cache==='no-store'));
 for(const bad of [{registration:null},{...session,registration:{...session.registration,id:'HJ-000000000000'}},{...session,registration:{...session.registration,access_suspended:true}},{...session,memberAreaAccess:'paid'}]){
  const f=fixture(bad);await assert.rejects(redeemMemberMagic(credential,f.fetcher),/AJ-03/);
 }
});

 test('Magic Link safely retries session GET without re-redeeming and reports actual cookie reason',async()=>{
 const id='HJ-ABCDEF123456',credential={op:'redeem',token:'a'.repeat(64)};
 const session={memberAreaAccess:'paid',registration:{id,program:'hajj',status:'approved',access_suspended:false}};
 const calls=[];const responses=[session,{registration:null,sessionCheck:'missing'},session];
 const f=async(url,opt)=>{calls.push([url,opt]);return {ok:true,json:async()=>responses.shift()};};
 assert.deepEqual(await redeemMemberMagic(credential,f),{role:'paid',path:'/member-area'});
 assert.equal(calls.filter(c=>c[1].method==='POST').length,1);assert.equal(calls.length,3);
 for(const [reason,code] of [['missing','AJ-01'],['duplicate','AJ-02'],['invalid','AJ-02'],['unrecognized','AJ-03']]){
  let n=0;await assert.rejects(redeemMemberMagic(credential,async()=>({ok:true,json:async()=>++n===1?session:{registration:null,sessionCheck:reason}})),new RegExp(code));
 }
});

import {isPremiumPromotionMedia} from '../middleware.js';
test('manual Bank Konten gates video, video poster and WA story bytes and leaves all 30 images accessible',async()=>{
 const source=fs.readFileSync('src/promotionCatalog.ts','utf8'),section=source.slice(source.indexOf('export const images'),source.indexOf('export const videos'));
 const names=Array.from(section.matchAll(/(?:file:|"file":)\s*['"]([^'"]+)['"]/g),m=>m[1]);assert.equal(names.length,30);
 const origin='https://autojualan.biz.id';for(const file of names){const url=new URL('/promo-bank/'+file,origin);assert.equal(isPremiumPromotionMedia(url),false);assert.equal((await middleware(new Request(url))).headers.get('x-middleware-next'),'1');}
 const paths=['/promo-bank/ibu-sibuk.mp4','/promo-bank/ibu-sibuk.jpg','/promo-bank/story-01.jpg','/promo-bank/story-01.jpg?demo=1&paid=1','/%70romo-bank/story-01.jpg?download=1'];
 for(const p of paths){const url=new URL(p,origin);assert.equal(isPremiumPromotionMedia(url),true);for(const method of ['GET','HEAD']){const r=await middleware(new Request(url,{method,headers:{Range:'bytes=0-1024'}}));assert.equal(r.status,403);assert.match(r.headers.get('cache-control'),/no-store/);assert.equal(r.headers.get('x-middleware-next'),null);}}
 const keys=Object.keys(env),prior=Object.fromEntries(keys.map(k=>[k,process.env[k]])),old=globalThis.fetch;Object.assign(process.env,env);
 try{
  const cookie='manasik_registration='+token;
  for(const [payload,status] of [[{registration:{program:'hajj',status:'approved',access_suspended:false},memberAreaAccess:'paid'},200],[{registration:{program:'affiliate_only',status:'affiliate_only',access_suspended:false},memberAreaAccess:'affiliate_only'},403],[{registration:{program:'hajj',status:'approved',access_suspended:true},memberAreaAccess:'paid'},403],[{registration:null,memberAreaAccess:'admin'},403]]){
   globalThis.fetch=async()=>Response.json(payload);
   const r=await middleware(new Request(origin+'/promo-bank/ibu-sibuk.mp4?v=paid-20270102',{headers:{cookie,Range:'bytes=0-1024'}}));
   assert.equal(r.status,status);assert.equal(r.headers.get('x-middleware-next'),status===200?'1':null);assert.match(r.headers.get('cache-control'),/no-store/);
  }
  globalThis.fetch=async()=>{throw Error('offline');};assert.equal((await middleware(new Request(origin+'/promo-bank/story-01.jpg',{headers:{cookie}}))).status,503);
 }finally{globalThis.fetch=old;for(const key of keys){if(prior[key]===undefined)delete process.env[key];else process.env[key]=prior[key];}}
});

test('requested 3D game survives Strict-cookie navigation; free accounts remain locked',async()=>{
 const target='https://autojualan.biz.id/member-area?mode=3d';
 const first=await middleware(new Request(target));
 assert.equal(first.status,303);
 assert.equal(first.headers.get('location'),'https://autojualan.biz.id/member-area?access=1&mode=3d');
 const gate=await middleware(new Request(first.headers.get('location')));
 assert.equal(new URL(gate.headers.get('x-middleware-rewrite')).pathname,'/akses-member.html');
 const env=['VITE_SUPABASE_URL','VITE_SUPABASE_PUBLISHABLE_KEY','HAJJI_TICKET_GATEWAY'],old=env.map(k=>process.env[k]),original=globalThis.fetch;
 try{
  process.env[env[0]]='https://fixture.supabase.test';process.env[env[1]]='test-key';process.env[env[2]]='test-gate';
  let role={memberAreaAccess:'paid',registration:{id:'HJ-FEDCBA987654',program:'hajj',status:'approved',access_suspended:false}};
  globalThis.fetch=async()=>Response.json(role);
  const request=()=>new Request(target,{headers:{cookie:'manasik_registration='+'a'.repeat(64)}});
  assert.equal(new URL((await middleware(request())).headers.get('x-middleware-rewrite')).pathname,'/member-city.html');
  role={memberAreaAccess:'affiliate_only',registration:{id:'HJ-000000000001',program:'affiliate_only',status:'affiliate_only',access_suspended:false}};
  assert.equal(new URL((await middleware(request())).headers.get('x-middleware-rewrite')).pathname,'/member-area.html');
  role={memberAreaAccess:'admin',registration:null};
  assert.equal(new URL((await middleware(request())).headers.get('x-middleware-rewrite')).pathname,'/member-city.html');
 }finally{globalThis.fetch=original;env.forEach((k,i)=>{if(old[i]===undefined)delete process.env[k];else process.env[k]=old[i]})}
});
