import test from 'node:test';
import assert from 'node:assert/strict';
import handler from '../api/registration/index.js';
const host='autojualan.biz.id',origin='https://'+host;
async function call(method,source=origin,type='application/json'){
 const reply={headers:{},setHeader(k,v){this.headers[k]=v},status(n){this.code=n;return this},json(value){this.body=value}};
 await handler({url:'/api/registration/logout',method,body:{},headers:{origin:source,host,'content-type':type}},reply);
 return reply;
}
test('logout only expires the browser registration cookie, even if the service is offline',async()=>{
 const res=await call('POST');assert.equal(res.code,200);assert.deepEqual(res.body,{signedOut:true});
 assert.match(res.headers['Set-Cookie'],/^manasik_registration=; HttpOnly; Secure; SameSite=Strict; Path=\/; Max-Age=0;/);
 assert.equal(res.headers['Cache-Control'],'no-store');
});
test('a link, a cross-origin form or a non-JSON post cannot sign the member out',async()=>{
 for(const [method,source,type] of [['GET',origin],['POST','https://example.invalid'],['POST',origin,'text/plain']]){
  const res=await call(method,source,type);
  assert.equal(res.code,method==='GET'?405:403);assert.equal(res.headers['Set-Cookie'],undefined);
 }
});
