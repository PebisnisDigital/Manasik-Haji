import {memberProfile} from '../../server/member-profile.mjs';
import {verifyMember} from '../../server/member-session.js';
import {adminConnection} from '../../server/admin-connection.mjs';
import {libraryDownload} from '../../server/library-download.mjs';
import {paidLibraryDownloads} from '../../server/library-drive-links.mjs';
import {adminMemberEntry} from '../../server/admin-member-entry.mjs';
import {appOrigin,memberAccessUrl} from '../../server/autojualanDomain.js';
import {handleQr,QrisError} from '../../server/buatqris.mjs';
import {createHash} from 'node:crypto';
import {affiliateSignupOperation} from '../../server/affiliate-signup.mjs';
import {contestGroupRead} from '../../server/contest-group.mjs';
import {contestGuestCheckout} from '../../server/contest-guest-checkout.mjs';
export default async function handler(req,res){
 res.setHeader('Cache-Control','no-store');res.setHeader('X-Content-Type-Options','nosniff');res.setHeader('Referrer-Policy','no-referrer');
 const reply=(code,value)=>res.status(code).json(value);
 const requestUrl=new URL(req.url,'https://local.invalid');
 const path=requestUrl.pathname.replace(/^\/api\/registration\/?/,'');
 if(path==='admin-connection')return adminConnection(req,res);
 const ip=createHash('sha256').update(String(req.headers['x-vercel-forwarded-for']??req.headers['x-forwarded-for']??'unknown').split(',')[0]).digest('hex');
 if(path==='library-download')return libraryDownload(req,res,{ip});
 if(path==='contest-group'||path==='contest-group-open'){
  if(!['GET','HEAD'].includes(req.method))return reply(405,{url:null});
  const result=await contestGroupRead();
  if(path==='contest-group')return reply(result.status,result.body);
  if(result.status===200&&result.body.url){res.setHeader('Location',result.body.url);return res.status(302).end();}
  res.setHeader('Content-Type','text/plain; charset=utf-8');
  return res.status(503).send('Link grup Kontes 50 Juta belum tersedia. Coba lagi nanti atau hubungi admin.');
 }
 const op=req.method==='GET'&&!path?'get':req.method==='POST'?(path||'create'):'';
 if(!['member-profile','member-lesson','get','create','report','magic-link','redeem','qris-create','qris-check','coupon','affiliate','affiliate-request','affiliate-save','affiliate-withdraw','affiliate-bank-save','affiliate-proof','affiliate-notification-read','affiliate-follow-up','affiliate-network','lookup','resume','progress-get','progress-save','support-group','affiliate-signup','affiliate-verify','contest-checkout','contest-guest-checkout','contest-guest-get','contest-guest-report','contest-guest-qris-create','contest-guest-qris-check','contest-redeem','contest-transfer','contest-accept','admin-entry','admin-exit','logout'].includes(op))return reply(405,{error:'Metode tidak tersedia.'});
 if(req.method==='POST'&&(req.headers.origin!=='https://'+req.headers.host||!String(req.headers['content-type']).startsWith('application/json')))return reply(403,{error:'Permintaan tidak diizinkan.'});
 if(op==='affiliate-withdraw')return reply(403,{error:'Pencairan komisi hanya dilakukan admin.'});
 if(op==='admin-entry'||op==='admin-exit')return adminMemberEntry(req,res,op);
 // The member cookie is HttpOnly. End this browser session independently
 // of the registration service, including when its database is offline.
 if(op==='logout'){
  res.setHeader('Set-Cookie','manasik_registration=; HttpOnly; Secure; SameSite=Strict; Path=/; Max-Age=0; Expires=Thu, 01 Jan 1970 00:00:00 GMT');
  return reply(200,{signedOut:true});
 }
 let data={};try{data=typeof req.body==='string'?JSON.parse(req.body):req.body??{};if(!data||typeof data!=='object'||Array.isArray(data)||JSON.stringify(data).length>(op==='progress-save'?40000:4096))return reply(400,{error:'Data tidak valid.'});}catch{return reply(400,{error:'Data tidak valid.'});}
 // Keep private routes out of the referral namespace.
 if(op==='affiliate-save'&&['member-area','uji-kota','affiliasi'].includes(String(data.code??'').trim().toLowerCase()))return reply(400,{error:'Kode tidak valid atau dicadangkan.'});
 const key=process.env.VITE_SUPABASE_PUBLISHABLE_KEY,url=process.env.VITE_SUPABASE_URL,cap=process.env.HAJJI_TICKET_GATEWAY;
 if(!key||!url||!cap)return reply(503,{error:'Layanan pendaftaran belum dikonfigurasi.'});
 const sessionCookies=String(req.headers.cookie??'').split(';').map(s=>s.trim()).filter(s=>s.startsWith('manasik_registration='));
 const secret=sessionCookies[0]?.slice('manasik_registration='.length)??'';
 // Optional login troubleshooting returns only non-secret status codes. A
 // duplicate or invalid cookie must never authorize a member account.
 const sessionCheck=op==='get'&&requestUrl.searchParams.get('session-check')==='1';
 if(sessionCheck){
  const reason=sessionCookies.length===0?'missing':sessionCookies.length>1?'duplicate':!/^[a-f0-9]{64}$/.test(secret)?'invalid':null;
  if(reason)return reply(200,{registration:null,sessionCheck:reason});
 }
 // Scope member operations exclusively to the single HttpOnly session.
 if(['affiliate','affiliate-save','affiliate-bank-save','affiliate-withdraw','affiliate-proof','affiliate-network','affiliate-notification-read','member-lesson','member-profile'].includes(op)){
  const cookies=String(req.headers.cookie??'').split(';').filter(s=>s.trim().startsWith('manasik_registration='));
  if(cookies.length!==1||!/^[a-f0-9]{64}$/.test(secret)||'member_id' in data||'registration_id' in data)
   return reply(403,{error:'Sesi member tidak valid.'});
 }
 if(op==='member-profile')return memberProfile({url,key,cap,secret,ip,data},reply);
 if(op==='member-lesson'){
  if(typeof data.lesson!=='string'||!/^ai0[1-8]$/.test(data.lesson))return reply(404,{error:'Kelas tidak ditemukan.'});
  const access=await verifyMember(secret);
  if(access!=='approved')return reply(access==='unavailable'?503:403,{error:'Akses kelas belum tersedia.'});
  // All eight real course IDs are server-only and gated by verified paid access.
  const video=String(({ai01:process.env.CLASS_AI_01_VIDEO,ai02:process.env.CLASS_AI_02_VIDEO,ai03:process.env.CLASS_AI_03_VIDEO,ai04:process.env.CLASS_AI_04_VIDEO,ai05:process.env.CLASS_AI_05_VIDEO,ai06:process.env.CLASS_AI_06_VIDEO,ai07:process.env.CLASS_AI_07_VIDEO,ai08:process.env.CLASS_AI_08_VIDEO}[data.lesson])??'').trim();
  if(!/^[A-Za-z0-9_-]{11}$/.test(video)||video==='2s5dapDuZSg')return reply(503,{error:'Materi kelas belum tersedia.'});
  return reply(200,{example:false,video});
 }
 if(op.startsWith('contest-guest-'))return contestGuestCheckout(req,res,{op,data,ip,key,url,cap});
 if(op==='affiliate'&&data.view==='checkout-profile'&&
    (!/^[a-f0-9]{64}$/.test(secret)||String(req.headers.cookie??'').split(';').filter(s=>s.trim().startsWith('manasik_registration=')).length!==1))
  return reply(403,{error:'Buka Magic Link Kontes Anda untuk melanjutkan upgrade.'});
 if(op==='contest-transfer'||op==='contest-accept'){
  const issue=op==='contest-transfer',valid=value=>typeof value==='string'&&/^[a-f0-9]{64}$/.test(value);
  if(String(req.headers.cookie??'').split(';').filter(s=>s.trim().startsWith('manasik_registration=')).length>1||
    (secret&&!valid(secret))||(issue&&!secret))return reply(403,{error:'Sesi tidak aktif.'});
  if(issue?Object.keys(data).length!==0:(!valid(data.token)||Object.keys(data).length!==1))return reply(400,{error:'Link tidak valid.'});
  try{
   const response=await fetch(url+'/rest/v1/rpc/autojualan_contest_browser_transfer',{method:'POST',
    headers:{apikey:key,'Content-Type':'application/json'},signal:AbortSignal.timeout(9000),
    body:JSON.stringify({k:cap,ip,secret,token:issue?null:data.token})});
   if(!response.ok)throw Error();
   const r=await response.json();
   if(r.status==='limited')return reply(429,{error:'Tunggu sebentar sebelum mencoba lagi.'});
   if(r.status==='signed_in')return reply(409,{error:'Browser ini sudah masuk. Keluar dulu jika ingin berganti akun.'});
   if(issue&&r.status==='issued'&&valid(r.token)&&r.token!==secret)return reply(200,{token:r.token});
   if(!issue&&r.status==='accepted'&&valid(r.secret)&&r.secret!==data.token&&r.secret!==secret){
    res.setHeader('Set-Cookie','manasik_registration='+r.secret+'; HttpOnly; Secure; SameSite=Strict; Path=/; Max-Age=31536000');
    return reply(200,{ok:true,next:'/affiliasi'});
   }
   return reply(403,{error:issue?'Buka halaman afiliasi dengan sesi kontes aktif.':'Link sudah dipakai atau kedaluwarsa. Buat link baru di browser yang masih masuk.'});
  }catch{return reply(503,{error:'Koneksi gagal. Coba lagi.'});}
 }
 if(op==='contest-checkout'){
  if(!/^[a-f0-9]{64}$/.test(secret)||String(req.headers.cookie).split(';').filter(s=>s.trim().startsWith('manasik_registration=')).length!==1)
   return reply(409,{error:'Sesi berubah. Muat ulang halaman.'});
  if(!/^HJ-[A-F0-9]{12}$/.test(data.contest_id)||data.consent!==true||!Number.isInteger(data.expected_amount))
   return reply(400,{error:'Periksa data pendaftaran.'});
  try{
   const response=await fetch(url+'/rest/v1/rpc/autojualan_contest_checkout',{method:'POST',headers:{apikey:key,'Content-Type':'application/json'},body:JSON.stringify({k:cap,secret,ip,data}),signal:AbortSignal.timeout(9000)});
   const result=await response.json();
   if(!response.ok)return reply(503,{error:'Tagihan belum dapat dimuat. Periksa status pembayaran sebelum mencoba lagi.'});
   const errors={
    identity:'Gunakan nama, email, dan WhatsApp yang sama dengan akun afiliasi aktif.',
    session:'Sesi atau tagihan berubah. Muat ulang halaman sebelum melanjutkan.',
    price:'Harga atau kupon berubah. Muat ulang penawaran.',
    payment:'Metode pembayaran tidak tersedia. Pilih kembali metode pembayaran.',
    limited:'Terlalu banyak percobaan. Coba lagi nanti.'
   };
   if(Object.hasOwn(errors,result?.failure))return reply(result.failure==='limited'?429:409,{error:errors[result.failure]});
   const r=result?.registration;
   if(!/^[a-f0-9]{64}$/.test(result?.secret)||result.secret===secret||r?.id!==data.contest_id||r.status!=='pending'||
      r.program!=='hajj'||r.access_suspended!==false||r.amount!==data.expected_amount||r.payment_method!==data.method||!result.ticket||result.memberAreaAccess==='paid')
    return reply(503,{error:'Periksa status tagihan sebelum mencoba lagi.'});
   res.setHeader('Set-Cookie','manasik_registration='+result.secret+'; HttpOnly; Secure; SameSite=Strict; Path=/; Max-Age=31536000');
   return reply(200,{registration:r,ticket:result.ticket,server_now:result.server_now});
  }catch{return reply(503,{error:'Periksa status tagihan sebelum mencoba lagi.'});}
 }
 if(op==='affiliate-signup'||op==='affiliate-verify'){
  if(String(req.headers.cookie??'').split(';').filter(s=>s.trim().startsWith('manasik_registration=')).length>1)return reply(409,{error:'Sesi browser tidak valid. Gunakan browser lain atau hubungi admin.'});
  const result=await affiliateSignupOperation({op,data,ip,secret});
  // Only a fresh registration can return a scoped, server-issued session.
  // Neither the original registration bearer nor a Magic Link is exposed in JSON.
  if(result.status===200&&result.body?.ok===true){
   if(result.body.existing===true){
    const next=result.body.next;
    if(next!=='/member-area'&&next!=='/affiliasi')return reply(503,{error:'Akses pendaftaran belum tersedia.'});
    return reply(200,{ok:true,existing:true,next,...(result.body.alreadySignedIn===true?{alreadySignedIn:true}:{})});
   }
   if(result.body.next!=='/affiliasi'||typeof result.cookie!=='string'||!/^[a-f0-9]{64}$/.test(result.cookie))return reply(503,{error:'Akses pendaftaran belum tersedia.'});
   res.setHeader('Set-Cookie','manasik_registration='+result.cookie+'; HttpOnly; Secure; SameSite=Strict; Path=/; Max-Age=31536000');
   return reply(200,{ok:true,next:'/affiliasi'});
  }
  return reply(result.status,result.body);
 }
 try{
 const qrisOp=op==='qris-create'||op==='qris-check';const qris=qrisOp?await handleQr(op,secret):null;
 const response=await fetch(url+'/rest/v1/rpc/hajji_ticket_gateway',{method:'POST',headers:{apikey:key,'Content-Type':'application/json'},body:JSON.stringify({k:cap,op:qrisOp?'get':op,secret,ip,data}),signal:AbortSignal.timeout(7000)});
 let result=await response.json();
 if(response.ok&&op==='get'&&!result?.registration&&!result?.memberAreaAccess&&sessionCookies.length===1&&/^[a-f0-9]{64}$/.test(secret)){
  // A valid, still-active free browser session can be exchanged only for an
  // explicitly paid admin upgrade of that exact account. No contact lookup.
  const upgraded=await fetch(url+'/rest/v1/rpc/autojualan_contest_admin_upgrade_resume',{method:'POST',headers:{apikey:key,'Content-Type':'application/json'},body:JSON.stringify({k:cap,secret}),signal:AbortSignal.timeout(7000)});
  if(!upgraded.ok)return reply(503,{error:'Sesi upgrade belum dapat diperiksa. Coba lagi.'});
  const next=await upgraded.json();
  if(next!==null){
   const r=next?.registration;
   if(next?.memberAreaAccess!=='paid'||r?.status!=='approved'||r.access_suspended!==false||!['hajj','umrah'].includes(r.program)||!/^HJ-[A-F0-9]{12}$/.test(r.id??'')||!/^([a-f0-9]{64})$/.test(next.secret??'')||next.secret===secret)return reply(503,{error:'Sesi upgrade belum dapat diperiksa.'});
   result=next;
  }
 }
 if(!response.ok){
  if(response.status===403&&['Menu ini khusus member berbayar.','Akses affiliate tidak aktif.'].includes(result.message))return reply(403,{error:result.message});
  return reply(response.status===403?503:400,{error:response.status>=500||response.status===403?'Layanan belum tersedia.':String(result.message??'Permintaan gagal.').slice(0,180)});
 }
 if(result.error)return reply(429,{error:result.error});
 // Return only the account's verified checkout identity, never the rest of its
 // affiliate dashboard, to the signed-in contest buyer.
 if(op==='affiliate'&&data.view==='checkout-profile'){
  const r=result.registration,a=result.affiliate;
  if(!/^[a-f0-9]{64}$/.test(secret)||String(req.headers.cookie??'').split(';').filter(s=>s.trim().startsWith('manasik_registration=')).length!==1||
      result.memberAreaAccess!=='affiliate_only'||r?.program!=='affiliate_only'||r.status!=='affiliate_only'||r.access_suspended!==false||
      !/^HJ-[A-F0-9]{12}$/.test(r.id??'')||a?.member_id!==r.id||a.eligible!==true||
      typeof r.name!=='string'||typeof r.email!=='string'||typeof r.phone!=='string')
   return reply(403,{error:'Buka Magic Link Kontes Anda untuk melanjutkan upgrade.'});
  return reply(200,{registration:{id:r.id,name:r.name,email:r.email,phone:r.phone},coupon:a.coupon_code});
 }
 if(op==='contest-redeem'){
  // Accept a new, scoped session only from the gateway. Never route by the
  // incoming cookie, URL flags, or a client-provided destination.
  const r=result.registration,registered=result.contestRegistration?.status==='registered'&&result.contestRegistration?.product==='contest_50juta';
  const membership=['hajj','umrah'].includes(r?.program);
  const paid=membership&&r.status==='approved'&&result.memberAreaAccess==='paid'&&result.next==='/member-area';
  const free=result.memberAreaAccess==='affiliate_only'&&result.next==='/affiliasi'&&
   ((r?.program==='affiliate_only'&&r.status==='affiliate_only')||(membership&&['pending','reported'].includes(r.status)));
  if(result.ok!==true||!registered||r?.access_suspended!==false||!/^HJ-[A-F0-9]{12}$/.test(r?.id??'')||!(paid||free)||typeof result.secret!=='string'||!/^[a-f0-9]{64}$/.test(result.secret))return reply(403,{error:'Magic Link Kontes tidak aktif. Hubungi admin.'});
  res.setHeader('Set-Cookie','manasik_registration='+result.secret+'; HttpOnly; Secure; SameSite=Strict; Path=/; Max-Age=31536000');
  return reply(200,{ok:true,next:result.next,memberAreaAccess:result.memberAreaAccess,memberId:r.id});
 }
 if((op==='magic-link'||op==='lookup')&&typeof result.href==='string'&&appOrigin(req.headers.host)){
  result.href=memberAccessUrl(result.href).href;
 }
 const activeSecret=result.secret??secret;
 if(result.secret){res.setHeader('Set-Cookie','manasik_registration='+result.secret+'; HttpOnly; Secure; SameSite=Strict; Path=/; Max-Age=31536000');delete result.secret;}
 else if(op==='lookup'&&result.lookup==='new'){res.setHeader('Set-Cookie','manasik_registration=; HttpOnly; Secure; SameSite=Strict; Path=/; Max-Age=0');}
 if(qrisOp)result.qris=qris;else if((op==='get'||op==='lookup'&&result.lookup==='verified')&&result.registration?.status==='pending' ){try{result.qris=await handleQr('get',activeSecret);}catch{}}
 if(sessionCheck)result.sessionCheck=result.registration?'recognized':'unrecognized';
 // Member area already checked the cookie and role; downloads then go straight to Drive.
 delete result.libraryDownloads;
 if(op==='get'&&!sessionCheck){const links=paidLibraryDownloads(result,sessionCookies);if(links)result.libraryDownloads=links;}

 return reply(200,result);
 }catch(err){if(err instanceof QrisError)return reply(err.code==='rate_limited'?429:503,{error:err.message,code:err.code});console.warn('Registration request failed',{operation:op});return reply(503,{error:'Layanan pendaftaran belum tersambung.'});}
}
