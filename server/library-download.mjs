const INLINE_BOOKS=Object.freeze({'passive-income':{name:'Rahasia-Passive-Income-dari-Produk-Digital.pdf',size:921774},'ref-10':{name:'Teknik-Prompting-dan-Responsible-AI-Onno-W-Purbo.pdf',size:3786988}});
export async function libraryDownload(req,res,{env=process.env,fetcher=fetch,ip}={}){
 const error=(status)=>res.status(status).json({error:status===403?'Khusus member AUTOJUALAN lunas.':status===404?'E-book belum tersedia.':'Unduhan belum tersedia. Coba lagi.'});
 if(req.method!=='GET')return error(405);
 const parsed=new URL(req.url,'https://local.invalid');
 const urlBooks=parsed.searchParams.getAll('book');
 const routedBook=req.query?.book;
 const book=urlBooks[0]??routedBook;
 // Vercel dynamic function routing may inject the action parameter. Ignore
 // unrelated query metadata and reject ambiguous/duplicate book selectors.
 if(urlBooks.length>1||Array.isArray(routedBook)||(routedBook!==undefined&&routedBook!==book)||typeof book!=='string'||!(/^(?:whatsapp|passive-income|ref-(?:0[1-9]|1\d|2[0-5]))$/).test(book))return error(404);
 const cookies=String(req.headers.cookie??'').split(';').map(s=>s.trim()).filter(s=>s.startsWith('manasik_registration='));
 const secret=cookies.length===1?cookies[0].slice(21):'';
 if(!/^[a-f0-9]{64}$/.test(secret))return error(403);
 const {VITE_SUPABASE_URL:url,VITE_SUPABASE_PUBLISHABLE_KEY:key,HAJJI_TICKET_GATEWAY:cap}=env;
 if(!url||!key||!cap)return error(503);
 try{
  if(!Object.hasOwn(INLINE_BOOKS,book)){
   const response=await fetcher(url.replace(/\/$/,'')+'/functions/v1/autojualan-library-private',{method:'POST',headers:{apikey:key,'Content-Type':'application/json'},body:JSON.stringify({action:'download',k:cap,secret,ip,book}),signal:AbortSignal.timeout(20000)});
   if(response.status===403)return error(403);if(!response.ok)return error(503);
   const result=await response.json();if(typeof result?.url!=='string')return error(503);
   const signed=new URL(result.url), origin=new URL(url).origin;
   if(signed.protocol!=='https:'||signed.origin!==origin||signed.username||signed.password||signed.hash||signed.pathname!=='/storage/v1/object/sign/autojualan-library-private/'+book+'.pdf'||!signed.searchParams.get('token')||!signed.searchParams.has('download'))return error(503);
   res.setHeader('Cache-Control','private, no-store, max-age=0');res.setHeader('CDN-Cache-Control','no-store');res.setHeader('Vercel-CDN-Cache-Control','no-store');res.setHeader('Location',signed.href);return res.status(302).end();
  }
  const response=await fetcher(url.replace(/\/$/,'')+'/rest/v1/rpc/autojualan_library_pdf',{method:'POST',headers:{apikey:key,'Content-Type':'application/json'},body:JSON.stringify({k:cap,secret,ip,book}),signal:AbortSignal.timeout(20000)});
  if(!response.ok)return error(503);
  const result=await response.json(), expected=INLINE_BOOKS[book];
  if(result===null)return error(403);
  if(result?.size!==expected.size||typeof result.data!=='string')return error(503);
  const bytes=Buffer.from(result.data,'base64');
  if(bytes.length!==expected.size||bytes.subarray(0,5).toString()!=='%PDF-')return error(503);
  res.setHeader('Content-Type','application/pdf');res.setHeader('Content-Disposition',`attachment; filename="${expected.name}"`);
  res.setHeader('Content-Length',String(bytes.length));res.setHeader('Cache-Control','private, no-store, max-age=0');res.setHeader('CDN-Cache-Control','no-store');res.setHeader('Vercel-CDN-Cache-Control','no-store');
  return res.status(200).send(bytes);
 }catch{return error(503);}
}
