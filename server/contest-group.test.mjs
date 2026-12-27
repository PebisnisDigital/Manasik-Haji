import {test} from 'node:test';
import assert from 'node:assert/strict';
import {contestGroupRead,validContestGroupUrl} from './contest-group.mjs';
const invite='https://chat.whatsapp.com/AbCdEfGhIjKlMnOpQrStUv';
const env={VITE_SUPABASE_URL:'https://example.invalid',VITE_SUPABASE_PUBLISHABLE_KEY:'test-public'};
test('strict sanitized invite accepts only exact https chat.whatsapp.com invite',()=>{
 assert.equal(validContestGroupUrl(invite),invite);
 for(const wrong of [null,undefined,{},'http://chat.whatsapp.com/AbCdEfGhIjKlMnOpQrStUv','https://chat.whatsapp.com.evil.test/AbCdEfGhIjKlMnOpQrStUv',invite+'?x=1',invite+'#x',invite+'/',invite+'\n','https://chat.whatsapp.com/short'])assert.equal(validContestGroupUrl(wrong),null);
});
test('public read returns only sanitized URL, no admin fields or fallback',async()=>{
 const ok=await contestGroupRead(env,async(u,opts)=>{
  assert.equal(u,'https://example.invalid/rest/v1/rpc/autojualan_contest_group');
  assert.equal(opts.method,'POST');assert.equal(opts.body,'{}');assert.equal(opts.cache,'no-store');
  return {ok:true,json:async()=>({url:invite,commission_percent:99,secret:'test-secret'})};
 });
 assert.deepEqual(ok,{status:200,body:{url:invite}});
 for(const d of [{url:null},{url:'https://evil.test/'},{}])assert.deepEqual(await contestGroupRead(env,async()=>({ok:true,json:async()=>d})),{status:200,body:{url:null}});
 assert.deepEqual(await contestGroupRead(env,async()=>({ok:false})),{status:503,body:{url:null}});
 assert.deepEqual(await contestGroupRead({},async()=>{throw Error('must not fetch');}),{status:503,body:{url:null}});
});
