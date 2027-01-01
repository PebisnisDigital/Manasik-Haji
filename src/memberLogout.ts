import {disableDevicePush} from './memberPush.ts';
import {timeoutSignal} from './requestTimeout.ts';
import {clearMemberHint} from './appLaunch.ts';

const eventKey='autojualan:member-signed-out';
function leaveMemberPage(){
 clearMemberHint();
 try{sessionStorage.removeItem('hajji-ticket-progress-owner-v1');}catch{/* Browser storage may be disabled. */}
 document.body.hidden=true;
 location.replace('/');
}
// Protect other open member tabs without changing admin or device preferences.
if(typeof window!=='undefined'){
window.addEventListener('storage',e=>{
 if(e.key===eventKey&&e.newValue&&window.top===window.self)leaveMemberPage();
});
window.addEventListener('pageshow',e=>{
 if(e.persisted&&window.top===window.self)location.reload();
});
}
let signingOut=false;
export function logoutButton(){
 const button=document.createElement('button');
 button.type='button';button.className='memberLogout';button.textContent='Keluar akun';
 button.onclick=async()=>{
  if(signingOut||!window.confirm('Keluar dari akun di browser ini? Pastikan kamu punya akses untuk masuk kembali.'))return;
  const original=Array.from(button.childNodes);
  signingOut=true;button.disabled=true;button.textContent='Keluar…';
  try{
   await Promise.race([disableDevicePush().catch(()=>{}),new Promise<void>(resolve=>setTimeout(resolve,4000))]);
   const response=await fetch('/api/registration/logout',{method:'POST',credentials:'same-origin',cache:'no-store',headers:{'Content-Type':'application/json'},body:'{}',signal:timeoutSignal(10000)});
   if(!response.ok||(await response.json()).signedOut!==true)throw Error();
   try{localStorage.setItem(eventKey,String(Date.now()));}catch{/* Cookie expiry still applies across tabs. */}
   leaveMemberPage();
  }catch{
   button.replaceChildren(...original);button.disabled=false;signingOut=false;
   window.alert('Belum bisa keluar. Periksa koneksi dan coba lagi.');
  }
 };
 return button;
}
