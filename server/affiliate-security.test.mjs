import {test} from 'node:test';
import assert from 'node:assert/strict';
import middleware,{classify,trafficTarget,verifyMember,referralSlug,readMemberCookie} from '../middleware.js';

const cookie='manasik_registration='+('a'.repeat(64));
const request=(path,withCookie=true)=>new Request('https://autojualan.biz.id'+path,{headers:withCookie?{cookie}:{}});
const payload=(status,program,memberAreaAccess,access_suspended=false)=>({registration:{status,program,access_suspended},memberAreaAccess});
const free=payload('affiliate_only','affiliate_only','affiliate_only');
const paid=payload('approved','hajj','paid');
const pendingContest={...payload('pending','hajj','affiliate_only'),contestRegistration:{status:'registered',product:'contest_50juta'}};
const env={AUTOJUALAN_CONTEST_DIRECT_SIGNUP_ENABLED:'1',VITE_SUPABASE_URL:'https://invalid.example',VITE_SUPABASE_PUBLISHABLE_KEY:'public',HAJJI_TICKET_GATEWAY:'cap'};
const mock=(data)=>async()=>({ok:true,json:async()=>data});

test('role verification rejects spoofed, pending, suspended and ambiguous identities',async()=>{
 for (const [role,body] of [
 ['affiliate_only',free],['affiliate_only',pendingContest],['denied',payload('pending','hajj','affiliate_only')],['denied',{...pendingContest,registration:{...pendingContest.registration,access_suspended:true}}],['approved',paid],['approved',payload('approved','umrah',undefined)],
 ['denied',payload('affiliate_only','affiliate_only',undefined)],['denied',payload('affiliate_only','affiliate_only','paid')],
 ['denied',payload('affiliate_only','affiliate_only','affiliate_only',true)],['denied',payload('approved','affiliate_only','paid')],
 ['denied',payload('pending','hajj','paid')],['denied',{registration:null}]]) {
  assert.equal(await verifyMember('a'.repeat(64),env,mock(body)),role);
 }
 assert.equal(readMemberCookie(new Request('https://autojualan.biz.id/',{headers:{cookie:cookie+'; '+cookie}})),null);
 assert.equal(await verifyMember(null,env,mock(free)),'denied');
 assert.equal(await verifyMember('a'.repeat(64),{},mock(free)),'unavailable');
});
test('free role route allowlist and paid legacy behavior',async()=>{
 const previous=global.fetch; const old=Object.fromEntries(Object.keys(env).map(k=>[k,process.env[k]]));
 Object.assign(process.env,env);
 try{
  global.fetch=mock(free);
  const destination=new URL('https://autojualan.biz.id/affiliasi');
  assert.equal(classify(destination).protected,true);
  assert.equal(referralSlug(destination),null);
  assert.equal(trafficTarget(destination),null);
  const area=destination.origin+'/member-area';
  for(const path of ['/affiliasi','/affiliasi?mode=praktis&access=1','/affiliasi?embedded=1&embedded=1','/affiliate','/affiliate.html']){
   const r=await middleware(request(path));
   assert.equal(r.headers.get('location'),area+(path.startsWith('/affiliate')?'?legacy=affiliate':''));
   assert.match(r.headers.get('cache-control'),/no-store/);
  }
  for(const path of ['/affiliasi','/affiliate','/affiliate.html']){
   assert.equal((await middleware(request(path+'?view=jaringan&token=secret'))).headers.get('location'),area+'?view=jaringan'+(path==='/affiliasi'?'':'&legacy=affiliate'));
   assert.equal((await middleware(request(path+'?view=https://other.test'))).headers.get('location'),area+(path==='/affiliasi'?'':'?legacy=affiliate'));
  }
  for(const path of ['/member-area','/member-area?mode=3d','/member-area?view=commission','/member-area?aktivasi=1','/member-area?demo=1','/member-area?mitra=abc','/member-area?transfer=1']){
   const r=await middleware(request(path));assert.equal(r.headers.get('x-middleware-rewrite'),area+'.html');assert.match(r.headers.get('cache-control'),/no-store/);
  }
  for(const path of ['/member-area?access=1&kontes=1','/member-area?kontes=1']){
   const r=await middleware(request(path));assert.equal(r.headers.get('location'),destination.href);
  }
  for(const path of ['/district','/bankkonten?embedded=1','/bankkonten?jadwal=1','/bankkonten?admin=0&admin=1','/manasik','/hajj-adventure.html','/member-city.html','/member-lite','/affiliate.html?embedded=1&view=affiliate-free','/bankkonten?admin=1','/admin.html','/studio.html','/account.html','/peserta.html','/materikulwa']){
   const r=await middleware(request(path));assert.equal(r.status,303);assert.equal(r.headers.get('location'),destination.href);
  }
  for(const path of ['/bankkonten','/bankkonten.html']){
   const r=await middleware(request(path));assert.equal(r.headers.get('x-middleware-next'),'1');assert.match(r.headers.get('cache-control'),/no-store/);
   assert.notEqual((await middleware(request(path,false))).headers.get('x-middleware-next'),'1');
  }
  const contest=await middleware(request('/50juta',false));assert.equal(contest.headers.get('x-middleware-rewrite'),'https://autojualan.biz.id/kontes.html');
  for(const path of ['/kontes','/daftar-affiliate'])assert.equal((await middleware(request(path,false))).headers.get('location'),'https://autojualan.biz.id/50juta');
  const magic=await middleware(request('/member-area?access=1&affiliate=1',false));assert.equal(magic.headers.get('location'),destination.href);
  const waiting=await middleware(request('/member-area?verify=affiliate',false));assert.equal(waiting.headers.get('location'),destination.href);
  assert.equal(referralSlug(new URL('https://autojualan.biz.id/kontes')),null);
  assert.equal(referralSlug(new URL('https://autojualan.biz.id/daftar-affiliate')),null);
  const anonymous=await middleware(request('/affiliasi',false));
  assert.equal(anonymous.headers.get('x-middleware-rewrite'),'https://autojualan.biz.id/akses-member.html');
  for(const body of [payload('pending','hajj','paid'),payload('approved','hajj','paid',true),payload('affiliate_only','affiliate_only','affiliate_only',true)]){
   global.fetch=mock(body);
   assert.equal((await middleware(request('/affiliasi'))).headers.get('x-middleware-rewrite'),'https://autojualan.biz.id/akses-member.html');
  }
  global.fetch=mock(pendingContest);
  assert.equal((await middleware(request('/affiliasi'))).headers.get('location'),area);
  assert.equal((await middleware(request('/member-area'))).headers.get('x-middleware-rewrite'),area+'.html');
  for(const path of ['/district','/bankkonten?embedded=1','/bankkonten?jadwal=1','/affiliate.html?embedded=1'])assert.equal((await middleware(request(path))).headers.get('location'),destination.href);
  assert.equal((await middleware(request('/bankkonten'))).headers.get('x-middleware-next'),'1');
  global.fetch=mock(paid);
  const shell=await middleware(request('/affiliate?view=commission'));
  assert.equal(shell.headers.get('location'),area+'?view=commission&legacy=affiliate');
  assert.match(shell.headers.get('cache-control'),/no-store/);
  assert.equal(referralSlug(new URL('https://autojualan.biz.id/affiliate')),null);
  assert.equal((await middleware(request('/affiliasi?view=jaringan'))).headers.get('location'),area+'?view=jaringan');
  const existing=await middleware(request('/member-area?mode=praktis'));
  assert.equal(existing.headers.get('x-middleware-rewrite'),area+'.html');
  for(const mode of ['3d','praktis','lite']){
   const page=await middleware(request('/member-area?mode='+mode+'&aktivasi=instagram'));
   assert.equal(page.headers.get('x-middleware-rewrite'),mode==='3d'?'https://autojualan.biz.id/member-city.html':area+'.html');
  }
  for(const path of ['/member-lite','/member-lite.html','/member-city.html']){
   const page=await middleware(request(path));assert.equal(page.status,303);assert.equal(page.headers.get('location'),'https://autojualan.biz.id/member-area');
  }
  assert.equal((await middleware(request('/bankkonten'))).headers.get('x-middleware-next'),'1');
  assert.equal((await middleware(request('/member-area'))).headers.get('x-middleware-rewrite'),area+'.html');
  assert.equal((await middleware(request('/admin.html'))).headers.get('x-middleware-next'),'1');
  const denied=await middleware(request('/member-area',false));assert.equal(denied.headers.get('location'),'https://autojualan.biz.id/member-area?access=1');
  const contestDenied=await middleware(request('/member-area?kontes=1',false));assert.equal(contestDenied.headers.get('location'),destination.href);
 }finally{
  global.fetch=previous;for(const k of Object.keys(old)){if(old[k]===undefined)delete process.env[k];else process.env[k]=old[k];}
 }
});

test('Pak Haji routes verified members to Distrik and limits ticketless admins to preview',async()=>{
 const previous=global.fetch,old=Object.fromEntries(Object.keys(env).map(k=>[k,process.env[k]]));
 Object.assign(process.env,env);
 const preview='/district.html?board=preview',game='/district.html?board=magic';
 try{
  global.fetch=mock(paid);
  assert.equal((await middleware(request(game))).headers.get('x-middleware-next'),'1');
  global.fetch=mock({memberAreaAccess:'admin',registration:null});
  assert.equal((await middleware(request(preview))).headers.get('x-middleware-next'),'1');
  for(const path of [game,preview+'&transfer=1','/hajj-adventure.html']){
   assert.equal((await middleware(request(path))).headers.get('location'),'https://autojualan.biz.id/member-area');
  }
  global.fetch=mock(free);
  for(const path of [game,preview]){
   assert.equal((await middleware(request(path))).headers.get('location'),'https://autojualan.biz.id/affiliasi');
   assert.notEqual((await middleware(request(path,false))).headers.get('x-middleware-next'),'1');
  }
 }finally{
  global.fetch=previous;
  for(const [key,value] of Object.entries(old))if(value===undefined)delete process.env[key];else process.env[key]=value;
 }
});
