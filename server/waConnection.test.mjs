import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import handler,{normalizeWaQr,normalizeWaIdentity} from '../api/threads.js';
const png='iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jRkYAAAAASUVORK5CYII=';
test('QR normalization accepts actual PNG and data URI, rejects URLs and non-image',()=>{assert.equal(normalizeWaQr(png),'data:image/png;base64,'+png);assert.equal(normalizeWaQr('data:image/png;base64,'+png),'data:image/png;base64,'+png);assert.equal(normalizeWaQr('https://example.com/qr'),'');assert.equal(normalizeWaQr('SGVsbG8='),'');});
async function scenario(action,{expired=false,scan_grace=false,connected=false,providerError=0,identity='',accountIdentity=identity,qrValue=png,existingIdentity='',reuseId=false,sessionGone=false,statusData=null,accountConnected=true,requestBody={consent:true},used=18,limit=200}={}){
 const original=globalThis.fetch,keys=['VITE_SUPABASE_URL','VITE_SUPABASE_PUBLISHABLE_KEY','HAJJI_TICKET_GATEWAY','REPLIZ_ACCESS_KEY','REPLIZ_SECRET_KEY'],old=keys.map(k=>process.env[k]);keys.forEach(k=>process.env[k]='fixture');process.env.VITE_SUPABASE_URL='https://db.test';let calls=[],statusTargetSaved=false;
 globalThis.fetch=async(url,opts)=>{if(String(url).startsWith('https://db.test')){const d=JSON.parse(opts.body);calls.push(d.op);if(d.op==='auto-status')return Response.json({affiliate_ready:true});if(d.op==='capacity-wait')return Response.json({queued:true});if(d.op==='targets'){assert.equal(d.data.expected_account,statusData?.account_id);assert.deepEqual(d.data.targets,[{id:'status',name:'Status WhatsApp',type:'status'}]);statusTargetSaved=true;return Response.json({ok:true,targets:d.data.targets});}if(d.op==='status')return Response.json(statusTargetSaved?{...statusData,targets:[{id:'status',name:'Status WhatsApp',type:'status'}]}:statusData??{status:'none'});if(d.op==='wa_get'&&sessionGone)return Response.json({status:'none',expired:true});if(d.op==='wa_get')return Response.json({token:'t'.repeat(160),expired,scan_grace});return Response.json({ok:true});}if(String(url).endsWith('/account/count')){calls.push('capacity');return Response.json({total:used,limit});}if(String(url).includes('/whatsapp/session')){calls.push('provider-session');if(opts.method==='POST'){assert.deepEqual(JSON.parse(opts.body),{});if(providerError)return new Response('',{status:providerError});return Response.json({token:'t'.repeat(160)});}return Response.json({isConnected:connected,qrcode:qrValue,generatedId:identity});}if(String(url).includes('/account?')){calls.push('list-accounts');return Response.json({docs:existingIdentity?[{id:'b'.repeat(24),type:'whatsapp',generatedId:existingIdentity}]:[],hasNextPage:false});}if(String(url).endsWith('/whatsapp/connect')){calls.push('provider-connect');return Response.json({accountId:(reuseId?'b':'c').repeat(24)});}if(String(url).endsWith('/account/'+'c'.repeat(24)))return Response.json({id:'c'.repeat(24),isConnected:accountConnected,type:'whatsapp',generatedId:accountIdentity});throw Error('unexpected provider');};
 const res={statusCode:0,data:null,setHeader(){},status(s){this.statusCode=s;return this;},json(d){this.data=d;return this;}};
 try{await handler({method:'POST',url:'/api/threads?action='+action,headers:{origin:'https://autojualan.biz.id',host:'autojualan.biz.id','content-type':'application/json',cookie:'manasik_registration='+'a'.repeat(64)},body:requestBody},res);return {calls,code:res.statusCode,data:res.data};}finally{globalThis.fetch=original;keys.forEach((k,i)=>old[i]===undefined?delete process.env[k]:process.env[k]=old[i]);}
}
test('WA starts with JSON body and persists token',async()=>{const r=await scenario('wa-start');assert.equal(r.code,200);assert.deepEqual(r.calls,['auto-status','capacity','start','provider-session','wa_store']);});
test('WA start failure clears only unstarted session',async()=>{const r=await scenario('wa-start',{providerError:429});assert.equal(r.code,429);assert.deepEqual(r.calls,['auto-status','capacity','start','provider-session','cancel_unstarted']);});
test('WA poll returns normalized QR',async()=>{const r=await scenario('wa-poll');assert.equal(r.code,200);assert.equal(r.data.qrcode,'data:image/png;base64,'+png);});
test('expired unscanned WA can restart; scanned session is preserved',async()=>{const a=await scenario('wa-poll',{expired:true});assert.equal(a.data.status,'none');assert.ok(a.calls.includes('wa_expire'));const b=await scenario('wa-poll',{expired:true,connected:true});assert.equal(b.data.scanned,true);assert.ok(!b.calls.includes('wa_expire'));});

