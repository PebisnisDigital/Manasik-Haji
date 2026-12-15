// Receipts are re-encoded locally to JPEG, stripping metadata and limiting size.
export async function encodePayoutProof(file:File):Promise<string>{
 if(!['image/jpeg','image/png','image/webp'].includes(file.type)||file.size>10*1024*1024)throw Error('Pilih JPG, PNG, atau WebP maksimum 10 MB.');
 const bitmap=await createImageBitmap(file);
 try{
  const canvas=document.createElement('canvas');
  let scale=Math.min(1,1600/Math.max(bitmap.width,bitmap.height));
  for(let i=0;i<6;i++){
   canvas.width=Math.max(1,Math.round(bitmap.width*scale));canvas.height=Math.max(1,Math.round(bitmap.height*scale));
   const ctx=canvas.getContext('2d');if(!ctx)throw Error('Browser tidak mendukung pengolahan gambar.');
   ctx.fillStyle='#fff';ctx.fillRect(0,0,canvas.width,canvas.height);ctx.drawImage(bitmap,0,0,canvas.width,canvas.height);
   for(const quality of [.88,.76,.64,.52]){
    const data=canvas.toDataURL('image/jpeg',quality);
    if(data.startsWith('data:image/jpeg;base64,')&&data.length-23<=349524)return data.slice(23);
   }
   scale*=.8;
  }
  throw Error('Bukti terlalu besar. Potong gambar tanpa menghilangkan detail transaksi.');
 }finally{bitmap.close();}
}
export function showPayoutProof(container:HTMLElement,proof:string){
 const raw=atob(proof.replace(/\s/g,''));if(raw.length>262144||raw.charCodeAt(0)!==255||raw.charCodeAt(1)!==216)throw Error('Bukti transfer tidak valid.');
 const bytes=new Uint8Array(raw.length);for(let i=0;i<raw.length;i++)bytes[i]=raw.charCodeAt(i);
 const url=URL.createObjectURL(new Blob([bytes],{type:'image/jpeg'}));
 const image=document.createElement('img');image.alt='Bukti transfer pencairan';image.style.cssText='display:block;max-width:100%;max-height:540px;object-fit:contain;margin:8px 0';
 image.onload=image.onerror=()=>URL.revokeObjectURL(url);image.src=url;container.replaceChildren(image);
}
