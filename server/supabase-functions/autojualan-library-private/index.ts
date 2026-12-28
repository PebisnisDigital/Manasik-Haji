import {createClient} from 'npm:@supabase/supabase-js@2.49.4';
const BUCKET='autojualan-library-private';
const BOOKS={"whatsapp":{"n":"01","name":"01. Trik Jualan Efektif di WhatsApp.pdf","size":3435574},"ref-01":{"n":"03","name":"03. Panduan Jualan Produk Digital dengan Lynk.id.pdf","size":8510441},"ref-02":{"n":"04","name":"04. Cara Bikin Produk Digital Sendiri Modal Canva.pdf","size":13837350},"ref-03":{"n":"05","name":"05. Cara Cuan dari Si Ijo - Lynk.id.pdf","size":5453661},"ref-04":{"n":"06","name":"06. Panduan Jual Ebook di Lynk.id.pdf","size":702294},"ref-05":{"n":"07","name":"07. Biar Manajemen Waktu Makin Bermutu.pdf","size":2510602},"ref-06":{"n":"08","name":"08. Perempuan Cerdas Keuangan.pdf","size":10433040},"ref-07":{"n":"09","name":"09. Perencanaan Keuangan Keluarga.pdf","size":11278116},"ref-08":{"n":"10","name":"10. Manajemen Keuangan Praktis UMKM.pdf","size":17389359},"ref-09":{"n":"11","name":"11. Digital Parenting.pdf","size":3141867},"ref-11":{"n":"13","name":"13. Strategi Digital Marketing Praktis untuk UMKM.pdf","size":99868},"ref-12":{"n":"14","name":"14. Affiliate Marketing 2026 - Panduan Praktis TikTok, Shopee dan Facebook.pdf","size":118796},"ref-13":{"n":"15","name":"15. 5 Jurus Rahasia Jualan Laris Lewat WhatsApp.pdf","size":3818856},"ref-14":{"n":"16","name":"16. Ebook BC WhatsApp Marketing.pdf","size":10037312},"ref-15":{"n":"17","name":"17. Panduan WhatsApp Business untuk Usaha.pdf","size":112868},"ref-16":{"n":"18","name":"18. Copywriting Ala Emak.pdf","size":579892},"ref-17":{"n":"19","name":"19. Teknik Closing dan Follow Up.pdf","size":438736},"ref-18":{"n":"20","name":"20. Panduan Content Planning BAZNAS.pdf","size":2800043},"ref-19":{"n":"21","name":"21. Cepat Jualan Laris Lewat Video HP.pdf","size":44006757},"ref-20":{"n":"22","name":"22. 999+ Ide Produk Digital Layak Jual.pdf","size":15513633},"ref-21":{"n":"23","name":"23. Mastering Canva untuk Worksheet Anak.pdf","size":45747921},"ref-22":{"n":"24","name":"24. Jagoan Prompt.pdf","size":325760},"ref-23":{"n":"25","name":"25. Prompt Pack ChatGPT untuk UMKM.pdf","size":1549234},"ref-24":{"n":"26","name":"26. Panduan AI untuk Kompetensi Guru.pdf","size":27315521},"ref-25":{"n":"27","name":"27. Panduan Gemini AI untuk Menyusun Perangkat Ajar.pdf","size":8222186}};
const JSON_HEADERS={'Content-Type':'application/json','Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff'};
const reply=(code:number,body:unknown)=>new Response(JSON.stringify(body),{status:code,headers:JSON_HEADERS});
Deno.serve(async(req:Request)=>{
 if(req.method!=='POST')return reply(405,{error:'Method not allowed'});
 try{
  const url=Deno.env.get('SUPABASE_URL'),key=Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
  if(!url||!key)return reply(503,{error:'Service unavailable'});
  const client=createClient(url,key,{auth:{persistSession:false,autoRefreshToken:false}});
  const body=await req.json();
  if(!body||typeof body!=='object'||JSON.stringify(body).length>4096)return reply(400,{error:'Invalid request'});
  if(body.action==='download'){
   if(typeof body.book!=='string'||!Object.hasOwn(BOOKS,body.book)||typeof body.k!=='string'||!(/^[a-f0-9]{64}$/).test(body.secret??'')||typeof body.ip!=='string'||body.ip.length>128)return reply(403,{error:'Access denied'});
   const anon=Deno.env.get('SUPABASE_ANON_KEY');if(!anon)return reply(503,{error:'Service unavailable'});
   const gateway=createClient(url,anon,{auth:{persistSession:false,autoRefreshToken:false}});
   const gate=await gateway.rpc('hajji_ticket_gateway',{k:body.k,op:'get',secret:body.secret,ip:body.ip,data:{}});
   const r=gate.data?.registration;
   if(gate.error||gate.data?.memberAreaAccess!=='paid'||r?.status!=='approved'||r?.access_suspended!==false||!['hajj','umrah'].includes(r?.program))return reply(403,{error:'Access denied'});
   const book=BOOKS[body.book as keyof typeof BOOKS];
   const signed=await client.storage.from(BUCKET).createSignedUrl(body.book+'.pdf',90,{download:book.name});
   if(signed.error||!signed.data?.signedUrl)return reply(503,{error:'Download unavailable'});
   return reply(200,{url:signed.data.signedUrl});
  }
  
  return reply(403,{error:'Access denied'});
 }catch{return reply(503,{error:'Service unavailable'});}
});