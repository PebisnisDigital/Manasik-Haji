import {test} from 'node:test';
import assert from 'node:assert/strict';
import middleware,{verifyMember,referralSlug,readMemberCookie} from '../middleware.js';

const cookie='manasik_registration='+('a'.repeat(64));
const request=(path,withCookie=true)=>new Request('https://autojualan.biz.id'+path,{headers:withCookie?{cookie}:{}});
const payload=(status,program,memberAreaAccess,access_suspended=false)=>({registration:{status,program,access_suspended},memberAreaAccess});
const free=payload('affiliate_only','affiliate_only','affiliate_only');
const paid=payload('approved','hajj','paid');
const env={VITE_SUPABASE_URL:'https://invalid.example',VITE_SUPABASE_PUBLISHABLE_KEY:'public',HAJJI_TICKET_GATEWAY:'cap'};
const mock=(data)=>async()=>({ok:true,json:async()=>data});

test('role verification rejects spoofed, pending, suspended and ambiguous identities',async()=>{
 for (const [role,body] of [
 ['affiliate_only',free],['approved',paid],['approved',payload('approved','umrah',undefined)],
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
  for(const path of ['/member-area','/member-area?mode=praktis']){
   const r=await middleware(request(path));assert.equal(r.headers.get('x-middleware-rewrite'),'https://autojualan.biz.id/member-city.html');
  }
  for(const path of ['/district','/bankkonten','/manasik','/hajj-adventure.html','/member-city.html','/member-lite','/member-area?demo=1']){
   const r=await middleware(request(path));assert.equal(r.status,303);assert.equal(r.headers.get('location'),'https://autojualan.biz.id/member-area');
  }
  const aff=await middleware(request('/affiliate.html'));assert.equal(aff.headers.get('location'),'https://autojualan.biz.id/affiliate.html?embedded=1&view=affiliate-free');
  const frame=await middleware(request('/affiliate.html?embedded=1&view=affiliate-free'));assert.equal(frame.headers.get('x-middleware-next'),'1');
  const contest=await middleware(request('/kontes',false));assert.equal(contest.headers.get('x-middleware-rewrite'),'https://autojualan.biz.id/kontes.html');
  const alias=await middleware(request('/daftar-affiliate',false));assert.equal(alias.headers.get('location'),'https://autojualan.biz.id/kontes');
  const waiting=await middleware(request('/member-area?verify=affiliate',false));assert.ok(waiting.headers.get('x-middleware-rewrite').includes('/akses-member.html'));
  assert.equal(referralSlug(new URL('https://autojualan.biz.id/kontes')),null);
  assert.equal(referralSlug(new URL('https://autojualan.biz.id/daftar-affiliate')),null);
  global.fetch=mock(paid);const existing=await middleware(request('/member-area?mode=praktis'));
  assert.equal(existing.headers.get('x-middleware-rewrite'),'https://autojualan.biz.id/autojualan.html?mode=praktis');
  assert.equal((await middleware(request('/bankkonten'))).headers.get('x-middleware-next'),'1');
  const denied=await middleware(request('/member-area',false));assert.equal(denied.headers.get('location'),'https://autojualan.biz.id/member-area?access=1');
 }finally{
  global.fetch=previous;for(const k of Object.keys(old)){if(old[k]===undefined)delete process.env[k];else process.env[k]=old[k];}
 }
});
