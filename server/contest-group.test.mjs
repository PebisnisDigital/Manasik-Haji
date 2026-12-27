import {test} from 'node:test';
import assert from 'node:assert/strict';
import {contestGroupRead,validContestGroupUrl} from './contest-group.mjs';
const invite='https://chat.whatsapp.com/AbCdEfGhIjKlMnOpQrStUv';
const env={VITE_SUPABASE_URL:'https://example.invalid',VITE_SUPABASE_PUBLISHABLE_KEY:'test-public',HAJJI_TICKET_GATEWAY:'test-cap'};
const response=d=>async()=>({ok:true,json:async()=>d});
test('strict sanitized invite accepts only exact https chat.whatsapp.com invite',()=>{
 assert.equal(validContestGroupUrl(invite),invite);
 for(const wrong of [null,undefined,{},'http://chat.whatsapp.com/AbCdEfGhIjKlMnOpQrStUv','https://chat.whatsapp.com.evil.test/AbCdEfGhIjKlMnOpQrStUv',invite+'?x=1',invite+'#x',invite+'/',invite+'\n','https://chat.whatsapp.com/short'])assert.equal(validContestGroupUrl(wrong),null);
});
test('public contest group read works without session and ignores private fields',async()=>{
 const ok=await contestGroupRead({env,fetcher:async(u,opts)=>{
  assert.equal(u,'https://example.invalid/rest/v1/rpc/autojualan_contest_access');
  assert.deepEqual(JSON.parse(opts.body),{k:'test-cap',op:'group',secret:'',ip:'',token:null});assert.equal(opts.cache,'no-store');
  return {ok:true,json:async()=>({status:'ok',url:invite,commission_percent:99,secret:'test-secret'})};
 }});
 assert.deepEqual(ok,{status:200,body:{url:invite}});
 for(const d of [{status:'ok',url:null},{status:'ok',url:'https://evil.test/'}])assert.deepEqual(await contestGroupRead({env,fetcher:response(d)}),{status:200,body:{url:null}});
 assert.deepEqual(await contestGroupRead({env,fetcher:response({status:'denied',url:invite})}),{status:503,body:{url:null}});
 assert.deepEqual(await contestGroupRead({env,fetcher:async()=>({ok:false})}),{status:503,body:{url:null}});
 assert.deepEqual(await contestGroupRead({env:{},fetcher:async()=>{throw Error('must not fetch')}}),{status:503,body:{url:null}});
});
