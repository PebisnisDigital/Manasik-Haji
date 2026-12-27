/* Lightweight entry: validate the server-issued session before opening a protected member area. */
(function(){
 'use strict';
 var title=document.getElementById('accessTitle'),status=document.getElementById('accessStatus'),retry=document.getElementById('accessRetry'),back=document.getElementById('accessBack');
 var params=new URLSearchParams(location.search),hash=location.hash,token=new URLSearchParams(hash.slice(1)).get('token'),resume=params.get('access')==='resume',busy=false;
 var direct=location.pathname==='/member-area';
 var contestMagic=direct&&params.getAll('access').length===1&&params.get('access')==='1'&&params.getAll('affiliate').length===1&&params.get('affiliate')==='1'&&!params.has('verify');
 // Obsolete affiliate email links must never redeem a token. A cookie-only
 // affiliate session can still be resumed from the browser where it was created.
 if(params.get('verify')==='affiliate'){
  hash='';token=null;params.delete('verify');
  history.replaceState(null,'',location.pathname+(params.toString()?'?'+params.toString():''));
 }
 var lobby=!resume&&(direct||params.get('tujuan')==='autojualan');var destination=lobby?'/member-area':'/district.html?board=magic';
 if(lobby)back.href='/?member=required&tujuan=autojualan';
 if(hash)history.replaceState(null,'',location.pathname+location.search);
 // Move only complete private links, never a cookie-only session or an open invoice.
 if(!contestMagic&&location.origin==='https://hajji.digital'&&token&&/^[a-f0-9]{64}$/.test(token)&&(resume||params.get('access')==='1')){
  var path=resume?'/akses-member.html?access=resume':lobby?'/member-area?access=1':'/akses-member.html?access=1';
  location.replace('https://autojualan.biz.id'+path+'#token='+token);
  return;
 }
 function fail(message){title.textContent='Akses belum bisa dibuka';status.textContent=message;retry.hidden=false;back.hidden=false;busy=false;}
 function enter(){
  if(busy)return;busy=true;retry.hidden=true;back.hidden=true;title.textContent=lobby?'Membuka MEMBER AREA AUTOJUALAN…':'Membuka Distrik…';status.textContent='Memeriksa akses pribadi.';
  if(hash&&(!token||!(/^[a-f0-9]{64}$/.test(token))||(direct&&!/^#token=[a-f0-9]{64}$/.test(hash)))){fail('Magic link tidak valid. Gunakan tautan lengkap dari admin.');retry.hidden=true;return;}
  var controller=typeof AbortController==='function'?new AbortController():null;
  var timer=controller?setTimeout(function(){controller.abort();},12000):null;
  var options={method:token?'POST':'GET',credentials:'same-origin',cache:'no-store'};
  if(token){options.headers={'Content-Type':'application/json'};options.body=JSON.stringify({token:token});}
  if(controller)options.signal=controller.signal;
  fetch('/api/registration'+(token?(contestMagic?'/affiliate-magic-redeem':resume?'/resume':'/redeem'):''),options).then(function(r){return r.json().then(function(d){if(!r.ok||d.error)throw Error(d.error||'Akses belum tersedia.');return d;});}).then(function(d){
   if(contestMagic&&d.ok===true&&d.next==='/member-area'){location.replace('/member-area');return;}
   var r=d.registration;
   if(d.memberAreaAccess==='affiliate_only'&&r&&r.status==='affiliate_only'&&r.program==='affiliate_only'&&r.access_suspended===false){location.replace('/member-area');return;}
   if(r&&r.status==='approved'&&r.access_suspended===false&&['hajj','umrah'].indexOf(r.program)!==-1){location.replace(destination);return;}
   // A top-level visit from another site can omit a Strict cookie. Check the
  // original session first, then let the new domain check its own session.
  if(!r&&!token&&!resume&&!params.has('mitra')&&location.origin==='https://hajji.digital'){
   location.replace('https://autojualan.biz.id/akses-member.html'+(lobby?'?tujuan=autojualan':''));return;
  }
  if(resume&&r&&['pending','reported'].indexOf(r.status)!==-1&&r.access_suspended===false){location.replace('/?resume-payment=1');return;}
   throw Error(token?'Tiket belum aktif. Gunakan magic link setelah pembayaran terverifikasi atau hubungi admin.':'Gunakan Magic Link pribadi atau browser saat mendaftar. Jika akses hilang, hubungi admin.');
  }).catch(function(e){fail(e.name==='AbortError'||e instanceof TypeError?'Koneksi terputus. Coba lagi.':e.message);}).then(function(){if(timer!==null)clearTimeout(timer);});
 }
 if(contestMagic){
  back.href='/member-area';back.textContent='Kembali ke Member Area';
  title.textContent='Buka Affiliate AUTOJUALAN';status.textContent='Pastikan ini Magic Link milikmu. Setelah dipakai, link dan sesi browser lama tidak berlaku.';
  if(!token||!/^#token=[a-f0-9]{64}$/.test(hash)){fail('Magic Link tidak valid. Buka tautan lengkap milikmu.');retry.hidden=true;return;}
  retry.textContent='Buka akses Affiliate';retry.hidden=false;back.hidden=false;retry.onclick=enter;
 }else{retry.onclick=enter;enter();}
})();
