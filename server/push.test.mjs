import test from 'node:test';
import assert from 'node:assert/strict';
import {handlePush,validEndpoint,validSubscription,memberCookie,installationCookie,safePayload} from './push.mjs';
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
 const row={id:'11111111-1111-4111-8111-111111111111',job_id:'22222222-2222-4222-8222-222222222222',title:'Komisi',body:'Buka member area',destination:'komisi',endpoint,p256dh,auth,device_version:'1'.repeat(64)};
 assert.equal(safePayload({...row,destination:'https://evil.test'}),null);
 assert.equal((await call('worker',{ticket:'bad'})).code,403);
 const finishes=[];
 const r=await call('worker',{ticket:'f'.repeat(64)},{},async(url,opts)=>{
  const a=JSON.parse(opts.body);if(a.op==='claim')return Response.json({deliveries:[row,{...row,id:'33333333-3333-4333-8333-333333333333',endpoint:'https://web.push.apple.com/gone'}]});
  if(a.op==='validate_member'){assert.equal(a.data.device_version,row.device_version);return Response.json({ok:true});}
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
test('visitor registration requires installed or explicit browser consent and is cookie-scoped',async()=>{
 const noMember={headers:{cookie:''}};
 assert.equal((await call('visitor-register',{stage:'paid',installed:true,notice:true},noMember)).code,400);
 assert.equal((await call('visitor-register',{stage:'lp',installed:false,notice:true},noMember)).code,400);
 assert.equal((await call('visitor-register',{stage:'lp',installed:true},noMember)).code,400);
 assert.equal((await call('visitor-register',{stage:'lp',installed:true,notice:true},{headers:{cookie:'',origin:'https://evil.invalid'}})).code,403);
 const r=await call('visitor-register',{stage:'contest',installed:true,notice:true,registration_id:'other',token:'f'.repeat(64)},noMember,async(url,opts)=>{
  assert(url.endsWith('/rpc/autojualan_push_visitor'));const d=JSON.parse(opts.body);
  assert.match(d.token,/^[0-9a-f]{64}$/);assert.notEqual(d.token,'f'.repeat(64));assert.equal(d.secret,null);
  assert.deepEqual(d.data,{stage:'contest',installed:true,notice:true});return Response.json({status:'ok',stage:'contest',active:false,retired:false,visitorEligible:true});
 });
 assert.deepEqual(r.body,{ok:true,stage:'contest',active:false,retired:false,visitorEligible:true});
 assert.match(r.headers['Set-Cookie'],/^__Host-aj_installation=[a-f0-9]{64}; Path=\/; Max-Age=15552000; HttpOnly; Secure; SameSite=Lax$/);
 const cookie=r.headers['Set-Cookie'].split(';')[0],token=installationCookie(cookie);
 assert.equal(installationCookie(cookie+'; '+cookie),null);
 const registered=await call('visitor-register',{stage:'lp',installed:true,notice:true},{headers:{cookie:'manasik_registration='+'a'.repeat(64)+'; '+cookie}},async(url,opts)=>{
  const d=JSON.parse(opts.body);assert.equal(d.token,token);assert.equal(d.secret,'a'.repeat(64));return Response.json({status:'ok',stage:'free',retired:true,active:false,visitorEligible:false});
 });
 assert.equal(registered.body.stage,'free');assert.equal(registered.body.retired,true);assert.equal(registered.body.visitorEligible,false);
});
test('visitor push requires consent, installed cookie and provider validation; status/revoke use cookie',async()=>{
 const cookie='__Host-aj_installation='+'b'.repeat(64),opts={headers:{cookie}};
 assert.equal((await call('visitor-config',{},{headers:{cookie:''}})).code,403);
 assert.deepEqual((await call('visitor-disable',{},{headers:{cookie:''}})).body,{active:false,visitorEligible:false});
 assert.equal((await call('visitor-enable',{endpoint,p256dh,auth,consent:false},opts)).code,400);
 assert.equal((await call('visitor-enable',{endpoint:'https://example.net/evil',p256dh,auth,consent:true},opts)).code,400);
 const res=await call('visitor-enable',{endpoint,p256dh,auth,consent:true,registration_id:'other'},opts,async(url,options)=>{
  const d=JSON.parse(options.body);assert.equal(d.token,'b'.repeat(64));assert.equal(d.secret,null);
  assert.deepEqual(d.data,{endpoint,p256dh,auth,consent:true});return Response.json({status:'ok',active:true});
 });assert.deepEqual(res.body,{active:true});
 assert.equal((await call('visitor-enable',{endpoint,p256dh,auth,consent:true},opts,async()=>Response.json({status:'conflict'}))).code,409);
 assert.equal((await call('visitor-enable',{endpoint,p256dh,auth,consent:true},opts,async()=>Response.json({status:'limit'}))).code,429);
 const off=await call('visitor-disable',{},opts,async(url,options)=>{
  assert.deepEqual(JSON.parse(options.body).data,{});return Response.json({status:'ok',active:false,visitorEligible:true});
 });assert.deepEqual(off.body,{active:false,visitorEligible:true});
 const stale=await call('visitor-disable',{endpoint},opts,async()=>Response.json({status:'ok',active:false,visitorEligible:false}));assert.deepEqual(stale.body,{active:false,visitorEligible:false});
 const unknown=await call('visitor-disable',{endpoint},opts,async()=>Response.json({status:'ok',active:false}));assert.deepEqual(unknown.body,{active:false,visitorEligible:false});
 const status=await call('visitor-status',{endpoint},opts,async()=>Response.json({status:'ok',active:false,visitorEligible:true}));assert.deepEqual(status.body,{active:false,visitorEligible:true});
 const boundStatus=await call('visitor-status',{endpoint},opts,async()=>Response.json({status:'ok',active:false,visitorEligible:false}));assert.deepEqual(boundStatus.body,{active:false,visitorEligible:false});
 const member=await call('enable',{endpoint,p256dh,auth,consent:true,install_token:'e'.repeat(64)},{headers:{cookie:'manasik_registration='+'a'.repeat(64)+'; '+cookie}},async(url,options)=>{
  const d=JSON.parse(options.body);assert.equal(d.data.install_token,'b'.repeat(64));return Response.json({status:'ok',active:true});
 });assert.equal(member.body.active,true);
});
test('worker validates guest claim before push, never allows private destinations for guests',async()=>{
 const row={id:'11111111-1111-4111-8111-111111111111',job_id:'22222222-2222-4222-8222-222222222222',title:'Info',body:'Promo program',destination:'contest',endpoint,p256dh,auth,delivery_type:'visitor',device_version:'2'.repeat(64)};
 assert.equal(safePayload({...row,destination:'komisi'}),null);
 assert.equal(safePayload({...row,delivery_type:'member'}),null);
 const revoked={...row,id:'33333333-3333-4333-8333-333333333333'};
 const finishes=[],sent=[];
 const r=await call('worker',{ticket:'f'.repeat(64)},{},async(url,opts)=>{
  const a=JSON.parse(opts.body);if(a.op==='claim')return Response.json({deliveries:[row,revoked]});
  if(a.op==='validate_visitor'){assert.equal(a.data.device_version,row.device_version);return Response.json({ok:a.data.id===row.id});}
  finishes.push(a.data);return Response.json({ok:true});
 },{sendNotification:async(sub,payload)=>{assert.equal(JSON.parse(payload).destination,'contest');sent.push(sub.endpoint);}});
 assert.deepEqual(r.body,{ok:true,accepted:1,failed:0,skipped:1});assert.equal(sent.length,1);
 assert.deepEqual(finishes.map(x=>x.state).sort(),['accepted','skipped']);assert(finishes.every(x=>x.delivery_type==='visitor'));
});

test('worker rejects stale member claims on account switch, opt-out, and invalid revision',async()=>{
 const row={id:'11111111-1111-4111-8111-111111111111',job_id:'22222222-2222-4222-8222-222222222222',title:'Komisi',body:'Info',destination:'komisi',endpoint,p256dh,auth,device_version:'1'.repeat(64)};
 const claims=[row,{...row,id:'33333333-3333-4333-8333-333333333333',device_version:'2'.repeat(64)},{...row,id:'44444444-4444-4444-8444-444444444444',device_version:'bad'}];
 const finishes=[],checks=[];
 const r=await call('worker',{ticket:'f'.repeat(64)},{},async(url,opts)=>{
  const a=JSON.parse(opts.body);if(a.op==='claim')return Response.json({deliveries:claims});
  if(a.op==='validate_member'){checks.push(a.data);return Response.json({ok:false});}
  finishes.push(a.data);return Response.json({ok:true});
 },{sendNotification:async()=>{throw Error('unexpected stale delivery');}});
 assert.deepEqual(r.body,{ok:true,accepted:0,failed:0,skipped:3});assert.equal(checks.length,2);assert(finishes.every(x=>x.state==='skipped'));
 assert.deepEqual(checks.map(x=>x.device_version).sort(),['1'.repeat(64),'2'.repeat(64)]);
});

test('browser visitor opt-in needs affirmative consent and member association never creates a device',async()=>{
 const guest={headers:{cookie:''}};
 assert.equal((await call('visitor-register',{stage:'lp',installed:false,notice:true,consent:false},guest)).code,400);
 assert.equal((await call('visitor-register',{stage:'lp',installed:false,notice:true,associate:true},guest)).code,403);
 const join=await call('visitor-register',{stage:'lp',installed:false,notice:true,consent:true,registration_id:'other'},guest,async(url,opts)=>{
  const d=JSON.parse(opts.body);assert.equal(d.secret,null);assert.match(d.token,/^[a-f0-9]{64}$/);assert.deepEqual(d.data,{stage:'lp',installed:false,notice:true,consent:true});
  return Response.json({status:'ok',stage:'lp',active:false,visitorEligible:true});
 });assert.equal(join.code,200);
 const token=installationCookie(join.headers['Set-Cookie']);
 const noDevice=await call('visitor-register',{stage:'lp',installed:false,notice:true,associate:true});
 assert.equal(noDevice.code,200);assert.equal(noDevice.body.associated,false);assert.equal(noDevice.headers['Set-Cookie'],undefined);
 const linked=await call('visitor-register',{stage:'lp',installed:false,notice:true,associate:true},{headers:{cookie:'manasik_registration='+'a'.repeat(64)+'; __Host-aj_installation='+token}},async(url,opts)=>{
  const d=JSON.parse(opts.body);assert.equal(d.token,token);assert.equal(d.secret,'a'.repeat(64));assert.deepEqual(d.data,{stage:'lp',installed:false,notice:true,associate:true});return Response.json({status:'ok',stage:'paid',active:false,retired:true,visitorEligible:false});
 });assert.equal(linked.code,200);assert.equal(linked.body.retired,true);assert.equal(linked.body.visitorEligible,false);
});
