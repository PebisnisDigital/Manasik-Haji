export {};
const form=document.querySelector<HTMLFormElement>('#contest-form');
const submit=document.querySelector<HTMLButtonElement>('#contest-submit');
const statusEl=document.querySelector<HTMLElement>('#contest-status');
const phone=document.querySelector<HTMLInputElement>('#contest-phone');
if(form&&submit&&statusEl&&phone){
 const validPhone=()=>/^628\d{7,12}$/.test(phone.value.trim().replace(/[\s()\-]/g,'').replace(/^\+/,'').replace(/^0/,'62'));
 const validatePhone=()=>phone.setCustomValidity(!phone.value||validPhone()?'':'Masukkan nomor WhatsApp Indonesia yang valid.');
 phone.addEventListener('input',validatePhone);
 submit.disabled=false;
 let pending=false;
 const feedback=(message:string)=>{statusEl.textContent=message;statusEl.hidden=!message;};
 form.addEventListener('submit',async event=>{
  event.preventDefault();
  if(pending)return;
  validatePhone();
  if(!form.reportValidity())return;
  const values=new FormData(form);
  const payload={name:String(values.get('name')??'').trim(),phone:String(values.get('phone')??'').trim(),email:String(values.get('email')??'').trim()};
  if(payload.name.length<2){feedback('Isi nama lengkap terlebih dahulu.');return;}
  pending=true;submit.disabled=true;form.setAttribute('aria-busy','true');submit.textContent='Memproses…';feedback('');
  const controller=new AbortController(),timer=window.setTimeout(()=>controller.abort(),15000);
  let accepted=false;
  try{
   const response=await fetch('/api/registration/affiliate-signup',{method:'POST',credentials:'same-origin',cache:'no-store',headers:{'Content-Type':'application/json'},body:JSON.stringify(payload),signal:controller.signal});
   const result:unknown=await response.json().catch(()=>null);
   if(response.ok&&result&&typeof result==='object'&&(result as Record<string,unknown>).ok===true){
    accepted=true;form.reset();submit.textContent='Mengarahkan…';location.assign('/member-area?verify=affiliate');return;
   }
   feedback(response.status===429?'Terlalu banyak percobaan. Tunggu sebentar lalu coba lagi.':response.status===400?'Periksa kembali nama, nomor WhatsApp, dan email.':response.status===503?'Pendaftaran belum tersedia saat ini. Coba lagi nanti.':'Pendaftaran belum berhasil. Coba lagi beberapa saat.');
  }catch{feedback('Koneksi belum berhasil. Coba lagi beberapa saat.');}
  finally{window.clearTimeout(timer);if(!accepted){pending=false;submit.disabled=false;submit.textContent='Daftar gratis';form.removeAttribute('aria-busy');}}
 });
}
