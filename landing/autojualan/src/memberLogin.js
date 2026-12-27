/* AUTOJUALAN returning member entry. Never grant a session based only on contact details. */
(function(){
'use strict';
const $=id=>document.getElementById(id),dialog=$('member-login'),form=$('member-login-form'),status=$('member-login-status'),pay=$('member-pay'),register=$('member-register'),submit=$('member-submit');
const normalizedName=s=>String(s||'').trim().replace(/\s+/g,' ').toLowerCase();
const normalizedPhone=s=>String(s||'').replace(/\D/g,'').replace(/^0/,'62').replace(/^620/,'62');
const normalizedEmail=s=>String(s||'').trim().toLowerCase();
const matches=(a,b)=>normalizedName(a.name)===normalizedName(b.name)&&normalizedEmail(a.email)===normalizedEmail(b.email)&&normalizedPhone(a.phone)===normalizedPhone(b.phone);
const params=new URLSearchParams(location.search);
const autoDestination=params.get('tujuan')!=='district';
const memberDestination=autoDestination?'/member-area':'/district.html?board=magic';
let busy=false,generation=0,redirecting=false;
function notice(message,state=''){status.textContent=message;status.dataset.state=state;}
function reset(){generation++;redirecting=false;busy=false;form.reset();pay.hidden=register.hidden=true;submit.disabled=false;submit.setAttribute('aria-busy','false');notice('');}

async function openLogin(){
 if(dialog.open||busy)return;reset();
 if(!dialog.showModal){location.assign(autoDestination?'/member-area?access=1':'/akses-member.html?access=1');return;}
 dialog.showModal();setBusy(true);notice('Memeriksa sesi member…');
 const run=generation;
 try{
  const controller=typeof AbortController==='function'?new AbortController():null;
  const timer=controller?setTimeout(()=>controller.abort(),8000):null;
  try{const response=await fetch('/api/registration',{credentials:'same-origin',cache:'no-store',...(controller?{signal:controller.signal}:{})});const data=await response.json(),r=data.registration;
   if(dialog.open&&run===generation&&response.ok&&data.memberAreaAccess==='affiliate_only'&&r?.access_suspended===false&&((r.status==='affiliate_only'&&r.program==='affiliate_only')||(['pending','reported'].includes(r.status)&&['hajj','umrah'].includes(r.program)&&data.contestRegistration?.status==='registered'&&data.contestRegistration?.product==='contest_50juta'))){redirecting=true;location.assign('/member-area');return;}
   if(dialog.open&&run===generation&&response.ok&&r?.status==='approved'&&r.access_suspended===false){redirecting=true;location.assign(memberDestination);return;}
  }finally{if(timer!==null)clearTimeout(timer);}
 }catch{/* Let a new visitor use the existing identity form. */}
 finally{if(dialog.open&&run===generation&&!redirecting){setBusy(false);notice('');$('member-name').focus();}}
}
for(const link of document.querySelectorAll('[data-member-login]')){
 link.addEventListener('click',event=>{event.preventDefault();void openLogin();});
}
$('close-member-login').onclick=()=>dialog.close();
dialog.addEventListener('close',reset);
function setBusy(value){busy=value;submit.disabled=value;submit.setAttribute('aria-busy',String(value));}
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
    redirecting=true;location.assign(memberDestination);
    return;
   }
   if(['pending','reported'].includes(r.status)){notice(r.status==='reported'?'Pembayaran sedang menunggu verifikasi admin.':'Pembayaran belum selesai. Lanjutkan tagihan yang sudah ada.');pay.hidden=false;return;}
  }
  if(data.lookup==='new'){notice('Belum dapat masuk. Periksa data atau hubungi admin.');register.hidden=false;}
  else notice('Akses belum terverifikasi. Buka tautan akses dari admin.','error');
 }catch(err){if(current())notice(err.name==='AbortError'||err instanceof TypeError?'Koneksi terputus. Periksa internet lalu coba lagi.':err.message,'error');}
 finally{if(current()&&!redirecting)setBusy(false);}
});
if(params.get('member')==='required' && !params.has('resume-payment'))void openLogin();
})();
