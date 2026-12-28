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

async function adminRequest({action='entry',originValue=origin,token='Bearer header.payload.signature',method='POST'}={}){
 const res={headers:{},setHeader(k,v){this.headers[k]=v},status(n){this.code=n;return this},json(value){this.body=value}};
 await handler({url:'/api/registration/admin-'+action,method,body:{id:'other-user',role:'admin'},headers:{origin:originValue,host,authorization:token,'content-type':'application/json'}},res);
 return res;
}
test('admin entry requires the admin API and never accepts a user-specified target or forwards the secret',async()=>{
 const original=global.fetch;
 const env={VITE_SUPABASE_URL:'https://example.invalid',VITE_SUPABASE_PUBLISHABLE_KEY:'test',HAJJI_TICKET_GATEWAY:'k'.repeat(64)};
 const before=Object.fromEntries(Object.keys(env).map(k=>[k,process.env[k]]));Object.assign(process.env,env);
 try{
  global.fetch=async()=>{throw Error('Unexpected request');};
  for(const [opts,code] of [[{token:''},401],[{method:'GET'},405],[{originValue:'https://other.invalid'},403]]){
   const r=await adminRequest(opts);assert.equal(r.code,code);assert.equal(r.headers['Set-Cookie'],undefined);
  }
  for(const [status,data,code] of [[403,{},403],[200,{access:'paid'},503],[200,{access:'other',secret:'a'.repeat(64)},503]]){
   global.fetch=async()=>Response.json(data,{status});
   const r=await adminRequest();assert.equal(r.code,code);assert.equal(r.headers['Set-Cookie'],undefined);
  }
  for(const access of ['paid','admin']){
   global.fetch=async(url,opts)=>{
    assert.equal(url,env.VITE_SUPABASE_URL+'/rest/v1/rpc/hajji_admin_member_entry');
    assert.deepEqual(JSON.parse(opts.body),{k:env.HAJJI_TICKET_GATEWAY,action:'open',current_secret:''});
    assert.equal(opts.headers.Authorization,'Bearer header.payload.signature');
    return Response.json({access,secret:'a'.repeat(64)});
   };
   const r=await adminRequest();assert.deepEqual(r.body,{ok:true});
   assert.match(r.headers['Set-Cookie'],/^manasik_registration=a{64}; HttpOnly; Secure; SameSite=Strict; Path=\/; Max-Age=28800$/);
  }
  for(const clear of [true,false]){
   global.fetch=async()=>Response.json({closed:true,clear});
   const r=await adminRequest({action:'exit'});assert.equal(r.code,200);
   assert.equal(Boolean(r.headers['Set-Cookie']),clear);
  }
 }finally{global.fetch=original;for(const [k,v] of Object.entries(before)){if(v===undefined)delete process.env[k];else process.env[k]=v;}}
});
