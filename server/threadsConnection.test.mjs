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
