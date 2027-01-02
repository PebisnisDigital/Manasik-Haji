import {checkCityAccess} from './cityMemberAccess.ts';
import {parseUpgradeReminder,reminderIndex,wibDay,type UpgradeReminder} from './contestUpgradePolicy.ts';
import './contestUpgradeFollowup.css';
import { upgradeDestination } from './appLaunch.ts';
import { runningInstalled } from './area/install.ts';

const offers=[
 {
  "title": "Sibuk, tapi pengen cuan?",
  "description": "Urusan rumah dan pekerjaan sudah banyak. Tim AUTOJUALAN bantu siapkan konten dan jadwal promosi setelah akunmu diaktifkan."
 },
 {
  "title": "Bingung mau ngonten apa?",
  "description": "Tidak harus mencari ide promosi dari nol setiap hari. Tim bantu membuat dan menyiapkan konten jualan yang siap dijadwalkan."
 },
 {
  "title": "Komisi lebih besar.",
  "description": "Affiliate gratis mendapat komisi 30%. Setelah upgrade AUTOJUALAN, komisi penjualan lunas menjadi 50%, mengikuti aturan program."
 },
 {
  "title": "Punya akun sosmed?",
  "description": "Hubungkan dan aktifkan akun WhatsApp, Threads, atau Instagram yang kamu pilih. Tim bantu menjadwalkan konten sesuai izinmu."
 },
 {
  "title": "Jualan nggak harus sendiri.",
  "description": "Dengan AUTOJUALAN kamu dibantu tim untuk menyiapkan promosi dan menjalankan jadwalnya. Pantau pendaftar dan komisi di akunmu."
 },
 {
  "title": "Belajar sambil langsung praktik.",
  "description": "Dapatkan 8 bonus kelas AI, 27 ebook, dan Game Manasik Haji 3D bersama fasilitas AUTOJUALAN."
 },
 {
  "title": "Mau dibantu tim jualan?",
  "description": "Kalau ingin fokus pada kegiatanmu yang lain, lihat detail AUTOJUALAN dan tentukan apakah paket berbayar cocok untukmu."
 }
] as const;

/** A free user's seven-day reminder lives in this browser, scoped to the authenticated registration. */
export function mountContestUpgradeFollowup(memberId:string){
 if(!/^HJ-[A-F0-9]{12}$/.test(memberId)||!['/affiliasi','/member-area'].includes(location.pathname)||window.parent!==window)return;
 const key='autojualan:upgrade-followup:v1:'+memberId;
 let popup:HTMLDialogElement|undefined;
 let checking=false;
 const read=()=>{try{return parseUpgradeReminder(localStorage.getItem(key));}catch{return null;}};
 const save=(value:UpgradeReminder)=>{try{localStorage.setItem(key,JSON.stringify(value));return true;}catch{return false;}};
 // Preserve normal link navigation (including keyboard activation).
 const recordInterest=()=>{if(!read())save({startedDay:wibDay(),shownDay:null,optedOut:false});};
 const track=(event:MouseEvent)=>{
  if(event.target instanceof Element&&event.target.closest('#ajUpgrade a,.ajUpgradeCta'))recordInterest();
 };
 document.addEventListener('click',track);
 document.addEventListener('auxclick',event=>{if(event.button===1)track(event);});
 const show=()=>{
  if(document.visibilityState!=='visible'||popup?.open||typeof HTMLDialogElement==='undefined'||!HTMLDialogElement.prototype.showModal)return;
  const state=read(),day=wibDay(),index=reminderIndex(state,day);
  if(!state||index===null)return;
  if(document.querySelector('dialog[open]'))return;
  const offer=offers[index];
  const dialog=document.createElement('dialog');popup=dialog;
  dialog.id='ajUpgradeFollowup';dialog.setAttribute('aria-labelledby','ajUpgradeFollowupTitle');
  const title=document.createElement('h2');title.id='ajUpgradeFollowupTitle';title.className='ajUpgradeFollowupSr';title.textContent=offer.title;
  const image=document.createElement('img');image.src='/affiliate-upgrade/promo-'+(index+1)+'.svg';image.alt='';image.width=720;image.height=360;
  const details=document.createElement('div');details.className='ajUpgradeFollowupDetails';
  const desc=document.createElement('p');desc.textContent=offer.description;
  const dest=upgradeDestination({pending:false,standalone:runningInstalled(),userAgent:navigator.userAgent,origin:location.origin});
  const upgrade=document.createElement('a');upgrade.href=dest.href;upgrade.target=dest.target;upgrade.rel='noopener noreferrer';upgrade.className='ajUpgradeFollowupCta';upgrade.textContent='UPGRADE KE AUTOJUALAN';
  const later=document.createElement('button');later.type='button';later.className='ajUpgradeFollowupLater';later.textContent='Nanti Saja';
  const optOut=document.createElement('button');optOut.type='button';optOut.className='ajUpgradeFollowupOptOut';optOut.textContent='Jangan tampilkan lagi';
  later.onclick=()=>dialog.close();
  optOut.onclick=()=>{const current=read();if(current)save({...current,optedOut:true});dialog.close();};
  details.append(desc,upgrade,later,optOut);dialog.append(title,image,details);
  dialog.addEventListener('close',()=>{dialog.remove();if(popup===dialog)popup=undefined;});
  document.body.append(dialog);
  // Never display an unthrottled prompt if storage is unavailable.
  if(!save({...state,shownDay:day})){dialog.remove();popup=undefined;return;}
  try{dialog.showModal();later.focus({preventScroll:true});}catch{dialog.remove();popup=undefined;}
 };
 // Initial boot already checked the authenticated free-member access.
 show();
 // Browser back/forward cache can otherwise restore a stale free-member screen.
 const resume=async()=>{
  if(checking||!read()||document.visibilityState!=='visible')return;
  if(popup?.open){popup.close();}
  checking=true;
  try{
   const access=await checkCityAccess();
   if(access.status==='approved'){location.replace('/member-area');return;}
   if(access.status==='affiliate_only'&&access.member.id===memberId)show();
  }finally{checking=false;}
 };
 window.addEventListener('pageshow',event=>{if(event.persisted)void resume();});
 // A long-open tab gets another reminder only on a later day, after confirming access again.
 document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='visible'&&reminderIndex(read(),wibDay())!==null)void resume();});
}
