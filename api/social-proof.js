import {APP_ORIGIN} from '../server/autojualanDomain.js';
// Public list and time-limited links, restricted by Supabase RLS.
const fields='id,title,display_name,caption,category,placement,media_type,poster_path,sort_order';
const validId=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const validPath=/^[a-f0-9-]{36}\.(jpg|png|webp|mp4)$/;
export default async function handler(req,res){
 res.setHeader('Cache-Control','no-store');res.setHeader('X-Content-Type-Options','nosniff');res.setHeader('Referrer-Policy','no-referrer');
 if(req.method!=='GET')return res.status(405).json({error:'GET only'});
 const base=String(process.env.VITE_SUPABASE_URL||'').replace(/\/$/,'');const key=process.env.VITE_SUPABASE_PUBLISHABLE_KEY;
 if(!/^https:\/\/[a-z0-9-]+\.supabase\.co$/.test(base)||!key)return res.status(503).json({error:'Social proof unavailable'});
 const headers={apikey:key,...(key.startsWith('eyJ')?{Authorization:'Bearer '+key}:{})};
 const q=new URL(req.url,APP_ORIGIN).searchParams,id=q.get('id'),kind=q.get('media');
 try{
  if(id||kind){
   if(!id||!validId.test(id)||!['main','poster'].includes(kind))return res.status(400).json({error:'Invalid media'});
   const r=await fetch(base+'/rest/v1/hajji_social_proof?select=media_path,poster_path&id=eq.'+id+'&published=eq.true&consent=eq.true&limit=1',{headers,signal:AbortSignal.timeout(7000)});
   if(!r.ok)throw Error('proof query');const rows=await r.json();const path=kind==='poster'?rows[0]?.poster_path:rows[0]?.media_path;
   if(!path||!validPath.test(path))return res.status(404).json({error:'Media not found'});
   const signed=await fetch(base+'/storage/v1/object/sign/hajji-social-proof/'+path,{method:'POST',headers:{...headers,'Content-Type':'application/json'},body:JSON.stringify({expiresIn:3600}),signal:AbortSignal.timeout(7000)});
   if(!signed.ok)throw Error('sign');const data=await signed.json();const url=new URL('/storage/v1'+data.signedURL,base);
   if(url.origin!==base||!url.pathname.startsWith('/storage/v1/object/sign/hajji-social-proof/'))throw Error('invalid signed path');
   res.setHeader('Location',url.href);return res.status(302).end();
  }
  const r=await fetch(base+'/rest/v1/hajji_social_proof?select='+fields+'&published=eq.true&consent=eq.true&order=sort_order.asc,created_at.desc&limit=80',{headers,signal:AbortSignal.timeout(7000)});
  if(!r.ok)throw Error('proof list');return res.status(200).json({items:await r.json()});
 }catch{return res.status(503).json({error:'Social proof unavailable'});}
}
