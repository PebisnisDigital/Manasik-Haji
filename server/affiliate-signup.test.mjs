import {test} from 'node:test';
import assert from 'node:assert/strict';
import {affiliateSignupOperation,normalizeAffiliateInput} from './affiliate-signup.mjs';
const cookie='b'.repeat(64);
const env={AUTOJUALAN_CONTEST_DIRECT_SIGNUP_ENABLED:'1',VITE_SUPABASE_URL:'https://db.invalid',VITE_SUPABASE_PUBLISHABLE_KEY:'synthetic',HAJJI_TICKET_GATEWAY:'c'.repeat(64)};
const data={name:'Uji Saja',phone:'081234567890',email:'uji@example.invalid'};
function mock(responses,calls){
 return async (url,request)=>{calls.push({url,request,body:JSON.parse(request.body)});const next=responses.shift();assert.ok(next);return {ok:next.ok??true,json:async()=>next.body};};
}
test('normalizes WA and email, disallows client access assertions',()=>{
 assert.deepEqual(normalizeAffiliateInput({...data,email:' UJI@example.invalid '}),{name:'Uji Saja',phone:'6281234567890',email:'uji@example.invalid'});
 assert.equal(normalizeAffiliateInput({...data,status:'approved'}),null);assert.equal(normalizeAffiliateInput({...data,email:'bad'}),null);
});
test('feature default off, obsolete email verify never sends network',async()=>{
 const impossible=()=>{throw Error('unexpected network');};
 assert.equal((await affiliateSignupOperation({op:'affiliate-signup',data,env:{},fetcher:impossible})).status,503);
 assert.equal((await affiliateSignupOperation({op:'affiliate-verify',data:{token:'a'.repeat(64)},env,fetcher:impossible})).status,405);
});
test('new account registers only with protected RPC, no mail; raw secret stays in adapter',async()=>{
 const calls=[];const r=await affiliateSignupOperation({op:'affiliate-signup',data,ip:'synthetic-ip',env,fetcher:mock([{body:{status:'created',secret:cookie}}],calls)});
 assert.deepEqual(r,{status:200,body:{ok:true,next:'/affiliasi'},cookie});
 assert.equal(calls.length,1);assert.equal(calls[0].url,'https://db.invalid/rest/v1/rpc/autojualan_affiliate_register_auto');
 assert.deepEqual(calls[0].body.data,{name:'Uji Saja',phone:'6281234567890',email:'uji@example.invalid'});
 assert.equal(JSON.stringify(r.body).includes(cookie),false);
});
const paid={registration:{id:'HJ-ABCDEF123456',status:'approved',program:'hajj',access_suspended:false}};
const free={registration:{id:'HJ-ABCDEF123456',status:'affiliate_only',program:'affiliate_only',access_suspended:false},memberAreaAccess:'affiliate_only'};
test('paid and pending session holders join the separate contest product without issuing a new cookie',async()=>{
 for(const info of [paid,{registration:{...paid.registration,status:'pending'}},{registration:{...paid.registration,status:'reported'}}]){
  const next=info===paid?'/member-area':'/affiliasi';
  const calls=[];const r=await affiliateSignupOperation({op:'affiliate-signup',data,ip:'synthetic-ip',secret:cookie,env,fetcher:mock([{body:info},{body:{status:'registered',next}}],calls)});
  assert.deepEqual(r,{status:200,body:{ok:true,existing:true,next}});
  assert.equal(calls.length,2);assert.equal(calls[0].body.op,'get');
  if(info===paid)assert.equal(calls[1].body.op,'contest-enroll');
  else assert.ok(calls[1].url.endsWith('/autojualan_contest_invoice_entry'));
  assert.equal(calls[1].body.secret,cookie);assert.equal(calls[1].body.data.email,data.email);assert.equal(r.cookie,undefined);
 }
});
test('suspended, malformed or inconsistent roles never create or take over an existing account',async()=>{
 for(const info of [{registration:{...paid.registration,access_suspended:true}},{registration:free.registration},{...free,registration:{...free.registration,access_suspended:true}}]){
  const calls=[];const r=await affiliateSignupOperation({op:'affiliate-signup',data,ip:'synthetic-ip',secret:cookie,env,fetcher:mock([{body:info}],calls)});
  assert.equal(r.status,409);assert.equal(calls.length,1);assert.equal(calls[0].body.op,'get');assert.equal(r.cookie,undefined);
 }
 const calls=[];const r=await affiliateSignupOperation({op:'affiliate-signup',data,ip:'synthetic-ip',secret:'malformed',env,fetcher:mock([],calls)});
 assert.equal(r.status,409);assert.equal(calls.length,0);assert.equal(r.cookie,undefined);
});
test('pending enrollment rejects mismatching details without creating another account or bearer',async()=>{
 const calls=[];const r=await affiliateSignupOperation({op:'affiliate-signup',data,ip:'synthetic-ip',secret:cookie,env,fetcher:mock([{body:{registration:{...paid.registration,status:'pending'}}},{body:{status:'denied'}}],calls)});
 assert.equal(r.status,409);assert.equal(calls.length,2);assert.equal(r.cookie,undefined);
});
test('colliding known contact returns generic denial, never issues cookie',async()=>{
 const calls=[];const r=await affiliateSignupOperation({op:'affiliate-signup',data,ip:'synthetic-ip',env,fetcher:mock([{body:{status:'denied',secret:cookie}}],calls)});
 assert.equal(r.status,409);assert.equal(r.cookie,undefined);assert.equal(JSON.stringify(r.body).includes(cookie),false);
});
test('rate limit denies without cookie',async()=>{
 const r=await affiliateSignupOperation({op:'affiliate-signup',data,ip:'synthetic-ip',env,fetcher:mock([{body:{status:'limited'}}],[])});
 assert.equal(r.status,429);assert.equal(r.cookie,undefined);
});
test('malformed RPC secret or error is fail-closed',async()=>{
 for(const result of [{body:{status:'created',secret:'not-hex'}},{ok:false}]){
  const r=await affiliateSignupOperation({op:'affiliate-signup',data,ip:'synthetic-ip',env,fetcher:mock([result],[])});
  assert.equal(r.status,503);assert.equal(r.cookie,undefined);
 }
});

