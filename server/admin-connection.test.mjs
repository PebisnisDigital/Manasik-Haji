import test from 'node:test';
import assert from 'node:assert/strict';
import {adminConnection} from './admin-connection.mjs';

const base='https://example.supabase.co';
const env={VITE_SUPABASE_URL:base,VITE_SUPABASE_PUBLISHABLE_KEY:'test-publishable'};
async function call(body,transport,headers={},method='POST'){
 const res={headers:{},setHeader(k,v){this.headers[k]=v;},status(code){this.code=code;return this;},json(value){this.value=value;},end(){}};
 await adminConnection({method,headers:{host:'autojualan.biz.id',origin:'https://autojualan.biz.id','content-type':'application/json',cookie:'member-session',...headers},body},res,env,transport);
 assert.match(res.headers['Cache-Control'],/no-store/);
 return res;
}
test('admin connection forwards password only in JSON, and uses user authorization for account and dashboard',async()=>{
 const calls=[];
 const transport=async(url,init)=>{calls.push({url,...init});return Response.json({ok:true});};
 const path='/auth/v1/token?grant_type=password';
 assert.equal((await call({path,data:{email:' admin@example.invalid ',password:' fixture ',unused:'ignore'}},transport)).code,200);
 assert.equal(calls[0].url,base+path);
 assert.deepEqual(JSON.parse(calls[0].body),{email:'admin@example.invalid',password:' fixture '});
 assert.equal(calls[0].headers.cookie,undefined);
 assert.equal(calls[0].headers.apikey,'test-publishable');
 const headers={authorization:'Bearer mock-session'};
 await call({path:'/auth/v1/user'},transport,headers);
 assert.equal(calls[1].method,'GET');
 assert.equal(calls[1].headers.Authorization,headers.authorization);
 await call({path:'/rest/v1/rpc/hajji_sales_dashboard_admin',data:{p_days:1}},transport,headers);
 assert.equal(calls[2].method,'POST');
 assert.equal(calls[2].headers.Authorization,headers.authorization);
 assert.deepEqual(JSON.parse(calls[2].body),{p_days:1});
});
test('admin connection rejects unknown routes, missing session and incorrect origin',async()=>{
 let calls=0;const transport=async()=>{calls++;return Response.json({ok:true});};
 assert.equal((await call({path:'/auth/v1/user'},transport)).code,401);
 assert.equal((await call({path:'/other'},transport)).code,400);
 assert.equal((await call({path:'/auth/v1/user'},transport,{origin:'https://example.invalid'})).code,403);
 assert.equal(calls,0);
});
test('login distinguishes connectivity, invalid credentials and health without returning upstream details',async()=>{
 const login={path:'/auth/v1/token?grant_type=password',data:{email:'admin@example.invalid',password:'fixture'}};
 const rejected=await call(login,async()=>Response.json({error_code:'invalid_credentials'},{status:400}));
 assert.equal(rejected.code,400);assert.match(rejected.value.message,/tidak cocok/);
 const offline=await call(login,async()=>{throw Error('private details');});
 assert.equal(offline.code,503);assert.doesNotMatch(offline.value.message,/private details/);
 const health=await call(undefined,async()=>Response.json({name:'auth'}),{},'GET');
 assert.deepEqual(health.value,{ok:true});
});

// Run solely on the QA branch. Verify the deployed relay rejects a reserved
// non-account and never returns a session. No live credentials.
if(process.env.VERCEL_ENV==='preview'){
 test('production admin transport rejects a synthetic non-account',async()=>{
  const origin='https://autojualan.biz.id';
  const res=await fetch(origin+'/api/registration/admin-connection',{
   method:'POST',headers:{Origin:origin,'Content-Type':'application/json'},
   body:JSON.stringify({path:'/auth/v1/token?grant_type=password',data:{email:'qa-admin@example.invalid',password:'fixture'}}),
   signal:AbortSignal.timeout(20000),redirect:'error'
  });
  const data=await res.json().catch(()=>null);
  console.log('Admin transport:',res.status,data?.message==='Email atau password tidak cocok.'?'expected rejection':'unexpected',data?.message?.match(/kode [0-9]+/)?.[0]??'');
  assert.equal(res.status,400);
  assert.ok(data?.message==='Email atau password tidak cocok.');
  assert.ok(!data?.access_token);
 });
}
