import {backendUrl,rest,token} from './commercialApi.ts';
type Proof={id:string;title:string;display_name:string;caption:string;category:string;placement:string;media_type:'image'|'video';media_path:string;poster_path:string|null;sort_order:number;consent:boolean;published:boolean};
const bucket='hajji-social-proof';
const ext:Record<string,string>={'image/jpeg':'jpg','image/png':'png','image/webp':'webp','video/mp4':'mp4'};
const key=import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY??'';
async function upload(file:File,poster=false){
 const suffix=ext[file.type];if(!suffix||(poster&&suffix==='mp4')||file.size>(poster?2:25)*1024*1024||file.size===0)throw Error('Format atau ukuran file tidak sesuai.');
 const path=crypto.randomUUID()+'.'+suffix;
 const response=await fetch(backendUrl+'/storage/v1/object/'+bucket+'/'+path,{method:'POST',headers:{apikey:key,Authorization:'Bearer '+await token(),'Content-Type':file.type,'x-upsert':'false'},body:file});
 if(!response.ok)throw Error('Upload gagal (HTTP '+response.status+'). Periksa ukuran dan koneksi.');
 return path;
}
const elem=<K extends keyof HTMLElementTagNameMap>(tag:K,txt='')=>{const n=document.createElement(tag);n.textContent=txt;return n;};
export function mountSocialProofAdmin(){
 const form=document.getElementById('proofForm') as HTMLFormElement,list=document.getElementById('proofAdminList')!,status=document.getElementById('proofAdminStatus')!,save=document.getElementById('proofSave') as HTMLButtonElement;
 let active=false,epoch=0,rows:Proof[]=[],editing:Proof|undefined;
 const field=(name:string)=>form.elements.namedItem(name) as HTMLInputElement|HTMLSelectElement|HTMLTextAreaElement;
 const set=(name:string,value:string)=>{field(name).value=value;};
 const check=(name:string,v:boolean)=>{(field(name) as HTMLInputElement).checked=v;};
 function reset(){editing=undefined;form.reset();set('id','');save.textContent='Simpan testimoni';}
 function edit(row:Proof){editing=row;form.reset();for(const name of ['id','title','display_name','caption','category','placement','sort_order'] as const)set(name,String(row[name]));check('consent',row.consent);check('published',row.published);save.textContent='Simpan perubahan';form.scrollIntoView({block:'start'});}
 function render(){
  list.replaceChildren();if(!rows.length){list.append(elem('p','Belum ada testimoni. Upload materi asli terlebih dahulu.'));return;}
  for(const row of rows){const item=elem('article');item.className='proof-admin-item';item.append(elem('strong',row.title),elem('p',row.category+' · '+row.placement+' · '+(row.published?'Tayang':'Draft')+' · '+row.media_type+' · urutan '+row.sort_order));const b=elem('button','Edit');b.type='button';b.className='secondary';b.onclick=()=>edit(row);item.append(b);
   const toggle=elem('button',row.published?'Sembunyikan':'Publikasikan');toggle.type='button';toggle.className='secondary';toggle.disabled=!row.consent&&!row.published;toggle.onclick=async()=>{if(!active)return;toggle.disabled=true;try{const changed=await rest<Proof[]>('hajji_social_proof?id=eq.'+row.id,{auth:true,method:'PATCH',prefer:'return=representation',body:{published:!row.published}});if(!changed.length)throw Error('Perubahan ditolak.');await load();}catch(e){status.textContent=e instanceof Error?e.message:'Gagal memperbarui.';toggle.disabled=false;}};item.append(toggle);list.append(item);
  }
 }
 async function load(){const e=epoch;status.textContent='Memuat testimoni…';try{const data=await rest<Proof[]>('hajji_social_proof?select=*&order=sort_order.asc,created_at.desc',{auth:true});if(!active||e!==epoch)return;rows=data;render();status.textContent=rows.length+' materi tersimpan.';}catch(err){if(active&&e===epoch)status.textContent=err instanceof Error?err.message:'Gagal memuat.';}}
 document.getElementById('proofReset')!.onclick=reset;
 form.onsubmit=async event=>{
  event.preventDefault();if(!active||save.disabled)return;const e=epoch,d=new FormData(form),file=d.get('media'),poster=d.get('poster'),current=editing;
  const consent=d.get('consent')==='on',published=d.get('published')==='on';
  if(published&&!consent){status.textContent='Konfirmasi izin publikasi terlebih dahulu.';return;}
  if(!current&&!(file instanceof File&&file.size)){status.textContent='Pilih foto atau video.';return;}
  save.disabled=true;status.textContent='Mengunggah dan menyimpan…';
  try{
   const replacement=file instanceof File&&file.size>0?file:null;
   const mediaType=replacement?(replacement.type==='video/mp4'?'video':'image'):current!.media_type;
   const mediaPath=replacement?await upload(replacement):current!.media_path;
   const posterPath=mediaType==='video'?(poster instanceof File&&poster.size?await upload(poster,true):current?.poster_path??null):null;
   if(!active||e!==epoch)return;
   const body={title:String(d.get('title')??'').trim(),display_name:String(d.get('display_name')??'').trim(),caption:String(d.get('caption')??'').trim(),category:String(d.get('category')),placement:String(d.get('placement')),media_type:mediaType,media_path:mediaPath,poster_path:posterPath,sort_order:Number(d.get('sort_order')),consent,published};
   const saved=await rest<Proof[]>('hajji_social_proof'+(current?'?id=eq.'+current.id:''),{auth:true,method:current?'PATCH':'POST',prefer:'return=representation',body});
   if(!saved.length)throw Error('Tidak ada perubahan yang tersimpan.');if(!active||e!==epoch)return;reset();await load();
  }catch(err){if(active&&e===epoch)status.textContent=err instanceof Error?err.message:'Gagal menyimpan.';}finally{save.disabled=false;}
 };
 return {start(){active=true;return load();},stop(){active=false;epoch++;rows=[];list.replaceChildren();reset();}};
}