test('normalizes device JID and LID without conflating identities',()=>{assert.equal(normalizeWaIdentity('123456789:2@s.whatsapp.net'),'123456789@s.whatsapp.net');assert.equal(normalizeWaIdentity('123456789_1:2@lid'),'123456789@lid');assert.equal(normalizeWaIdentity('123456789@c.us'),'123456789@s.whatsapp.net');assert.notEqual(normalizeWaIdentity('123456789@lid'),normalizeWaIdentity('123456789@s.whatsapp.net'));assert.equal(normalizeWaIdentity('123456789@g.us'),null);assert.equal(normalizeWaIdentity(''),null);});
test('scanned device suffix and provider normalized identity connect',async()=>{const r=await scenario('wa-poll',{connected:true,identity:'123456789:2@s.whatsapp.net',accountIdentity:'123456789@s.whatsapp.net'});assert.equal(r.data.status,'connected');assert.ok(r.calls.includes('finish'));});
test('LID with scanned grace can finish',async()=>{const r=await scenario('wa-poll',{connected:true,expired:true,scan_grace:true,identity:'123456789:2@lid',accountIdentity:'123456789@lid'});assert.equal(r.data.status,'connected');assert.ok(r.calls.includes('finish'));});
test('missing scanned identity waits without connecting',async()=>{const r=await scenario('wa-poll',{connected:true});assert.equal(r.data.identityPending,true);assert.ok(!r.calls.includes('provider-connect'));});
test('duplicate normalized identity blocked before provider mutation',async()=>{const r=await scenario('wa-poll',{connected:true,identity:'123456789:2@s.whatsapp.net',existingIdentity:'123456789@s.whatsapp.net'});assert.equal(r.code,409);assert.ok(!r.calls.includes('provider-connect'));});
test('existing provider account ID cannot be adopted across namespaces',async()=>{const r=await scenario('wa-poll',{connected:true,identity:'123456789@lid',existingIdentity:'123456789@s.whatsapp.net',reuseId:true});assert.equal(r.code,409);assert.ok(!r.calls.includes('finish'));});
test('mismatched identity rejected after provider connect',async()=>{const r=await scenario('wa-poll',{connected:true,identity:'123456789@lid',accountIdentity:'123456789@s.whatsapp.net'});assert.equal(r.code,503);assert.ok(!r.calls.includes('finish'));});

test('cancel-pending requires explicit confirmation and does not call Repliz',async()=>{const denied=await scenario('cancel-pending',{requestBody:{platform:'whatsapp'}});assert.equal(denied.code,400);assert.deepEqual(denied.calls,[]);const ok=await scenario('cancel-pending',{requestBody:{platform:'whatsapp',confirm:true}});assert.equal(ok.code,200);assert.deepEqual(ok.calls,['cancel-pending']);});
test('expired pending session already cleared is returned as none',async()=>{const r=await scenario('wa-poll',{sessionGone:true});assert.equal(r.code,200);assert.equal(r.data.status,'none');assert.deepEqual(r.calls,['wa_get']);});
test('activation checks provider connection before creating the package',async()=>{const statusData={status:'connected',platform:'whatsapp',account_id:'c'.repeat(24)};const good=await scenario('auto-activate',{statusData,requestBody:{consent:true,target_ids:['status']}});assert.equal(good.code,200);assert.deepEqual(good.calls,['status','auto-activate']);const bad=await scenario('auto-activate',{statusData,accountConnected:false,requestBody:{consent:true,target_ids:['status']}});assert.equal(bad.code,409);assert.deepEqual(bad.calls,['status']);});

test('full capacity queues new WhatsApp before creating QR',async()=>{const r=await scenario('wa-start',{used:200});assert.equal(r.code,402);assert.match(r.data.error,/daftar tunggu/);assert.deepEqual(r.calls,['auto-status','capacity','capacity-wait']);});
test('full capacity during scanned QR does not connect or claim account',async()=>{const r=await scenario('wa-poll',{connected:true,identity:'123456789@s.whatsapp.net',used:200});assert.equal(r.code,402);assert.ok(r.calls.includes('capacity-wait'));assert.ok(!r.calls.includes('wa_claim'));assert.ok(!r.calls.includes('provider-connect'));});

