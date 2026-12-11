import {createHash} from 'node:crypto';
export default async function handler(req,res){
 res.setHeader('Cache-Control','no-store');res.setHeader('X-Content-Type-Options','nosniff');res.setHeader('Referrer-Policy','no-referrer');
 const reply=(s,d)=>res.status(s).json(d),url=String(process.env.VITE_SUPABASE_URL||'').replace(/\/$/,'');const key=process.env.VITE_SUPABASE_PUBLISHABLE_KEY,k=process.env.HAJJI_TICKET_GATEWAY;
 if(!url||!key||!k)return reply(503,{error:'Layanan KULWA belum tersedia.'});
 let op,data;try{if(req.method==='GET'){op='status';data={code:new URL(req.url,'https://hajji.digital').searchParams.get('code')||''};}else if(req.method==='POST'&&req.headers.origin==='https://'+req.headers.host&&String(req.headers['content-type']).startsWith('application/json')){data=typeof req.body==='string'?JSON.parse(req.body):req.body;op=data?.op;if(!data||Array.isArray(data)||typeof data!=='object'||JSON.stringify(data).length>4096||!['register','stats','traffic'].includes(op))return reply(400,{error:'Data tidak valid.'});}else return reply(405,{error:'Metode tidak tersedia.'});}catch{return reply(400,{error:'Data tidak valid.'});}
 const secret=String(req.headers.cookie??'').split(';').map(s=>s.trim()).find(s=>s.startsWith('manasik_registration='))?.slice(21)||'';
 const ip=createHash('sha256').update(String(req.headers['x-vercel-forwarded-for']??req.headers['x-forwarded-for']??'unknown').split(',')[0]).digest('hex');
 try{const r=await fetch(url+'/rest/v1/rpc/'+(op==='traffic'?'hajji_affiliate_traffic':'hajji_kulwa_gateway'),{method:'POST',headers:{apikey:key,'Content-Type':'application/json'},body:JSON.stringify(op==='traffic'?{k,op:'stats',secret,data:{}}:{k,op,secret,ip,data}),signal:AbortSignal.timeout(7000)});const d=await r.json();if(!r.ok)return reply(503,{error:'Layanan KULWA belum tersedia.'});if(d.error)return reply(400,{error:d.error});return reply(200,d);}catch{return reply(503,{error:'Layanan KULWA belum tersedia.'});}
}
