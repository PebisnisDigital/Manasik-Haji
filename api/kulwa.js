import {APP_ORIGIN} from '../server/autojualanDomain.js';
import {createHash} from 'node:crypto';
import {hostKitHtml} from '../server/kulwaHostKit.js';
export default async function handler(req,res){
 res.setHeader('Cache-Control','no-store');res.setHeader('X-Content-Type-Options','nosniff');res.setHeader('Referrer-Policy','no-referrer');
 const reply=(s,d)=>res.status(s).json(d),url=String(process.env.VITE_SUPABASE_URL||'').replace(/\/$/,'');const key=process.env.VITE_SUPABASE_PUBLISHABLE_KEY,k=process.env.HAJJI_TICKET_GATEWAY;
 if(req.method==='GET'&&new URL(req.url,APP_ORIGIN).searchParams.get('op')==='host-kit'){
  res.setHeader('X-Robots-Tag','noindex, nofollow, noarchive');
  res.setHeader('CDN-Cache-Control','no-store');
  res.setHeader('Vercel-CDN-Cache-Control','no-store');
  const auth=String(req.headers.authorization||'');
  if(!/^Bearer [A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/.test(auth)||auth.length>8192)return reply(401,{error:'Masuk sebagai superadmin.'});
  if(!url||!key)return reply(503,{error:'Verifikasi admin belum tersedia.'});
  try{
   const u=await fetch(url+'/auth/v1/user',{headers:{apikey:key,Authorization:auth},cache:'no-store',signal:AbortSignal.timeout(7000)});
   if(!u.ok)return reply(u.status===401||u.status===403?401:503,{error:'Sesi admin tidak dapat diverifikasi.'});
   const account=await u.json();
   if(account.app_metadata?.manasik_superadmin!==true)return reply(403,{error:'Akses hanya untuk superadmin.'});
   return reply(200,{html:hostKitHtml});
  }catch{return reply(503,{error:'Verifikasi admin belum tersedia.'});}
 }
 if(!url||!key||!k)return reply(503,{error:'Layanan KULWA belum tersedia.'});
 let op,data;try{if(req.method==='GET'){op='status';data={code:new URL(req.url,APP_ORIGIN).searchParams.get('code')||''};}else if(req.method==='POST'&&req.headers.origin==='https://'+req.headers.host&&String(req.headers['content-type']).startsWith('application/json')){data=typeof req.body==='string'?JSON.parse(req.body):req.body;op=data?.op;if(!data||Array.isArray(data)||typeof data!=='object'||JSON.stringify(data).length>4096||!['register','stats','traffic','crm-list','crm-save','crm-contact','crm-history','missions','activation-get','activation-start','activation-complete','activation-optout','recovery-get','recovery-request'].includes(op))return reply(400,{error:'Data tidak valid.'});}else return reply(405,{error:'Metode tidak tersedia.'});}catch{return reply(400,{error:'Data tidak valid.'});}
 const secret=String(req.headers.cookie??'').split(';').map(s=>s.trim()).find(s=>s.startsWith('manasik_registration='))?.slice(21)||'';
 const ip=createHash('sha256').update(String(req.headers['x-vercel-forwarded-for']??req.headers['x-forwarded-for']??'unknown').split(',')[0]).digest('hex');
 try{const r=await fetch(url+'/rest/v1/rpc/'+(op.startsWith('recovery-')?'hajji_affiliate_recovery':op.startsWith('activation-')?'hajji_affiliate_activation':op==='missions'?'hajji_affiliate_missions':op.startsWith('crm-')?'hajji_affiliate_crm':op==='traffic'?'hajji_affiliate_traffic':'hajji_kulwa_gateway'),{method:'POST',headers:{apikey:key,'Content-Type':'application/json'},body:JSON.stringify(op.startsWith('recovery-')?{k,op:op.slice(9),secret,data}:op.startsWith('activation-')?{k,op:op.slice(11),secret,data}:op==='missions'?{k,secret}:op.startsWith('crm-')?{k,op:op.slice(4),secret,data}:op==='traffic'?{k,op:'stats',secret,data:{}}:{k,op,secret,ip,data}),signal:AbortSignal.timeout(7000)});const d=await r.json();if(!r.ok){if(op.startsWith('crm-'))return reply(r.status===401||r.status===403?403:400,{error:typeof d.message==='string'&&/^(Akses|Prospek|Follow-up|Nomor WhatsApp|Data CRM|Pengingat)/.test(d.message)?d.message:'Permintaan CRM belum berhasil.'});return reply(503,{error:'Layanan KULWA belum tersedia.'});}if(d.error)return reply(400,{error:d.error});return reply(200,d);}catch{return reply(503,{error:'Layanan KULWA belum tersedia.'});}
}
