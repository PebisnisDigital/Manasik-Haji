import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {affiliateSignupOperation,normalizeAffiliateInput} from './affiliate-signup.mjs';
const token='a'.repeat(64), cookie='b'.repeat(64);
const env={AUTOJUALAN_FREE_AFFILIATE_ENABLED:'1',VITE_SUPABASE_URL:'https://db.invalid',VITE_SUPABASE_PUBLISHABLE_KEY:'synthetic',HAJJI_TICKET_GATEWAY:'c'.repeat(64),AUTOJUALAN_AFFILIATE_RESEND_API_KEY:'synthetic',AUTOJUALAN_AFFILIATE_FROM:'test@example.invalid'};
const data={name:'Uji Saja',phone:'081234567890',email:'uji@example.invalid'};
function mock(responses,calls){
 return async (url,request)=>{calls.push({url,request,body:JSON.parse(request.body)});const next=responses.shift();assert.ok(next);return {ok:next.ok??true,json:async()=>next.body};};
}
test('normalizes WA and email, disallows client access assertions',()=>{
 assert.deepEqual(normalizeAffiliateInput({...data,email:' UJI@example.invalid '}),{name:'Uji Saja',phone:'6281234567890',email:'uji@example.invalid'});
 assert.equal(normalizeAffiliateInput({...data,status:'approved'}),null); assert.equal(normalizeAffiliateInput({...data,email:'bad'}),null);
});
test('disabled or email config missing: no network',async()=>{
 const impossible=()=>{throw Error('unexpected network');};
 assert.equal((await affiliateSignupOperation({op:'affiliate-signup',data,env:{},fetcher:impossible})).status,503);
 assert.equal((await affiliateSignupOperation({op:'affiliate-signup',data,env:{...env,AUTOJUALAN_AFFILIATE_FROM:''},fetcher:impossible})).status,503);
});
test('hash only to DB and token only to mail; public response generic',async()=>{
 const calls=[];const r=await affiliateSignupOperation({op:'affiliate-signup',data,ip:'synthetic-ip',env,random:()=>token,fetcher:mock([{body:{status:'send'}},{body:{id:'synthetic'}}],calls)});
 assert.deepEqual(r,{status:200,body:{ok:true,next:'/member-area?verify=affiliate'}});
 assert.equal(calls[0].body.token_hash,createHash('sha256').update(token).digest('hex')); assert.equal(JSON.stringify(calls[0].body).includes(token),false);
 assert.ok(calls[1].body.text.includes('#affiliate_token='+token)); assert.equal(calls[1].body.to[0],data.email);
 assert.equal(JSON.stringify(r).includes(token),false);
});
test('throttled is generic; no mail',async()=>{
 const calls=[];const r=await affiliateSignupOperation({op:'affiliate-signup',data,ip:'synthetic-ip',env,random:()=>token,fetcher:mock([{body:{status:'throttled'}}],calls)});
 assert.equal(r.status,200);assert.equal(calls.length,1);assert.equal(r.cookie,undefined);
});
test('mail error fails closed; no cookie or token',async()=>{
 const calls=[];const r=await affiliateSignupOperation({op:'affiliate-signup',data,ip:'synthetic-ip',env,random:()=>token,fetcher:mock([{body:{status:'send'}},{ok:false}],calls)});
 assert.equal(r.status,503);assert.equal(r.cookie,undefined);assert.equal(JSON.stringify(r).includes(token),false);
});
test('verify posts hash only; cookie returned to server adapter not body',async()=>{
 const calls=[];const r=await affiliateSignupOperation({op:'affiliate-verify',data:{token},env,ip:'synthetic-ip',fetcher:mock([{body:{status:'verified',secret:cookie}}],calls)});
 assert.equal(r.cookie,cookie);assert.deepEqual(r.body,{ok:true,next:'/member-area'});assert.equal(calls[0].body.token_hash,createHash('sha256').update(token).digest('hex'));assert.equal(JSON.stringify(r.body).includes(cookie),false);
});
test('denied/expired/replayed verification never creates cookie',async()=>{
 const r=await affiliateSignupOperation({op:'affiliate-verify',data:{token},env,ip:'synthetic-ip',fetcher:mock([{body:{status:'denied'}}],[])});
 assert.equal(r.status,400);assert.equal(r.cookie,undefined);
});
