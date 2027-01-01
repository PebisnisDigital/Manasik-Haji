import test from 'node:test';import assert from 'node:assert/strict';import handler from '../api/threads.js';
import {normalizeCapacity} from './autojualanCapacity.js';
const names=['REPLIZ_ACCESS_KEY','REPLIZ_SECRET_KEY','VITE_SUPABASE_URL','VITE_SUPABASE_PUBLISHABLE_KEY','HAJJI_TICKET_GATEWAY'];
function fixture(t,{existing=false,missingSession=false,retry=false,ready=true,quota=200,used=18,quotaError=false,host="autojualan.biz.id"}={}){
 const old=Object.fromEntries(names.map(k=>[k,process.env[k]]));for(const k of names)process.env[k]='test';process.env.VITE_SUPABASE_URL='https://db.invalid';
 const events=[],original=globalThis.fetch,id='a'.repeat(24);
 globalThis.fetch=async(url,opt)=>{url=String(url);if(url.startsWith('https://db.invalid')){const data=JSON.parse(opt.body);events.push(data.op);return Response.json(data.op==='auto-status'?{affiliate_ready:ready}:data.op==='status'?{status:'pending',platform:'threads',cancellable:true}:data.op==='capacity-wait'?{queued:true}:{});}
 if(url.endsWith('/account/count')){events.push('capacity');return quotaError?new Response('',{status:503}):Response.json({total:used,limit:quota,threads:12,whatsapp:5});}
 if(url.includes('/threads/authorize?')){const redirect=new URL(new URL(url).searchParams.get('redirect'));assert.equal(redirect.origin,'https://'+host);assert.equal(redirect.pathname,'/api/threads');assert.equal(redirect.searchParams.get('action'),'callback');assert.match(redirect.searchParams.get('flow'),/^[a-f0-9]{64}$/);events.push('authorize');return Response.json({url:'https://threads.net/oauth/authorize?state=new'});}
 if(url.endsWith('/threads/connect')){events.push('provider-connect');return Response.json({accountId:id});}
 if(url.includes('/account?')){events.push('list');return Response.json({docs:existing?[{id}]:[],hasNextPage:false});}
 if(url.endsWith('/'+id)){events.push('verify');return Response.json({id,type:'threads',isConnected:true,username:'demo',tags:['AUTOJUALAN.BIZ.ID']});}
 throw Error('Unexpected endpoint');};
 t.after(()=>{globalThis.fetch=original;for(const k of names)if(old[k]===undefined)delete process.env[k];else process.env[k]=old[k];});
 let status,body;const res={setHeader(){},status(n){status=n;return this},json(d){body=d;return this},send(d){body=d;return this}};
 const req={method:'POST',url:'/api/threads?action='+(retry?'start':'connect'),headers:{origin:'https://'+host,host,'content-type':'application/json',cookie:missingSession?'':'manasik_registration='+'b'.repeat(64)},body:retry?{consent:true,retry:true}:{state:'c'.repeat(64),code:'example-code'}};
 return {events,run:async()=>{await handler(req,res);return {status,body}}};
}
test('new account verified before connected status',async t=>{const f=fixture(t);assert.equal((await f.run()).body.status,'connected');assert.deepEqual(f.events,['claim','capacity','list','provider-connect','verify','finish']);});
test('existing workspace account is never assigned',async t=>{const f=fixture(t,{existing:true});assert.equal((await f.run()).status,409);assert.deepEqual(f.events,['claim','capacity','list','provider-connect','abort']);});
test('missing browser session fails before any provider operation',async t=>{const f=fixture(t,{missingSession:true});assert.equal((await f.run()).status,403);assert.deepEqual(f.events,[]);});
test('retry creates fresh authorize and cancels only pending session',async t=>{const f=fixture(t,{retry:true});assert.equal((await f.run()).body.status,'pending');assert.deepEqual(f.events,['auto-status','capacity','status','cancel-pending','start','authorize']);});

