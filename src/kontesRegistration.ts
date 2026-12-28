import {ADMIN_WHATSAPP} from './registrationHandoff.ts';
import {checkCityAccess} from './cityMemberAccess.ts';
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
const reportAdmin=document.querySelector<HTMLAnchorElement>('#contest-report-admin');
const successActions=document.querySelector<HTMLElement>('#contest-success-actions');
const entry=document.querySelector<HTMLAnchorElement>('#contest-entry');
const groupLink=document.querySelector<HTMLAnchorElement>('#contest-group-link');
if(groupLink)groupLink.href='/api/registration/contest-group-open';
const loginLink=document.querySelector<HTMLAnchorElement>('#contest-login');if(loginLink)loginLink.href='/affiliasi';
if(form&&submit&&statusEl&&phone&&success&&successTitle&&top&&successMessage&&backButton&&reportAdmin&&successActions&&entry&&dialog&&openButton&&closeButton&&formTitle&&modalScroll&&typeof dialog.showModal==='function'){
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
 type Mode='created'|'existing'|'help'|'preview'|'admin';
 const showSuccess=(mode:Mode,contact?:{name:string;phone:string;email:string},id?:unknown)=>{
  reportAdmin.removeAttribute('href');reportAdmin.hidden=true;
  successActions.hidden=mode!=='created'&&mode!=='existing'&&mode!=='preview';
  entry.href='/affiliasi';
  if(contact&&(mode==='admin'||mode==='help')){
   const lines=['Assalamualaikum Admin AUTOJUALAN,',mode==='help'?'Mohon periksa data pendaftaran Kontes 50 Juta saya.':'Saya sudah mendaftar Kontes 50 Juta.','','Nama: '+contact.name,'Nomor WA: '+contact.phone,'Email: '+contact.email];
   if(typeof id==='string'&&/^HJ-[A-F0-9]{12}$/.test(id))lines.push('ID: '+id);
   lines.push('','Mohon bantu kirim Magic Link pribadi dan link grup Kontes 50 Juta. Terima kasih.');
   reportAdmin.href='https://wa.me/'+ADMIN_WHATSAPP+'?text='+encodeURIComponent(lines.join('\n'));
   reportAdmin.hidden=false;
  }
  if(mode==='created'||mode==='existing'||mode==='admin'){completed=true;form.reset();closeButton.disabled=false;}
  form.removeAttribute('aria-busy');form.hidden=true;top.hidden=true;success.hidden=false;
  backButton.hidden=mode==='created'||mode==='existing'||mode==='admin'||mode==='preview';
  if(mode==='preview'&&previewLabel){previewLabel.hidden=false;successTitle.textContent='Pratinjau setelah pendaftaran';successMessage.textContent='Klik MASUK untuk mengakses halaman Afiliasi.';}
  if(mode==='created'||mode==='existing'||mode==='admin'){
   successTitle.textContent=mode==='existing'?'Akun sudah terhubung':mode==='admin'?'Akses perlu dipulihkan':'Pendaftaran berhasil!';
   successMessage.textContent=mode==='admin'?'Hubungi admin untuk memulihkan akses pendaftaran yang sudah ada.':mode==='existing'?'Browser ini sudah terhubung ke akun Afiliasi. Klik MASUK untuk melanjutkan.':'Klik MASUK untuk mengakses halaman Afiliasi.';
  }
  if(mode==='help'){
   successTitle.textContent='Akses perlu dipulihkan';
   successMessage.textContent='Kalau sudah pernah daftar, gunakan browser saat mendaftar. Jika akses hilang, hubungi admin untuk Magic Link pribadi.';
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
    if(signup.existing===true&&signup.next==='/member-area'){location.replace('/member-area');return;}
    if(signup.next==='/affiliasi'&&signup.existing!==true){showSuccess('created');return;}
    if(signup.next==='/affiliasi'&&signup.existing===true&&signup.alreadySignedIn===true){showSuccess('existing');return;}
    // Existing contact recovery remains admin-only.
    showSuccess('admin',payload);
    return;
   }
   if(response.status===409){
    const access=await checkCityAccess();
    if(access.status==='affiliate_only'){accepted=true;showSuccess('existing');return;}
    showSuccess('help',payload);return;
   }
   feedback(response.status===429?'Terlalu banyak percobaan. Tunggu sebentar lalu coba lagi.':response.status===400?'Periksa kembali nama, nomor WhatsApp, dan email.':response.status===503?'Pendaftaran belum tersedia saat ini. Coba lagi nanti.':'Pendaftaran belum berhasil. Coba lagi beberapa saat.');
  }catch{feedback('Koneksi belum berhasil. Coba lagi beberapa saat.');}
  finally{window.clearTimeout(timer);if(!accepted){pending=false;submit.disabled=false;closeButton.disabled=false;submit.textContent='Daftar gratis';form.removeAttribute('aria-busy');}}
 });
}
