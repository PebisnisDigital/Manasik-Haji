import { timeoutSignal } from './requestTimeout.ts';
import { lobbyAccess } from './autojualanLobbyAccess.ts';
import { loadMemberMission } from './memberMissionState.ts';
import { STAR_BASE, uniqueStars } from './ticketProgress.ts';
import './cityBonusVideo.css';
import {lessonPreviews,libraryPreviews,type Preview,type CityBonusRoom} from './area/catalog.ts';
export * from './area/catalog.ts';
import {libraryFrontCover} from './cityLibraryCovers.ts';
import {resolveLibraryDownload,openLibraryDownload,setLibraryDownloads} from './cityLibraryDownload.ts';

const EXAMPLE_VIDEO_ID = '2s5dapDuZSg';
export type LessonVideo={embed:string;watch:string;example:boolean};
function videoLinks(id:string,example:boolean):LessonVideo {
 return {embed:'https://www.youtube-nocookie.com/embed/'+id+'?rel=0&playsinline=1',watch:'https://www.youtube.com/watch?v='+id,example};
}
/** A fixed, official temporary player. Never treat it as published course material. */
export function lessonExampleVideo(roomId:string):LessonVideo|null {
 if(!Object.hasOwn(lessonPreviews,roomId))return null;
 return videoLinks(EXAMPLE_VIDEO_ID,true);
}
/** The unlisted class 1 through 8 IDs are returned only by the authenticated paid lesson endpoint. */
export async function loadLessonVideo(roomId:string,fetcher:typeof fetch=fetch):Promise<LessonVideo|null>{
 if(!Object.hasOwn(lessonPreviews,roomId))return null;
 try{
  const response=await fetcher('/api/registration/member-lesson',{method:'POST',credentials:'same-origin',cache:'no-store',headers:{'Content-Type':'application/json'},body:JSON.stringify({lesson:roomId}),signal:timeoutSignal(10000)});
  if(!response.ok)return null;
  const data:unknown=await response.json();
  if(!object(data)||data.example!==false||typeof data.video!=='string'||!/^[A-Za-z0-9_-]{11}$/.test(data.video)||data.video===EXAMPLE_VIDEO_ID)return null;
  return videoLinks(data.video,false);
 }catch{return null;}
}
type RecordData = Record<string,unknown>;
const object=(x:unknown):x is RecordData=>typeof x==='object'&&x!==null&&!Array.isArray(x);
type Member={id:string;program:'hajj'|'umrah'};
export function verifiedBonusMember(data:unknown):Member|null{
 if(!object(data)||!object(data.registration))return null;
 const r=data.registration;
 return r.status==='approved'&&r.access_suspended===false&&typeof r.id==='string'&&/^HJ-[A-F0-9]{12}$/.test(r.id)
  &&(r.program==='hajj'||r.program==='umrah')?{id:r.id,program:r.program}:null;
}
export async function getCityGameAccess(fetcher:typeof fetch=fetch):Promise<'active'|'locked'|'unavailable'>{
 // Same read-only readiness checks as the existing AUTOJUALAN lobby. Share the
 // responses within a refresh to avoid inconsistent snapshots and repeated requests.
 const cache=new Map<string,Promise<Response>>();
 const shared:typeof fetch=async(input,init)=>{
  const key=String(input);let request=cache.get(key);
  if(!request){request=fetcher(input,init);cache.set(key,request);}
  return (await request).clone();
 };
 const [access,mission]=await Promise.all([lobbyAccess(shared),loadMemberMission(shared)]);
 if(access==='unavailable'||mission.stage==='unavailable')return 'unavailable';
 return access==='active'&&mission.connected&&mission.campaignApproved&&(mission.stage==='active'||mission.stage==='complete')?'active':'locked';
}
export function savedGameStars(data:unknown):number|null {
 if(!object(data)||!Object.hasOwn(data,'progress'))return null;
 if(data.progress===null)return 0;
 if(!object(data.progress)||!object(data.progress.snapshot))return null;
 const raw=data.progress.snapshot[STAR_BASE];
 if(raw===undefined)return 0;
 if(typeof raw!=='string')return null;
 try{const stars:unknown=JSON.parse(raw);return Array.isArray(stars)?uniqueStars(stars).length:null;}catch{return null;}
}
const el=<K extends keyof HTMLElementTagNameMap>(tag:K,text?:string)=>{const e=document.createElement(tag);if(text!==undefined)e.textContent=text;return e;};
function ebookImage(preview:typeof libraryPreviews[number]){
 const img=el('img');img.src=libraryFrontCover(preview.id)??('/lp3-media/'+preview.cover);img.alt='Sampul '+preview.title;img.loading='lazy';img.decoding='async';return img;
}
function ebookDetail(preview:typeof libraryPreviews[number],back:()=>void){
 const card=el('article');card.className='city-ebook-detail';card.dataset.ebook=preview.id;
 const backButton=el('button','Lihat koleksi');backButton.type='button';backButton.className='city-ebook-back';backButton.onclick=back;
 const available=!!resolveLibraryDownload(preview.id);
 const download=el('button',available?'Download':preview.reference?'Unduhan belum tersedia':'Unduh e-book');download.type='button';download.className='primary';download.disabled=!available;if(available)download.onclick=()=>{if(!openLibraryDownload(preview.id)){download.disabled=true;download.textContent='Link belum tersedia. Coba buka kembali.';}};
 card.append(backButton,ebookImage(preview),el('h3',preview.title));
 if(preview.reference){if(preview.credit)card.append(el('p','Sumber: '+preview.credit));card.append(el('p',available?'Unduhan PDF khusus member. Pertahankan atribusi penulis.':'Referensi bacaan, bukan bonus unduhan. Izin distribusi belum tersedia.'));}
 else if(!available)card.append(el('p','Link unduhan menyusul.'));
 else if(preview.id==='passive-income')card.append(el('p','Penulis: Tim Ratakan.'));
 card.append(download);return card;
}
function renderEbooks(content:HTMLElement,selected?:string){
 content.replaceChildren();
 const preview=libraryPreviews.find(book=>book.id===selected);
 if(preview){content.append(ebookDetail(preview,()=>renderEbooks(content)));return;}
 const list=el('div');list.className='city-ebook-grid';
 for(const book of libraryPreviews){
  const b=el('button');b.type='button';b.className='city-ebook-choice';b.dataset.ebook=book.id;
  b.append(ebookImage(book),el('strong',book.title),el('small','Download e-book'));
  b.onclick=()=>renderEbooks(content,book.id);list.append(b);
 }
 content.append(list);
}
function lessonVideoCard(preview:Preview,video:LessonVideo){
 const card=el('article');card.className='city-class-video-card';
 card.append(el('h3',preview.title));
 if(video.example){const label=el('strong','Video contoh');label.className='city-class-example-label';
 card.append(label,el('p','Materi sementara untuk mencoba pemutar video. Video ini bukan isi kelas AI.'));}
 const theater=el('div');theater.className='city-class-theater';
 const splash=el('div');splash.className='city-class-video-splash';
 const cover=el('img');cover.src='/lp3-media/'+preview.cover;cover.alt='Sampul '+preview.title;cover.loading='lazy';cover.decoding='async';
 const play=el('button','Buka pemutar YouTube');play.type='button';play.className='primary city-class-play';
 splash.append(cover,play);theater.append(splash);
 play.onclick=()=>{
  if(!splash.isConnected)return;
  const frame=el('iframe');
  frame.src=video.embed;
  frame.title=(video.example?'Video contoh — ':'Materi kelas AI — ')+preview.title;
  frame.referrerPolicy='origin'; // provider receives only the public site origin, never the member path or query
  frame.allow='encrypted-media; picture-in-picture; fullscreen';
  frame.allowFullscreen=true;
  theater.replaceChildren(frame);
  frame.focus();
 };
 const fallback=el('a',video.example?'Buka video contoh di YouTube':'Buka materi di YouTube');fallback.href=video.watch;fallback.target='_blank';fallback.rel='noopener noreferrer';fallback.className='city-class-video-fallback';
 card.append(theater,fallback);
 if(preview.description)card.append(el('p',preview.description));
 return card;
}
/** No localStorage, fake completion, or data mutations. The video player opens only on user interaction. */
export function openCityBonus(host:HTMLElement,roomId:CityBonusRoom,ebookId?:string):()=>void{
 let active=true, seq=0;
 const panel=el('section');panel.className='city-bonus';
 const heading=el('h2',roomId==='manasik'?'Game Manasik 3D':roomId==='library'?'Perpustakaan E-book':'Kelas AI');
 const status=el('p','Memeriksa akses bonus…');status.setAttribute('role','status');
 const content=el('div'),retry=el('button','Periksa kembali');retry.type='button';retry.hidden=true;
 panel.append(heading,status,content,retry);host.replaceChildren(panel);
 async function refresh(){
  const generation=++seq;const current=()=>active&&generation===seq;
  content.replaceChildren();retry.hidden=true;status.textContent='Memeriksa akses bonus…';
  let member:Member|null;
  try{
   const response=await fetch('/api/registration',{credentials:'same-origin',cache:'no-store',signal:timeoutSignal(10000)});
   if(!response.ok)throw Error('Session unavailable');
   const data=await response.json();member=verifiedBonusMember(data);
   if(roomId==='library')setLibraryDownloads(member&&data.memberAreaAccess==='paid'?data.libraryDownloads:null);
  }catch{if(current()){status.textContent='Akses belum dapat diperiksa. Coba lagi.';retry.hidden=false;}return;}
  if(!current())return;
  if(!member){status.textContent='Akses member aktif diperlukan. Masuk dengan Magic Link pribadi.';retry.hidden=false;return;}
  if(roomId==='library'){if(!resolveLibraryDownload('whatsapp')){status.textContent='Link e-book belum tersedia. Coba lagi.';retry.hidden=false;return;}status.textContent='27 e-book siap diunduh langsung dari Google Drive.';renderEbooks(content,ebookId);return;}
  if(roomId!=='manasik'){
   if(!Object.hasOwn(lessonPreviews,roomId)){status.textContent='Ruang bonus tidak tersedia.';return;}
   const video=await loadLessonVideo(roomId);
   if(!current())return;
   if(!video){status.textContent='Materi belum dapat dimuat. Coba lagi.';retry.hidden=false;return;}
   status.textContent=video.example?'Akses member aktif. Video contoh tersedia; materi kelas asli menyusul.':'Materi kelas AI tersedia. Selamat belajar!';
   content.append(lessonVideoCard(lessonPreviews[roomId],video));return;
  }
  status.textContent='Memeriksa status aktivasi AUTOJUALAN…';
  const access=await getCityGameAccess();
  if(!current())return;
  if(access!=='active'){
   status.textContent=access==='locked'?'Aktifkan AUTOJUALAN di WhatsApp Status atau Threads untuk membuka bonus game.':'Status aktivasi belum dapat diperiksa.';
   retry.hidden=false;return;
  }
  status.textContent='Bonus game tersedia. Lanjutkan sesi latihan manasik Anda.';
  const launch=el('a','Masuk Game Manasik 3D');launch.href='/district.html?board=magic';
  // Recheck server-provided activation at the point of navigation, not a
  // possibly stale local game-ready flag. The destination retains its gate.
  launch.onclick=async event=>{
   event.preventDefault();if(!current()||launch.getAttribute('aria-busy')==='true')return;
   launch.setAttribute('aria-busy','true');
   const stillReady=await getCityGameAccess();
   if(!current())return;
   launch.removeAttribute('aria-busy');
   if(stillReady==='active')location.assign('/district.html?board=magic');
   else void refresh();
  };
  content.append(launch);
  retry.hidden=false;
  if(member.program!=='hajj')return;
  const progress=el('p','Memeriksa bintang latihan yang tersimpan…');content.append(progress);
  try{
   const response=await fetch('/api/registration/progress-get',{method:'POST',credentials:'same-origin',cache:'no-store',headers:{'Content-Type':'application/json'},body:JSON.stringify({member_id:member.id}),signal:timeoutSignal(9000)});
   const stars=response.ok?savedGameStars(await response.json()):null;
   if(current())progress.textContent=stars===null?'Cadangan progres belum dapat diperiksa.':'Bintang latihan tersimpan di server: '+stars+' / 12. Lihat progres dan sertifikat di dalam game.';
  }catch{if(current())progress.textContent='Cadangan progres belum dapat diperiksa.';}
 }
 retry.onclick=()=>void refresh();
 void refresh();
 return ()=>{active=false;seq++;panel.remove();};
}
