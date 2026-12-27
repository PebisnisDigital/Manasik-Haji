// Only a current registered session can read the invite or issue a private access link.
export function validContestGroupUrl(value){
 return typeof value==='string'&&value===value.trim()&&/^https:\/\/chat\.whatsapp\.com\/[A-Za-z0-9]{16,64}$/.test(value)?value:null;
}
const bearer=value=>typeof value==='string'&&/^[a-f0-9]{64}$/.test(value);
export function contestCookie(header){
 const values=String(header??'').split(';').map(s=>s.trim()).filter(s=>s.startsWith('manasik_registration=')).map(s=>s.slice(21));
 return values.length===1&&bearer(values[0])?values[0]:'';
}
export async function contestAccessOperation({op,secret='',ip='',data={},env=process.env,fetcher=fetch}){
 const fail=(status,error)=>({status,body:op==='group'?{url:null}:{error}});
 if(!['group','issue','redeem'].includes(op))return fail(405,'Metode tidak tersedia.');
 if(op!=='redeem'&&!bearer(secret))return fail(401,'Masuk sebagai peserta terlebih dahulu.');
 const token=op==='redeem'?data.token:null;
 if(op==='redeem'&&(!bearer(token)||Object.keys(data).length!==1)||op==='issue'&&Object.keys(data).length!==0)return fail(400,'Tautan tidak valid.');
 const key=env.VITE_SUPABASE_PUBLISHABLE_KEY,url=env.VITE_SUPABASE_URL,k=env.HAJJI_TICKET_GATEWAY;
 if(!key||!url||!k)return fail(503,'Layanan akses belum tersedia.');
 try{
  const r=await fetcher(url.replace(/\/$/,'')+'/rest/v1/rpc/autojualan_contest_access',{method:'POST',headers:{apikey:key,'Content-Type':'application/json'},body:JSON.stringify({k,op,secret:bearer(secret)?secret:'',ip,token}),cache:'no-store',signal:AbortSignal.timeout(7000)});
  if(!r.ok)return fail(503,'Layanan akses belum tersedia.');
  const d=await r.json();
  if(d?.status==='limited')return fail(429,'Terlalu banyak percobaan. Coba lagi nanti.');
  if(d?.status==='denied')return fail(403,op==='redeem'?'Magic Link tidak aktif, sudah dipakai, atau ada akun lain di browser ini.':'Akses peserta tidak tersedia.');
  if(op==='group'&&d?.status==='ok')return {status:200,body:{url:validContestGroupUrl(d.url)}};
  if(op==='issue'&&d?.status==='issued'&&bearer(d.token)&&typeof d.expires_at==='string')return {status:200,body:{ok:true,href:'/member-area?access=1&affiliate=1#token='+d.token,expires_at:d.expires_at}};
  if(op==='redeem'&&d?.status==='redeemed'&&bearer(d.secret))return {status:200,body:{ok:true,next:'/member-area'},cookie:d.secret};
  return fail(503,'Layanan akses belum tersedia.');
 }catch{return fail(503,'Layanan akses belum tersedia.');}
}
export function contestGroupRead({secret='',ip='',env=process.env,fetcher=fetch}={}){
 return contestAccessOperation({op:'group',secret,ip,env,fetcher});
}