test('optional acquisition ref normalizes existing affiliate aliases; invalid input ignored',()=>{
 assert.deepEqual(normalizeAffiliateInput({...data,referral_code:' abc-123 '}),{name:'Uji Saja',phone:'6281234567890',email:'uji@example.invalid',referral_code:'ABC-123'});
 for(const referral_code of ['x','https://invalid.example',{},'A'.repeat(31),'../test']){
  assert.deepEqual(normalizeAffiliateInput({...data,referral_code}),{name:'Uji Saja',phone:'6281234567890',email:'uji@example.invalid'});
 }
 assert.equal(normalizeAffiliateInput({...data,referral_commission:2000}),null);
});
test('only acquisition code forwards through private signup RPC, not public response or payment fields',async()=>{
 const calls=[];const r=await affiliateSignupOperation({op:'affiliate-signup',data:{...data,referral_code:'abc-123'},ip:'synthetic-ip',env,fetcher:mock([{body:{status:'created',secret:cookie}}],calls)});
 assert.equal(r.status,200);assert.equal(calls.length,1);assert.equal(calls[0].body.data.referral_code,'ABC-123');
 assert.deepEqual(r.body,{ok:true,next:'/affiliasi'});
});
test('existing session forwards contest-only attribution to the idempotent enrollment RPC',async()=>{
 const calls=[];const r=await affiliateSignupOperation({op:'affiliate-signup',data:{...data,referral_code:'ABC-123'},ip:'synthetic-ip',secret:cookie,env,fetcher:mock([{body:paid},{body:{status:'registered',next:'/member-area'}}],calls)});
 assert.equal(r.body.existing,true);assert.equal(calls.length,2);assert.equal(calls[1].body.op,'contest-enroll');assert.equal(calls[1].body.data.referral_code,'ABC-123');assert.equal(r.cookie,undefined);
});
test('stale cookie can create a genuinely new account only via the protected duplicate-checking RPC',async()=>{
 const calls=[];const r=await affiliateSignupOperation({op:'affiliate-signup',data,ip:'synthetic-ip',secret:cookie,env,fetcher:mock([{body:{registration:null}},{body:{status:'created',secret:'d'.repeat(64)}}],calls)});
 assert.equal(r.status,200);assert.equal(r.cookie,'d'.repeat(64));assert.equal(calls.length,2);assert.equal(calls[0].body.op,'get');assert.equal(calls[1].url,'https://db.invalid/rest/v1/rpc/autojualan_affiliate_register_auto');
 const denied=await affiliateSignupOperation({op:'affiliate-signup',data,ip:'synthetic-ip',secret:cookie,env,fetcher:mock([{body:{registration:null}},{body:{status:'denied',secret:cookie}}],[])});
 assert.equal(denied.status,409);assert.equal(denied.cookie,undefined);
});

test('existing authenticated contest session is idempotent, never calls enrollment or issues a cookie',async()=>{
 const scopedPending={...free,registration:{...free.registration,status:'pending',program:'hajj'},contestRegistration:{status:'registered',product:'contest_50juta'}};
 for(const info of [free,scopedPending]){
  const calls=[];const r=await affiliateSignupOperation({op:'affiliate-signup',data,ip:'synthetic-ip',secret:cookie,env,fetcher:mock([{body:info}],calls)});
  assert.deepEqual(r,{status:200,body:{ok:true,existing:true,next:'/affiliasi',alreadySignedIn:true}});
  assert.equal(calls.length,1);assert.equal(calls[0].body.op,'get');assert.equal(r.cookie,undefined);
 }
});
