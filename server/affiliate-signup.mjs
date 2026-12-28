const failed=(status,error)=>({status,body:{error}});
export function normalizeAffiliateInput(value){
 if(!value||Object.keys(value).some(k=>!['name','phone','email','referral_code'].includes(k)))return null;
 if(!['name','phone','email'].every(k=>typeof value[k]==='string'))return null;
 const name=value.name.trim().replace(/\s+/g,' '),email=value.email.trim().toLowerCase();
 const phone=value.phone.trim().replace(/[\s()-]/g,'').replace(/^\+/,'').replace(/^0/,'62');
 if(name.length<2||name.length>60||/[\u0000-\u001f]/.test(name)||email.length>150||!/^([^\s@]+)@([^\s@]+)\.([^\s@]+)$/.test(email)||!/^628[0-9]{7,12}$/.test(phone))return null;
 const referral=typeof value.referral_code==='string'?value.referral_code.trim().toUpperCase():'';
 return {name,email,phone,...(/^[A-Z0-9][A-Z0-9-]{2,29}$/.test(referral)?{referral_code:referral}:{})};
}

const collisionMessage='Gunakan browser tempat kamu masuk atau buka tautan pribadi yang sudah kamu miliki.';
export async function affiliateSignupOperation({op,data,ip,secret='',env=process.env,fetcher=fetch}){
 // The held email-verification flow is deliberately not active.
 if(op!=='affiliate-signup')return failed(405,'Metode tidak tersedia.');
 if(env.AUTOJUALAN_CONTEST_DIRECT_SIGNUP_ENABLED!=='1')return failed(503,'Pendaftaran afiliasi gratis belum dibuka.');
 const endpoint=env.VITE_SUPABASE_URL,key=env.VITE_SUPABASE_PUBLISHABLE_KEY,cap=env.HAJJI_TICKET_GATEWAY;
 if(!endpoint||!key||!cap)return failed(503,'Pendaftaran afiliasi belum tersedia.');
 const useSession=data?.use_session===true;
 if(useSession&&Object.keys(data).some(key=>!['use_session','referral_code'].includes(key)))return failed(400,'Data tidak valid.');
 if(useSession&&!secret)return failed(409,collisionMessage);
 try{
  // Existing members may join the contest without creating a registration,
  // changing payment status, or replacing their session. The submitted contact
  // fields cannot establish account ownership; only a current gateway session can.
  if(secret){
   if(!/^[a-f0-9]{64}$/.test(secret))return failed(409,collisionMessage);
   const existing=await fetcher(endpoint+'/rest/v1/rpc/hajji_ticket_gateway',{method:'POST',headers:{apikey:key,'Content-Type':'application/json'},body:JSON.stringify({k:cap,op:'get',secret,ip,data:{}}),signal:AbortSignal.timeout(7000)});
   if(!existing.ok)return failed(503,'Layanan pendaftaran belum tersedia.');
   const info=await existing.json(),r=info?.registration;
   if(info?.error||r===undefined)return failed(409,collisionMessage);
   // A stale cookie with an explicit null registration has no identity. It
   // may start a genuinely new enrollment, but the create RPC still rejects
   // every possible existing contact. Never use submitted contacts as login.
   if(r!==null){
    if(!/^HJ-[A-F0-9]{12}$/.test(r.id??'')||r.access_suspended!==false)return failed(409,collisionMessage);
    const paid=r.status==='approved'&&['hajj','umrah'].includes(r.program);
    const affiliate=r.status==='affiliate_only'&&r.program==='affiliate_only'&&info.memberAreaAccess==='affiliate_only';
    const pending=['pending','reported'].includes(r.status)&&['hajj','umrah'].includes(r.program);
    if(!paid&&!affiliate&&!pending)return failed(409,collisionMessage);
    // A verified contest session cannot call contest-enroll and does not need it.
    const enrolled=info.contestRegistration?.product==='contest_50juta'&&info.contestRegistration.status==='registered';
    if(affiliate||(pending&&info.memberAreaAccess==='affiliate_only'&&enrolled)){
     if(!useSession&&!normalizeAffiliateInput(data))return failed(400,'Periksa nama, nomor WhatsApp dan email.');
     return {status:200,body:{ok:true,existing:true,next:'/affiliasi',alreadySignedIn:true}};
    }
    const input=normalizeAffiliateInput(useSession?
     {name:r.name,email:r.email,phone:r.phone,referral_code:data.referral_code}:data);
    if(!input)return failed(400,'Periksa nama, nomor WhatsApp dan email.');
    const rpc=pending?'autojualan_contest_invoice_entry':'hajji_ticket_gateway';
    const args={k:cap,secret,ip,data:input,...(pending?{}:{op:'contest-enroll'})};
    const joined=await fetcher(endpoint+'/rest/v1/rpc/'+rpc,{method:'POST',headers:{apikey:key,'Content-Type':'application/json'},body:JSON.stringify(args),signal:AbortSignal.timeout(7000)});
    if(!joined.ok)return failed(503,'Pendaftaran kontes belum tersedia.');
    const result=await joined.json();
    if(result?.error)return failed(429,'Terlalu banyak percobaan. Coba lagi nanti.');
    if(result?.status!=='registered'||result.next!==(paid?'/member-area':'/affiliasi'))return failed(409,collisionMessage);
    return {status:200,body:{ok:true,existing:true,next:result.next}};
   }
  }
  if(useSession)return failed(409,collisionMessage);
  const input=normalizeAffiliateInput(data);
  if(!input)return failed(400,'Periksa nama, nomor WhatsApp dan email.');
  const response=await fetcher(endpoint+'/rest/v1/rpc/autojualan_affiliate_register_auto',{method:'POST',headers:{apikey:key,'Content-Type':'application/json'},body:JSON.stringify({k:cap,ip,data:input}),signal:AbortSignal.timeout(7000)});
  if(!response.ok)return failed(503,'Layanan pendaftaran belum tersedia.');
  const result=await response.json();
  if(result?.status==='limited')return failed(429,'Terlalu banyak percobaan. Coba lagi nanti.');
  // The generic duplicate response cannot recover or reveal another identity.
  if(result?.status==='denied')return failed(409,collisionMessage);
  if(result?.status!=='created'||!/^[a-f0-9]{64}$/.test(result.secret??''))return failed(503,'Pendaftaran belum tersedia.');
  // Only the adapter receives the new random bearer; the public JSON never does.
  return {status:200,body:{ok:true,next:'/affiliasi'},cookie:result.secret};
 }catch{return failed(503,'Layanan pendaftaran belum tersedia. Coba lagi nanti.');}
}
