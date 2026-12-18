import { timeoutSignal } from './requestTimeout.ts';
import {bindTicket,clearTicketOwner} from './ticketProgress.ts';
import {endReplay} from './adventure/levelReplay.ts';
import {readSetup,saveSetup} from './frontSettings.ts';
import {defaultSetup} from './frontModel.ts';
import {readStory,saveStory} from './travelStory.ts';
import {tenantUrl} from './tenant.ts';
import './travelEntrance.css';
export const localPreview=()=>['127.0.0.1','localhost'].includes(location.hostname);
export function demoMagicUrl(){const setup=readSetup()??defaultSetup();return tenantUrl('./index.html?demo=magic&avatar='+setup.avatar+'&program='+setup.program);}
export function showMagicLinkPopup(href:string,guide:string,demo=false){
 const url=new URL(href,location.href);if(['hajidigital.vercel.app','manasik-haji-rho.vercel.app','www.hajji.digital','hajji.digital'].includes(location.hostname)&&['https://hajidigital.vercel.app','https://manasik-haji-rho.vercel.app','https://www.hajji.digital','https://hajji.digital'].includes(url.origin)){url.protocol=location.protocol;url.host=location.host;}if(url.origin!==location.origin)throw Error('Tautan akses harus berasal dari situs game ini.');
 const dialog=document.createElement('dialog');dialog.className='salmaWelcome magicLinkPopup';dialog.setAttribute('aria-labelledby','magicPopupTitle');
 const kicker=document.createElement('div');kicker.className='travelKicker';kicker.textContent=demo?'DEMO · TANPA TRANSAKSI':'TIKET AKTIF · AKSES PRIBADI';
 const title=document.createElement('h2');title.id='magicPopupTitle';title.textContent=demo?'Anggap pembayaran sudah selesai.':'Magic link kamu sudah siap.';
 const line=document.createElement('p');line.textContent=(demo?'Ini contoh alur setelah pembayaran, bukan pembayaran sungguhan. ':'')+(url.searchParams.get('tujuan')==='autojualan'?'Klik magic link untuk masuk ke area member Autojualan. Game Manasik tersedia di loket Produk bersama Pak Haji. Simpan tautan untuk masuk kembali.':'Klik magic link untuk mulai bermain bersama '+guide+'. Magic link membuka distrik perjalanan. Papan perjalanan akan menampilkan progres terakhir dan gedung berikutnya. Simpan tautan agar bisa masuk lagi tanpa mendaftar ulang.');
 const link=document.createElement('a');link.className='travelPrimary';link.id='openMagicLink';link.href=url.href;link.rel='noreferrer';link.textContent=demo?'BUKA MAGIC LINK DEMO →':url.searchParams.get('tujuan')==='autojualan'?'MASUK AUTOJUALAN →':'MASUK DISTRIK →';
 const actions=document.createElement('div');actions.className='travelActions';const copy=document.createElement('button'),close=document.createElement('button'),notice=document.createElement('p');notice.setAttribute('role','status');copy.textContent='Salin magic link';close.textContent='Tutup';
 copy.onclick=()=>{if(!navigator.clipboard){notice.textContent='Gunakan menu browser untuk menyalin tautan pada tombol Magic Link.';return;}void navigator.clipboard.writeText(url.href).then(()=>notice.textContent='Magic link disalin. Simpan pribadi; jangan bagikan ke orang lain.',()=>notice.textContent='Tautan belum tersalin. Gunakan menu browser pada tombol Magic Link.');};
 const dispose=()=>{dialog.close();dialog.remove();};const x=document.createElement('button');x.type='button';x.className='gateMagicClose';x.textContent='×';x.setAttribute('aria-label','Tutup Magic Link');x.onclick=dispose;close.onclick=dispose;dialog.addEventListener('cancel',e=>{e.preventDefault();dispose();});actions.append(copy,close);const field=document.createElement('input');field.type='text';field.readOnly=true;field.value=url.href;field.setAttribute('aria-label','Magic Link pribadi');field.className='magicPrivateLink';field.onclick=()=>field.select();dialog.append(x,kicker,title,line,field,link,notice,actions);document.body.append(dialog);dialog.showModal();link.focus();return dispose;
}
/** Tokens are sent only in the request body and removed from navigation history. */
export function mountMagicAccess(){
 document.documentElement.classList.remove('frontMode');document.documentElement.classList.add('magicAccessMode');for(const id of ['gameFront','lobby','cinematicIntro'])document.getElementById(id)?.remove();
 const section=document.createElement('main');section.className='magicAccessCard';const kicker=document.createElement('div'),title=document.createElement('h1'),notice=document.createElement('p'),retry=document.createElement('button'),back=document.createElement('a');kicker.className='travelKicker';kicker.textContent='HAJJI.DIGITAL · MAGIC LINK';title.textContent='Menyiapkan petualanganmu…';notice.setAttribute('role','status');retry.className='travelPrimary';retry.textContent='Coba lagi';retry.hidden=true;back.href=tenantUrl('./index.html');back.textContent='Kembali ke gerbang';section.append(kicker,title,notice,retry,back);document.body.append(section);
 const params=new URLSearchParams(location.search),demo=params.get('demo')==='magic',token=new URLSearchParams(location.hash.slice(1)).get('token'),resume=params.get('access')==='resume';
 if(!demo)history.replaceState(null,'',location.pathname+location.search);
 let busy=false;async function enter(){if(busy)return;busy=true;retry.hidden=true;notice.textContent=demo?'Mode demo. Tidak ada pembayaran atau perubahan status tiket.':'Memeriksa magic link pribadi…';
  try{
   let program=readSetup()?.program??'hajj',avatar=readSetup()?.avatar??'male',participantName=readStory().name;
   if(demo){clearTicketOwner();if(!localPreview())throw Error('Akses demo hanya tersedia di preview lokal.');if(params.get('avatar')==='female'||params.get('avatar')==='male')avatar=params.get('avatar') as typeof avatar;if(params.get('program')==='umrah'||params.get('program')==='hajj')program=params.get('program') as typeof program;}
   else{const response=await fetch(new URL('./api/registration'+(token?(resume?'/resume':'/redeem'):''),location.href),{method:token?'POST':'GET',credentials:'same-origin',cache:'no-store',...(token?{headers:{'Content-Type':'application/json'},body:JSON.stringify({token})}:{}),signal:timeoutSignal(8000)});const data=await response.json();if(!response.ok)throw Error(data.error||'Magic link belum dapat diperiksa.');const r=data.registration;if(resume&&token&&r&&['pending','reported'].includes(r.status)&&!r.access_suspended){clearTicketOwner();if(!saveSetup({...readSetup()??defaultSetup(),program:r.program,avatar:r.avatar}))throw Error('Persiapan belum tersimpan.');location.replace(tenantUrl('./index.html'));return;}if(r?.status!=='approved'||r.access_suspended||!['hajj','umrah'].includes(r.program)||!['male','female'].includes(r.avatar))throw Error('Akses belum aktif. Gunakan magic link lengkap dari admin setelah pembayaran terverifikasi.');bindTicket(r.id,r.name??'',r.program);endReplay();program=r.program;avatar=readSetup()?.avatar??r.avatar;if(typeof r.name==='string'&&r.name.trim().length>=2&&r.name.trim().length<=60)participantName=r.name.trim();}
   if(!saveSetup({...readSetup()??defaultSetup(),program,avatar}))throw Error('Persiapan belum tersimpan. Periksa ruang penyimpanan atau versi data browser. Checkpoint lama tetap dipertahankan.');
   if(!saveStory({briefed:true,name:participantName}))throw Error('Persiapan belum tersimpan. Periksa penyimpanan browser, lalu coba lagi.');
   title.textContent='Membuka distrik perjalanan…';
   notice.textContent='Tiket telah diperiksa. Papan perjalanan akan menampilkan level yang bisa dimainkan.';
   location.replace(tenantUrl('./district.html?board='+(demo?'demo':'magic')+'&rev=20261201-open'));

  }catch(error){title.textContent='Belum bisa membuka perjalanan.';notice.textContent=error instanceof Error&&error.name!=='SyntaxError'?error.message:'Layanan akses belum tersambung. Coba lagi setelah koneksi pulih.';retry.hidden=false;retry.focus();}finally{busy=false;}
 }
 retry.onclick=()=>void enter();void enter();
}
