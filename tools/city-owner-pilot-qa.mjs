// Owner pilot isolated server integration and read-only gates (no real data).
// Run: node --experimental-strip-types /path/to/city-owner-pilot-qa.mjs /path/to/pilot-checkout
import assert from 'node:assert/strict';
import path from 'node:path';
import {pathToFileURL} from 'node:url';
import {readFile} from 'node:fs/promises';
const root=path.resolve(process.argv[2]||process.cwd()),load=p=>import(pathToFileURL(path.join(root,p)).href);
const {default:middleware}=await load('middleware.js');
const {default:ownerAccess}=await load('api/city-test/access.js');
const {default:registration}=await load('api/registration/index.js');
const {default:threads}=await load('api/threads.js');
const {pilotCookie,pilotRequested,pilotMarker,blockedPilotOperation}=await load('server/cityOwnerPilot.js');
const origin='https://autojualan.biz.id',host='autojualan.biz.id',ownerId='HJ-AAAAAAAAAAAA',otherId='HJ-BBBBBBBBBBBB';
const ownerSecret='a'.repeat(64),otherSecret='b'.repeat(64),ownerCookie='manasik_registration='+ownerSecret,otherCookie='manasik_registration='+otherSecret,marker='city_owner_pilot=1';
let owner={id:ownerId,status:'approved',access_suspended:false,program:'hajj',avatar:'female',name:'Synthetic Owner'};
const other={id:otherId,status:'approved',access_suspended:false,program:'umrah',avatar:'male',name:'Synthetic Other'};
const envNames=['CITY_OWNER_TEST_MEMBER_ID','VITE_SUPABASE_URL','VITE_SUPABASE_PUBLISHABLE_KEY','HAJJI_TICKET_GATEWAY','REPLIZ_ACCESS_KEY','REPLIZ_SECRET_KEY','VERCEL_ENV'];
const old=Object.fromEntries(envNames.map(k=>[k,process.env[k]]));Object.assign(process.env,{CITY_OWNER_TEST_MEMBER_ID:ownerId,VITE_SUPABASE_URL:'https://isolated-gateway.invalid',VITE_SUPABASE_PUBLISHABLE_KEY:'synthetic',HAJJI_TICKET_GATEWAY:'synthetic',VERCEL_ENV:'production'});delete process.env.REPLIZ_ACCESS_KEY;delete process.env.REPLIZ_SECRET_KEY;
let outage=false;const calls=[],unknown=[];const realFetch=globalThis.fetch;
const json=(body,status=200)=>new Response(JSON.stringify(body),{status,headers:{'content-type':'application/json'}});
globalThis.fetch=async(input,init)=>{
 const url=typeof input==='string'?input:input.url;const body=JSON.parse(init.body||'{}');
 if(!url.startsWith('https://isolated-gateway.invalid/rest/v1/rpc/')){unknown.push(url);throw Error('external request blocked');}
 assert.equal(body.k,'synthetic');calls.push({rpc:url.split('/').pop(),op:body.op});if(outage)return json({},503);
 const member=body.secret===ownerSecret?owner:body.secret===otherSecret?other:null;
 if(url.endsWith('hajji_ticket_gateway')){
  if(body.op==='get')return json({registration:member});
  if(['affiliate','affiliate-network','progress-get'].includes(body.op))return json({syntheticRead:true});
 }
 if(url.endsWith('hajji_threads_gateway')){
  if(body.op==='status')return json({status:'none'});
  if(body.op==='auto-status')return json({affiliate_ready:true,packages:[]});
  if(body.op==='bank-content')return json({items:[]});
 }
 unknown.push(body.op);throw Error('unexpected action blocked');
};
const gate=(p,cookie='',o=origin)=>middleware(new Request(o+p,{headers:{cookie}}));
const rewrite=r=>new URL(r.headers.get('x-middleware-rewrite')).pathname;
const api=async(h,p,cookie='',method='GET',requestHost=host)=>{
 let code,result;const headers=new Headers();
 const req={method,url:p,headers:{host:requestHost,origin:'https://'+requestHost,'content-type':'application/json',cookie,'x-forwarded-for':'127.0.0.1'},body:{}};
 const res={setHeader(n,v){headers.set(n,v)},status(c){code=c;return this},json(v){result=v;return this},send(v){result=v;return this}};
 await h(req,res);return{code,result,headers};
};
let checks=0;const ok=label=>{checks++;console.log('PASS',label)};
try{
 const normal=await gate('/member-area',ownerCookie);assert.equal(rewrite(normal),'/autojualan.html');assert.equal(normal.headers.get('set-cookie'),null);
 assert.equal(rewrite(await gate('/member-area',otherCookie)),'/autojualan.html');assert.equal(rewrite(await gate('/member-area?mode=praktis',ownerCookie)),'/autojualan.html');ok('ordinary canonical owner/other/practical remain existing production experience');
 assert.equal((await gate('/autojualan',ownerCookie)).status,410);assert.equal(rewrite(await gate('/member-area?access=1')),'/akses-member.html');ok('old direct retired route and public private-link shell unchanged');
 assert.equal((await gate('/member-area?uji-kota=1')).status,404);assert.equal((await gate('/member-area?uji-kota=1',marker)).status,404);assert.equal((await gate('/member-area?uji-kota=1',otherCookie)).status,404);assert.equal((await gate('/member-area?uji-kota=1',otherCookie+'; '+marker)).status,404);ok('anonymous, forged marker and different approved member cannot enter owner pilot');
 const current=owner;owner={...current,status:'pending'};assert.equal((await gate('/member-area?uji-kota=1',ownerCookie)).status,404);owner={...current,access_suspended:true};assert.equal((await gate('/member-area?uji-kota=1',ownerCookie)).status,404);owner=null;assert.equal((await gate('/member-area?uji-kota=1',ownerCookie)).status,404);owner=current;ok('pending/suspended/revoked owner denied');
 outage=true;assert.equal((await gate('/member-area?uji-kota=1',ownerCookie)).status,503);outage=false;ok('owner pilot fails closed during gateway outage');
 delete process.env.CITY_OWNER_TEST_MEMBER_ID;assert.equal((await gate('/member-area?uji-kota=1',ownerCookie)).status,404);process.env.CITY_OWNER_TEST_MEMBER_ID='wrong';assert.equal((await gate('/member-area?uji-kota=1',ownerCookie)).status,404);process.env.CITY_OWNER_TEST_MEMBER_ID=ownerId;ok('missing or malformed owner configuration denied');
 let result=await gate('/member-area?uji-kota=1',ownerCookie);assert.equal(rewrite(result),'/member-city.html');assert.match(result.headers.get('cache-control'),/no-store/);assert.match(result.headers.get('set-cookie'),/^city_owner_pilot=1; HttpOnly; Secure; SameSite=Strict; Path=\/; Max-Age=3600$/);ok('exact owner gate grants city and sets restrictive secure 1h marker');
 for(const suffix of ['?uji-kota=0','?uji-kota=1&uji-kota=1','?uji-kota=1&mode=praktis'])assert.equal(rewrite(await gate('/member-area'+suffix,ownerCookie)),'/autojualan.html');assert.equal(rewrite(await gate('/member-area?uji-kota=1&access=1',ownerCookie)),'/akses-member.html');assert.equal(rewrite(await gate('/member-area?uji-kota=1',ownerCookie,'https://manasik-haji-synthetic-jualdigital.vercel.app')),'/autojualan.html');ok('duplicate/wrong pilot flags, legacy mode and preview hosts cannot select pilot');
 result=await gate('/member-area',ownerCookie+'; '+marker);assert.equal(rewrite(result),'/autojualan.html');assert.match(result.headers.get('set-cookie'),/^city_owner_pilot=;.*Max-Age=0$/);result=await gate('/member-area?access=1',ownerCookie+'; '+marker);assert.equal(rewrite(result),'/akses-member.html');assert.match(result.headers.get('set-cookie'),/Max-Age=0/);ok('normal canonical and access shell clear pilot marker');
 assert.equal((await gate('/member-city.html',ownerCookie)).status,303);assert.equal(new URL((await gate('/member-city.html',ownerCookie)).headers.get('location')).pathname,'/member-area');ok('direct protected city URL cannot bypass pilot');
 for(const cookie of ['',marker,ownerCookie,otherCookie+'; '+marker,ownerCookie+'; '+ownerCookie+'; '+marker])assert.equal((await api(ownerAccess,'/api/city-test/access',cookie)).code,404);result=await api(ownerAccess,'/api/city-test/access',ownerCookie+'; '+marker);assert.equal(result.code,200);assert.deepEqual(result.result,{allowed:true});assert.match(result.headers.get('cache-control'),/no-store/);assert.equal((await api(ownerAccess,'/api/city-test/access',ownerCookie+'; '+marker,'POST')).code,404);assert.equal((await api(ownerAccess,'/api/city-test/access',ownerCookie+'; '+marker,'GET','preview.invalid')).code,404);ok('owner API checks marker, method, host, cookie uniqueness, exact identity; returns only allow boolean');
 owner={...current,access_suspended:true};assert.equal((await api(ownerAccess,'/api/city-test/access',ownerCookie+'; '+marker)).code,404);owner=null;assert.equal((await api(ownerAccess,'/api/city-test/access',ownerCookie+'; '+marker)).code,404);owner=current;outage=true;assert.equal((await api(ownerAccess,'/api/city-test/access',ownerCookie+'; '+marker)).code,503);outage=false;ok('owner API revalidation denies revocation, suspension, outage');
 const cookie=ownerCookie+'; '+marker;
 const registrationWrites=['create','report','magic-link','redeem','qris-create','qris-check','coupon','affiliate-request','affiliate-save','affiliate-withdraw','affiliate-bank-save','affiliate-proof','affiliate-notification-read','affiliate-follow-up','lookup','resume','progress-save','support-group','unexpected'];
 const threadsWrites=['auto-activate','auto-stop','start','connect','wa-start','wa-poll','wa-reconnect-start','wa-reconnect-poll','wa-reconnect-cancel','cancel-pending','threads-cancel-flow','disconnect','targets','admin-bridge','admin-capacity','auto-worker','callback','unexpected'];
 const before=calls.length;
 for(const op of registrationWrites){const pathname=op==='create'?'/api/registration':'/api/registration/'+op;assert.equal((await api(registration,pathname,cookie,'POST')).code,403,op);}
 for(const op of threadsWrites){assert.equal((await api(threads,'/api/threads?action='+op,cookie,op==='callback'?'GET':'POST')).code,403,op);}
 assert.equal(calls.length,before);ok('all 37 sampled writes/admin/worker/callback operations blocked BEFORE gateway/provider');
 for(const op of ['get','affiliate','affiliate-network','progress-get']){const pathname=op==='get'?'/api/registration':'/api/registration/'+op;assert.equal((await api(registration,pathname,cookie,op==='get'?'GET':'POST')).code,200,op);}
 for(const op of ['status','auto-status','bank-content'])assert.equal((await api(threads,'/api/threads?action='+op,cookie,'POST')).code,200,op);ok('existing scoped registration and status read operations still work, no provider mutation');
 assert.equal((await api(registration,'/api/registration',otherCookie)).code,200);assert.equal((await api(threads,'/api/threads?action=status',otherCookie,'POST')).code,200);ok('ordinary nonpilot read routes remain available');
 const shell=await readFile(path.join(root,'src/cityMember.ts'),'utf8'),menu=await readFile(path.join(root,'src/cityBusinessMenu.ts'),'utf8');
 assert.match(shell,/fetch\('\/api\/city-test\/access'/);assert.match(shell,/if\(!allowed\).*showAccessFailure\('denied'\)/);assert.match(shell,/openCityBusinessMenu\(host,view,\{readOnly:true\}\)/);assert.match(shell,/Game asli tidak dibuka dalam uji baca saja/);assert.doesNotMatch(shell,/mountCityActivation\(content/);
 assert.match(menu,/sandbox\.add\('allow-scripts','allow-same-origin'\)/);assert.match(menu,/frame\.allow=''/);assert.match(menu,/doc\.addEventListener\('click',block,true\)/);assert.match(menu,/doc\.addEventListener\('submit',block,true\)/);assert.match(menu,/stopImmediatePropagation/);assert.match(menu,/referrerPolicy='no-referrer'/);ok('read-only iframe and shell source defense: no activation or game launch, sandbox disallows form/popup/top navigation; interaction capture and referrer restriction');
 assert.deepEqual(unknown,[]);ok('zero unmodeled or external network requests');
 console.log('OWNER PILOT QA PASS',checks,'grouped checks; actual API handlers, middleware with synthetic Mock PostgREST; no production credentials or deployment.');
}finally{globalThis.fetch=realFetch;for(const k of envNames)if(old[k]===undefined)delete process.env[k];else process.env[k]=old[k];}
