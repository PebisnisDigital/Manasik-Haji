import test from 'node:test';import assert from 'node:assert/strict';import handler from '../api/threads.js';
const names=['REPLIZ_ACCESS_KEY','REPLIZ_SECRET_KEY','VITE_SUPABASE_URL','VITE_SUPABASE_PUBLISHABLE_KEY','HAJJI_TICKET_GATEWAY'];
function fixture(t,{existing=false,missingSession=false,retry=false,ready=true}={}){
 const old=Object.fromEntries(names.map(k=>[k,process.env[k]]));for(const k of names)process.env[k]='test';process.env.VITE_SUPABASE_URL='https://db.invalid';
 const events=[],original=globalThis.fetch,id='a'.repeat(24);
 globalThis.fetch=async(url,opt)=>{url=String(url);if(url.startsWith('https://db.invalid')){const data=JSON.parse(opt.body);events.push(data.op);return Response.json(data.op==='auto-status'?{affiliate_ready:ready}:data.op==='status'?{status:'pending',platform:'threads',cancellable:true}:{});}
 if(url.includes('/threads/authorize?')){events.push('authorize');return Response.json({url:'https://threads.net/oauth/authorize?state=new'});}
 if(url.endsWith('/threads/connect')){events.push('provider-connect');return Response.json({accountId:id});}
 if(url.includes('/account?')){events.push('list');return Response.json({docs:existing?[{id}]:[],hasNextPage:false});}
 if(url.endsWith('/'+id)){events.push('verify');return Response.json({id,type:'threads',isConnected:true,username:'demo',tags:['HAJJI.DIGITAL']});}
 throw Error('Unexpected endpoint');};
 t.after(()=>{globalThis.fetch=original;for(const k of names)if(old[k]===undefined)delete process.env[k];else process.env[k]=old[k];});
 let status,body;const res={setHeader(){},status(n){status=n;return this},json(d){body=d;return this},send(d){body=d;return this}};
 const req={method:'POST',url:'/api/threads?action='+(retry?'start':'connect'),headers:{origin:'https://hajji.digital',host:'hajji.digital','content-type':'application/json',cookie:missingSession?'':'manasik_registration='+'b'.repeat(64)},body:retry?{consent:true,retry:true}:{state:'c'.repeat(64),code:'example-code'}};
 return {events,run:async()=>{await handler(req,res);return {status,body}}};
}
test('new account verified before connected status',async t=>{const f=fixture(t);assert.equal((await f.run()).body.status,'connected');assert.deepEqual(f.events,['claim','list','provider-connect','verify','finish']);});
test('existing workspace account is never assigned',async t=>{const f=fixture(t,{existing:true});assert.equal((await f.run()).status,409);assert.deepEqual(f.events,['claim','list','provider-connect','abort']);});
test('missing browser session fails before any provider operation',async t=>{const f=fixture(t,{missingSession:true});assert.equal((await f.run()).status,403);assert.deepEqual(f.events,[]);});
test('retry creates fresh authorize and cancels only pending session',async t=>{const f=fixture(t,{retry:true});assert.equal((await f.run()).body.status,'pending');assert.deepEqual(f.events,['auto-status','status','cancel-pending','start','authorize']);});

test('default affiliate codes block new OAuth before provider calls',async t=>{const f=fixture(t,{retry:true,ready:false});assert.equal((await f.run()).status,403);assert.deepEqual(f.events,['auto-status']);});
