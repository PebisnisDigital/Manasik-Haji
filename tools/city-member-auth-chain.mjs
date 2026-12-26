// Synthetic authentication chain test, no real network/DB/member action.
// Run on c0fdc215 checkout: node --experimental-strip-types /path/to/city-member-auth-chain.mjs /path/to/checkout
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {pathToFileURL} from 'node:url';
import path from 'node:path';
import vm from 'node:vm';
import {randomBytes} from 'node:crypto';

const root=path.resolve(process.argv[2]||process.cwd());
const load=p=>import(pathToFileURL(path.join(root,p)).href);
const {default:handler}=await load('api/registration/index.js');
const {default:middleware,readMemberCookie}=await load('middleware.js');
const {registrationStore}=await load('server/registration-store.mjs');
const {checkCityAccess}=await load('src/cityMemberAccess.ts');
const source=await readFile(path.join(root,'public/lp3-media/member-access.js'),'utf8');
const origin='https://manasik-haji-synthetic-jualdigital.vercel.app';
const host=new URL(origin).host;
const store=registrationStore(':memory:'); // local actual legacy store; gateway contract adapter below
const approved=store.create({name:'QA Synthetic Member',phone:'081234567890',program:'hajj',avatar:'female',consent:true});
store.claim(approved.secret,'Synthetic fixture only');store.approve(approved.registration.id);
const link=store.issueForId(approved.registration.id);
const pending=store.create({name:'QA Pending Member',phone:'081234567891',program:'umrah',avatar:'male',consent:true});
let suspended=false,unavailable=false;
const calls=[],blocked=[];
const envNames=['VITE_SUPABASE_URL','VITE_SUPABASE_PUBLISHABLE_KEY','HAJJI_TICKET_GATEWAY','VERCEL_ENV'];
const oldEnv=Object.fromEntries(envNames.map(k=>[k,process.env[k]]));
Object.assign(process.env,{VITE_SUPABASE_URL:'https://isolated-gateway.invalid',VITE_SUPABASE_PUBLISHABLE_KEY:'synthetic-publishable',HAJJI_TICKET_GATEWAY:'synthetic-capability',VERCEL_ENV:'preview'});
const realFetch=globalThis.fetch;
const json=(obj,status=200)=>new Response(JSON.stringify(obj),{status,headers:{'Content-Type':'application/json'}});
const decorate=r=>r?{...r,access_suspended:r.id===approved.registration.id?suspended:false}:null;
// No external network: the actual Vercel handler and middleware both call this in-process gateway fixture.
// The local SQLite registration store handles token generation, digest, redemption and revocation.
globalThis.fetch=async (input,init)=>{
 const url=typeof input==='string'?input:input.url;
 if(url==='https://isolated-gateway.invalid/rest/v1/rpc/hajji_qris_gateway'){
  // Existing pending-registration GET may read the QRIS record. No creation, settlement or provider call.
  const req=JSON.parse(init.body);assert.equal(req.op,'get');assert.equal(req.k,'synthetic-capability');calls.push('qris-read');return json({qris:null});
 }
 if(url!=='https://isolated-gateway.invalid/rest/v1/rpc/hajji_ticket_gateway'){blocked.push(url);throw Error('Unexpected outbound request blocked');}
 assert.equal(init.method,'POST');
 assert.equal(init.headers.apikey,'synthetic-publishable');
 const req=JSON.parse(init.body);assert.equal(req.k,'synthetic-capability');calls.push(req.op);
 if(unavailable)return json({message:'Synthetic outage'},503);
 try{
  if(req.op==='redeem'){
   const result=store.redeem(req.data.token);
   return json({registration:decorate(result.registration),secret:result.secret});
  }
  if(req.op==='get')return json({registration:decorate(store.get(req.secret))});
  blocked.push('Unexpected op:'+req.op);throw Error('Unexpected gateway op');
 }catch(error){return json({message:error.message},400);}
};
const api=async (pathname,{method='GET',cookie='',body,requestOrigin=origin,contentType='application/json'}={})=>{
 let code=0,result=null;const headers=new Headers();
 const req={method,url:pathname,headers:{host,origin:requestOrigin,'content-type':contentType,cookie,'x-forwarded-for':'127.0.0.1'},body};
 const res={setHeader:(name,value)=>headers.set(name,value),status(n){code=n;return this;},json(v){result=v;return this;}};
 await handler(req,res);
 return {code,result,headers};
};
const gate=(url,cookie='')=>middleware(new Request(origin+url,{headers:{cookie}}));
const rewrite=r=>new URL(r.headers.get('x-middleware-rewrite')).pathname;
const check=async(cookie)=>checkCityAccess(async(input,options)=>{
 assert.equal(input,'/api/registration');assert.equal(options.credentials,'same-origin');assert.equal(options.cache,'no-store');
 const r=await api(input,{cookie});return json(r.result,r.code);
});
const tick=()=>new Promise(r=>setTimeout(r,15));
async function runActualAccessClient(hash,cookie=''){
 const buttons={};for(const id of ['accessTitle','accessStatus','accessRetry','accessBack'])buttons[id]={textContent:'',hidden:false,href:''};
 const browserLocation={origin,pathname:'/member-area',search:'?access=1',hash,replace(target){redirect=target;}};
 let redirect=null,tokenRemoved=false,apiCallCount=0;
 const context={document:{getElementById:id=>buttons[id]},location:browserLocation,history:{replaceState(_a,_b,url){assert.equal(url,'/member-area?access=1');tokenRemoved=true;browserLocation.hash='';}},URLSearchParams,AbortController,setTimeout,clearTimeout,Error,TypeError,JSON,
  async fetch(endpoint,options){
   // Actual client must strip fragment before sending any API request.
   if(hash)assert.equal(tokenRemoved,true);
   apiCallCount++;const r=await api(endpoint,{method:options.method,cookie,body:options.body});
   const issued=r.headers.get('set-cookie');
   if(issued){assert.match(issued,/; HttpOnly; Secure; SameSite=Strict; Path=\//);cookie=issued.split(';')[0];}
   return json(r.result,r.code);
  }
 };
 vm.runInNewContext(source,context,{filename:'actual-member-access.js'});
 for(let i=0;i<100&&!redirect&&!/(Akses belum bisa dibuka)/.test(buttons.accessTitle.textContent);i++)await tick();
 return{redirect,tokenRemoved,apiCallCount,cookie,title:buttons.accessTitle.textContent,status:buttons.accessStatus.textContent};
}
let total=0;const ok=name=>{total++;console.log('PASS',name)};
try{
 let r=await gate('/member-area?access=1');assert.equal(rewrite(r),'/akses-member.html');assert.match(r.headers.get('cache-control'),/no-store/);ok('public magic-link shell, no private 3D');
 r=await gate('/member-area');assert.equal(r.status,303);assert.equal(new URL(r.headers.get('location')).pathname,'/member-area');assert.equal(new URL(r.headers.get('location')).search,'?access=1');ok('anonymous protected entry rejects');
 const badClient=await runActualAccessClient('#token=invalid');assert.equal(badClient.tokenRemoved,true);assert.equal(badClient.apiCallCount,0);assert.equal(badClient.redirect,null);ok('actual fragment client strips invalid token and never calls API');
 const n=calls.length;const foreign=await api('/api/registration/redeem',{method:'POST',body:{token:link.token},requestOrigin:'https://different.invalid'});assert.equal(foreign.code,403);assert.equal(calls.length,n);ok('actual redeem rejects foreign origin before gateway');
 const invalid=await api('/api/registration/redeem',{method:'POST',body:{token:randomBytes(32).toString('hex')}});assert.equal(invalid.code,400);assert.equal(invalid.headers.get('set-cookie'),null);ok('actual API rejects valid-format unknown token');
 const good=await runActualAccessClient('#token='+link.token);assert.equal(good.tokenRemoved,true);assert.equal(good.redirect,'/member-area');assert.equal(good.apiCallCount,1);assert.match(good.cookie,/^manasik_registration=[a-f0-9]{64}$/);const session=good.cookie;ok('actual fragment client -> actual redeem handler -> fixture gateway -> Secure HttpOnly cookie -> canonical route');
 const direct=await api('/api/registration',{cookie:session});assert.equal(direct.code,200);assert.equal(direct.result.registration.id,approved.registration.id);assert.equal(Object.hasOwn(direct.result,'secret'),false);assert.equal(direct.headers.get('cache-control'),'no-store');ok('actual registration GET returns synthetic approved identity without secret');
 r=await gate('/member-area',session);assert.equal(rewrite(r),'/member-city.html');assert.match(r.headers.get('cache-control'),/no-store/);ok('actual middleware validates issued cookie and rewrites to city');
 const access=await check(session);assert.equal(access.status,'approved');assert.equal(access.member.id,approved.registration.id);ok('actual cityMemberAccess frontend predicate consumes real API response');
 r=await gate('/member-area?mode=praktis',session);assert.equal(rewrite(r),'/autojualan.html');ok('actual authorized legacy fallback route');
 r=await gate('/member-city.html',session);assert.equal(r.status,303);assert.equal(new URL(r.headers.get('location')).pathname,'/member-area');ok('direct city alias canonicalizes only authorized session');
 r=await gate('/member-area',session+'; '+session);assert.equal(r.status,303);assert.equal(readMemberCookie(new Request(origin,{headers:{cookie:session+'; '+session}})),null);ok('duplicate cookie fails closed');
 const pendingCookie='manasik_registration='+pending.secret;r=await gate('/member-area',pendingCookie);assert.equal(r.status,303);assert.equal((await check(pendingCookie)).status,'denied');ok('pending account does not acquire city access');
 suspended=true;r=await gate('/member-area',session);assert.equal(r.status,303);assert.equal((await check(session)).status,'denied');suspended=false;ok('suspended account loses access in middleware and frontend');
 unavailable=true;r=await gate('/member-area',session);assert.equal(r.status,503);assert.equal((await check(session)).status,'unavailable');unavailable=false;ok('gateway outage fails closed in middleware and frontend');
 store.revoke(approved.registration.id);r=await gate('/member-area',session);assert.equal(r.status,303);assert.equal((await check(session)).status,'denied');const revoked=await runActualAccessClient('#token='+link.token);assert.equal(revoked.redirect,null);assert.equal(revoked.cookie,'');ok('revoked magic link and derived session blocked');
 assert.deepEqual(blocked,[]);assert(calls.every(op=>['redeem','get','qris-read'].includes(op)));ok('no external requests, payment, scheduling, activation or production data');
 console.log('AUTH CHAIN PASS',total,'checks. Actual client + API + middleware + city predicate, local SQLite gateway fixture only; not actual production PostgREST or real member.');
}finally{
 globalThis.fetch=realFetch;store.close();
 for(const name of envNames){if(oldEnv[name]===undefined)delete process.env[name];else process.env[name]=oldEnv[name];}
}
