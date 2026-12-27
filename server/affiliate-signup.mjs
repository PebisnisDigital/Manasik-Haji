import {createHash,randomBytes} from 'node:crypto';
const next='/member-area?verify=affiliate';
const accepted=()=>({status:200,body:{ok:true,next}});
const failed=(status,error)=>({status,body:{error}});
const hash=value=>createHash('sha256').update(value).digest('hex');
export function normalizeAffiliateInput(value){
 if(!value||Object.keys(value).some(k=>!['name','phone','email'].includes(k)))return null;
 if(!['name','phone','email'].every(k=>typeof value[k]==='string'))return null;
 const name=value.name.trim().replace(/\s+/g,' '),email=value.email.trim().toLowerCase();
 const phone=value.phone.trim().replace(/[\s()-]/g,'').replace(/^\+/,'').replace(/^0/,'62');
 if(name.length<2||name.length>60||/[\u0000-\u001f]/.test(name)||email.length>150||!/^([^\s@]+)@([^\s@]+)\.([^\s@]+)$/.test(email)||!/^628[0-9]{7,12}$/.test(phone))return null;
 return {name,email,phone};
}
export async function affiliateSignupOperation({op,data,ip,env=process.env,fetcher=fetch,random=()=>randomBytes(32).toString('hex')}){
 if(env.AUTOJUALAN_FREE_AFFILIATE_ENABLED!=='1')return failed(503,'Pendaftaran afiliasi gratis belum dibuka.');
 const endpoint=env.VITE_SUPABASE_URL,key=env.VITE_SUPABASE_PUBLISHABLE_KEY,cap=env.HAJJI_TICKET_GATEWAY;
 if(!endpoint||!key||!cap)return failed(503,'Pendaftaran afiliasi belum tersedia.');
 async function rpc(functionName,body){
  const response=await fetcher(endpoint+'/rest/v1/rpc/'+functionName,{method:'POST',headers:{apikey:key,'Content-Type':'application/json'},body:JSON.stringify({k:cap,ip,...body}),signal:AbortSignal.timeout(7000)});
  if(!response.ok)throw new Error('affiliate-rpc');
  return response.json();
 }
 try{
  if(op==='affiliate-verify'){
   if(Object.keys(data).length!==1||typeof data.token!=='string'||!/^[a-f0-9]{64}$/.test(data.token))return failed(400,'Tautan tidak valid. Daftar ulang jika sudah kedaluwarsa.');
   const result=await rpc('autojualan_affiliate_confirm',{token_hash:hash(data.token)});
   if(result?.status!=='verified'||!/^[a-f0-9]{64}$/.test(result.secret??''))return failed(400,'Tautan tidak valid, sudah digunakan, atau akun sudah terdaftar. Hubungi admin bila perlu.');
   return {status:200,body:{ok:true,next:'/member-area'},cookie:result.secret};
  }
  if(op!=='affiliate-signup')return failed(405,'Metode tidak tersedia.');
  const input=normalizeAffiliateInput(data);
  if(!input)return failed(400,'Periksa nama, nomor WhatsApp dan email.');
  if(!env.AUTOJUALAN_AFFILIATE_RESEND_API_KEY||!env.AUTOJUALAN_AFFILIATE_FROM)return failed(503,'Verifikasi email belum tersedia. Hubungi admin.');
  const token=random(),token_hash=hash(token);
  const result=await rpc('autojualan_affiliate_challenge',{token_hash,data:input});
  if(result?.status==='throttled')return accepted(); // generic: do not reveal whether the address exists
  if(result?.status!=='send')return failed(503,'Pendaftaran afiliasi belum tersedia.');
  const url='https://autojualan.biz.id/member-area?verify=affiliate#affiliate_token='+token;
  const send=await fetcher('https://api.resend.com/emails',{method:'POST',headers:{Authorization:'Bearer '+env.AUTOJUALAN_AFFILIATE_RESEND_API_KEY,'Content-Type':'application/json','Idempotency-Key':'affiliate-verify/'+token_hash},body:JSON.stringify({from:env.AUTOJUALAN_AFFILIATE_FROM,to:[input.email],subject:'Verifikasi pendaftaran afiliasi AUTOJUALAN',text:'Buka tautan berikut untuk verifikasi email dan melanjutkan pendaftaran afiliasi gratis AUTOJUALAN. Tautan hanya berlaku 20 menit dan sekali digunakan.\n\n'+url+'\n\nJika tidak mendaftar, abaikan email ini. Akun berbayar tetap menggunakan akses member sebelumnya.'}),signal:AbortSignal.timeout(7000)});
  if(!send.ok)return failed(503,'Email belum terkirim. Coba lagi nanti atau hubungi admin.');
  return accepted();
 }catch{return failed(503,'Layanan verifikasi belum tersedia. Coba lagi nanti.');}
}
