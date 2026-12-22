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
