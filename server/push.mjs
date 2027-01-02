import webpush from 'web-push';
import {createHash,randomBytes} from 'node:crypto';

const destinations = new Set(['home','jaringan','komisi','kelas','ebook','profile']);
const visitorDestinations = new Set(['lp','contest']);
const INSTALL_COOKIE='__Host-aj_installation';
export function validEndpoint(value) {
 if(typeof value!=='string'||value.length>2048)return false;
 try {
  const u=new URL(value),h=u.hostname.toLowerCase();
  // Explicit provider allowlist, no userinfo, alternate ports or redirect targets.
  return u.protocol==='https:'&&!u.username&&!u.password&&!u.port&&!u.hash&&u.pathname.length>1&&
   (h==='fcm.googleapis.com'||h==='updates.push.services.mozilla.com'||h==='web.push.apple.com'||h.endsWith('.push.apple.com')||h.endsWith('.notify.windows.com')||h.endsWith('.wns.windows.com'));
 } catch{return false;}
}
export function validSubscription(data) {
 return validEndpoint(data?.endpoint)&&typeof data?.p256dh==='string'&&/^[A-Za-z0-9_-]{87}$/.test(data.p256dh)&&
 typeof data?.auth==='string'&&/^[A-Za-z0-9_-]{22}$/.test(data.auth)&&data.consent===true;
}
export function safePayload(row){
 if(!(row?.delivery_type==='visitor'?visitorDestinations:destinations).has(row?.destination)||typeof row.title!=='string'||typeof row.body!=='string'||row.title.length>80||row.body.length>180)return null;
 return JSON.stringify({title:row.title,body:row.body,destination:row.destination,tag:'autojualan-'+row.job_id});
}
export function memberCookie(value){
 const cookies=String(value??'').split(';').map(s=>s.trim()).filter(s=>s.startsWith('manasik_registration='));
 const secret=cookies.length===1?cookies[0].slice(21):'';
 return /^[a-f0-9]{64}$/.test(secret)?secret:null;
}
export function installationCookie(value){
 const cookies=String(value??'').split(';').map(s=>s.trim()).filter(s=>s.startsWith(INSTALL_COOKIE+'='));
 const secret=cookies.length===1?cookies[0].slice(INSTALL_COOKIE.length+1):'';
 return /^[a-f0-9]{64}$/.test(secret)?secret:null;
}
function installationHeader(secret){return INSTALL_COOKIE+'='+secret+'; Path=/; Max-Age=15552000; HttpOnly; Secure; SameSite=Lax';}
export async function handlePush(req,res,env=process.env,transport=fetch,sender=webpush){
 const reply=(code,body)=>res.status(code).json(body);
 res.setHeader('Cache-Control','private, no-store');res.setHeader('X-Content-Type-Options','nosniff');res.setHeader('Referrer-Policy','no-referrer');
 if(req.method!=='POST')return reply(405,{error:'Metode tidak tersedia.'});
 if(!/^application\/json(?:;|$)/i.test(req.headers['content-type']??''))return reply(403,{error:'Permintaan tidak diizinkan.'});
 let body;try{body=typeof req.body==='string'?JSON.parse(req.body):req.body;if(!body||typeof body!=='object'||Array.isArray(body)||JSON.stringify(body).length>4096)throw Error();}catch{return reply(400,{error:'Data tidak valid.'});}
 const op=new URL(req.url,'https://local.invalid').searchParams.get('action')??'';
 const base=env.VITE_SUPABASE_URL?.replace(/\/$/,''),key=env.VITE_SUPABASE_PUBLISHABLE_KEY,cap=env.HAJJI_TICKET_GATEWAY;
 const publicKey=env.AUTOJUALAN_PUSH_VAPID_PUBLIC_KEY,privateKey=env.AUTOJUALAN_PUSH_VAPID_PRIVATE_KEY;
 if(!base||!/^https:\/\/[a-z0-9-]+\.supabase\.co$/.test(base)||!key||!cap||!publicKey||!privateKey)return reply(503,{error:'Notifikasi belum tersedia.'});
 const rpc=async(name,args)=>{
  const r=await transport(base+'/rest/v1/rpc/'+name,{method:'POST',headers:{apikey:key,'Content-Type':'application/json'},body:JSON.stringify(args),cache:'no-store',redirect:'error',signal:AbortSignal.timeout(7000)});
  if(!r.ok)throw Error('RPC failed');return r.json();
 };
 if(op==='worker'){
  const ticket=body.ticket;
  if(typeof ticket!=='string'||!/^[a-f0-9]{64}$/.test(ticket))return reply(403,{error:'Akses ditolak.'});
  try{
   const result=await rpc('autojualan_push_worker',{k:cap,ticket,op:'claim',data:{}});
   const rows=Array.isArray(result?.deliveries)?result.deliveries.slice(0,20):[];
   let accepted=0,failed=0,skipped=0;
   // At most five parallel sends; no blind retry on network ambiguity.
   for(let i=0;i<rows.length;i+=5){
    await Promise.all(rows.slice(i,i+5).map(async row=>{
     let state='failed';
     const payload=safePayload(row);
     const visitor=row.delivery_type==='visitor';
     if(payload&&validSubscription({...row,consent:true})){
      try{
       // Both member and visitor may revoke consent or switch accounts after claim.
       // The revision is a hash of the exact endpoint, keys, consent and device timestamps.
       const revision=typeof row.device_version==='string'&&/^[a-f0-9]{64}$/.test(row.device_version)?row.device_version:null;
       if(!revision){state='skipped';skipped++;return;}
       const check=await rpc('autojualan_push_worker',{k:cap,ticket,op:visitor?'validate_visitor':'validate_member',data:{id:row.id,device_version:revision}});
       if(check?.ok!==true){state='skipped';skipped++;return;}
       await sender.sendNotification({endpoint:row.endpoint,keys:{p256dh:row.p256dh,auth:row.auth}},payload,{
        TTL:visitor?600:3600,urgency:'normal',timeout:7000,vapidDetails:{subject:'https://autojualan.biz.id',publicKey,privateKey}
       });
       state='accepted';accepted++;
       }catch(e){if([404,410].includes(e?.statusCode))state='expired';failed++;}
      finally {try{await rpc('autojualan_push_worker',{k:cap,ticket,op:'finish',data:{id:row.id,state,device_version:row.device_version,...(visitor?{delivery_type:'visitor'}:{})}});}catch{/* claim expires; ambiguous sends are not retried */}}
     }else{
      failed++;
      try{await rpc('autojualan_push_worker',{k:cap,ticket,op:'finish',data:{id:row.id,state,device_version:row.device_version,...(visitor?{delivery_type:'visitor'}:{})}});}catch{}
     }
    }));
   }
   return reply(200,{ok:true,accepted,failed,...(skipped?{skipped}:{})});
  }catch{return reply(403,{error:'Akses worker tidak tersedia.'});}
 }
 if(req.headers.origin!=='https://'+req.headers.host||req.headers.host!=='autojualan.biz.id')return reply(403,{error:'Permintaan tidak diizinkan.'});
 const secret=memberCookie(req.headers.cookie);
 const installSecret=installationCookie(req.headers.cookie);
 const ip=createHash('sha256').update(String(req.headers['x-vercel-forwarded-for']??req.headers['x-forwarded-for']??'unknown').split(',')[0]).digest('hex');
 if(op.startsWith('visitor-')){
  const action=op.slice(8);
  if(!['register','config','status','enable','disable'].includes(action))return reply(400,{error:'Data perangkat tidak valid.'});
  let token=installSecret;
  let data={};
  if(action==='register'){
   if(typeof body.installed!=='boolean'||body.notice!==true||!['lp','contest'].includes(body.stage))return reply(400,{error:'Data perangkat tidak valid.'});
   if(body.associate===true){
    if(body.installed||!secret)return reply(403,{error:'Masuk ke Member Area terlebih dahulu.'});
    if(!token)return reply(200,{ok:true,associated:false});
    data={stage:body.stage,installed:false,notice:true,associate:true};
   }else{
    if(!body.installed&&body.consent!==true)return reply(400,{error:'Izin notifikasi diperlukan.'});
    token=token||randomBytes(32).toString('hex');data={stage:body.stage,installed:body.installed,notice:true,...(!body.installed?{consent:true}:{})};
   }
  }else{
   if(!token){
    return action==='disable'?reply(200,{active:false,visitorEligible:false}):action==='status'?reply(200,{active:false,visitorEligible:false}):reply(403,{error:'Aktifkan notifikasi melalui halaman AUTOJUALAN.'});
   }
   if(body.endpoint!==undefined&&!validEndpoint(body.endpoint))return reply(400,{error:'Data perangkat tidak valid.'});
   if(action==='enable'){
    if(!validSubscription(body))return reply(400,{error:'Izin notifikasi diperlukan.'});
    data={endpoint:body.endpoint,p256dh:body.p256dh,auth:body.auth,consent:true};
   }else if(body.endpoint!==undefined)data={endpoint:body.endpoint};
  }
  try{
   const result=await rpc('autojualan_push_visitor',{k:cap,token,secret,ip,op:action,data});
   if(result?.status!=='ok')return reply(result?.status==='limit'?429:result?.status==='conflict'?409:403,{error:result?.status==='conflict'?'Nonaktifkan langganan sebelumnya, lalu aktifkan notifikasi kembali.':result?.status==='limit'?'Terlalu banyak permintaan. Coba lagi nanti.':'Notifikasi belum tersedia.'});
   if(action==='register'){
    if(!['lp','contest','free','paid'].includes(result.stage))throw Error('Invalid stage');
    res.setHeader('Set-Cookie',installationHeader(token));
    return reply(200,{ok:true,stage:result.stage,active:result.active===true,retired:result.retired===true,visitorEligible:result.visitorEligible===true});
   }
   if(action==='config')return reply(200,{publicKey});
   if(action==='disable'||action==='status')return reply(200,{active:action==='status'&&result.active===true,visitorEligible:result.visitorEligible===true});
   return reply(200,{active:result.active===true});
  }catch{return reply(503,{error:'Notifikasi belum bisa disimpan. Coba lagi.'});}
 }
 if(!secret)return reply(403,{error:'Masuk kembali ke Member Area.'});
 if(op==='config')return reply(200,{publicKey});
 if(!['status','enable','disable'].includes(op)||!validEndpoint(body.endpoint)||(op==='enable'&&!validSubscription(body)))return reply(400,{error:'Data perangkat tidak valid.'});
 const data=op==='enable'?{endpoint:body.endpoint,p256dh:body.p256dh,auth:body.auth,consent:true}:{endpoint:body.endpoint};
 if(installSecret)data.install_token=installSecret;
 try{
  const result=await rpc('autojualan_push_member',{k:cap,secret,ip,op,data});
  if(result.status==='ok')return reply(200,{active:result.active===true});
  return reply(result.status==='denied'?403:result.status==='conflict'?409:400,{error:result.status==='limit'?'Batas perangkat tercapai. Nonaktifkan perangkat lama.':result.status==='conflict'?'Nonaktifkan langganan sebelumnya, lalu aktifkan notifikasi kembali.':'Notifikasi belum bisa disimpan.'});
 }catch{return reply(503,{error:'Notifikasi belum bisa disimpan. Coba lagi.'});}
}