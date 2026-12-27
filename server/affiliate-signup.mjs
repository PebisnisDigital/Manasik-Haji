const failed=(status,error)=>({status,body:{error}});
export function normalizeAffiliateInput(value){
 if(!value||Object.keys(value).some(k=>!['name','phone','email'].includes(k)))return null;
 if(!['name','phone','email'].every(k=>typeof value[k]==='string'))return null;
 const name=value.name.trim().replace(/\s+/g,' '),email=value.email.trim().toLowerCase();
 const phone=value.phone.trim().replace(/[\s()-]/g,'').replace(/^\+/,'').replace(/^0/,'62');
 if(name.length<2||name.length>60||/[\u0000-\u001f]/.test(name)||email.length>150||!/^([^\s@]+)@([^\s@]+)\.([^\s@]+)$/.test(email)||!/^628[0-9]{7,12}$/.test(phone))return null;
 return {name,email,phone};
}

const collisionMessage='Pendaftaran belum dapat dibuat. Jika sudah pernah daftar, buka Member Area di browser sebelumnya atau hubungi admin.';
export async function affiliateSignupOperation({op,data,ip,secret='',env=process.env,fetcher=fetch}){
 // The held email-verification flow is deliberately not active.
 if(op!=='affiliate-signup')return failed(405,'Metode tidak tersedia.');
 if(env.AUTOJUALAN_CONTEST_DIRECT_SIGNUP_ENABLED!=='1')return failed(503,'Pendaftaran afiliasi gratis belum dibuka.');
 const endpoint=env.VITE_SUPABASE_URL,key=env.VITE_SUPABASE_PUBLISHABLE_KEY,cap=env.HAJJI_TICKET_GATEWAY;
 if(!endpoint||!key||!cap)return failed(503,'Pendaftaran afiliasi belum tersedia.');
 const input=normalizeAffiliateInput(data);
 if(!input)return failed(400,'Periksa nama, nomor WhatsApp dan email.');
 // Never replace an existing account session via unauthenticated signup.
 if(secret)return failed(409,collisionMessage);
 try{
  const response=await fetcher(endpoint+'/rest/v1/rpc/autojualan_affiliate_register',{method:'POST',headers:{apikey:key,'Content-Type':'application/json'},body:JSON.stringify({k:cap,ip,data:input}),signal:AbortSignal.timeout(7000)});
  if(!response.ok)return failed(503,'Layanan pendaftaran belum tersedia.');
  const result=await response.json();
  if(result?.status==='limited')return failed(429,'Terlalu banyak percobaan. Coba lagi nanti.');
  // The generic duplicate response cannot recover or reveal another identity.
  if(result?.status==='denied')return failed(409,collisionMessage);
  if(result?.status!=='created'||!/^[a-f0-9]{64}$/.test(result.secret??''))return failed(503,'Pendaftaran belum tersedia.');
  // Only the adapter receives the new random bearer; the public JSON never does.
  return {status:200,body:{ok:true,next:'/member-area'},cookie:result.secret};
 }catch{return failed(503,'Layanan pendaftaran belum tersedia. Coba lagi nanti.');}
}
