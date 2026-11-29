/* LP2 returning member entry. Never grant a session based only on contact details. */
(function(){
'use strict';
const $=id=>document.getElementById(id),dialog=$('member-login'),form=$('member-login-form'),status=$('member-login-status'),linkArea=$('member-link-area'),linkField=$('member-link'),pay=$('member-pay'),register=$('member-register'),submit=$('member-submit');
const preview=location.hostname==='hajji-lp2-preview-staging.up.railway.app'&&!!document.querySelector('.staging-banner');
const testBase='https://hajji-magic-compat-preview-staging.up.railway.app/';
const testRows={
 approved:{name:'Peserta Demo Lunas',email:'lunas@example.com',phone:'081234567801',status:'approved'},
 pending:{name:'Peserta Demo Pending',email:'pending@example.com',phone:'081234567802',status:'pending'},
 suspended:{name:'Peserta Demo Nonaktif',email:'nonaktif@example.com',phone:'081234567803',status:'approved',access_suspended:true},
 new:{name:'Peserta Demo Baru',email:'baru@example.com',phone:'081234567804'},
 mismatch:{name:'Nama Tidak Cocok',email:'lunas@example.com',phone:'081234567801'}
};
const normalizedName=s=>String(s||'').trim().replace(/\s+/g,' ').toLowerCase();
const normalizedPhone=s=>String(s||'').replace(/\D/g,'').replace(/^0/,'62').replace(/^620/,'62');
const normalizedEmail=s=>String(s||'').trim().toLowerCase();
const matches=(a,b)=>normalizedName(a.name)===normalizedName(b.name)&&normalizedEmail(a.email)===normalizedEmail(b.email)&&normalizedPhone(a.phone)===normalizedPhone(b.phone);
let busy=false,generation=0,redirectTimer;
function notice(message,state=''){status.textContent=message;status.dataset.state=state;}
function reset(){generation++;clearTimeout(redirectTimer);busy=false;form.reset();linkArea.hidden=true;linkField.value='';pay.hidden=register.hidden=true;submit.disabled=false;submit.setAttribute('aria-busy','false');notice('');}
function hideMenu(){const n=$('sticky');if(n)n.hidden=true;}
$('open-member-login').addEventListener('click',()=>{if(dialog.open)return;reset();$('member-demo-info').hidden=!preview;if(!dialog.showModal){notice('Gunakan browser yang mendukung dialog.','error');return;}dialog.showModal();hideMenu();$('member-name').focus();});
$('close-member-login').onclick=()=>dialog.close();
dialog.addEventListener('close',reset);
if(preview)for(const b of dialog.querySelectorAll('[data-member-demo]'))b.onclick=()=>{const row=testRows[b.dataset.memberDemo];$('member-name').value=row.name;$('member-email').value=row.email;$('member-phone').value=row.phone;linkField.value='';linkArea.hidden=true;pay.hidden=register.hidden=true;notice('Data contoh siap diperiksa.');};
function setBusy(value){busy=value;submit.disabled=value;submit.setAttribute('aria-busy',String(value));}
async function request(action,body){
 const controller=typeof AbortController==='function'?new AbortController():null;
 const timer=controller?setTimeout(()=>controller.abort(),12000):null;
 try{
  const response=await fetch('/api/registration'+action,{method:'POST',credentials:'same-origin',cache:'no-store',headers:{'Content-Type':'application/json'},body:JSON.stringify(body),...(controller?{signal:controller.signal}:{})});
  const data=await response.json();if(!response.ok||data.error)throw Error(data.error||'Layanan akses belum tersedia.');return data;
 }finally{if(timer!==null)clearTimeout(timer);}
}
function parseLink(value){
 const u=new URL(value.trim(),location.origin);
 if(u.origin!==location.origin||u.pathname!=='/index.html'||u.searchParams.get('access')!=='1'||!/^#token=[a-f0-9]{64}$/.test(u.hash))throw Error('Gunakan Magic Link pribadi HAJJI.DIGITAL yang lengkap.');
 return u.hash.slice(7);
}
function fixture(identity){
 const row=Object.values(testRows).find(r=>r.status&&matches(identity,r));
 if(row)return {lookup:'verified',registration:row};
 return {lookup:matches(identity,testRows.new)?'new':'review'};
}
function goCheckout(){
 const identity={name:$('member-name').value,email:$('member-email').value,phone:$('member-phone').value};
 dialog.close();
 const button=document.querySelector('[data-checkout]');if(!button)return;
 button.click();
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
  if(!preview&&!linkArea.hidden&&linkField.value.trim()){const token=parseLink(linkField.value);await request('/redeem',{token});if(!current())return;linkField.value='';}
  const data=preview?fixture(identity):await request('/lookup',identity);if(!current())return;
  const r=data.registration;
  if(data.lookup==='verified'&&r&&matches(identity,r)){
   if(r.access_suspended){notice('Akses sedang dinonaktifkan. Hubungi admin.','error');return;}
   if(r.status==='approved'){
    notice('Data cocok. Tiket aktif! Membuka District City…','success');
    redirectTimer=setTimeout(()=>{if(current())location.assign(preview?testBase+'index.html?access=1#token='+'a'.repeat(64):'/district.html?board=magic');},500);
    return;
   }
   if(['pending','reported'].includes(r.status)){notice(r.status==='reported'?'Pembayaran sedang menunggu verifikasi admin.':'Pembayaran belum selesai. Lanjutkan tagihan yang sudah ada.');pay.hidden=false;return;}
  }
  if(data.lookup==='new'){notice('Data belum dapat diverifikasi. Jika sudah pernah mendaftar, gunakan Magic Link pribadi atau hubungi admin. Jika belum, pilih Daftar.');register.hidden=false;}
  else notice('Data belum cocok atau sesi perangkat belum terverifikasi. Periksa data, atau gunakan Magic Link pribadi dari admin.','error');
  if(!preview)linkArea.hidden=false;
 }catch(err){if(current())notice(err.name==='AbortError'||err instanceof TypeError?'Koneksi terputus. Periksa internet lalu coba lagi.':err.message,'error');}
 finally{if(current()&&!redirectTimer)setBusy(false);}
});
})();
