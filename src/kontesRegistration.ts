import {mountContestTransfer} from './contestTransfer.ts';
import {checkCityAccess} from './cityMemberAccess.ts';
import {timeoutSignal} from './requestTimeout.ts';
import {mountPublicApplication} from './publicApp.ts';
export {};
const publicHost = document.querySelector<HTMLElement>('.contestMain');
if (publicHost) mountPublicApplication(publicHost,'contest');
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

const recovery=document.querySelector<HTMLFormElement>('#contest-recovery');
const recoveryTitle=document.querySelector<HTMLElement>('#recovery-title');
const privateAccess=document.querySelector<HTMLDetailsElement>('#contest-switch');
const copyButton=document.querySelector<HTMLButtonElement>('#contest-copy');
const copyStatus=document.querySelector<HTMLElement>('#copy-status');
const member=document.querySelector<HTMLAnchorElement>('#contest-member');
if(member)member.href='/?member=required&tujuan=autojualan&kontes=1';
member?.addEventListener('click',()=>{
 // Keep only the referral and the explicit intent to join, never identity or credentials.
 try{sessionStorage.setItem('contest-join',JSON.stringify({at:Date.now(),code:contestReferral}));}catch{}
});
const link=document.querySelector<HTMLInputElement>('#contest-link');
const recoveryStatus=document.querySelector<HTMLElement>('#recovery-status');
const login=document.querySelector<HTMLAnchorElement>('#contest-login');
const entry=document.querySelector<HTMLAnchorElement>('#contest-entry');
const groupLink=document.querySelector<HTMLAnchorElement>('#contest-group-link');
if(groupLink)groupLink.href='/api/registration/contest-group-open';
if(login)login.href='/affiliasi';

