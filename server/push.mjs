import webpush from 'web-push';
import {createHash} from 'node:crypto';

const destinations = new Set(['home','jaringan','komisi','kelas','ebook','profile']);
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
 if(!destinations.has(row?.destination)||typeof row.title!=='string'||typeof row.body!=='string'||row.title.length>80||row.body.length>180)return null;
 return JSON.stringify({title:row.title,body:row.body,destination:row.destination,tag:'autojualan-'+row.job_id});
}
export function memberCookie(value){
 const cookies=String(value??'').split(';').map(s=>s.trim()).filter(s=>s.startsWith('manasik_registration='));
 const secret=cookies.length===1?cookies[0].slice(21):'';
 return /^[a-f0-9]{64}$/.test(secret)?secret:null;
}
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
   let accepted=0,failed=0;
   // At most five parallel sends; no blind retry on network ambiguity.
   for(let i=0;i<rows.length;i+=5){
    await Promise.all(rows.slice(i,i+5).map(async row=>{
     let state='failed';
     const payload=safePayload(row);
     if(payload&&validSubscription({...row,consent:true})){
      try{
       await sender.sendNotification({endpoint:row.endpoint,keys:{p256dh:row.p256dh,auth:row.auth}},payload,{
        TTL:3600,urgency:'normal',timeout:7000,vapidDetails:{subject:'https://autojualan.biz.id',publicKey,privateKey}
       });
       state='accepted';accepted++;
      }catch(e){if([404,410].includes(e?.statusCode))state='expired';failed++;}
     }else failed++;
     try{await rpc('autojualan_push_worker',{k:cap,ticket,op:'finish',data:{id:row.id,state}});}catch{/* claim expires; ambiguous sends are not retried */}
    }));
   }
   return reply(200,{ok:true,accepted,failed});
  }catch{return reply(403,{error:'Akses worker tidak tersedia.'});}
 }
 if(req.headers.origin!=='https://'+req.headers.host||req.headers.host!=='autojualan.biz.id')return reply(403,{error:'Permintaan tidak diizinkan.'});
 const secret=memberCookie(req.headers.cookie);
 if(!secret)return reply(403,{error:'Masuk kembali ke Member Area.'});
 if(op==='config')return reply(200,{publicKey});
 if(!['status','enable','disable'].includes(op)||!validEndpoint(body.endpoint)||(op==='enable'&&!validSubscription(body)))return reply(400,{error:'Data perangkat tidak valid.'});
 const data=op==='enable'?{endpoint:body.endpoint,p256dh:body.p256dh,auth:body.auth,consent:true}:{endpoint:body.endpoint};
 try{
  const ip=createHash('sha256').update(String(req.headers['x-vercel-forwarded-for']??req.headers['x-forwarded-for']??'unknown').split(',')[0]).digest('hex');
  const result=await rpc('autojualan_push_member',{k:cap,secret,ip,op,data});
  if(result.status==='ok')return reply(200,{active:result.active===true});
  return reply(result.status==='denied'?403:400,{error:result.status==='limit'?'Batas perangkat tercapai. Nonaktifkan perangkat lama.':'Notifikasi belum bisa disimpan.'});
 }catch{return reply(503,{error:'Notifikasi belum bisa disimpan. Coba lagi.'});}
}