test('default affiliate codes block new OAuth before provider calls',async t=>{const f=fixture(t,{retry:true,ready:false});assert.equal((await f.run()).status,403);assert.deepEqual(f.events,['auto-status']);});

test('quota uses provider limit, warning thresholds, and clamps remaining',()=>{assert.equal(normalizeCapacity({total:18,limit:200}).remaining,182);assert.equal(normalizeCapacity({total:159,limit:200}).level,'normal');assert.equal(normalizeCapacity({total:160,limit:200}).level,'warning');assert.equal(normalizeCapacity({total:180,limit:200}).level,'critical');assert.equal(normalizeCapacity({total:200,limit:200}).level,'full');assert.equal(normalizeCapacity({total:201,limit:200}).remaining,0);assert.equal(normalizeCapacity({total:240,limit:250}).remaining,10);assert.throws(()=>normalizeCapacity({total:1}));});
test('full workspace queues member before OAuth',async t=>{const f=fixture(t,{retry:true,used:200});const r=await f.run();assert.equal(r.status,402);assert.match(r.body.error,/daftar tunggu/);assert.deepEqual(f.events,['auto-status','capacity','capacity-wait']);});
test('full during callback clears only the claimed connection',async t=>{const f=fixture(t,{used:200});assert.equal((await f.run()).status,402);assert.deepEqual(f.events,['claim','capacity','capacity-wait','abort']);});
test('quota outage does not start OAuth',async t=>{const f=fixture(t,{retry:true,quotaError:true});assert.equal((await f.run()).status,503);assert.deepEqual(f.events,['auto-status','capacity']);});

test('OAuth keeps pending legacy sessions on their issuing host',async t=>{const f=fixture(t,{retry:true,host:'hajji.digital'});assert.equal((await f.run()).body.status,'pending');assert.ok(f.events.includes('authorize'));});

