import test from 'node:test';
import assert from 'node:assert/strict';
import handler from '../api/threads.js';
import {appOrigin,isAppPost} from './autojualanDomain.js';

const headers = host => ({host,origin:'https://'+host,'content-type':'application/json; charset=utf-8'});
async function status(action,headers){
 const res={setHeader(){},status(code){this.code=code;return this},json(){}};
 await handler({method:'POST',url:'/api/threads?action='+action,headers,body:{}},res);
 return res.code;
}

for (const host of ['autojualan.biz.id','hajji.digital']) {
 test('isolates browser sessions on '+host,async()=>{
  const good=headers(host);
  assert.equal(appOrigin(host),good.origin);
  assert.ok(isAppPost({method:'POST',headers:good}));
  for (const action of ['admin-capacity','admin-bridge']) {
   assert.equal(await status(action,good),401);
   assert.equal(await status(action,{...good,origin:'https://outside.invalid'}),403);
  }
  const other=host==='hajji.digital'?'autojualan.biz.id':'hajji.digital';
  for (const action of ['bank-content','auto-status','start','admin-bridge','admin-capacity']) {
   assert.equal(await status(action,{...good,origin:headers(other).origin}),403);
  }
  assert.equal(await status('auto-worker',{host}),403); // valid ticket still required
 });
}
test('untrusted host, missing origin, GET and other content types are rejected',async()=>{
 const good=headers('autojualan.biz.id');
 for(const h of [headers('autojualan.biz.id.invalid'),{...good,origin:undefined},{...good,'content-type':'text/plain'}]){
  assert.equal(await status('auto-status',h),403);
 }
 assert.equal(isAppPost({method:'GET',headers:good}),false);
 assert.equal(appOrigin('untrusted.invalid'),null);
});

import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import {APP_ORIGIN,memberAccessUrl} from './autojualanDomain.js';
import registration from '../api/registration/index.js';
import {PUBLIC_APP_URL,handleQr,endpoint} from './buatqris.mjs';

const oldOrigin='https://hajji.digital';
const token='a'.repeat(64);
const fragment='#token='+token;
const canonical='https://autojualan.biz.id/akses-member.html';
const memberCanonical='https://autojualan.biz.id/member-area';
test('new links use the member entry and never include the token in a request URL',()=>{
 for(const base of [oldOrigin,APP_ORIGIN]){
  for(const from of ['./index.html',oldOrigin+'/akses-member.html',APP_ORIGIN+'/index.html',APP_ORIGIN+'/member-area']){
   const u=memberAccessUrl(from+'?access=1&next=ignore'+fragment,false,base);
   assert.equal(u.href,memberCanonical+'?access=1'+fragment);
   if(!from.endsWith('/member-area'))assert.equal(memberAccessUrl(from+'?access=resume'+fragment,true,base).href,canonical+'?access=resume'+fragment);
  }
 }
 assert.equal(memberAccessUrl('./index.html?access=1'+fragment,false,'http://localhost:5173').origin,'http://localhost:5173');
 for(const bad of ['https://external.invalid/index.html','//hajji.digital.example/index.html','https://name@hajji.digital/index.html','/admin.html']){
  assert.throws(()=>memberAccessUrl(bad+'?access=1'+fragment));
 }
 for(const bad of ['?access=1#token=bad','?access=1&access=resume'+fragment,'?access=resume'+fragment,'?access=1&token='+token]){
  assert.throws(()=>memberAccessUrl('/index.html'+bad));
 }
});

function mockGateway(t,fetcher){
 for (const name of ['VITE_SUPABASE_URL','VITE_SUPABASE_PUBLISHABLE_KEY','HAJJI_TICKET_GATEWAY']){
  const previous=process.env[name];
  process.env[name]=name==='VITE_SUPABASE_URL'?'https://db.invalid':'fixture';
  t.after(()=>{if(previous===undefined)delete process.env[name];else process.env[name]=previous;});
 }
 const old=globalThis.fetch;
 globalThis.fetch=fetcher;t.after(()=>{globalThis.fetch=old;});
}
test('registration magic-link and verified lookup issue the same new link from either host',async t=>{
 mockGateway(t,async url=>{
  assert.equal(url,'https://db.invalid/rest/v1/rpc/hajji_ticket_gateway');
  return Response.json({href:'./index.html?access=1'+fragment,secret:'b'.repeat(64),registration:{status:'approved'}});
 });
 for (const host of ['autojualan.biz.id','hajji.digital'])for(const action of ['magic-link','lookup']){
  const res={setHeader(){},status(n){this.code=n;return this},json(d){this.body=d}};
  await registration({method:'POST',headers:headers(host),url:'/api/registration/'+action,body:{}},res);
  assert.equal(res.code,200);assert.equal(res.body.secret,undefined);
  assert.equal(res.body.href,memberCanonical+'?access=1'+fragment);
 }
});

