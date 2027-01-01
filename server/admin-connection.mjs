// Fixed upstream and named operations only. Supabase verifies the user's own
// session and enforces the existing RPC permissions. Never forward cookies.
const password='/auth/v1/token?grant_type=password';
const refresh='/auth/v1/token?grant_type=refresh_token';
const routes=new Map([
 [password,'POST'],[refresh,'POST'],['/auth/v1/user','GET'],['/auth/v1/logout','POST'],
 ['/rest/v1/hajji_social_proof?select=*&order=sort_order.asc,created_at.desc','GET'],
 ['/rest/v1/hajji_social_proof','POST'],
 ['/rest/v1/umroh_program_settings?select=program,new_sessions_open,updated_at&order=program','GET'],
 ...[
  'hajji_admin_crm','hajji_ticket_admin','hajji_referral_admin','hajji_qris_admin',
  'hajji_affiliate_traffic_admin','hajji_sales_dashboard_admin','hajji_autojualan_admin',
  'hajji_kulwa_admin','hajji_affiliate_activation_admin','hajji_affiliate_command_admin',
  'hajji_affiliate_recovery_admin','autojualan_contest_magic_admin','autojualan_finance_book_admin',
  'autojualan_finance_manual_admin','autojualan_settings_summary_admin','autojualan_push_admin','umroh_admin_summary','umroh_admin_runs'
 ].map(name=>['/rest/v1/rpc/'+name,'POST'])
]);
function methodFor(path){
 if(routes.has(path))return routes.get(path);
 if(/^\/rest\/v1\/hajji_social_proof\?id=eq\.[a-f0-9-]{1,40}$/i.test(path)||
    /^\/rest\/v1\/umroh_program_settings\?program=eq\.(hajj|umrah)&select=program,new_sessions_open,updated_at$/.test(path))return 'PATCH';
}
export async function adminConnection(req,res,env=process.env,transport=fetch){
 res.setHeader('Cache-Control','private, no-store');
 const fail=(code,message)=>res.status(code).json({message});
 const base=(env.VITE_SUPABASE_URL??'').replace(/\/$/,'');
 const apikey=env.VITE_SUPABASE_PUBLISHABLE_KEY;
 if(!/^https:\/\/[a-z0-9-]+\.supabase\.co$/.test(base)||!apikey)return fail(503,'Koneksi admin belum tersedia.');
 const health=req.method==='GET';
 const headers={apikey,'Content-Type':'application/json',Accept:'application/json'};
 let path='/auth/v1/health',method='GET',payload;
 if(!health){
  if(req.method!=='POST')return fail(405,'Metode tidak tersedia.');
  if(req.headers.origin!=='https://'+req.headers.host||!/^application\/json(?:;|$)/i.test(req.headers['content-type']??''))return fail(403,'Permintaan tidak diizinkan.');
  let input;
  try{input=typeof req.body==='string'?JSON.parse(req.body):req.body;}catch{return fail(400,'Data tidak valid.');}
  if(typeof input?.path!=='string'||!(method=methodFor(input.path)))return fail(400,'Operasi tidak tersedia.');
  path=input.path;
  if(path===password){
   const {email,password:secret}=input.data??{};
   if(typeof email!=='string'||typeof secret!=='string'||!email.trim()||!secret||email.length>320||secret.length>4096)return fail(400,'Isi email dan password.');
   payload={email:email.trim(),password:secret};
  }else if(path===refresh){
   const token=input.data?.refresh_token;
   if(typeof token!=='string'||!token||token.length>4096)return fail(400,'Masuk kembali.');
   payload={refresh_token:token};
  }else{
   const auth=req.headers.authorization;
   if(!/^Bearer [^\s]+$/i.test(auth??''))return fail(401,'Masuk kembali.');
   headers.Authorization=auth;
   if(method!=='GET')payload=input.data;
   if(input.prefer==='return=representation')headers.Prefer=input.prefer;
  }
 }
 const authRoute=path.startsWith('/auth/');
 if(authRoute)headers['X-Supabase-Api-Version']='2024-01-01';
 try{
  const upstream=await transport(base+path,{method,headers,redirect:'error',cache:'no-store',
   signal:AbortSignal.timeout(health?5000:path.startsWith('/auth/')?12000:25000),
   body:payload===undefined?undefined:JSON.stringify(payload)});
  if(!health&&upstream.status===204&&path!==password&&path!==refresh)return res.status(204).end();
  // Only trust a parsed response from the pinned service, never an HTML gateway page.
  const data=await upstream.json().catch(()=>undefined);
  if(health)return res.status(upstream.ok&&data?.name?200:503).json({ok:Boolean(upstream.ok&&data?.name)});
  if(data===undefined||upstream.status===429||upstream.status>=500){
   const kind=upstream.headers.get('content-type')?.split(';')[0]??'none';
   const format=['application/json','text/html','text/plain'].includes(kind)?kind:'other';
   console.warn('Admin upstream',path===password?'login':authRoute?'session':'data',upstream.status,format,upstream.headers.get('cf-mitigated')==='challenge'?'challenge':'');
   if(upstream.status===429)return fail(429,'Terlalu banyak percobaan. Tunggu sebentar.');
   return fail(502,'Koneksi layanan admin terganggu (kode '+upstream.status+'). Coba lagi sebentar.');
  }
  if(upstream.ok&&(path===password||path===refresh)&&
    (!data?.access_token||!data?.refresh_token||!data?.user?.id))return fail(502,'Layanan login belum memberikan sesi yang lengkap.');
  if(!upstream.ok&&authRoute){
   const invalid=[data?.code,data?.error_code,upstream.headers.get('x-sb-error-code')].includes('invalid_credentials')||
    [data?.message,data?.msg,data?.error_description].includes('Invalid login credentials');
   const error=invalid?'Email atau password tidak cocok.':
    path===password?'Login belum berhasil. Coba lagi.':'Sesi tidak valid. Silakan masuk kembali.';
   return fail(upstream.status,error);
  }
  return res.status(upstream.status).json(data);
 }catch{return fail(503,'Layanan admin belum bisa dihubungi. Coba lagi.');}
}