test('activation rejects retired WhatsApp group targets before creating package',async()=>{const statusData={status:'connected',platform:'whatsapp',account_id:'c'.repeat(24)};const r=await scenario('auto-activate',{statusData,requestBody:{consent:true,target_ids:['123@g.us']}});assert.equal(r.code,400);assert.deepEqual(r.calls,['status']);});

test('combined explicit consent restores empty WhatsApp Status target and creates only a new package',async()=>{const statusData={status:'connected',platform:'whatsapp',account_id:'c'.repeat(24),targets:[]};const r=await scenario('auto-activate',{statusData,requestBody:{consent:true,target_ids:['status'],expected_account:statusData.account_id,allow_status:true}});assert.equal(r.code,200);assert.deepEqual(r.calls,['status','targets','status','auto-activate']);});
test('combined activation cannot change permissions without confirmed account and explicit consent',async()=>{const statusData={status:'connected',platform:'whatsapp',account_id:'c'.repeat(24),targets:[]};for(const [requestBody,code,calls] of [[{consent:false,allow_status:true,target_ids:['status'],expected_account:statusData.account_id},400,[]],[{consent:true,allow_status:true,target_ids:['status']},400,['status']],[{consent:true,allow_status:true,target_ids:['status'],expected_account:'b'.repeat(24)},409,['status']]]){const r=await scenario('auto-activate',{statusData,requestBody});assert.equal(r.code,code);assert.deepEqual(r.calls,calls);}});
test('combined activation does not restore permission if provider is disconnected',async()=>{const statusData={status:'connected',platform:'whatsapp',account_id:'c'.repeat(24),targets:[]};const r=await scenario('auto-activate',{statusData,accountConnected:false,requestBody:{consent:true,allow_status:true,target_ids:['status'],expected_account:statusData.account_id}});assert.equal(r.code,409);assert.deepEqual(r.calls,['status']);});
test('combined activation reuses an already permitted status without saving it again',async()=>{const statusData={status:'connected',platform:'whatsapp',account_id:'c'.repeat(24),targets:[{id:'status',name:'Status WhatsApp',type:'status'}]};const r=await scenario('auto-activate',{statusData,requestBody:{consent:true,allow_status:true,target_ids:['status'],expected_account:statusData.account_id}});assert.equal(r.code,200);assert.deepEqual(r.calls,['status','auto-activate']);});