const entry=readFileSync(new URL('../public/lp3-media/member-access.js',import.meta.url),'utf8');
async function openLink(href,status){
 const moves=[],calls=[],history=[];
 vm.runInNewContext(entry,{
  location:Object.assign(new URL(href),{replace:u=>moves.push(u)}),history:{replaceState:(_,__,u)=>history.push(u)},
  URLSearchParams,document:{getElementById:()=>({})},
  fetch:async (url,request)=>{calls.push([url,request.method,request.body]);return Response.json(status&&typeof status==='object'?status:{registration:status===null?null:{status,program:'hajj',access_suspended:false}});}
 });
 await new Promise(resolve=>setImmediate(resolve));
 return {moves,calls,history};
}
test('legacy token crosses once by fragment only, redeems once and never creates an invoice',async()=>{
 for(const [query,status,action,landing] of [
  ['?access=resume','pending','resume','/?resume-payment=1'],
  ['?access=resume','reported','resume','/?resume-payment=1'],
  ['?access=1&tujuan=autojualan','approved','redeem','/member-area'],
  ['?access=1','approved','redeem','/member-area']
 ]){
  const old=await openLink(oldOrigin+'/akses-member.html'+query+fragment,status);
  assert.deepEqual(old.calls,[]);assert.deepEqual(old.moves,[query.includes('tujuan=autojualan')?memberCanonical+'?access=1'+fragment:canonical+query+fragment]);
  const current=await openLink(old.moves[0],status);
  assert.deepEqual(current.calls,[['/api/registration/'+action,'POST',JSON.stringify({token})]]);
  assert.deepEqual(current.moves,[landing]);
  assert.deepEqual(current.history,[query.includes('tujuan=autojualan')?'/member-area?access=1':'/akses-member.html'+query]);
 }
 const session=await openLink(oldOrigin+'/akses-member.html?tujuan=autojualan','approved');
 assert.deepEqual(session.calls,[['/api/registration','GET',undefined]]);
 assert.deepEqual(session.moves,['/member-area']);
 const missing=await openLink(oldOrigin+'/akses-member.html?tujuan=autojualan&other=private',null);
 assert.deepEqual(missing.calls,[['/api/registration','GET',undefined]]);
 assert.deepEqual(missing.moves,[canonical+'?tujuan=autojualan']);
 assert.deepEqual((await openLink(missing.moves[0],null)).moves,[]);
 for(const status of ['pending','reported'])assert.deepEqual((await openLink(oldOrigin+'/akses-member.html',status)).moves,[]);
 const bad=await openLink(oldOrigin+'/akses-member.html?access=1#token=bad','approved');
 assert.deepEqual(bad.moves,[]);assert.deepEqual(bad.calls,[]);
});

test('QRIS uses the production domain for app and callback with a simulated provider',async t=>{
 let fields;
 mockGateway(t,async(url,opts)=>{
  if(url===endpoint){
   fields=new URLSearchParams(opts.body);
   return Response.json({data:{transaction_id:'dummy',qr_url:'https://buatqris.site/qr',is_test:true}});
  }
  assert.equal(url,'https://db.invalid/rest/v1/rpc/hajji_qris_gateway');
  return Response.json(JSON.parse(opts.body).op==='reserve'?{amount:100000,id:'dummy',registration_id:'demo',config:{account_id:'dummy-account',secret_token:'dummy-token',qris_method:'default',test_mode:true}}:{qris:{}});
 });
 await handleQr('qris-create','fixture');
 assert.equal(PUBLIC_APP_URL,'https://autojualan.biz.id');
 assert.equal(fields.get('app_url'),PUBLIC_APP_URL);
 assert.equal(fields.get('callback_url'),PUBLIC_APP_URL+'/api/buatqris-webhook');
 assert.equal(fields.get('test'),'1');
});

test('member-area cannot be claimed as an affiliate short URL or coupon through registration API',async t=>{
 mockGateway(t,async ()=>{throw Error('Reserved alias must never reach gateway');});
 for(const code of ['MEMBER-AREA',' member-area ','AFFILIASI',' affiliasi '])for(const kind of ['affiliate','coupon']){
  const res={setHeader(){},status(n){this.code=n;return this},json(d){this.body=d}};
  await registration({method:'POST',headers:headers('autojualan.biz.id'),url:'/api/registration/affiliate-save',body:{code,kind}},res);
  assert.equal(res.code,400);
  assert.match(res.body.error,/dicadangkan/);
 }
});

test('official member-area Magic Link redeems once via body and only approved sessions open the district',async()=>{
 const href=memberCanonical+'?access=1'+fragment;
 const valid=await openLink(href,'approved');
 assert.deepEqual(valid.calls,[['/api/registration/redeem','POST',JSON.stringify({token})]]);
 assert.deepEqual(valid.moves,['/member-area']);
 assert.deepEqual(valid.history,['/member-area?access=1']);
 for(const status of [null,'pending','reported']){
  const notApproved=await openLink(href,status);assert.deepEqual(notApproved.moves,[]);
 }
 const bad=await openLink(memberCanonical+'?access=1#token=invalid','approved');
 assert.deepEqual(bad.calls,[]);assert.deepEqual(bad.moves,[]);
 const noToken=await openLink(memberCanonical+'?access=1',null);
 assert.deepEqual(noToken.calls,[['/api/registration','GET',undefined]]);
 assert.deepEqual(noToken.moves,[]);
});

test('explicit 3D intent survives cross-site cookie recovery and Magic Link redemption',async()=>{
 const game=memberCanonical+'?access=1&mode=3d';
 const active=await openLink(game,'approved');
 assert.deepEqual(active.calls,[['/api/registration','GET',undefined]]);
 assert.deepEqual(active.moves,['/member-area?mode=3d']);
 const redeemed=await openLink(game+fragment,'approved');
 assert.deepEqual(redeemed.calls,[['/api/registration/redeem','POST',JSON.stringify({token})]]);
 assert.deepEqual(redeemed.moves,['/member-area?mode=3d']);
 for(const status of [null,'pending','reported'])assert.deepEqual((await openLink(game,status)).moves,[]);
 const admin=await openLink(game,{memberAreaAccess:'admin',registration:null});
 assert.deepEqual(admin.moves,['/member-area?mode=3d']);
 const free=await openLink(game,{memberAreaAccess:'affiliate_only',registration:{status:'affiliate_only',program:'affiliate_only',access_suspended:false}});
 assert.deepEqual(free.moves,['/affiliasi']);
 const invalid=await openLink(game+'&mode=3d','approved');
 assert.deepEqual(invalid.moves,['/member-area']);
});