const cookieWarning='Browser tidak menyimpan sesi. Aktifkan cookie atau buka halaman ini di Chrome atau Safari dalam mode biasa.';
function canSaveSession(){
 try{
  const test='aj_contest_check='+Date.now();
  document.cookie=test+'; Path=/; Secure; SameSite=Strict; Max-Age=30';
  const ok=document.cookie.split(';').some(v=>v.trim()===test);
  document.cookie='aj_contest_check=; Path=/; Secure; SameSite=Strict; Max-Age=0';
  return ok;
 }catch{return false;}
}
function privateLink(value:string){
 try{
  const url=new URL(value.trim());
  if(url.origin===location.origin&&!url.username&&!url.password&&url.pathname==='/50juta'&&!url.search&&/^#pindah=[a-f0-9]{64}$/.test(url.hash))
   return {op:'contest-accept',token:url.hash.slice(8)};
  if(!['https://autojualan.biz.id','https://hajji.digital'].includes(url.origin)||url.username||url.password||
    !/^#token=[a-f0-9]{64}$/.test(url.hash)||url.searchParams.getAll('access').length!==1)return null;
  const mode=url.searchParams.get('access');
  const token=url.hash.slice(7);
  if(mode==='contest'&&url.pathname==='/akses-member.html')return {op:'contest-redeem',token};
  if(mode==='1'&&['/member-area','/akses-member.html','/index.html'].includes(url.pathname))return {op:'redeem',token};
 }catch{ /* Not a full URL. */ }
 return null;
}

if(member&&form&&submit&&statusEl&&phone&&success&&successTitle&&top&&successMessage&&backButton&&recovery&&recoveryTitle&&privateAccess&&copyButton&&copyStatus&&link&&recoveryStatus&&login&&entry&&dialog&&openButton&&closeButton&&formTitle&&modalScroll&&typeof dialog.showModal==='function'){
 const validPhone=()=>/^628\d{7,12}$/.test(phone.value.trim().replace(/[\s()\-]/g,'').replace(/^\+/,'').replace(/^0/,'62'));
 const validatePhone=()=>phone.setCustomValidity(!phone.value||validPhone()?'':'Masukkan nomor WhatsApp Indonesia yang valid.');
 phone.addEventListener('input',validatePhone);
 submit.disabled=false;openButton.disabled=false;
 entry.href='/affiliasi';
 const transfer=document.querySelector<HTMLElement>('#contest-accept')!;
 const accept=document.querySelector<HTMLButtonElement>('#accept-button')!;
 const acceptMessage=document.querySelector<HTMLElement>('#accept-message')!;
 const buyer=document.querySelector<HTMLButtonElement>('#contest-buyer')!;
 const help=document.querySelector<HTMLElement>('#recovery-help')!;
 const defaultHelp=help.textContent;
 mountContestTransfer(success);
 let pending=false,completed=false;
 let submitted:{name:string;email:string;phone:string}|null=null;
 let trigger:HTMLElement=openButton;
 const display=(panel:HTMLElement,title:HTMLElement)=>{
  form.hidden=top.hidden=panel!==form;
  transfer.hidden=panel!==transfer;
  recovery.hidden=panel!==recovery;
  success.hidden=panel!==success;
  if(!dialog.open){dialog.showModal();document.documentElement.classList.add('contestModalOpen');}
  modalScroll.scrollTop=0;title.focus();
 };
 const feedback=(target:HTMLElement,message:string)=>{target.textContent=message;target.hidden=!message;};
 closeButton.addEventListener('click',()=>{if(!pending)dialog.close();});
 dialog.addEventListener('cancel',event=>{if(pending)event.preventDefault();});
 copyButton.addEventListener('click',async()=>{
  // Copy only the public campaign URL, never a fragment, session or personal data.
  const url=location.origin+'/50juta'+(contestReferral?'/'+contestReferral:'');
  try{
   await navigator.clipboard.writeText(url);
   feedback(copyStatus,'Link tersalin. Tempel di browser tempat kamu mendaftar.');
  }catch{feedback(copyStatus,'Salin alamat ini: '+url);}
 });
 dialog.addEventListener('close',()=>{submitted=null;link.value='';privateAccess.open=false;feedback(copyStatus,'');document.documentElement.classList.remove('contestModalOpen');trigger.focus();});
 backButton.addEventListener('click',()=>{
  if(pending)return;
  submitted=null;link.value='';privateAccess.open=false;feedback(copyStatus,'');display(form,formTitle);
 });
 const previewHost=/^manasik-haji-[a-z0-9-]+-jualdigital\.vercel\.app$/.test(location.hostname);
 if(import.meta.env.VITE_VERCEL_ENV==='preview'&&previewHost&&new URLSearchParams(location.search).get('preview-success')==='1'){
  if(previewLabel)previewLabel.hidden=false;
  successTitle.textContent='Pratinjau setelah pendaftaran';
  display(success,successTitle);
 }
 const post=(op:string,data:object)=>fetch('/api/registration/'+op,{
  method:'POST',credentials:'same-origin',cache:'no-store',headers:{'Content-Type':'application/json'},
  body:JSON.stringify(data),signal:timeoutSignal(20000)
 });
 const join=async (intent:'register'|'login'|'submit'|'buyer',identity:object,credential?:{op:string;token:string})=>{
  if(pending)return;

  pending=true;submit.disabled=closeButton.disabled=openButton.disabled=backButton.disabled=true;
  login.textContent='Memeriksa…';submit.textContent='Memproses…';
  const recoveryButton=recovery.querySelector<HTMLButtonElement>('button[type=submit]')!;
  recoveryButton.disabled=buyer.disabled=accept.disabled=true;
  feedback(statusEl,'');feedback(recoveryStatus,'');
  try{
   if((intent==='submit'||intent==='buyer'||credential)&&!canSaveSession()){
    feedback(intent==='submit'?statusEl:transfer.hidden?recoveryStatus:acceptMessage,cookieWarning);return;
   }
   if(intent==='buyer'){
    // Buyer login is explicit. Use the existing lookup and let the gateway
    // verify its session again before contest enrollment or any redirect.
    if(!submitted)return;
    feedback(recoveryStatus,'Memeriksa akun pembeli…');
    const check=await post('lookup',submitted);
    const result=await check.json(),r=result?.registration;
    if(!check.ok||result?.error){
     feedback(recoveryStatus,check.status===429?'Terlalu banyak percobaan. Tunggu sebentar lalu coba lagi.':'Akun belum bisa diperiksa. Coba lagi nanti.');return;
    }
    const name=(v:string)=>v.trim().toLowerCase().replace(/\s+/g,' ');
    const wa=(v:string)=>v.replace(/\D/g,'').replace(/^0/,'62');
    if(result.lookup!=='verified'||r?.access_suspended!==false||!['hajj','umrah'].includes(r.program)||
       !['approved','pending','reported'].includes(r.status)||name(r.name??'')!==name(submitted.name)||
       wa(r.phone??'')!==wa(submitted.phone)||r.email?.trim().toLowerCase()!==submitted.email){
     feedback(recoveryStatus,'Data pembelian belum terverifikasi. Periksa data yang kamu isi. Peserta gratis bisa memakai link masuk pribadi.');return;
    }
    feedback(recoveryStatus,'Membuka akun…');
   }
   if(credential){
    link.value='';
    const check=await post(credential.op,{token:credential.token});
    const session=await check.json();
    if(credential.op==='contest-accept'){
     if(check.ok&&session?.ok===true&&session.next==='/affiliasi'){location.replace('/affiliasi');return;}
     feedback(transfer.hidden?recoveryStatus:acceptMessage,session?.error||'Link tidak aktif. Buat link baru di browser sebelumnya.');return;
    }
    if(!check.ok||session?.error||!(credential.op==='redeem'?session?.registration?.status==='approved':session?.ok===true)){
     feedback(recoveryStatus,'Tautan tidak aktif. Coba tautan pribadi terbaru.');return;
    }
   }
   const response=await post('affiliate-signup',{...identity,...(contestReferral?{referral_code:contestReferral}:{})});
   const result=await response.json().catch(()=>null);
   if(response.ok&&result?.ok===true){
    if(result.existing===true&&result.next==='/member-area'){location.replace('/member-area');return;}
    if(result.next==='/affiliasi'){
     if(result.existing===true){location.replace('/affiliasi');return;}
     completed=true;submitted=null;form.reset();display(success,successTitle);return;
    }
   }
   if(response.status===409){
    // Both entry buttons try the authenticated session first. Only an
    // unrecognized signup needs a form. Never use contact data as a login.
    if(intent==='register'){display(form,formTitle);return;}
    if(intent==='submit'){
     const access=await checkCityAccess();
     if(access.status==='affiliate_only'){location.replace('/affiliasi');return;}
    }
    const duplicate=!!submitted;
    buyer.hidden=!duplicate;member.hidden=duplicate;
    recoveryTitle.textContent=duplicate?'Pilih cara masuk':'Masuk ke kontes';
    help.textContent=duplicate?'Sudah pernah daftar? Kamu tidak perlu daftar ulang. Jika pernah pesan Autojualan, cek akun dengan data yang baru kamu isi.':defaultHelp;
    backButton.textContent=duplicate?'Perbaiki data jika salah ketik':'Belum pernah masuk? Daftar gratis';
    display(recovery,recoveryTitle);
    if(intent==='buyer')feedback(recoveryStatus,'Akses belum tersedia di browser ini. Buka link masuk pribadi atau periksa pengaturan cookie.');
    if(credential)feedback(recoveryStatus,'Akses belum aktif. Coba tautan terbaru atau browser sebelumnya.');
    return;
   }
   if(!dialog.open){if(intent==='register')display(form,formTitle);else display(recovery,recoveryTitle);}
   feedback(recovery.hidden?statusEl:recoveryStatus,response.status===429?'Terlalu banyak percobaan. Tunggu sebentar lalu coba lagi.':response.status===400?'Periksa kembali nama, nomor WhatsApp, dan email.':'Pendaftaran belum tersedia. Coba lagi nanti.');
  }catch{
   if(!dialog.open){if(intent==='register')display(form,formTitle);else display(recovery,recoveryTitle);}
   feedback(!transfer.hidden?acceptMessage:recovery.hidden?statusEl:recoveryStatus,'Koneksi belum berhasil. Coba lagi nanti.');
  }finally{
   pending=false;submit.disabled=closeButton.disabled=openButton.disabled=backButton.disabled=recoveryButton.disabled=buyer.disabled=accept.disabled=false;
   login.textContent='MASUK';submit.textContent='Daftar gratis';
  }
 };
 buyer.onclick=()=>void join('buyer',{use_session:true});
 const incoming=privateLink(location.href);
 if(location.hash.startsWith('#pindah=')){
  history.replaceState(null,'',location.pathname+location.search);
  display(transfer,document.querySelector<HTMLElement>('#accept-title')!);
  if(incoming?.op==='contest-accept'){
   accept.onclick=()=>void join('login',{},incoming);
  }else{accept.hidden=true;feedback(acceptMessage,'Link tidak lengkap. Salin ulang dari browser sebelumnya.');}
 }
 openButton.addEventListener('click',()=>{
  trigger=openButton;
  if(completed){display(success,successTitle);return;}
  void join('register',{use_session:true});
 });
 login.addEventListener('click',event=>{
  event.preventDefault();
  if(pending)return;
  trigger=login;
  void join('login',{use_session:true});
 });
 recovery.addEventListener('submit',event=>{
  event.preventDefault();
  const credential=privateLink(link.value);
  if(!credential){feedback(recoveryStatus,'Tempel tautan lengkap dari AUTOJUALAN.');return;}
  if(credential.op==='contest-accept'&&!confirm('Gunakan hanya link yang kamu buat sendiri. Lanjutkan masuk?'))return;
  void join('login',{use_session:true},credential);
 });
 form.addEventListener('submit',event=>{
  event.preventDefault();validatePhone();
  if(!form.reportValidity())return;
  const values=new FormData(form);
  const name=String(values.get('name')??'').trim();
  if(name.length<2){feedback(statusEl,'Isi nama lengkap terlebih dahulu.');return;}
  submitted={name,phone:phone.value.trim().replace(/[\s()-]/g,'').replace(/^\+/,''),email:String(values.get('email')??'').trim().toLowerCase()};
  void join('submit',submitted);
 });
}
