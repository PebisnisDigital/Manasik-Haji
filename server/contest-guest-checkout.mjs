// A separate cookie is never read by the member gateway. It can only create,
// read, or report a specific invoice and use its scoped QRIS operations.
import {handleQr} from './buatqris.mjs';
export async function contestGuestCheckout(req,res,{op,data,ip,key,url,cap}){
 const reply=(code,value)=>res.status(code).json(value);
 const cookies=String(req.headers.cookie??'').split(';').map(s=>s.trim()).filter(s=>s.startsWith('autojualan_guest_invoice='));
 if(cookies.length>1)return reply(403,{error:'Sesi tagihan tidak valid.'});
 const secret=cookies[0]?.slice('autojualan_guest_invoice='.length)??'';
 const valid=s=>typeof s==='string'&&/^[a-f0-9]{64}$/.test(s);
 const create=op==='contest-guest-checkout',report=op==='contest-guest-report';
 const qr=op==='contest-guest-qris-create'||op==='contest-guest-qris-check';
 if(!create&&!valid(secret))return reply(403,{error:'Tagihan tidak tersedia. Gunakan data yang sama untuk melanjutkan.'});
 if(create&&secret&&!valid(secret))return reply(403,{error:'Sesi tagihan tidak valid.'});
 const rpc=async(action,body={})=>{
  const response=await fetch(url+'/rest/v1/rpc/autojualan_contest_guest_checkout',{
   method:'POST',headers:{apikey:key,'Content-Type':'application/json'},
   body:JSON.stringify({k:cap,op:action,secret,ip,data:body}),signal:AbortSignal.timeout(9000)});
  if(!response.ok)throw Error('Tagihan belum dapat dimuat.');
  return response.json();
 };
 try{
  let result=await rpc(create?'create':report?'report':'get',create||report?data:{});
  if(result.failure){
   const errors={review:'Data belum dapat dicocokkan. Periksa email dan WhatsApp yang terdaftar.',price:'Harga atau kupon berubah. Periksa penawaran kembali.',payment:'Metode pembayaran belum tersedia.',pending:'Periksa tagihan sebelumnya dengan admin. Jangan bayar dua kali.',limited:'Terlalu banyak percobaan. Tunggu sebentar.'};
   return reply(result.failure==='limited'?429:409,{error:errors[result.failure]??errors.review});
  }
  const safe=r=>r?.guestInvoice===true&&r.registration?.program==='hajj'&&['pending','reported','approved'].includes(r.registration.status)&&r.registration.access_suspended===false&&/^HJ-[A-F0-9]{12}$/.test(r.registration.id??'')&&r.ticket&&!r.secret;
  if(!safe(result)||create&&!valid(result.invoice_token))throw Error('Tagihan belum tersedia.');
  if(qr){
   if(result.registration.payment_method!=='qris')return reply(409,{error:'Metode pembayaran bukan QRIS.'});
   const qris=await handleQr(op==='contest-guest-qris-create'?'qris-create':'qris-check',secret);
   result=await rpc('get');
   if(!safe(result))throw Error('Tagihan belum tersedia.');
   result.qris=qris;
  }
  if(create)res.setHeader('Set-Cookie','autojualan_guest_invoice='+result.invoice_token+'; HttpOnly; Secure; SameSite=Strict; Path=/; Max-Age=604800');
  // Explicit output allowlist: no account access, even if the invoice is paid.
  return reply(200,{guestInvoice:true,registration:result.registration,ticket:result.ticket,server_now:result.server_now,...(result.qris?{qris:result.qris}:{})});
 }catch{return reply(503,{error:'Tagihan belum dapat dimuat. Periksa status sebelum mencoba kembali.'});}
}
