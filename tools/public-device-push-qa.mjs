
/* Disposable in-memory PostgreSQL QA. No database URL, service key, API requests or real notifications.
 * Install exact test runtime in a temporary directory: npm install --ignore-scripts @electric-sql/pglite@0.3.14
 * Run: PGLITE_MODULE=/absolute/path/to/node_modules/@electric-sql/pglite/dist/index.js node tools/public-device-push-qa.mjs
 */
import {readFileSync} from 'node:fs';
import {pathToFileURL} from 'node:url';
import assert from 'node:assert/strict';
const mod=process.env.PGLITE_MODULE;
if(!mod||!mod.startsWith('/'))throw Error('Set PGLITE_MODULE to a local temporary test package.');
const {PGlite}=await import(pathToFileURL(mod).href);
const db=new PGlite();
try{
 await db.exec("\ncreate role anon; create role authenticated;\ncreate schema hajji_ticket_private; create schema auth; create schema net;\ncreate table auth.users(id uuid primary key,raw_app_meta_data jsonb,deleted_at timestamptz,banned_until timestamptz);\ncreate table auth.sessions(id uuid primary key,user_id uuid,not_after timestamptz);\ncreate function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;\ncreate function auth.jwt() returns jsonb language sql stable as $$select coalesce(nullif(current_setting('request.jwt.claims',true),'')::jsonb,'{}'::jsonb)$$;\ncreate function net.http_post(url text,body jsonb,headers jsonb,timeout_milliseconds int) returns bigint language sql as $$select 1::bigint$$;\ncreate table hajji_ticket_private.registrations(id text primary key,name text,program text,status text,access_suspended bool default false,referrer_id text,referral_commission int default 0,amount int default 0);\ncreate table hajji_ticket_private.settings(id boolean primary key,gateway_hash text);\ncreate table hajji_ticket_private.contest_purchases(registration_id text,upgrade_commission_policy bool,self_base_amount int,self_commission int);\ncreate table hajji_ticket_private.contest_invitation_attributions(inviter_id text,registration_id text);\ncreate function hajji_ticket_private.hash(v text) returns text language sql immutable as $$select encode(sha256(convert_to(v,'UTF8')),'hex')$$;\ncreate function hajji_ticket_private.contest_free_access(rid text) returns bool language sql stable as $$select exists(select 1 from hajji_ticket_private.registrations r where r.id=rid and r.program='affiliate_only' and r.status='affiliate_only')$$;\ncreate function hajji_ticket_private.gateway(k text,op text,secret text,ip text,data jsonb) returns jsonb language sql stable as $$\n select coalesce((select jsonb_build_object('registration',jsonb_build_object('id',id,'access_suspended',access_suspended),'memberAreaAccess',case when program='affiliate_only' then 'affiliate_only' else 'paid' end)\n from hajji_ticket_private.registrations where id=case when secret=repeat('a',64) then 'HJ-000000000001' when secret=repeat('b',64) then 'HJ-000000000002' else null end),'{}'::jsonb)\n$$;\ninsert into hajji_ticket_private.settings values(true,hajji_ticket_private.hash(repeat('k',64)));\n");
 await db.exec(readFileSync(new URL('../server/autojualan-device-push.sql',import.meta.url),'utf8'));
 const migration=readFileSync(new URL('../server/autojualan-public-device-push.sql',import.meta.url),'utf8');
 await db.exec(migration);await db.exec(migration);
 console.log('Fresh + idempotent migration PASS');
 const privilege=(await db.query("select has_table_privilege('anon','hajji_ticket_private.push_installations','SELECT') as anon_read, has_table_privilege('authenticated','hajji_ticket_private.push_visitor_devices','SELECT') as auth_read, has_function_privilege('anon','public.autojualan_push_admin(text,jsonb)','EXECUTE') as anon_admin, has_function_privilege('anon','public.autojualan_push_visitor(text,text,text,text,text,jsonb)','EXECUTE') as visitor_rpc")).rows[0];
 assert.deepEqual(privilege,{anon_read:false,auth_read:false,anon_admin:false,visitor_rpc:true});
 

const K='k'.repeat(64),IP='f'.repeat(64),A='1'.repeat(64),B='2'.repeat(64),C='3'.repeat(64),D='4'.repeat(64),FREE='a'.repeat(64),PAID='b'.repeat(64),T='e'.repeat(64);
const memberA='HJ-000000000001',memberB='HJ-000000000002';
const Q=async(q,p=[])=>{let r=await db.query(q,p);return r.rows};
const guest=async(token,op,data={},secret=null,ip=IP,k=K)=>(await Q('select public.autojualan_push_visitor($1,$2,$3,$4,$5,$6::jsonb) v',[k,token,secret,ip,op,JSON.stringify(data)]))[0].v;
const member=async(secret,op,data)=>(await Q('select public.autojualan_push_member($1,$2,$3,$4,$5::jsonb) v',[K,secret,IP,op,JSON.stringify(data)]))[0].v;
const admin=async(op,data={})=>(await Q('select public.autojualan_push_admin($1,$2::jsonb) v',[op,JSON.stringify(data)]))[0].v;
const worker=async(op,data={})=>(await Q('select public.autojualan_push_worker($1,$2,$3,$4::jsonb) v',[K,T,op,JSON.stringify(data)]))[0].v;
const install=(stage)=>({stage,notice:true,installed:true});
const sub=(n)=>({endpoint:'https://fcm.googleapis.com/fcm/send/test-'+n,p256dh:'A'.repeat(87),auth:'B'.repeat(22),consent:true});
const uid='11111111-1111-4111-8111-111111111111',sid='22222222-2222-4222-8222-222222222222';
await db.exec(`insert into hajji_ticket_private.registrations(id,name,program,status) values ('${memberA}','Test free','affiliate_only','affiliate_only'),('${memberB}','Test paid','hajj','approved');`);
assert.equal((await guest(A,'register',{...install('lp'),installed:false})).status,'invalid');
assert.equal((await guest(A,'register',install('paid'))).status,'invalid');
assert.equal((await guest(A,'register',install('lp'),null,IP,'z'.repeat(64))).status,'denied');
assert.equal((await guest(A,'enable',sub(1))).status,'denied');
assert.equal((await guest(A,'register',install('lp'))).stage,'lp');
assert.equal((await guest(B,'register',install('contest'))).stage,'contest');
assert.equal((await guest(B,'register',install('lp'))).stage,'contest');
assert.equal((await guest(C,'register',install('contest'))).stage,'contest');
assert.equal((await guest(A,'enable',{...sub(1),consent:false})).status,'invalid');
assert.equal((await guest(A,'enable',sub(1))).active,true);
assert.equal((await guest(B,'enable',sub(1))).status,'conflict');
assert.equal((await guest(B,'enable',sub(2))).active,true);
assert.equal((await guest(C,'status',{})).active,false);
assert.equal((await guest(C,'disable',{endpoint:sub(1).endpoint})).active,false);
assert.equal((await guest(A,'status',{})).active,true);
assert.equal((await guest(D,'register',install('lp'),PAID)).stage,'paid');
assert.equal((await member(PAID,'enable',{...sub(3),install_token:D})).active,true);
assert.equal((await guest(C,'enable',sub(3))).status,'conflict');
assert.equal((await member(FREE,'enable',sub(3))).status,'conflict');
assert.equal((await guest(C,'register',install('lp'),null)).stage,'contest');
console.log('Install + tier + explicit consent + endpoint ownership checks PASS');
await assert.rejects(()=>admin('list'),/superadmin/);
await Q("insert into auth.users values($1, '{\"manasik_superadmin\":true}',null,null)",[uid]);
await Q("insert into auth.sessions values($1,$2,null)",[sid,uid]);
await Q("select set_config('request.jwt.claim.sub',$1,false),set_config('request.jwt.claims',$2,false)",[uid,JSON.stringify({session_id:sid})]);
let s=await admin('list');
assert.deepEqual(s.segments,{visitor_lp:{installed:1,opted_in:1},visitor_contest:{installed:2,opted_in:1},free:{installed:0,opted_in:0},paid:{installed:1,opted_in:1}});
assert.equal(s.members,1);assert.equal(s.devices,1);
await assert.rejects(()=>admin('create',{id:'33333333-3333-4333-8333-333333333333',title:'bad',body:'bad',confirmed:true,audience:'visitor_lp',destination:'komisi'}),/Periksa/);
await assert.rejects(()=>admin('create',{id:'33333333-3333-4333-8333-333333333333',title:'bad',body:'bad',confirmed:true,audience:'all',destination:'contest'}),/Periksa/);
await assert.rejects(()=>admin('create',{id:'33333333-3333-4333-8333-333333333333',title:'bad',body:'bad',confirmed:false,audience:'visitor_lp',destination:'lp'}),/Tindakan/);
await admin('create',{id:'33333333-3333-4333-8333-333333333333',title:'Info',body:'Program',confirmed:true,audience:'visitor_lp',destination:'lp'});
await admin('create',{id:'44444444-4444-4444-8444-444444444444',title:'Info contest',body:'Program kontes',confirmed:true,audience:'visitor_contest',destination:'contest'});
await admin('create',{id:'55555555-5555-4555-8555-555555555555',title:'Info member',body:'Kabar member',confirmed:true,audience:'all',destination:'home'});
await Q("update hajji_ticket_private.push_worker_lease set token_hash=hajji_ticket_private.hash($1),expires_at=now()+interval '65 seconds'",[T]);
let claim=(await worker('claim')).deliveries;
assert.equal(claim.length,3);
let ga=claim.find(x=>x.destination==='lp'),gb=claim.find(x=>x.destination==='contest'),m=claim.find(x=>x.destination==='home');
assert.equal(ga.endpoint,sub(1).endpoint);assert.equal(gb.endpoint,sub(2).endpoint);assert.equal(m.endpoint,sub(3).endpoint);
assert.equal(ga.delivery_type,'visitor');assert.equal(m.delivery_type,undefined);assert.equal((await worker('validate_member',{id:m.id,device_version:m.device_version})).ok,true);assert.equal((await worker('validate_member',{id:m.id,device_version:'f'.repeat(64)})).ok,false);
assert.equal((await worker('validate_visitor',{id:ga.id,device_version:ga.device_version})).ok,true);
assert.equal((await guest(A,'disable',{})).active,false);
assert.equal((await worker('validate_visitor',{id:ga.id,device_version:ga.device_version})).ok,false);
assert.equal((await worker('finish',{id:ga.id,state:'skipped',delivery_type:'visitor'})).ok,true);
let bind=await guest(B,'register',install('contest'),FREE);assert.equal(bind.stage,'free');assert.equal(bind.retired,true);
assert.equal((await worker('validate_visitor',{id:gb.id,device_version:gb.device_version})).ok,false);
assert.equal((await worker('finish',{id:gb.id,state:'skipped',delivery_type:'visitor'})).ok,true);
assert.equal((await guest(B,'enable',sub(2))).status,'denied');
let loggedOut=await guest(B,'register',install('lp'),null);assert.equal(loggedOut.stage,'contest');assert.equal(loggedOut.visitorEligible,false);
assert.equal((await member(FREE,'status',{endpoint:sub(2).endpoint,install_token:B})).active,false);
assert.equal((await member(FREE,'enable',{...sub(2),install_token:B})).active,true);
assert.equal((await worker('finish',{id:m.id,state:'accepted',device_version:m.device_version})).ok,true);
s=await admin('list');
assert.deepEqual(s.segments,{visitor_lp:{installed:1,opted_in:0},visitor_contest:{installed:1,opted_in:0},free:{installed:1,opted_in:1},paid:{installed:1,opted_in:1}});
assert.equal(s.jobs.filter(j=>j.audience.startsWith('visitor')).reduce((n,j)=>n+j.skipped,0),2);
assert.equal(s.jobs.find(j=>j.audience==='all').accepted,1);
assert.equal((await worker('claim')).deliveries.length,0);
console.log('Admin segmentation + visitor-only audiences + worker revalidation + conversion isolation PASS');
const memberJob=async n=>admin('create',{id:n.repeat(8)+'-'+n.repeat(4)+'-4'+n.repeat(3)+'-8'+n.repeat(3)+'-'+n.repeat(12),title:'Info member',body:'Kabar member',confirmed:true,audience:'paid',destination:'home'});
await memberJob('6');
let claimPaid=(await worker('claim')).deliveries[0];assert.equal(claimPaid.endpoint,sub(3).endpoint);assert.equal((await worker('validate_member',{id:claimPaid.id,device_version:claimPaid.device_version})).ok,true);
assert.equal((await member(PAID,'disable',{endpoint:sub(3).endpoint,install_token:D})).active,false);
assert.equal((await worker('validate_member',{id:claimPaid.id,device_version:claimPaid.device_version})).ok,false);
assert.equal((await worker('finish',{id:claimPaid.id,state:'skipped',device_version:claimPaid.device_version})).ok,true);
assert.equal((await member(PAID,'enable',{...sub(3),install_token:D})).active,true);
await memberJob('7');claimPaid=(await worker('claim')).deliveries[0];
assert.equal((await worker('validate_member',{id:claimPaid.id,device_version:claimPaid.device_version})).ok,true);
assert.equal((await guest(D,'register',install('lp'),FREE)).stage,'free');
assert.equal((await worker('validate_member',{id:claimPaid.id,device_version:claimPaid.device_version})).ok,false);
assert.equal((await worker('finish',{id:claimPaid.id,state:'skipped',device_version:claimPaid.device_version})).ok,true);
assert.equal((await member(FREE,'enable',{...sub(3),install_token:D})).status,'conflict');
assert.equal((await guest(D,'register',install('lp'),PAID)).stage,'paid');
assert.equal((await member(PAID,'enable',{...sub(3),install_token:D})).active,true);
await memberJob('8');claimPaid=(await worker('claim')).deliveries[0];
assert.equal((await worker('validate_member',{id:claimPaid.id,device_version:claimPaid.device_version})).ok,true);
assert.equal((await member(PAID,'enable',{...sub(3),p256dh:'C'.repeat(87),install_token:D})).active,true);
assert.equal((await worker('validate_member',{id:claimPaid.id,device_version:claimPaid.device_version})).ok,false);
assert.equal((await worker('finish',{id:claimPaid.id,state:'expired',device_version:claimPaid.device_version})).ok,true);
assert.equal((await member(PAID,'status',{endpoint:sub(3).endpoint,install_token:D})).active,true);
console.log('Member pre-send revision/owner revalidation + stale provider expiry isolation PASS');

await Q("update hajji_ticket_private.registrations set program='hajj',status='approved',amount=100000 where id=$1",[memberA]);
s=await admin('list');assert.equal(s.segments.free.installed,0);assert.equal(s.segments.paid.installed,2);
await Q("update hajji_ticket_private.push_installations set last_seen=now()-interval '181 days' where token_hash=hajji_ticket_private.hash($1)",[C]);
await Q("select hajji_ticket_private.push_wake()");
let expired=await Q("select count(*)::int c from hajji_ticket_private.push_installations where token_hash=hajji_ticket_private.hash($1)",[C]);assert.equal(expired[0].c,0);
assert.equal((await guest(C,'status')).active,false);
for(let i=0;i<42;i++){let x=await guest('9'.repeat(64),'status',{},null,'9'.repeat(64));if(i===41)assert.equal(x.status,'limit');}
assert.equal((await guest('9'.repeat(64),'disable',{},null,'9'.repeat(64))).status,'ok');
console.log('Upgrade tier + retention + rate limit + revocation after limit PASS');

}finally{await db.close();}