import {createHash} from 'node:crypto';
function igFixture(t,{status=null,ready=true,existing=false,providerStatus=200,accountType='instagram',providerConnected=true,providerIdentity='ig-id-stable',badUrl=false,denyClaim=false,denyStart=false,quotaFull=false,origin='https://autojualan.biz.id',reconnectError=false,renewalPending=false,renewalMalformed=false}={}){
 const old=Object.fromEntries(names.map(k=>[k,process.env[k]])),original=globalThis.fetch,events=[];
 for(const k of names)process.env[k]='test';process.env.VITE_SUPABASE_URL='https://db.invalid';
 const aid='a'.repeat(24),state='c'.repeat(64),identity='instagram:'+createHash('sha256').update('ig-id-stable').digest('hex');
 const stored={platform:'instagram',status:'connected',account_id:aid,username:'demo',provider_identity:identity,targets:[]};
 let reconnected=false;
 globalThis.fetch=async(url,opt={})=>{
  url=String(url);const p=new URL(url),action=p.pathname;
  if(url.startsWith('https://db.invalid')){
   const b=JSON.parse(opt.body);events.push(b.op);if(b.data.platform==='instagram')assert.equal(b.data.platform,'instagram');
   if(b.op==='auto-status')return Response.json({affiliate_ready:ready});
   if(b.op==='status')return Response.json(status??stored);
   if(b.op==='start'&&denyStart)return Response.json({error:'Akun sudah terhubung'});
   if(['claim','ig-reconnect-claim'].includes(b.op)&&denyClaim)return Response.json({error:'Otorisasi invalid'});
   if(b.op==='ig-reconnect-claim')return Response.json({account_id:aid,identity});
   if(b.op==='finish'){assert.equal(b.data.identity,identity);assert.equal(b.data.account_id,aid);}
   if(b.op==='ig-reconnect-start'){assert.equal(b.data.identity,identity);assert.equal(b.data.account_id,aid);assert.equal(b.data.consent,true);}
   if(b.op==='ig-reconnect-finish'){assert.equal(b.data.identity,identity);assert.equal(b.data.account_id,aid);}
   if(b.op==='capacity-wait')return Response.json({queued:true});
   return Response.json({ok:true,status:b.op==='disconnect_begin'?'disconnecting':'none'});
  }
  if(p.pathname==='/public/schedule'){assert.equal(p.searchParams.get('accountIds[]'),aid);const status=p.searchParams.get('status');assert.ok(['pending','process'].includes(status));events.push('schedule-'+status);return Response.json(renewalMalformed?{}:{docs:renewalPending&&status==='pending'?[{id:'test'}]:[],hasNextPage:false});}
  if(p.pathname==='/public/account/count'){events.push('capacity');return Response.json({total:quotaFull?200:18,limit:200});}
  if(p.pathname==='/public/account/instagram/authorize'){
   const redirect=new URL(p.searchParams.get('redirect'));assert.equal(redirect.origin,'https://autojualan.biz.id');assert.equal(redirect.searchParams.get('action'),'ig-callback');assert.match(redirect.searchParams.get('flow'),/^[a-f0-9]{64}$/);
   events.push('ig-authorize');return Response.json({url:badUrl?'https://www.instagram.com.evil.test/oauth/authorize':'https://www.instagram.com/oauth/authorize?state=new'});
  }
  if(p.pathname==='/public/account'&&p.searchParams.has('page')){events.push('list');return Response.json({docs:existing?[{id:aid}]:[],hasNextPage:false});}
  if(p.pathname==='/public/account/instagram/connect'){events.push('ig-provider-connect');assert.deepEqual(JSON.parse(opt.body),{code:'example-code'});return Response.json({accountId:aid});}
  if(p.pathname==='/public/account/instagram/connect/'+aid){events.push('ig-provider-reconnect');assert.deepEqual(JSON.parse(opt.body),{code:'example-code'});if(reconnectError)return new Response('',{status:400});reconnected=true;return new Response(null,{status:204});}
  if(p.pathname==='/public/account/'+aid){events.push('verify');if(providerStatus!==200)return new Response('',{status:providerStatus});return Response.json({id:aid,type:accountType,generatedId:providerIdentity,isConnected:reconnected||providerConnected,username:'demo',tags:['AUTOJUALAN.BIZ.ID']});}
  throw Error('Unexpected endpoint: '+action);
 };
 t.after(()=>{globalThis.fetch=original;for(const k of names)if(old[k]===undefined)delete process.env[k];else process.env[k]=old[k];});
 const run=async(op,body={},cookie='manasik_registration='+'b'.repeat(64),method='POST')=>{
  let status,b;const headers={};const res={setHeader(k,v){headers[k]=v},status(n){status=n;return this},json(d){b=d;return this},send(d){b=d;return this}};
  await handler({method,url:'/api/threads?action='+op,headers:{host:'autojualan.biz.id',origin,'content-type':'application/json',cookie},body},res);return {status,body:b,headers};
 };
 return {events,run,aid,state,stored};
}
const igConsent={consent:true,return_to:'autojualan'};
const igCode={code:'example-code',state:'c'.repeat(64)};
test('Instagram start uses consent, affiliate readiness, capacity and member state before verified provider URL',async t=>{const f=igFixture(t);const r=await f.run('ig-start',igConsent);assert.equal(r.status,200);assert.equal(r.body.platform,'instagram');assert.equal(r.body.status,'pending');assert.match(r.body.lobby_flow,/^[a-f0-9]{64}$/);assert.deepEqual(f.events,['auto-status','capacity','start','ig-authorize']);});
test('Instagram rejects missing consent and cross-origin before database/provider',async t=>{const f=igFixture(t,{origin:'https://evil.invalid'});assert.equal((await f.run('ig-start',igConsent)).status,403);assert.deepEqual(f.events,[]);});
test('Instagram rejects absent member and consent',async t=>{const f=igFixture(t);assert.equal((await f.run('ig-start',igConsent,'')).status,403);assert.equal((await f.run('ig-start',{})).status,400);assert.deepEqual(f.events,[]);});
test('Instagram affiliate prerequisite and capacity preserve existing controls',async t=>{const f=igFixture(t,{ready:false});assert.equal((await f.run('ig-start',igConsent)).status,403);assert.deepEqual(f.events,['auto-status']);});
test('Instagram full workspace queues without authorization',async t=>{const f=igFixture(t,{quotaFull:true});assert.equal((await f.run('ig-start',igConsent)).status,402);assert.deepEqual(f.events,['auto-status','capacity','capacity-wait']);});
test('Instagram second platform denied before provider authorization',async t=>{const f=igFixture(t,{denyStart:true});assert.equal((await f.run('ig-start',igConsent)).status,403);assert.deepEqual(f.events,['auto-status','capacity','start']);});
test('Instagram rejects deceptive OAuth URL and cancels only its own pending flow',async t=>{const f=igFixture(t,{badUrl:true});assert.equal((await f.run('ig-start',igConsent)).status,503);assert.deepEqual(f.events,['auto-status','capacity','start','ig-authorize','cancel_unstarted']);});
test('Instagram callback finishes only after provider type, identity and connection verification',async t=>{const f=igFixture(t);const r=await f.run('ig-connect',igCode);assert.equal(r.status,200);assert.deepEqual(r.body,{status:'connected',platform:'instagram',username:'demo'});assert.deepEqual(f.events,['claim','capacity','list','ig-provider-connect','verify','finish']);});
test('Instagram denies a replayed/foreign claim before provider write',async t=>{const f=igFixture(t,{denyClaim:true});assert.equal((await f.run('ig-connect',igCode)).status,403);assert.deepEqual(f.events,['claim']);});
test('Instagram never adopts a workspace account already present before callback',async t=>{const f=igFixture(t,{existing:true});assert.equal((await f.run('ig-connect',igCode)).status,409);assert.deepEqual(f.events,['claim','capacity','list','ig-provider-connect','abort']);});
test('Instagram rejects mismatched provider type and never finishes ownership',async t=>{const f=igFixture(t,{accountType:'threads'});assert.equal((await f.run('ig-connect',igCode)).status,409);assert.deepEqual(f.events,['claim','capacity','list','ig-provider-connect','verify']);});
test('Instagram status fails closed on unverified provider',async t=>{const f=igFixture(t,{providerStatus:503});const r=await f.run('status');assert.equal(r.body.status,'disconnected');assert.equal(r.body.igReconnect,false);assert.equal(r.body.accountId,undefined);assert.equal(r.body.provider_identity,undefined);});
test('Instagram status exposes reconnect only for verified owned disconnected account',async t=>{const f=igFixture(t,{providerConnected:false});const r=await f.run('status');assert.equal(r.body.status,'disconnected');assert.equal(r.body.igReconnect,true);assert.equal(r.body.provider_identity,undefined);});
test('Instagram reconnect uses member-owned identity and fresh OAuth without consuming capacity',async t=>{const f=igFixture(t,{providerConnected:false});const r=await f.run('ig-reconnect-start',igConsent);assert.equal(r.body.status,'pending');assert.deepEqual(f.events,['status','verify','ig-reconnect-start','ig-authorize']);});
test('Instagram reconnect rejects foreign expected account before provider access',async t=>{const f=igFixture(t,{providerConnected:false});assert.equal((await f.run('ig-reconnect-start',{...igConsent,expected_account:'b'.repeat(24)})).status,409);assert.deepEqual(f.events,['status']);});
test('Instagram reconnect claim, provider exact owned account, identity recheck',async t=>{const f=igFixture(t,{providerConnected:false});const r=await f.run('ig-reconnect-connect',igCode);assert.equal(r.body.status,'connected');assert.deepEqual(f.events,['ig-reconnect-claim','verify','ig-provider-reconnect','verify','ig-reconnect-finish']);});
test('Instagram reconnect provider identity mismatch prevents write',async t=>{const f=igFixture(t,{providerConnected:false,providerIdentity:'different'});assert.equal((await f.run('ig-reconnect-connect',igCode)).status,409);assert.deepEqual(f.events,['ig-reconnect-claim','verify']);});
test('Instagram reconnect failure never changes ownership',async t=>{const f=igFixture(t,{providerConnected:false,reconnectError:true});assert.equal((await f.run('ig-reconnect-connect',igCode)).status,409);assert.deepEqual(f.events,['ig-reconnect-claim','verify','ig-provider-reconnect','ig-reconnect-finish']);});
test('Instagram connected alone does not permit publication or schedule calls',async t=>{const f=igFixture(t);assert.equal((await f.run('auto-activate',{consent:true,target_ids:['feed']})).status,409);assert.deepEqual(f.events,['status']);});
test('Instagram activation requires exact account, permission and verified provider identity',async t=>{const f=igFixture(t);const r=await f.run('auto-activate',{consent:true,ig_publication_consent:true,target_ids:['reels'],expected_account:f.aid});assert.equal(r.status,200);assert.deepEqual(f.events,['status','verify','auto-activate']);});
test('Instagram disconnect and cancellation require explicit confirmation',async t=>{const f=igFixture(t);assert.equal((await f.run('disconnect',{platform:'instagram',confirm:true})).status,400);assert.equal((await f.run('disconnect',{platform:'instagram',confirm:true,confirm_remove:true})).status,200);assert.deepEqual(f.events,['disconnect_begin']);});
test('Instagram callback cleans URL, keeps credentials local, and returns canonical member-area',async t=>{const f=igFixture(t);const r=await f.run('ig-callback',{},'','GET');assert.equal(r.status,200);assert.match(r.headers['Content-Security-Policy'],/frame-ancestors 'none'/);assert.match(r.body,/history\.replaceState/);assert.match(r.body,/\/member-area\?aktivasi=instagram/);assert.deepEqual(f.events,[]);});
test('Instagram ambiguous duplicate cookies fail before OAuth or reconnect writes',async t=>{const f=igFixture(t);const cookie='manasik_registration='+'b'.repeat(64)+'; manasik_registration='+'c'.repeat(64);assert.equal((await f.run('ig-connect',igCode,cookie)).status,403);assert.equal((await f.run('ig-reconnect-connect',igCode,cookie)).status,403);assert.equal((await f.run('disconnect',{platform:'instagram',confirm:true,confirm_remove:true},cookie)).status,403);assert.deepEqual(f.events,[]);});

const renewPayload=aid=>({consent:true,ig_publication_consent:true,target_ids:['reels'],expected_account:aid,renewal:true,renewal_campaign_ids:['11111111-1111-4111-8111-111111111111']});
test('renew checks provider pending and processing before owner-bound activation',async t=>{const f=igFixture(t);const r=await f.run('auto-activate',renewPayload(f.aid));assert.equal(r.status,200);assert.deepEqual(f.events,['status','verify','schedule-pending','schedule-process','auto-activate']);});
test('renew blocks outstanding pending jobs and ambiguous provider responses',async t=>{for(const opts of [{renewalPending:true},{renewalMalformed:true}]){await t.test(JSON.stringify(opts),async tt=>{const f=igFixture(tt,opts);const r=await f.run('auto-activate',renewPayload(f.aid));assert.equal(r.status,409);assert.ok(!f.events.includes('auto-activate'));});}});
test('renew requires bound current account and campaign IDs',async t=>{const f=igFixture(t);const r=await f.run('auto-activate',{...renewPayload(f.aid),renewal_campaign_ids:[]});assert.equal(r.status,409);assert.deepEqual(f.events,['status']);});
