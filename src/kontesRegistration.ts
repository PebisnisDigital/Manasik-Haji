export {};
// Only the contest route establishes acquisition attribution. Path takes priority.
const contestReferral=(()=>{
 const path=location.pathname.match(/^\/50juta\/([^/]+)\/?$/i);
 const candidate=path?path[1]:/^\/50juta\/?$/i.test(location.pathname)?new URLSearchParams(location.search).get('ref')??'':'';
 const code=candidate.trim().toUpperCase();
 return /^[A-Z0-9][A-Z0-9-]{2,29}$/.test(code)?code:'';
})();
const form=document.querySelector<HTMLFormElement>('#contest-form');
const submit=document.querySelector<HTMLButtonElement>('#contest-submit');
const statusEl=document.querySelector<HTMLElement>('#contest-status');
const phone=document.querySelector<HTMLInputElement>('#contest-phone');
const success=document.querySelector<HTMLElement>('#contest-success');
const successTitle=document.querySelector<HTMLElement>('#contest-success-title');
const top=document.querySelector<HTMLElement>('#contest-form-top');
const previewLabel=document.querySelector<HTMLElement>('#contest-preview-label');
const successMessage=document.querySelector<HTMLElement>('#contest-success-message');
const backButton=document.querySelector<HTMLButtonElement>('#contest-back');
const dialog=document.querySelector<HTMLDialogElement>('#contest-dialog');
const openButton=document.querySelector<HTMLButtonElement>('#contest-open');
const closeButton=document.querySelector<HTMLButtonElement>('#contest-close');
const formTitle=document.querySelector<HTMLElement>('#signup-title');
const modalScroll=document.querySelector<HTMLElement>('.contestModalScroll');
const groupLink=document.querySelector<HTMLAnchorElement>('#contest-group-link');
if(groupLink)groupLink.href=new URL('/api/registration/contest-group-open',location.origin).href;
const entry=document.querySelector<HTMLAnchorElement>('.contestSuccessPrimary');
const entryLabel=document.querySelector<HTMLElement>('#contest-entry-label');
for(const link of document.querySelectorAll<HTMLAnchorElement>('#contest-login,.contestSuccessPrimary'))link.href='/affiliasi';
if(form&&submit&&statusEl&&phone&&success&&successTitle&&top&&successMessage&&backButton&&dialog&&openButton&&closeButton&&formTitle&&modalScroll&&typeof dialog.showModal==='function'){
 const validPhone=()=>/^628\d{7,12}$/.test(phone.value.trim().replace(/[\s()\-]/g,'').replace(/^\+/,'').replace(/^0/,'62'));
 const validatePhone=()=>phone.setCustomValidity(!phone.value||validPhone()?'':'Masukkan nomor WhatsApp Indonesia yang valid.');
 phone.addEventListener('input',validatePhone);
 submit.disabled=false;openButton.disabled=false;
 let pending=false,completed=false;
 let modalTrigger:HTMLElement|null=null;
 const openModal=(trigger:HTMLElement)=>{
  modalTrigger=trigger;
  if(!dialog.open){dialog.showModal();document.documentElement.classList.add('contestModalOpen');}
  modalScroll.scrollTop=0;
 };
 const showForm=()=>{success.hidden=true;form.hidden=false;top.hidden=false;formTitle.focus();};
 closeButton.addEventListener('click',()=>{if(!pending||completed)dialog.close();});
 dialog.addEventListener('cancel',event=>{if(pending&&!completed)event.preventDefault();});
 dialog.addEventListener('close',()=>{document.documentElement.classList.remove('contestModalOpen');modalTrigger?.focus();});
 type Mode='created'|'existing'|'help'|'preview';
 const showSuccess=(mode:Mode,paid=false)=>{
  if(entry){entry.href=paid?'/member-area':'/affiliasi';entry.hidden=mode==='help';}
  if(entryLabel)entryLabel.textContent=paid?'Masuk Member Area':'Buka Afiliasi';
  if(mode==='created'||mode==='existing'){completed=true;form.reset();closeButton.disabled=false;}
  form.removeAttribute('aria-busy');form.hidden=true;top.hidden=true;success.hidden=false;
  backButton.hidden=mode==='created'||mode==='existing'||mode==='preview';
  if(mode==='preview'&&previewLabel){previewLabel.hidden=false;successTitle.textContent='Pratinjau setelah pendaftaran';}
  if(mode==='created'){
   successTitle.textContent='Pendaftaran berhasil!';
   successMessage.textContent='Ambil link afiliasi kamu dan gabung grup Kontes 50 Juta.';
  }
  if(mode==='existing'){
   successTitle.textContent='Siap ikut kontes!';
   successMessage.textContent=paid?'Masuk ke Member Area dan gabung grup Kontes 50 Juta.':'Pakai link afiliasi yang sudah ada dan gabung grup Kontes 50 Juta.';
  }
  if(mode==='help'){
   successTitle.textContent='Pendaftaran belum berhasil';
   successMessage.textContent='Data akun sudah ada, tetapi sesi browser belum dikenali. Gunakan browser pendaftaran sebelumnya atau hubungi admin untuk pemulihan akun. Grup WA tetap bisa dibuka.';
  }
  modalScroll.scrollTop=0;successTitle.focus();
 };
 openButton.addEventListener('click',()=>{openModal(openButton);if(completed){successTitle.focus();}else showForm();});

 backButton.addEventListener('click',()=>{showForm();modalScroll.scrollTop=0;});
 // Review-only UI state: no signup request, identity, or session created. Never active on the production domain.
 const previewHost=/^manasik-haji-[a-z0-9-]+-jualdigital\.vercel\.app$/.test(location.hostname);
 if(import.meta.env.VITE_VERCEL_ENV==='preview'&&previewHost&&new URLSearchParams(location.search).get('preview-success')==='1'){openModal(openButton);showSuccess('preview');}
 const feedback=(message:string)=>{statusEl.textContent=message;statusEl.hidden=!message;};
 form.addEventListener('submit',async event=>{
  event.preventDefault();
  if(pending)return;
  validatePhone();
  if(!form.reportValidity())return;
  const values=new FormData(form);
  const payload={name:String(values.get('name')??'').trim(),phone:String(values.get('phone')??'').trim(),email:String(values.get('email')??'').trim(),...(contestReferral?{referral_code:contestReferral}:{})};
  if(payload.name.length<2){feedback('Isi nama lengkap terlebih dahulu.');return;}
  pending=true;submit.disabled=true;closeButton.disabled=true;form.setAttribute('aria-busy','true');submit.textContent='Memproses…';feedback('');
  const controller=new AbortController(),timer=window.setTimeout(()=>controller.abort(),15000);
  let accepted=false;
  try{
   const response=await fetch('/api/registration/affiliate-signup',{method:'POST',credentials:'same-origin',cache:'no-store',headers:{'Content-Type':'application/json'},body:JSON.stringify(payload),signal:controller.signal});
   const result:unknown=await response.json().catch(()=>null);
   if(response.ok&&result&&typeof result==='object'&&(result as Record<string,unknown>).ok===true){
    const signup=result as Record<string,unknown>;
    accepted=true;
    const paid=signup.next==='/member-area';
    // Check the new session instead of showing success based on signup JSON alone.
    try{
     const check=await fetch('/api/registration',{credentials:'same-origin',cache:'no-store',signal:controller.signal});
     const info=await check.json();
     const r=info?.registration;
     const allowed=check.ok&&r?.access_suspended===false&&(paid?r.status==='approved'&&['hajj','umrah'].includes(r.program):info.memberAreaAccess==='affiliate_only'&&((r.status==='affiliate_only'&&r.program==='affiliate_only')||(['pending','reported'].includes(r.status)&&['hajj','umrah'].includes(r.program)&&info.contestRegistration?.status==='registered'&&info.contestRegistration?.product==='contest_50juta')));
     if(!allowed)throw Error('session');
     showSuccess(signup.existing===true?'existing':'created',paid);
    }catch{
     showSuccess(signup.existing===true?'existing':'created',paid);
     successTitle.textContent='Pendaftaran tercatat';
     successMessage.textContent='Akses browser belum terkonfirmasi. Coba tombol masuk. Jika masih gagal, hubungi admin tanpa mendaftar ulang.';
    }
    return;
   }
   if(response.status===409){showSuccess('help');return;}
   feedback(response.status===429?'Terlalu banyak percobaan. Tunggu sebentar lalu coba lagi.':response.status===400?'Periksa kembali nama, nomor WhatsApp, dan email.':response.status===503?'Pendaftaran belum tersedia saat ini. Coba lagi nanti.':'Pendaftaran belum berhasil. Coba lagi beberapa saat.');
  }catch{feedback('Koneksi belum berhasil. Coba lagi beberapa saat.');}
  finally{window.clearTimeout(timer);if(!accepted){pending=false;submit.disabled=false;closeButton.disabled=false;submit.textContent='Daftar gratis';form.removeAttribute('aria-busy');}}
 });
}
