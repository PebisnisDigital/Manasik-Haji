import {test} from 'node:test';
import assert from 'node:assert/strict';
import {contestGroupRead,validContestGroupUrl,contestAccessOperation,contestCookie} from './contest-group.mjs';
const invite='https://chat.whatsapp.com/AbCdEfGhIjKlMnOpQrStUv',secret='a'.repeat(64),token='b'.repeat(64);
const env={VITE_SUPABASE_URL:'https://example.invalid',VITE_SUPABASE_PUBLISHABLE_KEY:'test-public',HAJJI_TICKET_GATEWAY:'test-cap'};
const response=d=>async()=>({ok:true,json:async()=>d});
test('strict sanitized invite accepts only exact https chat.whatsapp.com invite',()=>{
 assert.equal(validContestGroupUrl(invite),invite);
 for(const wrong of [null,undefined,{},'http://chat.whatsapp.com/AbCdEfGhIjKlMnOpQrStUv','https://chat.whatsapp.com.evil.test/AbCdEfGhIjKlMnOpQrStUv',invite+'?x=1',invite+'#x',invite+'/',invite+'\n','https://chat.whatsapp.com/short'])assert.equal(validContestGroupUrl(wrong),null);
});
test('unauthenticated group read never fetches and duplicate session is rejected',async()=>{
 const never=async()=>{throw Error('unexpected fetch')};
 assert.deepEqual(await contestGroupRead({env,fetcher:never}),{status:401,body:{url:null}});
 assert.equal(contestCookie('manasik_registration='+secret),secret);
 for(const header of ['', 'manasik_registration=invalid', 'manasik_registration='+secret+'; manasik_registration='+secret])assert.equal(contestCookie(header),'');
});
test('registered group read forwards only current bearer and returns only invite',async()=>{
 const ok=await contestGroupRead({secret,env,fetcher:async(u,opts)=>{
  assert.equal(u,'https://example.invalid/rest/v1/rpc/autojualan_contest_access');
  assert.deepEqual(JSON.parse(opts.body),{k:'test-cap',op:'group',secret,ip:'',token:null});assert.equal(opts.cache,'no-store');
  return {ok:true,json:async()=>({status:'ok',url:invite,commission_percent:99,secret:'test-secret'})};
 }});
 assert.deepEqual(ok,{status:200,body:{url:invite}});
 for(const d of [{status:'ok',url:null},{status:'ok',url:'https://evil.test/'}])assert.deepEqual(await contestGroupRead({secret,env,fetcher:response(d)}),{status:200,body:{url:null}});
 assert.deepEqual(await contestGroupRead({secret,env,fetcher:response({status:'denied',url:invite})}),{status:403,body:{url:null}});
 assert.deepEqual(await contestGroupRead({secret,env,fetcher:async()=>({ok:false})}),{status:503,body:{url:null}});
});
test('issue strictly requires existing session; no contact or identity parameters',async()=>{
 assert.equal((await contestAccessOperation({op:'issue',env,fetcher:response({})})).status,401);
 assert.equal((await contestAccessOperation({op:'issue',secret,env,data:{email:'test@example.invalid'},fetcher:response({})})).status,400);
 const good=await contestAccessOperation({op:'issue',secret,env,fetcher:response({status:'issued',token,expires_at:'2027-01-26T00:00:00Z',secret})});
 assert.deepEqual(good,{status:200,body:{ok:true,href:'/member-area?access=1&affiliate=1#token='+token,expires_at:'2027-01-26T00:00:00Z'}});
 assert.equal((await contestAccessOperation({op:'issue',secret,env,fetcher:response({status:'denied'})})).status,403);
});
test('redeem valid token returns fresh cookie only; failed or expired is fail closed',async()=>{
 const good=await contestAccessOperation({op:'redeem',data:{token},env,fetcher:response({status:'redeemed',secret})});
 assert.deepEqual(good,{status:200,body:{ok:true,next:'/member-area'},cookie:secret});
 assert.equal((await contestAccessOperation({op:'redeem',data:{token:'bad'},env,fetcher:response({})})).status,400);
 assert.equal((await contestAccessOperation({op:'redeem',data:{token,member_id:'fake'},env,fetcher:response({})})).status,400);
 assert.equal((await contestAccessOperation({op:'redeem',data:{token},env,fetcher:response({status:'denied'})})).status,403);
 assert.equal((await contestAccessOperation({op:'redeem',data:{token},env,fetcher:response({status:'limited'})})).status,429);
});
