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
  const destination=new URL('https://autojualan.biz.id/affiliasi'),cityDestination=new URL('https://autojualan.biz.id/member-area');
  assert.equal(classify(destination).protected,true);
  assert.equal(referralSlug(destination),null);
  assert.equal(trafficTarget(destination),null);
  for(const path of ['/affiliasi','/affiliasi?view=jaringan','/affiliasi?mode=praktis&access=1','/affiliasi?embedded=1&embedded=1']){
   const r=await middleware(request(path));
   assert.equal(r.headers.get('x-middleware-rewrite'),'https://autojualan.biz.id/affiliate.html');
   assert.match(r.headers.get('cache-control'),/no-store/);
  }
  const embedded=await middleware(request('/affiliasi?embedded=1'));assert.equal(embedded.headers.get('x-middleware-rewrite'),'https://autojualan.biz.id/affiliate.html?embedded=1');
  const mixed=await middleware(request('/affiliasi?view=jaringan&embedded=1'));assert.equal(mixed.headers.get('x-middleware-rewrite'),'https://autojualan.biz.id/affiliate.html');
  const city=await middleware(request('/member-area'));assert.equal(city.headers.get('x-middleware-rewrite'),'https://autojualan.biz.id/member-city.html');assert.match(city.headers.get('cache-control'),/no-store/);
  for(const path of ['/member-area?mode=praktis','/member-area?view=commission','/member-area?aktivasi=1','/member-area?demo=1','/member-area?mitra=abc','/member-area?transfer=1']){
   const r=await middleware(request(path));assert.equal(r.status,303);assert.equal(r.headers.get('location'),cityDestination.href);assert.equal(r.headers.get('x-middleware-rewrite'),null);
  }
  for(const path of ['/member-area?access=1&kontes=1','/member-area?kontes=1']){
   const r=await middleware(request(path));assert.equal(r.headers.get('location'),'https://autojualan.biz.id/member-area?verify=affiliate');
  }
  for(const path of ['/district','/bankkonten','/manasik','/hajj-adventure.html','/member-city.html','/member-lite','/affiliate.html','/affiliate.html?embedded=1&view=affiliate-free','/affiliate.html?view=jaringan','/affiliate.html?view=commission','/bankkonten?admin=1','/admin.html','/studio.html','/account.html','/peserta.html','/materikulwa']){
   const r=await middleware(request(path));assert.equal(r.status,303);assert.equal(r.headers.get('location'),cityDestination.href);
  }
  const contest=await middleware(request('/50juta',false));assert.equal(contest.headers.get('x-middleware-rewrite'),'https://autojualan.biz.id/kontes.html');
  for(const path of ['/kontes','/daftar-affiliate'])assert.equal((await middleware(request(path,false))).headers.get('location'),'https://autojualan.biz.id/50juta');
  const magic=await middleware(request('/member-area?access=1&affiliate=1',false));assert.ok(magic.headers.get('x-middleware-rewrite').includes('/akses-member.html'));
  const waiting=await middleware(request('/member-area?verify=affiliate',false));assert.ok(waiting.headers.get('x-middleware-rewrite').includes('/akses-member.html'));
  assert.equal(referralSlug(new URL('https://autojualan.biz.id/kontes')),null);
  assert.equal(referralSlug(new URL('https://autojualan.biz.id/daftar-affiliate')),null);
  const anonymous=await middleware(request('/affiliasi',false));
  assert.equal(anonymous.headers.get('x-middleware-rewrite'),'https://autojualan.biz.id/akses-member.html');
  for(const body of [payload('pending','hajj','paid'),payload('approved','hajj','paid',true),payload('affiliate_only','affiliate_only','affiliate_only',true)]){
   global.fetch=mock(body);
   assert.equal((await middleware(request('/affiliasi'))).headers.get('x-middleware-rewrite'),'https://autojualan.biz.id/akses-member.html');
  }
  global.fetch=mock(pendingContest);
  assert.equal((await middleware(request('/affiliasi'))).headers.get('x-middleware-rewrite'),'https://autojualan.biz.id/affiliate.html');
  assert.equal((await middleware(request('/member-area'))).headers.get('x-middleware-rewrite'),'https://autojualan.biz.id/member-city.html');
  for(const path of ['/district','/bankkonten','/affiliate.html'])assert.equal((await middleware(request(path))).headers.get('location'),cityDestination.href);
  global.fetch=mock(paid);
  assert.equal((await middleware(request('/affiliasi?view=jaringan'))).headers.get('location'),'https://autojualan.biz.id/member-area');
  const existing=await middleware(request('/member-area?mode=praktis'));
  assert.equal(existing.headers.get('x-middleware-rewrite'),'https://autojualan.biz.id/autojualan.html?mode=praktis');
  assert.equal((await middleware(request('/bankkonten'))).headers.get('x-middleware-next'),'1');
  assert.equal((await middleware(request('/member-area'))).headers.get('x-middleware-rewrite'),'https://autojualan.biz.id/member-city.html');
  assert.equal((await middleware(request('/admin.html'))).headers.get('x-middleware-next'),'1');
  const denied=await middleware(request('/member-area',false));assert.equal(denied.headers.get('location'),'https://autojualan.biz.id/member-area?access=1');
  const contestDenied=await middleware(request('/member-area?kontes=1',false));assert.equal(contestDenied.headers.get('location'),'https://autojualan.biz.id/member-area?verify=affiliate');
 }finally{
  global.fetch=previous;for(const k of Object.keys(old)){if(old[k]===undefined)delete process.env[k];else process.env[k]=old[k];}
 }
});