async function reconnectScenario({scan='628123456789@s.whatsapp.net',changeOwner=false,memberChanged=false,revoked=false,missingAccount=false,consent=true,expired=false,cancel=false,zeroStatus=false}={}){
 const original=globalThis.fetch,keys=['VITE_SUPABASE_URL','VITE_SUPABASE_PUBLISHABLE_KEY','HAJJI_TICKET_GATEWAY','REPLIZ_ACCESS_KEY','REPLIZ_SECRET_KEY'];
 const saved=keys.map(k=>process.env[k]);keys.forEach(k=>process.env[k]='fixture');process.env.VITE_SUPABASE_URL='https://db.test';process.env.HAJJI_TICKET_GATEWAY='e'.repeat(64);
 const aid='c'.repeat(24),identity='628123456789@s.whatsapp.net',token='private-provider-token-'+('x'.repeat(130));
 const calls=[];let connected=false,scanned=false,owner=aid;
 globalThis.fetch=async(url,opts)=>{
  const u=new URL(url);
  if(u.hostname==='db.test'){
   const d=JSON.parse(opts.body);calls.push('db:'+d.op);assert.equal(d.op,'status');
   return Response.json({status:'connected',platform:'whatsapp',account_id:missingAccount?null:owner,disconnect_requested:revoked,targets:[{id:'status',type:'status'}]});
  }
  if(u.pathname==='/public/account/'+aid){calls.push('account');return Response.json({id:aid,type:'whatsapp',generatedId:identity,isConnected:connected});}
  if(u.pathname==='/public/account/whatsapp/session'){
   if(opts.method==='POST'){calls.push('session-new');return Response.json({token});}
   calls.push('session-read');assert.equal(u.searchParams.get('token'),token);if(expired)return new Response('',{status:404});
   return Response.json(scanned?{isConnected:true,generatedId:scan}:{isConnected:false,qrcode:png});
  }
  if(u.pathname==='/public/account/whatsapp/connect/'+aid){
   calls.push('same-account-reconnect');assert.deepEqual(JSON.parse(opts.body),{token});assert.equal(opts.method,'POST');connected=true;return new Response(null,{status:204});
  }
  assert.fail('Unexpected provider write or request: '+u.pathname);
 };
 const memberA='a'.repeat(64),memberB='b'.repeat(64);
 async function invoke(phase,body,cookie='',member=memberA){
  const res={code:0,data:null,headers:{},setHeader(k,v){this.headers[k]=v},status(s){this.code=s;return this},json(d){this.data=d;return this}};
  await handler({method:'POST',url:'/api/threads?action='+phase,headers:{origin:'https://autojualan.biz.id',host:'autojualan.biz.id','content-type':'application/json',cookie:'manasik_registration='+member+(cookie?'; '+cookie:'')},body},res);
  return res;
 }
 try{
  const status=await invoke('status',{});
  const start=await invoke('wa-reconnect-start',{consent,accountId:'f'.repeat(24)});
  if(start.code!==200||zeroStatus)return {status,start,calls};
  const header=start.headers['Set-Cookie'];assert.ok(header.includes('HttpOnly; Secure; SameSite=Strict'));assert.ok(!header.includes(token));
  const cookie=header.split(';')[0];
  if(changeOwner)owner='d'.repeat(24);
  if(cancel){const result=await invoke('wa-reconnect-cancel',{},cookie);return {start,result,calls};}
  const qr=await invoke('wa-reconnect-poll',{},cookie,memberChanged?memberB:memberA);
  if(changeOwner||memberChanged||expired)return {qr,calls};
  scanned=true;
  const result=await invoke('wa-reconnect-poll',{},cookie);
  return {status,start,qr,result,calls};
 }finally{globalThis.fetch=original;keys.forEach((k,i)=>saved[i]===undefined?delete process.env[k]:process.env[k]=saved[i]);}
}
test('existing member reconnect keeps the same ID without activation or schedule writes',async()=>{
 const x=await reconnectScenario({scan:'628123456789:2@s.whatsapp.net'});assert.equal(x.status.data.waReconnect,true);
 assert.equal(x.qr.data.qrcode,'data:image/png;base64,'+png);assert.equal(x.result.data.status,'connected');assert.equal(x.calls.filter(x=>x==='same-account-reconnect').length,1);assert.match(x.result.headers['Set-Cookie'],/Max-Age=0/);
});
test('reconnect rejects a different WhatsApp number or identity namespace',async()=>{
 for(const scan of ['628000000000@s.whatsapp.net','628123456789@lid']){const x=await reconnectScenario({scan});assert.equal(x.result.code,409);assert.ok(!x.calls.includes('same-account-reconnect'));}
});
test('reconnect rejects missing consent, revoked access and a missing member account',async()=>{
 assert.equal((await reconnectScenario({consent:false})).start.code,400);
 for(const opts of [{revoked:true},{missingAccount:true}]){const x=await reconnectScenario(opts);assert.equal(x.start.code,409);assert.ok(!x.calls.includes('session-new'));}
});
test('reconnect cookie cannot be used after account ownership or member session changes',async()=>{
 for(const opts of [{changeOwner:true},{memberChanged:true}]){const x=await reconnectScenario(opts);assert.equal(x.qr.data.expired,true);assert.ok(!x.calls.includes('session-read'));assert.ok(!x.calls.includes('same-account-reconnect'));}
});
test('expired and cancelled QR sessions are cleared without changing the old account',async()=>{
 const a=await reconnectScenario({expired:true});assert.equal(a.qr.data.expired,true);assert.match(a.qr.headers['Set-Cookie'],/Max-Age=0/);
 const b=await reconnectScenario({cancel:true});assert.match(b.result.headers['Set-Cookie'],/Max-Age=0/);assert.ok(!b.calls.includes('same-account-reconnect'));
});

test('empty or unsupported provider response stays pending without displaying fake QR',async()=>{
 for(const [qrValue,reason] of [['','not_ready'],['not-a-png-image','unsupported_format']]){
  const r=await scenario('wa-poll',{qrValue});assert.equal(r.code,200);assert.equal(r.data.status,'pending');assert.equal(r.data.qrcode,'');assert.equal(r.data.qrPendingReason,reason);assert.ok(!r.calls.includes('provider-connect'));
 }
});
test('installed member QR panel is visible first, tolerates slow initialization and never reuses invalid image',()=>{
 const ui=readFileSync(new URL('../src/memberThreads.ts',import.meta.url),'utf8');
 assert.match(ui,/\['wa-start','wa-poll','wa-reconnect-start','wa-reconnect-poll'\]\.includes\(action\)\?55000/);
 assert.match(ui,/body\.append\(intro,info,lockedInstagramNote,note,qrBox,gate/);
 assert.match(ui,/else\{preparingQr\(\);if\(!resume\)await request\('wa-start'/);
 assert.match(ui,/qrBox\.scrollIntoView\(\{block:'nearest'/);
 assert.match(ui,/qr\.onerror=/);
 assert.match(ui,/qrPendingReason==='unsupported_format'/);
});
