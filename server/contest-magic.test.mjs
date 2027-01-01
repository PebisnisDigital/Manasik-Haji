import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import handler from '../api/registration/index.js';
const origin='https://autojualan.biz.id', secret='e'.repeat(64), token='a'.repeat(64);
const synthetic={name:'Uji Internal',phone:'081234567890',email:'uji@example.invalid'};
const role={registration:{id:'HJ-ABCDEF123456',name:'Uji Internal',program:'affiliate_only',status:'affiliate_only',access_suspended:false},memberAreaAccess:'affiliate_only',contestRegistration:{status:'registered',product:'contest_50juta'}};
async function request(path,body,responses,opts={}){
 const previous=globalThis.fetch,env={...process.env};Object.assign(process.env,{AUTOJUALAN_CONTEST_DIRECT_SIGNUP_ENABLED:'1',VITE_SUPABASE_URL:'https://db.invalid',VITE_SUPABASE_PUBLISHABLE_KEY:'synthetic',HAJJI_TICKET_GATEWAY:'c'.repeat(64)});
 const calls=[];globalThis.fetch=async(url,req)=>{calls.push({url,body:JSON.parse(req.body)});const value=responses.shift();assert.ok(value,'Unexpected network');return {ok:true,status:200,json:async()=>value};};
 let result={headers:{}};const res={setHeader:(k,v)=>result.headers[k]=v,status:n=>{result.status=n;return res;},json:d=>{result.body=d;return res;}};
 try{await handler({url:'/api/registration/'+path,method:'POST',headers:{host:'autojualan.biz.id',origin,'content-type':'application/json',...opts},body},res);assert.equal(responses.length,0);return {...result,calls};}
 finally{globalThis.fetch=previous;for(const k of Object.keys(process.env))if(!(k in env))delete process.env[k];Object.assign(process.env,env);}
}
test('new free signup sets a scoped HttpOnly cookie but never exposes magic token in JSON',async()=>{
 const r=await request('affiliate-signup',synthetic,[{status:'created',secret}]);
 assert.equal(r.status,200);assert.deepEqual(r.body,{ok:true,next:'/affiliasi'});
 assert.match(r.headers['Set-Cookie'],/^manasik_registration=[a-f0-9]{64}; HttpOnly; Secure; SameSite=Strict; Path=\/; Max-Age=31536000$/);
 assert.match(r.calls[0].url,/autojualan_affiliate_register_auto$/);assert.equal(JSON.stringify(r.body).includes(secret),false);
});
test('admin-issued valid contest redeem returns only scoped route and HttpOnly cookie',async()=>{
 const r=await request('contest-redeem',{token},[{...role,ok:true,next:'/affiliasi',secret}]);
 assert.equal(r.status,200);assert.equal(r.body.next,'/affiliasi');assert.equal(r.body.secret,undefined);
 assert.match(r.headers['Set-Cookie'],/^manasik_registration=[a-f0-9]{64}; HttpOnly; Secure; SameSite=Strict; Path=\/; Max-Age=31536000$/);
 assert.equal(r.calls[0].body.op,'contest-redeem');
});
test('the same contest link follows current verified payment, independently of an older cookie',async()=>{
 for(const status of ['pending','reported','approved']){
  const paid=status==='approved',memberAreaAccess=paid?'paid':'affiliate_only',next=paid?'/member-area':'/affiliasi';
  const data={...role,registration:{...role.registration,program:'umrah',status},memberAreaAccess,ok:true,next,secret};
  const r=await request('contest-redeem',{token},[data],{cookie:'manasik_registration='+'d'.repeat(64)});
  assert.equal(r.status,200);assert.deepEqual(r.body,{ok:true,next,memberAreaAccess,memberId:role.registration.id});
  assert.ok(r.headers['Set-Cookie'].startsWith('manasik_registration='+secret+'; HttpOnly; Secure;'));
  for(const invalid of [{...data,registration:{...data.registration,access_suspended:true}},{...data,contestRegistration:null},{...data,next:'https://invalid.example'},{...data,registration:role.registration,memberAreaAccess:'paid',next:'/member-area'}]){
   const denied=await request('contest-redeem',{token},[invalid]);assert.equal(denied.status,403);assert.equal(denied.headers['Set-Cookie'],undefined);
  }
 }
});
test('expired, revoked, malformed or mismatched redeem response fails closed',async()=>{
 for(const rr of [{status:'denied'},{...role,ok:true,next:'/member-area',secret},{...role,ok:true,next:'/affiliasi',secret:'bad'},{...role,ok:true,next:'/affiliasi',secret,memberAreaAccess:'paid'}]){
  const r=await request('contest-redeem',{token},[rr]);assert.equal(r.status,403);assert.equal(r.headers['Set-Cookie'],undefined);
 }
});
test('cross-origin redeem is rejected before RPC',async()=>{
 const r=await request('contest-redeem',{token},[],{origin:'https://attacker.invalid'});assert.equal(r.status,403);assert.equal(r.calls.length,0);
});
test('migration fences free links from paid sessions and contact-only recovery',()=>{
 const sql=readFileSync(new URL('./autojualan-contest-magic.sql',import.meta.url),'utf8');
 assert.match(sql,/auth\.uid\(\).*?/);assert.match(sql,/raw_app_meta_data->>'manasik_superadmin'='true'/);
 assert.match(sql,/UPDATE hajji_ticket_private\.contest_admin_magic_links SET revoked=true/);
 assert.match(sql,/JOIN hajji_ticket_private\.contest_admin_magic_sessions s ON s\.link_hash=l\.token_hash/);
 assert.match(sql,/s\.expires_at>now\(\) AND NOT l\.revoked AND hajji_ticket_private\.contest_free_access\(rr\.id\)/);
 assert.match(sql,/IF contest_session THEN[\s\S]*?IF op NOT IN \('coupon','affiliate'/);
 assert.match(sql,/Contacts alone do not recover a contest account/);assert.match(sql,/REVOKE ALL ON hajji_ticket_private\.contest_admin_magic_links/);
});

test('duplicate, limited, malformed and cross-origin signup cannot set session',async()=>{
 for(const [body,status] of [[{status:'denied',secret},409],[{status:'limited',secret},429],[{status:'created',secret:'invalid'},503]]){
  const r=await request('affiliate-signup',synthetic,[body]);assert.equal(r.status,status);assert.equal(r.headers['Set-Cookie'],undefined);assert.equal(JSON.stringify(r.body).includes(secret),false);
 }
 const x=await request('affiliate-signup',synthetic,[],{origin:'https://attacker.invalid'});assert.equal(x.status,403);assert.equal(x.headers['Set-Cookie'],undefined);
});
test('existing pending/paid enrollment does not issue a fresh session',async()=>{
 const registration={id:'HJ-ABCDEF123456',program:'hajj',access_suspended:false};
 for(const [status,next] of [['pending','/affiliasi'],['approved','/member-area']]){
  const r=await request('affiliate-signup',synthetic,[{registration:{...registration,status}},{status:'registered',next}],{cookie:'manasik_registration='+secret});
  assert.equal(r.headers['Set-Cookie'],undefined);assert.equal(r.body.ok,true);
  assert.deepEqual(r.body,{ok:true,existing:true,next});
 }
});
test('auto entry wraps collision-protected new signup and reuses revocable scoped sessions',()=>{
 const sql=readFileSync(new URL('./autojualan-contest-auto-entry.sql',import.meta.url),'utf8');
 assert.match(sql,/result:=hajji_ticket_private\.affiliate_register\(k,ip,data\)/);
 assert.match(sql,/status' IS DISTINCT FROM 'created'/);
 assert.match(sql,/r\.program IS DISTINCT FROM 'affiliate_only'/);
 assert.match(sql,/signup_browser/);assert.match(sql,/contest_admin_magic_required/);
 assert.match(sql,/INSERT INTO hajji_ticket_private\.contest_admin_magic_sessions/);
 assert.match(sql,/RETURN jsonb_build_object\('status','created','secret',session_key\)/);
});
test('Masuk uses the authenticated buyer identity and enrolls the contest referral without leaking contact fields',async()=>{
 for(const program of ['hajj','umrah']){
  const registration={...synthetic,id:'HJ-ABCDEF123456',program,status:'approved',access_suspended:false};
  const r=await request('affiliate-signup',{use_session:true,referral_code:'promo50'},[{registration,memberAreaAccess:'paid'},{status:'registered',next:'/member-area'}],{cookie:'manasik_registration='+secret});
  assert.deepEqual(r.body,{ok:true,existing:true,next:'/member-area'});
  assert.equal(r.calls[1].body.op,'contest-enroll');
  assert.deepEqual(r.calls[1].body.data,{...synthetic,phone:'6281234567890',referral_code:'PROMO50'});
  assert.equal(r.headers['Set-Cookie'],undefined);
 }
});
test('scoped contest sessions are already enrolled, never call the restricted enrollment operation twice',async()=>{
 for(const registration of [role.registration,...['pending','reported'].map(status=>({...role.registration,status,program:'umrah'}))]){
  const r=await request('affiliate-signup',{use_session:true},[{...role,registration}],{cookie:'manasik_registration='+secret});
  assert.equal(r.calls.length,1);
  assert.deepEqual(r.body,{ok:true,existing:true,next:'/affiliasi',alreadySignedIn:true});
  assert.equal(r.headers['Set-Cookie'],undefined);
 }
});
test('Masuk never authenticates an absent, stale or suspended session, or mixes contact fields with use_session',async()=>{
 for(const [payload,cookie,replies,status] of [
  [{use_session:true},'',[],409],
  [{use_session:true},secret,[{registration:null}],409],
  [{use_session:true},secret,[{registration:{...role.registration,access_suspended:true}}],409],
  [{use_session:true,...synthetic},secret,[],400]
 ]){
  const r=await request('affiliate-signup',payload,replies,{cookie:'manasik_registration='+cookie});
  assert.equal(r.status,status);assert.equal(r.headers['Set-Cookie'],undefined);
 }
});
test('reported invoice can only receive the free route',async()=>{
 for(const next of ['/member-area','/affiliasi']){
  const registration={...role.registration,...synthetic,program:'umrah',status:'reported'};
  const r=await request('affiliate-signup',{use_session:true},[{registration},{status:'registered',next}],{cookie:'manasik_registration='+secret});
  assert.ok(r.calls[1].url.endsWith('/autojualan_contest_invoice_entry'));
  assert.equal(r.status,next==='/affiliasi'?200:409);assert.equal(r.headers['Set-Cookie'],undefined);
 }
});

test('valid existing contest browser gets direct entry, not admin recovery, without rotating its cookie',async()=>{
 const r=await request('affiliate-signup',synthetic,[role],{cookie:'manasik_registration='+secret});
 assert.equal(r.status,200);assert.deepEqual(r.body,{ok:true,existing:true,next:'/affiliasi',alreadySignedIn:true});
 assert.equal(r.headers['Set-Cookie'],undefined);assert.equal(r.calls.length,1);assert.equal(r.calls[0].body.op,'get');
});

test('contest purchase issues a fresh invoice cookie only after a matching pending invoice',async()=>{
 const data={...synthetic,contest_id:role.registration.id,consent:true,method:'transfer',coupon:'MAUCUAN',expected_amount:106000,program:'hajj'};
 const registration={...role.registration,program:'hajj',status:'pending',payment_method:'transfer',amount:data.expected_amount};
 const cookie='manasik_registration='+secret;
 const result={registration,memberAreaAccess:'affiliate_only',ticket:{amount:506000},secret:token};
 const r=await request('contest-checkout',data,[result],{cookie});
 assert.equal(r.status,200);assert.equal(r.body.registration.id,data.contest_id);
 assert.match(r.calls[0].url,/autojualan_contest_checkout$/);assert.equal(r.calls[0].body.secret,secret);
 assert.ok(r.headers['Set-Cookie'].startsWith('manasik_registration='+token+'; HttpOnly; Secure; SameSite=Strict;'));
 assert.equal(JSON.stringify(r.body).includes(token),false);
 for(const invalid of [{failure:'identity'},{failure:'session'},{failure:'price'},{...result,secret},{...result,memberAreaAccess:'paid'},{...result,registration:{...registration,status:'approved'}},{...result,registration:{...registration,amount:1000}}]){
  const denied=await request('contest-checkout',data,[invalid],{cookie});
  assert.ok(denied.status>=400);assert.equal(denied.headers['Set-Cookie'],undefined);
 }
 for(const headers of [{},{cookie:cookie+'; '+cookie},{cookie,origin:'https://example.invalid'}]){
  const denied=await request('contest-checkout',data,[],headers);
  assert.ok(denied.status>=400);assert.equal(denied.headers['Set-Cookie'],undefined);
 }
});

test('browser transfer requires a session and returns a separate one-time token',async()=>{
 const cookie='manasik_registration='+secret;
 for(const [body,headers] of [[{},{}],[synthetic,{cookie}],[{},{cookie:cookie+'; '+cookie}],[{},{cookie,origin:'https://other.invalid'}]]){
  const denied=await request('contest-transfer',body,[],headers);
  assert.ok(denied.status>=400);assert.equal(denied.calls.length,0);
 }
 const issue=await request('contest-transfer',{},[{status:'issued',token,secret}],{cookie});
 assert.deepEqual(issue.body,{token});assert.equal(issue.headers['Set-Cookie'],undefined);
 assert.equal(issue.calls[0].body.secret,secret);assert.equal(issue.calls[0].body.token,null);
 const leak=await request('contest-transfer',{},[{status:'issued',token:secret}],{cookie});
 assert.equal(leak.status,403);assert.equal(leak.body.token,undefined);
});
test('transfer acceptance never echoes a session or accepts a destination from the client',async()=>{
 const ok=await request('contest-accept',{token},[{status:'accepted',secret,next:'/member-area'}]);
 assert.deepEqual(ok.body,{ok:true,next:'/affiliasi'});
 assert.equal(ok.headers['Set-Cookie'],'manasik_registration='+secret+'; HttpOnly; Secure; SameSite=Strict; Path=/; Max-Age=31536000');
 for(const response of [{status:'accepted',secret:token},{status:'denied'},{status:'signed_in'},{status:'limited'}]){
  const invalid=await request('contest-accept',{token},[response]);
  assert.ok(invalid.status>=400);assert.equal(invalid.headers['Set-Cookie'],undefined);
 }
 assert.equal((await request('contest-accept',{token,next:'/member-area'},[])).status,400);
});

test('authenticated contest checkout profile exposes only its own canonical identity',async()=>{
 const cookie='manasik_registration='+secret;
 const profile={...role,registration:{...role.registration,email:synthetic.email,phone:synthetic.phone},affiliate:{member_id:role.registration.id,eligible:true,coupon_code:'OWN',wallet:{earned:50000},buyers:[{name:'private buyer'}]}};
 const r=await request('affiliate',{view:'checkout-profile'},[profile],{cookie});
 assert.equal(r.status,200);
 assert.deepEqual(r.body,{registration:{id:role.registration.id,...synthetic},coupon:'OWN'});
 assert.equal(r.calls[0].body.secret,secret);
 assert.equal(r.headers['Set-Cookie'],undefined);
 for(const invalid of [{...profile,memberAreaAccess:'paid'},{...profile,registration:{...profile.registration,access_suspended:true}},{...profile,registration:{...profile.registration,status:'pending'}},{...profile,affiliate:{...profile.affiliate,member_id:'HJ-BBBBBBBBBBBB'}},{...profile,affiliate:{...profile.affiliate,eligible:false}}]){
  const denied=await request('affiliate',{view:'checkout-profile'},[invalid],{cookie});
  assert.equal(denied.status,403);assert.equal(denied.body.registration,undefined);
 }
 for(const headers of [{},{cookie:cookie+'; '+cookie},{cookie,origin:'https://example.invalid'}]){
  const denied=await request('affiliate',{view:'checkout-profile'},[],headers);
  assert.equal(denied.status,403);assert.equal(denied.calls.length,0);
 }
});

test('guest checkout has its own invoice-only cookie, no member access or account cookie',async()=>{
 const payload={guestInvoice:true,registration:{id:role.registration.id,program:'hajj',status:'pending',access_suspended:false},ticket:{amount:107000},invoice_token:token};
 const r=await request('contest-guest-checkout',synthetic,[payload]);
 assert.equal(r.status,200);assert.equal(r.body.guestInvoice,true);assert.equal(r.body.invoice_token,undefined);
 assert.match(r.headers['Set-Cookie'],/^autojualan_guest_invoice=[a-f0-9]{64}; HttpOnly; Secure; SameSite=Strict/);
 assert.doesNotMatch(r.headers['Set-Cookie'],/manasik_registration/);
 assert.match(r.calls[0].url,/autojualan_contest_guest_checkout$/);
 assert.equal(r.calls[0].body.op,'create');
 const get=await request('contest-guest-get',{},[{...payload,invoice_token:undefined}],{cookie:'autojualan_guest_invoice='+token});
 assert.equal(get.status,200);assert.equal(get.headers['Set-Cookie'],undefined);assert.equal(get.calls[0].body.secret,token);
 for(const bad of [{},{cookie:'manasik_registration='+token},{cookie:'autojualan_guest_invoice='+token+'; autojualan_guest_invoice='+token}]){
  const denied=await request('contest-guest-get',{},[],bad);assert.equal(denied.status,403);
 }
 const bad=await request('contest-guest-checkout',synthetic,[{failure:'review'}]);assert.equal(bad.status,409);assert.equal(bad.headers['Set-Cookie'],undefined);
});

test('member lessons require a single verified paid session, including after an in-place upgrade',async()=>{
 const cookie='manasik_registration='+secret;
 const prior=process.env.CLASS_AI_01_VIDEO,prior2=process.env.CLASS_AI_02_VIDEO,prior3=process.env.CLASS_AI_03_VIDEO,prior4=process.env.CLASS_AI_04_VIDEO,prior5=process.env.CLASS_AI_05_VIDEO;
 const testID='Test123Ab_c',testID2='Test456Ab_c',testID3='Test789Ab_c',testID4='Test987Ab_c',testID5='TestABCDe_f';process.env.CLASS_AI_01_VIDEO=testID;process.env.CLASS_AI_02_VIDEO=testID2;process.env.CLASS_AI_03_VIDEO=testID3;process.env.CLASS_AI_04_VIDEO=testID4;process.env.CLASS_AI_05_VIDEO=testID5;
 try{
 const pending={...role,registration:{...role.registration,program:'hajj',status:'pending'}};
 const paid={...pending,memberAreaAccess:'paid',registration:{...pending.registration,status:'approved'}};
 for(const current of [role,pending,{...pending,memberAreaAccess:'paid'},{...paid,memberAreaAccess:'affiliate_only'},{...paid,registration:{...paid.registration,access_suspended:true}},paid]){
  const r=await request('member-lesson',{lesson:'ai01',paid:true},[current],{cookie});
  assert.equal(r.calls[0].body.op,'get');assert.equal(r.calls[0].body.secret,secret);
  assert.equal(r.status,current===paid?200:403);
  assert.equal(!!r.body.video,current===paid);assert.match(r.headers['Cache-Control'],/no-store/);
  if(current===paid)assert.deepEqual(r.body,{example:false,video:testID});
 }
 for(const current of [role,pending,{...paid,memberAreaAccess:'affiliate_only'},{...paid,registration:{...paid.registration,access_suspended:true}},paid]){
   const r=await request('member-lesson',{lesson:'ai02',paid:true},[current],{cookie});
   assert.equal(r.status,current===paid?200:403);assert.equal(!!r.body.video,current===paid);
   if(current===paid)assert.deepEqual(r.body,{example:false,video:testID2});
  }
 for(const current of [role,pending,{...pending,memberAreaAccess:'paid'},{...paid,memberAreaAccess:'affiliate_only'},{...paid,registration:{...paid.registration,access_suspended:true}},paid]){
   const r=await request('member-lesson',{lesson:'ai03',paid:true},[current],{cookie});
   assert.equal(r.status,current===paid?200:403);assert.equal(!!r.body.video,current===paid);assert.match(r.headers['Cache-Control'],/no-store/);
   if(current===paid)assert.deepEqual(r.body,{example:false,video:testID3});
  }
 for(const current of [role,pending,{...pending,memberAreaAccess:'paid'},{...paid,memberAreaAccess:'affiliate_only'},{...paid,registration:{...paid.registration,access_suspended:true}},paid]){
   const r=await request('member-lesson',{lesson:'ai04',paid:true},[current],{cookie});
   assert.equal(r.status,current===paid?200:403);assert.equal(!!r.body.video,current===paid);assert.match(r.headers['Cache-Control'],/no-store/);
   if(current===paid)assert.deepEqual(r.body,{example:false,video:testID4});
  }
 for(const current of [role,pending,{...pending,memberAreaAccess:'paid'},{...paid,memberAreaAccess:'affiliate_only'},{...paid,registration:{...paid.registration,access_suspended:true}},paid]){
   const r=await request('member-lesson',{lesson:'ai05',paid:true},[current],{cookie});
   assert.equal(r.status,current===paid?200:403);assert.equal(!!r.body.video,current===paid);assert.match(r.headers['Cache-Control'],/no-store/);
   if(current===paid)assert.deepEqual(r.body,{example:false,video:testID5});
  }
 for(let n=6;n<=8;n++)assert.deepEqual((await request('member-lesson',{lesson:'ai0'+n},[paid],{cookie})).body,{example:true,video:'2s5dapDuZSg'});
 for(const bad of [undefined,'https://bad.invalid','2s5dapDuZSg']){
  if(bad===undefined)delete process.env.CLASS_AI_01_VIDEO;else process.env.CLASS_AI_01_VIDEO=bad;
  const unavailable=await request('member-lesson',{lesson:'ai01'},[paid],{cookie});
  assert.equal(unavailable.status,503);assert.equal(unavailable.body.video,undefined);
  if(bad===undefined)delete process.env.CLASS_AI_02_VIDEO;else process.env.CLASS_AI_02_VIDEO=bad;
  const unavailable2=await request('member-lesson',{lesson:'ai02'},[paid],{cookie});
  assert.equal(unavailable2.status,503);assert.equal(unavailable2.body.video,undefined);
  if(bad===undefined)delete process.env.CLASS_AI_03_VIDEO;else process.env.CLASS_AI_03_VIDEO=bad;
  const unavailable3=await request('member-lesson',{lesson:'ai03'},[paid],{cookie});
  assert.equal(unavailable3.status,503);assert.equal(unavailable3.body.video,undefined);
  if(bad===undefined)delete process.env.CLASS_AI_04_VIDEO;else process.env.CLASS_AI_04_VIDEO=bad;
  const unavailable4=await request('member-lesson',{lesson:'ai04'},[paid],{cookie});
  assert.equal(unavailable4.status,503);assert.equal(unavailable4.body.video,undefined);
  if(bad===undefined)delete process.env.CLASS_AI_05_VIDEO;else process.env.CLASS_AI_05_VIDEO=bad;
  const unavailable5=await request('member-lesson',{lesson:'ai05'},[paid],{cookie});
  assert.equal(unavailable5.status,503);assert.equal(unavailable5.body.video,undefined);
 }
 assert.equal((await request('member-lesson',{lesson:'ai09'},[],{cookie})).status,404);
 }finally{if(prior===undefined)delete process.env.CLASS_AI_01_VIDEO;else process.env.CLASS_AI_01_VIDEO=prior;if(prior2===undefined)delete process.env.CLASS_AI_02_VIDEO;else process.env.CLASS_AI_02_VIDEO=prior2;if(prior3===undefined)delete process.env.CLASS_AI_03_VIDEO;else process.env.CLASS_AI_03_VIDEO=prior3;if(prior4===undefined)delete process.env.CLASS_AI_04_VIDEO;else process.env.CLASS_AI_04_VIDEO=prior4;if(prior5===undefined)delete process.env.CLASS_AI_05_VIDEO;else process.env.CLASS_AI_05_VIDEO=prior5;}
});
test('member operations reject another owner selector and duplicate or absent cookies before RPC',async()=>{
 const cookie='manasik_registration='+secret;
 for(const path of ['affiliate','affiliate-save','affiliate-bank-save','affiliate-withdraw','affiliate-proof','affiliate-network','affiliate-notification-read','member-lesson']){
  for(const [body,headers] of [[{member_id:'HJ-1234567890AB'},{cookie}],[{registration_id:'HJ-1234567890AB'},{cookie}],[{},{cookie:cookie+'; '+cookie}],[{},{}]]){
   const r=await request(path,body,[],headers);assert.equal(r.status,403,path);assert.equal(r.calls.length,0);
  }
 }
});

test('member profile requires exactly one cookie, same origin and no user supplied identity',async()=>{
 const cookie='manasik_registration='+secret;
 for(const opts of [{},{cookie:cookie+'; '+cookie},{cookie,origin:'https://other.invalid'}])
  assert.equal((await request('member-profile',{},[],opts)).status,403);
 for(const body of [{id:role.registration.id},{member_id:role.registration.id},{paid:true},{name:'x',phone:'08123456'}])
  assert.ok([400,403].includes((await request('member-profile',body,[],{cookie})).status));
});
test('member profile validates edits, returns only saved fields and never changes the Magic Link session',async()=>{
 const cookie='manasik_registration='+secret, profile={id:role.registration.id,display_name:'Mira',city:'Solo',contact_email:'a@example.test',contact_phone:'081234567890',version:'next'};
 const {id,...update}=profile;update.version='before';
 const ok={status:'ok',profile:{...profile,secret}};
 for(const body of [{},update]){
  const result=await request('member-profile',body,[ok],{cookie});
  assert.equal(result.status,200);assert.deepEqual(result.body,{profile});
  assert.equal(result.headers['Set-Cookie'],undefined);
  assert.match(result.calls[0].url,/autojualan_member_profile$/);
  assert.deepEqual(result.calls[0].body.data,body);
  assert.equal(result.calls[0].body.secret,secret);
 }
 for(const extra of [{display_name:' '},{city:'<b>'},{contact_phone:'0123'},{contact_email:'invalid'}, {status:'approved'}, {version:null}]){
  assert.equal((await request('member-profile',{...update,...extra},[],{cookie})).status,400);
 }
 for(const [value,code] of [[{status:'conflict'},409],[{status:'denied'},403],[{status:'invalid'},400],[{status:'ok',profile:{id,...update}},503]]){
  assert.equal((await request('member-profile',update,[value],{cookie})).status,code);
 }
});

test('member cannot submit a payout even with an authenticated session',async()=>{
 const r=await request('affiliate-withdraw',{amount:10000},[],{cookie:'manasik_registration='+secret});
 assert.equal(r.status,403);
 assert.equal(r.calls.length,0);
 assert.match(r.body.error,/hanya dilakukan admin/);
});

 test('diagnostic GET distinguishes missing, duplicate and invalid cookies without a gateway or credentials',async()=>{
 const old=globalThis.fetch;const env={...process.env};Object.assign(process.env,{VITE_SUPABASE_URL:'https://db.invalid',VITE_SUPABASE_PUBLISHABLE_KEY:'synthetic',HAJJI_TICKET_GATEWAY:'c'.repeat(64)});
 try{
  globalThis.fetch=async()=>{throw Error('No gateway expected');};
  for(const [cookie,reason] of [['','missing'],['manasik_registration=bad','invalid'],['manasik_registration='+secret+'; manasik_registration='+token,'duplicate']]){
   let body,status;const res={setHeader(){},status(n){status=n;return res;},json(d){body=d;return res;}};
   await handler({url:'/api/registration?session-check=1',method:'GET',headers:{host:'autojualan.biz.id',cookie}},res);assert.equal(status,200);assert.deepEqual(body,{registration:null,sessionCheck:reason});
  }
 }finally{globalThis.fetch=old;for(const k of Object.keys(process.env))if(!(k in env))delete process.env[k];Object.assign(process.env,env);}
});
