import test from 'node:test';
import assert from 'node:assert/strict';
import {handlePush,validEndpoint,validSubscription,memberCookie,safePayload} from './push.mjs';
const env={VITE_SUPABASE_URL:'https://example.supabase.co',VITE_SUPABASE_PUBLISHABLE_KEY:'test',HAJJI_TICKET_GATEWAY:'x'.repeat(64),AUTOJUALAN_PUSH_VAPID_PUBLIC_KEY:'public',AUTOJUALAN_PUSH_VAPID_PRIVATE_KEY:'secret'};
const host='autojualan.biz.id',endpoint='https://fcm.googleapis.com/fcm/send/example',p256dh='A'.repeat(87),auth='A'.repeat(22);
function reply(){return {headers:{},setHeader(k,v){this.headers[k]=v;},status(n){this.code=n;return this;},json(body){this.body=body;return this;}};}
async function call(action,body,options={},transport=async()=>{throw Error('unexpected upstream');},sender={sendNotification:async()=>{throw Error('unexpected push');}}){
 const res=reply();await handlePush({url:'/api/push?action='+action,method:'POST',headers:{host,origin:'https://'+host,'content-type':'application/json',cookie:'manasik_registration='+'a'.repeat(64),...options.headers},body,...(options.method?{method:options.method}:{})},res,env,transport,sender);return res;
}
test('only real HTTPS push provider hosts, not arbitrary URLs or duplicate cookies',()=>{
 assert(validEndpoint(endpoint));assert(validEndpoint('https://web.push.apple.com/Qabc'));assert(validEndpoint('https://updates.push.services.mozilla.com/wpush/v2/abc'));
 for(const ep of ['https://fcm.googleapis.com.evil.test/a','http://fcm.googleapis.com/a','https://127.0.0.1/a','https://fcm.googleapis.com:81/a','https://user@fcm.googleapis.com/a','https://push.apple.com.evil.test/a'])assert.equal(validEndpoint(ep),false);
 assert(validSubscription({endpoint,p256dh,auth,consent:true}));assert(!validSubscription({endpoint,p256dh,auth,consent:false}));
 assert.equal(memberCookie('manasik_registration='+'a'.repeat(64)+'; manasik_registration='+'b'.repeat(64)),null);
});
test('member activation requires explicit consent and forwards no user-controlled owner id',async()=>{
 assert.equal((await call('enable',{endpoint,p256dh,auth,consent:false})).code,400);
 assert.equal((await call('enable',{endpoint,p256dh,auth,consent:true},{headers:{origin:'https://evil.invalid'}})).code,403);
 assert.equal((await call('enable',{endpoint,p256dh,auth,consent:true},{headers:{cookie:''}})).code,403);
 const res=await call('enable',{endpoint,p256dh,auth,consent:true,registration_id:'other'}, {},async(url,opts)=>{
  assert(url.endsWith('/rpc/autojualan_push_member'));
  const d=JSON.parse(opts.body);assert.equal(d.secret,'a'.repeat(64));assert.deepEqual(d.data,{endpoint,p256dh,auth,consent:true});
  return Response.json({status:'ok',active:true});
 });
 assert.deepEqual(res.body,{active:true});
 const denied=await call('enable',{endpoint,p256dh,auth,consent:true},{},async()=>Response.json({status:'denied'}));
 assert.equal(denied.code,403);
});
test('native worker requires lease and records provider acceptance/expired status without leaking keys',async()=>{
 const row={id:'11111111-1111-4111-8111-111111111111',job_id:'22222222-2222-4222-8222-222222222222',title:'Komisi',body:'Buka member area',destination:'komisi',endpoint,p256dh,auth};
 assert.equal(safePayload({...row,destination:'https://evil.test'}),null);
 assert.equal((await call('worker',{ticket:'bad'})).code,403);
 const finishes=[];
 const r=await call('worker',{ticket:'f'.repeat(64)},{},async(url,opts)=>{
  const a=JSON.parse(opts.body);if(a.op==='claim')return Response.json({deliveries:[row,{...row,id:'33333333-3333-4333-8333-333333333333',endpoint:'https://web.push.apple.com/gone'}]});
  finishes.push(a.data);return Response.json({ok:true});
 },{sendNotification:async(sub,payload,opts)=>{
  assert.equal(JSON.parse(payload).destination,'komisi');assert.equal(opts.vapidDetails.privateKey,'secret');
  if(sub.endpoint.includes('gone'))throw Object.assign(Error(),{statusCode:410});
 }});
 assert.deepEqual(r.body,{ok:true,accepted:1,failed:1});assert.deepEqual(finishes.map(x=>x.state).sort(),['accepted','expired']);
});
test('admin RPC denied in anonymous API, config returns public key only',async()=>{
 assert.equal((await call('admin',{})).code,400);
 assert.deepEqual((await call('config',{})).body,{publicKey:'public'});
});