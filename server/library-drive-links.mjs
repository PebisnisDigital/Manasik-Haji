const knownBooks=['whatsapp','passive-income',...Array.from({length:25},(_,i)=>'ref-'+String(i+1).padStart(2,'0'))];
function validateUrl(raw){
 if(typeof raw!=='string'||raw.length>320)return null;
 const match=/^https:\/\/drive\.google\.com\/uc\?export=download&id=([A-Za-z0-9_-]{10,100})(?:&resourcekey=([A-Za-z0-9_-]{1,200}))?$/.exec(raw);
 if(!match||match[0]!==raw)return null;
 return {id:match[1],url:raw};
}
/** Public-by-link Drive URLs are only delivered in an already verified paid member bootstrap. */
export function paidLibraryDownloads(result,cookies,env=process.env){
 const r=result?.registration;
 if(cookies.length!==1||!/^manasik_registration=[a-f0-9]{64}$/.test(cookies[0])||result?.memberAreaAccess!=='paid'||r?.status!=='approved'||r.access_suspended!==false||!['hajj','umrah'].includes(r.program))return null;
 try{
  const input=JSON.parse(env.LIBRARY_DRIVE_DOWNLOADS??'null');
  if(!input||typeof input!=='object'||Array.isArray(input)||Object.keys(input).length!==knownBooks.length)return null;
  const outputs={},ids=new Set();
  for(const book of knownBooks){
   if(!Object.hasOwn(input,book))return null;
   const link=validateUrl(input[book]);if(!link||ids.has(link.id))return null;
   ids.add(link.id);outputs[book]=link.url;
  }
  return outputs;
 }catch{return null;}
}
