// Only the verified Supabase user can select their own member identity.
// The browser never receives a member credential in a JSON response or URL.
export async function adminMemberEntry(req,res,op){
 const reply=(code,body)=>res.status(code).json(body);
 const bearer=req.headers.authorization;
 if(typeof bearer!=='string'||bearer.length>8192||!/^Bearer [A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/.test(bearer))
  return reply(401,{error:'Masuk kembali sebagai superadmin.'});
 const key=process.env.VITE_SUPABASE_PUBLISHABLE_KEY,url=process.env.VITE_SUPABASE_URL,cap=process.env.HAJJI_TICKET_GATEWAY;
 const unavailable=()=>reply(503,{error:'Akses admin belum bisa diperiksa. Coba lagi.'});
 if(!key||!url||!cap)return unavailable();
 const close=op==='admin-exit';
 const current=String(req.headers.cookie??'').split(';').map(c=>c.trim()).find(c=>/^manasik_registration=[a-f0-9]{64}$/.test(c));
 try{
  const response=await fetch(url.replace(/\/$/,'')+'/rest/v1/rpc/hajji_admin_member_entry',{
   method:'POST',headers:{apikey:key,Authorization:bearer,'Content-Type':'application/json'},
   body:JSON.stringify({k:cap,action:close?'close':'open',current_secret:close&&current?current.split('=')[1]:''}),
   cache:'no-store',signal:AbortSignal.timeout(8000)
  });
  if(response.status===401||response.status===403)return reply(403,{error:'Akses memerlukan sesi superadmin aktif.'});
  if(!response.ok)return unavailable();
  const data=await response.json();
  const cookie='; HttpOnly; Secure; SameSite=Strict; Path=/; Max-Age=';
  if(close){
   if(data?.closed!==true)return unavailable();
   if(data.clear===true)res.setHeader('Set-Cookie','manasik_registration='+cookie+'0');
   return reply(200,{closed:true});
  }
  if(!['paid','admin'].includes(data?.access)||typeof data.secret!=='string'||!/^[a-f0-9]{64}$/.test(data.secret))return unavailable();
  res.setHeader('Set-Cookie','manasik_registration='+data.secret+cookie+'28800');
  return reply(200,{ok:true});
 }catch{return unavailable();}
}
