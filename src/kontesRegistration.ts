import {mountContestPrivateAccess} from './contestPrivateAccess.ts';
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
const existingButton=document.querySelector<HTMLButtonElement>('#contest-existing');
const backButton=document.querySelector<HTMLButtonElement>('#contest-back');
const dialog=document.querySelector<HTMLDialogElement>('#contest-dialog');
const openButton=document.querySelector<HTMLButtonElement>('#contest-open');
const closeButton=document.querySelector<HTMLButtonElement>('#contest-close');
const formTitle=document.querySelector<HTMLElement>('#signup-title');
const modalScroll=document.querySelector<HTMLElement>('.contestModalScroll');
const groupLink=document.querySelector<HTMLAnchorElement>('#contest-group-link');
const memberLink=document.querySelector<HTMLAnchorElement>('.contestSuccessPrimary');
if(memberLink)memberLink.href=new URL('/member-area',location.origin).href;
const groupStatus=document.querySelector<HTMLElement>('#contest-group-status');
const privatePanel=document.querySelector<HTMLElement>('#contest-private-access');
let privateMounted=false,privateVersion=0;
if(form&&submit&&statusEl&&phone&&success&&successTitle&&top&&successMessage&&backButton&&dialog&&openButton&&closeButton&&formTitle&&modalScroll&&typeof dialog.showModal==='function'){
 const validPhone=()=>/^628\d{7,12}$/.test(phone.value.trim().replace(/[\s()\-]/g,'').replace(/^\+/,'').replace(/^0/,'62'));
 const validatePhone=()=>phone.setCustomValidity(!phone.value||validPhone()?'':'Masukkan nomor WhatsApp Indonesia yang valid.');
 phone.addEventListener('input',validatePhone);
 submit.disabled=false;openButton.disabled=false;if(existingButton)existingButton.disabled=false;
 let pending=false,completed=false;
 let modalTrigger:HTMLElement|null=null;
 let groupVersion=0,groupAbort:AbortController|null=null;
 const disableGroup=()=>{
  if(groupLink){groupLink.removeAttribute('href');groupLink.setAttribute('aria-disabled','true');groupLink.tabIndex=-1;}
  if(groupStatus){groupStatus.hidden=true;groupStatus.textContent='';}
 };
 const resetGroup=()=>{groupVersion++;groupAbort?.abort();groupAbort=null;disableGroup();};
 if(groupLink)groupLink.addEventListener('click',ev=>{if(groupLink.getAttribute('aria-disabled')==='true'||!groupLink.hasAttribute('href'))ev.preventDefault();});
 const refreshContestGroup=async()=>{
  if(!groupLink||!groupStatus)return;
  resetGroup();const version=groupVersion,controller=new AbortController();groupAbort=controller;
  const timer=window.setTimeout(()=>controller.abort(),5000);
  try{
   const response=await fetch('/api/registration/contest-group',{method:'GET',credentials:'same-origin',cache:'no-store',headers:{Accept:'application/json'},signal:controller.signal});
   const data:unknown=await response.json().catch(()=>null);
   const url=response.ok&&data&&typeof data==='object'?(data as Record<string,unknown>).url:null;
   if(version!==groupVersion)return;
   if(typeof url==='string'&&/^https:\/\/chat\.whatsapp\.com\/[A-Za-z0-9]{16,64}$/.test(url)){
    groupLink.href=url;groupLink.removeAttribute('aria-disabled');groupLink.removeAttribute('tabindex');return;
   }
   groupStatus.textContent=response.status===401||response.status===403?'Masuk sebagai peserta untuk membuka grup.':'Link grup belum tersedia. Tutup dan buka kembali untuk mencoba lagi.';groupStatus.hidden=false;
  }catch{if(version===groupVersion){groupStatus.textContent='Link grup belum tersedia. Tutup dan buka kembali untuk mencoba lagi.';groupStatus.hidden=false;}}
  finally{window.clearTimeout(timer);if(version===groupVersion)groupAbort=null;}
 };
 const openModal=(trigger:HTMLElement)=>{
  modalTrigger=trigger;
  if(!dialog.open){dialog.showModal();document.documentElement.classList.add('contestModalOpen');}
  modalScroll.scrollTop=0;
 };
 const showForm=()=>{privateVersion++;if(privatePanel)privatePanel.hidden=true;resetGroup();success.hidden=true;form.hidden=false;top.hidden=false;formTitle.focus();};
 closeButton.addEventListener('click',()=>{if(!pending||completed)dialog.close();});
 dialog.addEventListener('cancel',event=>{if(pending&&!completed)event.preventDefault();});
 dialog.addEventListener('close',()=>{resetGroup();document.documentElement.classList.remove('contestModalOpen');modalTrigger?.focus();});
 type Mode='created'|'existing'|'help'|'preview';
 const showSuccess=(mode:Mode)=>{
  if(mode==='created'||mode==='existing'){completed=true;form.reset();closeButton.disabled=false;}
  form.removeAttribute('aria-busy');form.hidden=true;top.hidden=true;success.hidden=false;
  backButton.hidden=mode==='created'||mode==='existing'||mode==='preview';
  if(mode==='preview'&&previewLabel){previewLabel.hidden=false;successTitle.textContent='Pratinjau setelah pendaftaran';}
  if(mode==='created'){
   successTitle.textContent='Pendaftaran berhasil!';
   successMessage.textContent='Masuk ke dashboard Affiliate, gabung grup kontes, dan simpan Magic Link pribadi untuk pindah perangkat.';
  }
  if(mode==='existing'){
   successTitle.textContent='Siap ikut kontes!';
   successMessage.textContent='Kamu bisa memakai akun yang sudah ada. Masuk ke Member Area dan gabung ke grup kontes, tanpa daftar ulang.';
  }
  if(mode==='help'){
   successTitle.textContent='Ikut Kontes 50 Juta';
   successMessage.textContent='Sudah pernah daftar? Buka Member Area dari browser sebelumnya atau gunakan Magic Link pribadi. Hubungi admin jika akses hilang.';
  }
  modalScroll.scrollTop=0;successTitle.focus();
  const version=++privateVersion;
  if(mode==='preview'){resetGroup();if(privatePanel)privatePanel.hidden=true;return;}
  void refreshContestGroup();
  if(privatePanel){privatePanel.hidden=true;void checkCityAccess().then(access=>{if(version!==privateVersion||access.status!=='affiliate_only')return;if(!privateMounted){mountContestPrivateAccess(privatePanel,{autoIssue:mode==='created'});privateMounted=true;}privatePanel.hidden=false;});}
 };
 openButton.addEventListener('click',()=>{openModal(openButton);if(completed){successTitle.focus();void refreshContestGroup();}else showForm();});
 if(existingButton)existingButton.addEventListener('click',()=>{openModal(existingButton);if(completed){successTitle.focus();void refreshContestGroup();}else if(!pending)showSuccess('help');});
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
    accepted=true;showSuccess((result as Record<string,unknown>).existing===true?'existing':'created');return;
   }
   if(response.status===409){showSuccess('help');return;}
   feedback(response.status===429?'Terlalu banyak percobaan. Tunggu sebentar lalu coba lagi.':response.status===400?'Periksa kembali nama, nomor WhatsApp, dan email.':response.status===409?'Pendaftaran belum dapat dibuat. Jika sudah pernah daftar, buka Member Area di browser sebelumnya atau hubungi admin.':response.status===503?'Pendaftaran belum tersedia saat ini. Coba lagi nanti.':'Pendaftaran belum berhasil. Coba lagi beberapa saat.');
  }catch{feedback('Koneksi belum berhasil. Coba lagi beberapa saat.');}
  finally{window.clearTimeout(timer);if(!accepted){pending=false;submit.disabled=false;closeButton.disabled=false;submit.textContent='Daftar gratis';form.removeAttribute('aria-busy');}}
 });
}
