// Read-only workspace quota; credentials stay on the server.
const ORIGIN='https://hajji.digital';
const platforms=['threads','whatsapp','instagram','facebook','youtube','tiktok','linkedin','shopee','twitter','telegram','pinterest'];
const valid=n=>Number.isSafeInteger(n)&&n>=0;
export function normalizeCapacity(raw){
 if(!raw||!valid(raw.total)||!valid(raw.limit))throw Error('Respons kuota tidak valid.');
 const used=raw.total,limit=raw.limit,remaining=Math.max(0,limit-used);
 const ratio=limit===0?100:used/limit*100;
 const level=remaining===0?'full':ratio>=90?'critical':ratio>=80?'warning':'normal';
 return {used,limit,remaining,percent:Math.round(ratio*10)/10,level,platforms:Object.fromEntries(platforms.filter(p=>valid(raw[p])).map(p=>[p,raw[p]])),checkedAt:new Date().toISOString()};
}
export async function getCapacity(){
 const a=process.env.REPLIZ_ACCESS_KEY,s=process.env.REPLIZ_SECRET_KEY;
 if(!a||!s)throw Error('Konfigurasi kapasitas belum tersedia.');
 const r=await fetch('https://api.repliz.com/public/account/count',{method:'GET',headers:{Authorization:'Basic '+Buffer.from(a+':'+s).toString('base64')},signal:AbortSignal.timeout(7000),redirect:'error'});
 if(!r.ok)throw Error('Kuota belum dapat diperiksa.');
 return normalizeCapacity(await r.json());
}
export async function capacityAdmin(req,res){
 const reply=(status,data)=>res.status(status).json(data);
 if(req.method!=='POST'||req.headers.origin!==ORIGIN||req.headers.host!=='hajji.digital'||!String(req.headers['content-type']).startsWith('application/json'))return reply(403,{error:'Permintaan tidak diizinkan.'});
 const auth=req.headers.authorization;
 if(typeof auth!=='string'||!/^Bearer [A-Za-z0-9_.-]+$/.test(auth)||auth.length>10000)return reply(401,{error:'Login superadmin diperlukan.'});
 const url=process.env.VITE_SUPABASE_URL,key=process.env.VITE_SUPABASE_PUBLISHABLE_KEY;
 if(!url||!key)return reply(503,{error:'Konfigurasi belum tersedia.'});
 try{
  const r=await fetch(url+'/auth/v1/user',{headers:{apikey:key,Authorization:auth},signal:AbortSignal.timeout(5000),redirect:'error'});
  if(!r.ok)return reply(403,{error:'Akses superadmin diperlukan.'});
  const u=await r.json();
  if(u.app_metadata?.manasik_superadmin!==true)return reply(403,{error:'Akses superadmin diperlukan.'});
  return reply(200,await getCapacity());
 }catch{return reply(503,{error:'Kapasitas belum dapat diperiksa. Coba muat ulang.'});}
}
