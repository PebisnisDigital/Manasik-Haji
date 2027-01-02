/* Lightweight entry: validate the server-issued session before opening a protected member area. */
(function(){
 'use strict';
 var title=document.getElementById('accessTitle'),status=document.getElementById('accessStatus'),retry=document.getElementById('accessRetry'),back=document.getElementById('accessBack'),help=document.getElementById('accessHelp');
 var magicForm=document.getElementById('accessMagicForm'),magicInput=document.getElementById('accessMagicInput'),magicError=document.getElementById('accessMagicError');
 let submittingMagic=false;
 magicForm.onsubmit=async function(event){
  event.preventDefault();if(submittingMagic||busy)return;
  magicError.textContent='';submittingMagic=true;
  var button=magicForm.querySelector('button[type=submit]');
  if(button){button.disabled=true;button.textContent='Memeriksa…';}
  retry.hidden=true;
  try{
   const {parseMemberMagic,redeemMemberMagic}=await import('./member-magic-input.js?v=3');
   const credential=parseMemberMagic(magicInput.value);
   if(!credential){magicError.textContent='Tempel Magic Link lengkap terbaru dari admin.';return;}
   const result=await redeemMemberMagic(credential,fetch,function(message){magicError.textContent=message;});
   magicInput.value='';magicError.textContent='Berhasil. Membuka member area…';
   location.replace(gameRequested&&result.role==='paid'?'/member-area?mode=3d':result.path);
  }catch(error){magicError.textContent=error instanceof Error?error.message:'Layanan belum siap. Coba lagi.';}
  finally{submittingMagic=false;if(button){button.disabled=false;button.textContent='Masuk';}}
 };
 var params=new URLSearchParams(location.search),hash=location.hash,token=new URLSearchParams(hash.slice(1)).get('token'),resume=params.get('access')==='resume',busy=false;
 var direct=location.pathname==='/member-area';
 var gameRequested=direct&&!resume&&params.getAll('mode').length===1&&params.get('mode')==='3d'&&!params.has('kontes')&&!params.has('affiliate')&&!params.has('verify');
 var section=/^#(link|commission|komisi|jaringan|promosi|tugas|kelas|ebook|game|profile|rekening)$/.test(hash)?hash.slice(1):'';
 if(section&&(direct||location.pathname==='/affiliasi')){history.replaceState(null,'',location.pathname+location.search);hash='';}
 var obsoleteContest=direct&&(params.get('verify')==='affiliate'||params.get('affiliate')==='1');
 var affiliatePage=location.pathname==='/affiliasi';
 var contestLinkRoute=location.pathname==='/akses-member.html'&&params.get('access')==='contest';
 var contestEntry=affiliatePage||contestLinkRoute||direct&&(params.get('kontes')==='1'||obsoleteContest);
 // Only a strict contest fragment on the canonical route may enter the dedicated RPC.
 var contestToken=contestLinkRoute&&/^#token=[a-f0-9]{64}$/.test(hash)?token:null;
 var invalidContestLink=contestLinkRoute&&!contestToken;
 var contestRecovery=!contestEntry&&resume&&params.get('tujuan')==='affiliasi';
 // Legacy affiliate fragments stay ignored; new exact contest links use their own RPC.
 if(contestEntry){
  document.title=(affiliatePage?'Akses Afiliasi':'Akses Kontes')+' — AUTOJUALAN';
  document.getElementById('accessLabel').textContent='AUTOJUALAN · KONTES 50 JUTA';
  var wasHash=!!hash,oldMagic=params.get('affiliate')==='1';
  hash='';token=null;params.delete('verify');params.delete('affiliate');
  if(oldMagic)params.set('kontes','1');
  if(affiliatePage&&(wasHash||location.search))history.replaceState(null,'','/affiliasi');
  else if(contestLinkRoute&&wasHash)history.replaceState(null,'',location.pathname+location.search);
  else if(wasHash||obsoleteContest)history.replaceState(null,'',location.pathname+(params.toString()?'?'+params.toString():''));
 }
 var lobby=contestEntry||!resume&&(direct||params.get('tujuan')==='autojualan');var destination=token&&!resume?'/member-area':lobby?'/member-area':'/district.html?board=magic';
 var view=section||params.get('view');
 if(gameRequested)destination='/member-area?mode=3d';
 else if((direct||affiliatePage)&&['affiliate','link','commission','komisi','jaringan','promosi','tugas','kelas','ebook','game','profile','rekening'].includes(view))destination='/member-area?view='+view;
 if(lobby)back.textContent='Masukkan Magic Link';
 if(lobby)back.href='/?member=required&tujuan=autojualan';
 if(!contestEntry&&!contestRecovery){help.href='https://wa.me/62881022445869?text='+encodeURIComponent('Halo Admin AUTOJUALAN, mohon Magic Link pribadi saya.');help.textContent='Minta Magic Link ke Admin';}
 if(contestEntry||contestRecovery){back.href='/50juta';back.textContent='Kembali ke Kontes';help.href='https://wa.me/62881022445869?text='+encodeURIComponent('Assalamualaikum Admin AUTOJUALAN, mohon bantuan Magic Link pribadi Kontes 50 Juta.');help.textContent='Hubungi admin';}
 if(hash)history.replaceState(null,'',location.pathname+location.search);
 // Move only complete private links, never a cookie-only session or an open invoice.
 if(!contestEntry&&location.origin==='https://hajji.digital'&&token&&/^[a-f0-9]{64}$/.test(token)&&(resume||params.get('access')==='1')){
  var path=resume?'/akses-member.html?access=resume'+(contestRecovery?'&tujuan=affiliasi':''):lobby?'/member-area?access=1'+(gameRequested?'&mode=3d':''):'/akses-member.html?access=1';
  location.replace('https://autojualan.biz.id'+path+'#token='+token);
  return;
 }
 function fail(message){title.textContent=(contestEntry||contestRecovery)?(affiliatePage?'Masuk ke Afiliasi':'Masuk ke Kontes'):'Akses belum bisa dibuka';status.textContent=message;retry.hidden=false;back.hidden=false;help.hidden=false;magicForm.hidden=false;busy=false;}
 function enter(){
  if(busy||submittingMagic)return;busy=true;retry.hidden=true;back.hidden=true;help.hidden=true;magicForm.hidden=true;magicError.textContent='';title.textContent=(contestEntry||contestRecovery)?'Memeriksa akses…':lobby?'Membuka MEMBER AREA AUTOJUALAN…':'Membuka Distrik…';status.textContent='Memeriksa akses pribadi.';
  if(invalidContestLink){fail('Magic Link Kontes tidak valid. Hubungi admin untuk mendapatkan link baru.');retry.hidden=true;return;}
  if(hash&&(!token||!(/^[a-f0-9]{64}$/.test(token))||(direct&&!/^#token=[a-f0-9]{64}$/.test(hash)))){fail('Magic link tidak valid. Gunakan tautan lengkap dari admin.');retry.hidden=true;return;}
  var controller=typeof AbortController==='function'?new AbortController():null;
  var timer=controller?setTimeout(function(){controller.abort();},12000):null;
  var redeemToken=contestToken||token;
  var options={method:redeemToken?'POST':'GET',credentials:'same-origin',cache:'no-store'};
  if(redeemToken){options.headers={'Content-Type':'application/json'};options.body=JSON.stringify({token:redeemToken});}
  if(controller)options.signal=controller.signal;
  fetch('/api/registration'+(contestToken?'/contest-redeem':token?(resume?'/resume':'/redeem'):''),options).then(function(r){return r.json().then(function(d){if(!r.ok||d.error)throw Error(d.error||'Akses belum tersedia.');return d;});}).then(function(d){
   if(contestToken){
    if(d.ok===true&&d.next==='/affiliasi'&&d.memberAreaAccess==='affiliate_only'){location.replace('/affiliasi');return;}
    if(d.ok===true&&d.next==='/member-area'&&d.memberAreaAccess==='paid'){location.replace('/member-area');return;}
    throw Error('Magic Link Kontes tidak aktif. Hubungi admin untuk mendapatkan link baru.');
   }
   var r=d.registration;
   var isContest=d.memberAreaAccess==='affiliate_only'&&r&&r.access_suspended===false&&((r.status==='affiliate_only'&&r.program==='affiliate_only')||(['pending','reported'].includes(r.status)&&['hajj','umrah'].includes(r.program)&&d.contestRegistration?.status==='registered'&&d.contestRegistration?.product==='contest_50juta'));
   // Admin-issued one-time invoice recovery can restore the browser session
   // for an already enrolled contest participant without changing payment.
   if(contestRecovery){
    if(isContest){location.replace('/affiliasi');return;}
    throw Error('Akun ini belum terdaftar di Kontes 50 Juta. Hubungi admin.');
   }
   if(!contestEntry&&resume&&r&&['pending','reported'].indexOf(r.status)!==-1&&r.access_suspended===false){location.replace('/?resume-payment=1');return;}
   if(isContest){location.replace(destination.includes('?view=')?destination:'/affiliasi');return;}
   if(gameRequested&&d.memberAreaAccess==='admin'&&r===null){location.replace(destination);return;}
   if(r&&r.status==='approved'&&r.access_suspended===false&&['hajj','umrah'].indexOf(r.program)!==-1){location.replace(destination);return;}
   // A top-level visit from another site can omit a Strict cookie. Check the
  // original session first, then let the new domain check its own session.
  if(!r&&!token&&!resume&&!params.has('mitra')&&location.origin==='https://hajji.digital'){
   location.replace(gameRequested?'https://autojualan.biz.id/member-area?access=1&mode=3d':contestEntry?(affiliatePage?'https://autojualan.biz.id/affiliasi':'https://autojualan.biz.id/member-area?verify=affiliate'):'https://autojualan.biz.id/akses-member.html'+(lobby?'?tujuan=autojualan':''));return;
  }
  if(direct&&!contestEntry&&!resume&&!token&&!r){
   title.textContent='Masuk ke Member Area';status.textContent='Tempel Magic Link pribadi yang diberikan admin untuk masuk ke akun Anda.';
   back.textContent='Masukkan Magic Link';back.hidden=true;help.hidden=false;magicForm.hidden=false;retry.hidden=true;busy=false;return;
  }
   throw Error(contestEntry?'Gunakan Magic Link pribadi yang dikirim admin. Jika link belum ada atau hilang, hubungi admin. Kalau belum punya akun, daftar gratis di halaman kontes.':token?'Tiket belum aktif. Gunakan magic link setelah pembayaran terverifikasi atau hubungi admin.':'Gunakan browser saat mendaftar. Member berbayar dapat memakai Magic Link pribadi. Hubungi admin jika akses hilang.');
  }).catch(function(e){fail(e.name==='AbortError'||e instanceof TypeError?'Koneksi terputus. Coba lagi.':e.message);}).then(function(){if(timer!==null)clearTimeout(timer);});
 }
 retry.onclick=enter;enter();
})();
