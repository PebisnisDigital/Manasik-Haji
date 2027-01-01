import {pushSupported,devicePushStatus,enableDevicePush,disableDevicePush} from '../memberPush.ts';
import {memberInstallAvailable} from './install.ts';
import {modal,toast} from './shared.ts';
import './push.css';
const key='autojualan-push-notice-snooze-v1';
let offer:HTMLElement|null=null;
let enabled=false,known=false,busy=false;
let dismissed=false;
function refreshOffer(){
 if(!offer)return;
 let snoozed=false;try{snoozed=Number(localStorage.getItem(key)||0)>Date.now();}catch{}
 offer.hidden=!pushSupported()||memberInstallAvailable()||!known||enabled||dismissed||snoozed||Notification.permission==='denied';
}
async function refresh(){
 try{enabled=await devicePushStatus();known=true;}catch{known=false;}
 refreshOffer();
}
export function mountPushNotice(host:HTMLElement){
 if(!pushSupported())return;
 offer?.remove();
 const card=document.createElement('section');offer=card;
 card.className='memberPushNotice';card.hidden=true;
 card.innerHTML='<strong>Aktifkan notifikasi</strong><p>Dapatkan kabar pendaftaran, komisi, pengumuman dan info promosi AUTOJUALAN langsung di HP.</p><div><button class="memberPushEnable" type="button">Aktifkan notifikasi</button><button class="memberPushLater" type="button">Nanti</button></div><small role="status"></small>';
 const button=card.querySelector<HTMLButtonElement>('.memberPushEnable')!;
 button.onclick=()=>void turnOn(button,card.querySelector('small')!,()=>refreshOffer());
 card.querySelector<HTMLButtonElement>('.memberPushLater')!.onclick=()=>{dismissed=true;try{localStorage.setItem(key,String(Date.now()+7*86400000));}catch{}refreshOffer();};
 host.before(card);void refresh();
}
async function turnOn(button:HTMLButtonElement,status:HTMLElement,done:()=>void){
 if(busy)return;busy=true;button.disabled=true;status.textContent='Memproses…';
 try{await enableDevicePush();enabled=true;known=true;status.textContent='Notifikasi aktif.';toast('Notifikasi perangkat aktif.');done();}
 catch(e){status.textContent=e instanceof Error?e.message:'Belum bisa mengaktifkan notifikasi.';}
 finally{busy=false;button.disabled=false;refreshOffer();}
}
export function openPushSettings(){
 const host=modal('Notifikasi perangkat','<p>Izinkan kabar pendaftaran, komisi, pengumuman dan promosi AUTOJUALAN di perangkat ini. Kamu bisa menonaktifkan kapan saja.</p><p class="pushState" role="status">Memeriksa…</p><button type="button" class="primary pushToggle" disabled>Memeriksa…</button><small class="pushError" role="status"></small>');
 const button=host.querySelector<HTMLButtonElement>('.pushToggle')!,status=host.querySelector<HTMLElement>('.pushState')!,error=host.querySelector<HTMLElement>('.pushError')!;
 function render(){
  if(!pushSupported()){status.textContent='Notifikasi belum didukung. Pasang aplikasi atau gunakan browser yang mendukung.';button.hidden=true;return;}
  if(Notification.permission==='denied'){status.textContent='Izin diblokir. Ubah izin notifikasi di pengaturan perangkat.';button.hidden=true;return;}
  status.textContent=enabled?'Aktif di perangkat ini':'Belum aktif di perangkat ini';
  button.textContent=enabled?'Nonaktifkan notifikasi':'Aktifkan notifikasi';button.disabled=false;
 }
 void refresh().then(()=>{if(host.isConnected)render();});
 button.onclick=async()=>{
  if(busy)return;
  if(!enabled){await turnOn(button,error,render);return;}
  busy=true;button.disabled=true;error.textContent='Memproses…';
  try{await disableDevicePush();enabled=false;known=true;dismissed=true;try{localStorage.setItem(key,String(Date.now()+7*86400000));}catch{}error.textContent='Notifikasi dinonaktifkan.';render();refreshOffer();}
  catch(e){error.textContent=e instanceof Error?e.message:'Belum bisa menonaktifkan.';}
  finally{busy=false;button.disabled=false;}
 };
}
