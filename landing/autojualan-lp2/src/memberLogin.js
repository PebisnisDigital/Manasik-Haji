import { parseMemberMagic } from '../../../public/lp3-media/member-magic-input.js';
/* AUTOJUALAN returning member entry. Never grant a session based only on contact details. */
(function(){
'use strict';
const $=id=>document.getElementById(id),dialog=$('member-login'),form=$('member-login-form'),status=$('member-login-status'),pay=$('member-pay'),register=$('member-register'),submit=$('member-submit');
const magicForm=$('member-magic-form'),magicInput=$('member-magic-input'),magicSubmit=$('member-magic-submit'),paymentRecovery=$('member-payment-recovery');
const normalizedName=s=>String(s||'').trim().replace(/\s+/g,' ').toLowerCase();
const normalizedPhone=s=>String(s||'').replace(/\D/g,'').replace(/^0/,'62').replace(/^620/,'62');
const normalizedEmail=s=>String(s||'').trim().toLowerCase();
const matches=(a,b)=>normalizedName(a.name)===normalizedName(b.name)&&normalizedEmail(a.email)===normalizedEmail(b.email)&&normalizedPhone(a.phone)===normalizedPhone(b.phone);
const params=new URLSearchParams(location.search);
const autoDestination=params.get('tujuan')!=='district';
const memberDestination=autoDestination?'/member-area':'/district.html?board=magic';
// A query string alone must never enroll a member on page load.
function takeContestIntent(){
 if(params.get('kontes')!=='1'||params.get('member')!=='required'||!autoDestination)return null;
 try{
  const raw=sessionStorage.getItem('contest-join');
  sessionStorage.removeItem('contest-join');
  const intent=JSON.parse(raw);
  const age=Date.now()-intent?.at;
  if(age>=0&&age<300000)return {use_session:true,...(/^[A-Z0-9][A-Z0-9-]{2,29}$/.test(intent.code)?{referral_code:intent.code}:{})};
 }catch{}
 return null;
}
let contestIntent=takeContestIntent();
async function enterMember(run){
 if(contestIntent){
  notice('Mendaftarkan akun ke Kontes 50 Juta…');
  const joined=await request('/affiliate-signup',contestIntent);
  if(run!==generation||!dialog.open)return;
  if(joined.ok!==true||joined.existing!==true||joined.next!=='/member-area')throw Error('Pendaftaran kontes belum berhasil. Coba lagi.');
 }
 redirecting=true;location.assign(memberDestination);
}
let busy=false,generation=0,redirecting=false;
function notice(message,state=''){status.textContent=message;status.dataset.state=state;}
function reset(){generation++;redirecting=false;busy=false;form.reset();magicForm.reset();paymentRecovery.open=false;magicSubmit.disabled=false;magicSubmit.setAttribute('aria-busy','false');pay.hidden=register.hidden=true;submit.disabled=false;submit.setAttribute('aria-busy','false');notice('');}

async function openLogin(){
 if(dialog.open||busy)return;reset();
 if(!dialog.showModal){location.assign(autoDestination?'/member-area?access=1':'/akses-member.html?access=1');return;}
 dialog.showModal();setBusy(true);notice('Memeriksa sesi member…');
 const run=generation;
 try{
  const controller=typeof AbortController==='function'?new AbortController():null;
  const timer=controller?setTimeout(()=>controller.abort(),8000):null;
  try{const response=await fetch('/api/registration',{credentials:'same-origin',cache:'no-store',...(controller?{signal:controller.signal}:{})});const data=await response.json(),r=data.registration;
   if(dialog.open&&run===generation&&response.ok&&data.memberAreaAccess==='affiliate_only'&&r?.access_suspended===false&&((r.status==='affiliate_only'&&r.program==='affiliate_only')||(['pending','reported'].includes(r.status)&&['hajj','umrah'].includes(r.program)&&data.contestRegistration?.status==='registered'&&data.contestRegistration?.product==='contest_50juta'))){redirecting=true;location.assign('/affiliasi');return;}
   if(dialog.open&&run===generation&&response.ok&&r?.status==='approved'&&r.access_suspended===false){await enterMember(run);return;}
  }finally{if(timer!==null)clearTimeout(timer);}
 }catch{/* Let a new visitor use the existing identity form. */}
 finally{if(dialog.open&&run===generation&&!redirecting){setBusy(false);notice('');magicInput.focus();}}
}
for(const link of document.querySelectorAll('[data-member-login]')){
 link.addEventListener('click',event=>{event.preventDefault();void openLogin();});
}
$('close-member-login').onclick=()=>dialog.close();
dialog.addEventListener('close',()=>{contestIntent=null;reset();});
function setBusy(value){busy=value;submit.disabled=value;submit.setAttribute('aria-busy',String(value));magicSubmit.disabled=value;magicSubmit.setAttribute('aria-busy',String(value));}
async function request(action,body){
 const controller=typeof AbortController==='function'?new AbortController():null;
 const timer=controller?setTimeout(()=>controller.abort(),12000):null;
 try{
  const response=await fetch('/api/registration'+action,{method:'POST',credentials:'same-origin',cache:'no-store',headers:{'Content-Type':'application/json'},body:JSON.stringify(body),...(controller?{signal:controller.signal}:{})});
  const data=await response.json();if(!response.ok||data.error)throw Error(data.error||'Layanan akses belum tersedia.');return data;
 }finally{if(timer!==null)clearTimeout(timer);}
}
function goCheckout(){
 const identity={name:$('member-name').value,email:$('member-email').value,phone:$('member-phone').value};
 dialog.close();
 if(!$('invoice').hidden)$('reset-order').click();
 $('beli').scrollIntoView({block:'start'});
 $('full-name').value=identity.name;$('email').value=identity.email;$('whatsapp').value=identity.phone;
}
pay.onclick=goCheckout;register.onclick=goCheckout;
magicForm.addEventListener('submit',async event=>{
 event.preventDefault();if(busy)return;
 const credential=parseMemberMagic(magicInput.value);
 if(!credential){notice('Magic Link tidak lengkap atau tidak valid. Minta link pribadi terbaru ke admin.','error');magicInput.focus();return;}
 magicInput.value='';setBusy(true);notice('Memeriksa Magic Link pribadi…');
 const run=generation,current=()=>dialog.open&&run===generation;
 try{
  // Token goes only to the existing same-origin redemption endpoint, never in a URL or storage.
  const data=await request('/'+credential.op,{token:credential.token});if(!current())return;
  const r=data.registration;
  if(credential.op==='contest-redeem'){
   if(data.ok===true&&data.memberAreaAccess==='affiliate_only'&&data.next==='/affiliasi'){redirecting=true;location.assign('/member-area');return;}
   if(data.ok===true&&data.memberAreaAccess==='paid'&&data.next==='/member-area'){await enterMember(run);return;}
  }else{
   const free=data.memberAreaAccess==='affiliate_only'&&r?.access_suspended===false&&((r.status==='affiliate_only'&&r.program==='affiliate_only')||(['pending','reported'].includes(r.status)&&['hajj','umrah'].includes(r.program)&&data.contestRegistration?.status==='registered'&&data.contestRegistration?.product==='contest_50juta'));
   if(free){redirecting=true;location.assign('/member-area');return;}
   if(r?.status==='approved'&&r.access_suspended===false&&['hajj','umrah'].includes(r.program)){await enterMember(run);return;}
   if(credential.op==='resume'&&!credential.contest&&r?.access_suspended===false&&['pending','reported'].includes(r.status)){redirecting=true;location.assign('/?resume-payment=1');return;}
  }
  notice('Magic Link tidak aktif. Minta Magic Link terbaru ke admin.','error');
 }catch(error){if(current())notice(error.name==='AbortError'||error instanceof TypeError?'Koneksi terputus. Tempel kembali Magic Link lalu coba lagi.':'Magic Link belum bisa digunakan. Minta link terbaru ke admin.','error');}
 finally{if(current()&&!redirecting){setBusy(false);magicInput.focus();}}
});

form.addEventListener('submit',async e=>{
 e.preventDefault();if(busy)return;
 const identity={name:$('member-name').value.trim(),email:normalizedEmail($('member-email').value),phone:$('member-phone').value.replace(/[\s()-]/g,'')};
 if(identity.name.length<2||!/^(?:\+?62|0)8\d{7,12}$/.test(identity.phone)){notice('Periksa nama dan nomor WhatsApp Indonesia.','error');return;}
 pay.hidden=register.hidden=true;setBusy(true);notice('Memeriksa data dan status tiket…');
 const run=generation;const current=()=>dialog.open&&run===generation;
 try{
  const data=await request('/lookup',identity);if(!current())return;
  const r=data.registration;
  if(data.lookup==='verified'&&r&&matches(identity,r)){
   if(r.access_suspended){notice('Akses sedang dinonaktifkan. Hubungi admin.','error');return;}
   if(r.status==='approved'){
    await enterMember(run);
    return;
   }
   if(['pending','reported'].includes(r.status)){notice(r.status==='reported'?'Pembayaran sedang menunggu verifikasi admin.':'Pembayaran belum selesai. Lanjutkan tagihan yang sudah ada.');pay.hidden=false;return;}
  }
  if(data.lookup==='new'){notice('Belum dapat masuk. Periksa data atau hubungi admin.');register.hidden=false;}
  else {paymentRecovery.open=false;notice('Akses belum terverifikasi. Tempel Magic Link pribadi dari admin.','error');magicInput.focus();}
 }catch(err){if(current())notice(err.name==='AbortError'||err instanceof TypeError?'Koneksi terputus. Periksa internet lalu coba lagi.':err.message,'error');}
 finally{if(current()&&!redirecting)setBusy(false);}
});
if(params.get('member')==='required' && !params.has('resume-payment'))void openLogin();
})();
