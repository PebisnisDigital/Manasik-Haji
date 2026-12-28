import {logoutButton} from './memberLogout.ts';
import {gearIcon,mountGameplaySettings} from './gameplaySettings.ts';
import {mountCharacterMenu} from './characterMenu.ts';
import {threadsContent,paidMember} from './memberThreads.ts';
import {supportContent} from './memberSupport.ts';
import './gameAffiliateHud.css';
type Guide='wa'|'threads'|'haji';
type Avatar='male'|'female';
const avatarKey='autojualan-lobi-avatar-v1';
export const lobbyAvatar=():Avatar=>{try{return localStorage.getItem(avatarKey)==='male'?'male':'female';}catch{return 'female';}};
type Hooks={recheck:()=>void;gameReady:()=>boolean;clear:()=>void; resetCamera:()=>void; toggleSprint:()=>boolean; avatar:()=>Avatar; choose:(a:Avatar)=>void; missionCount:()=>number; guide:(id:Guide)=>void; playing:()=>boolean};
const district='./district.html?board=magic';
const features={
 affiliate:{title:'Affiliate Saya',path:'./affiliate.html?embedded=1&view=affiliate'},
 network:{title:'Jaringan',path:'./affiliate.html?embedded=1&view=jaringan'},
 commission:{title:'Komisi Saya',path:'./affiliate.html?embedded=1&view=commission'},

 bank:{title:'Bank Konten',path:'./bankkonten?embedded=1'},
} as const;
const names={wa:'Bu Salma · Status WhatsApp',threads:'Pak Husen · Threads',haji:'Pak Haji · Game Manasik Haji 3D'} as const;
const menu=document.querySelector<HTMLElement>('.lobby-menu')!;
const panel=document.querySelector<HTMLDialogElement>('#lobbyPanel')!;
const heading=document.querySelector<HTMLElement>('#lobbyPanelTitle')!;
const body=document.querySelector<HTMLElement>('#lobbyPanelBody')!;
const gear=document.querySelector<HTMLButtonElement>('#lobbyGear')!;
const fullscreen=document.querySelector<HTMLButtonElement>('#lobbyFullscreen')!;
const svg=(shape:string)=>'<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'+shape+'</svg>';

const node=<K extends keyof HTMLElementTagNameMap>(tag:K,text?:string)=>{const el=document.createElement(tag);if(text!==undefined)el.textContent=text;return el;};
function link(label:string,path:string,primary=false){const a=node('a',label);a.href=path;if(primary)a.className='menu-primary';return a;}
function links(...nodes:HTMLElement[]){const el=node('div');el.className='menu-links';el.append(...nodes);return el;}
export function mountLobbyMenus(h:Hooks){
 const options=node('div');mountGameplaySettings(options,{affiliate:false});
 gear.innerHTML=gearIcon+'<span class="hud-label">Pengaturan</span>';
 const actions=node('div');actions.className='menu-links';
 const camera=node('button','Balik kamera');camera.type='button';camera.onclick=()=>{h.resetCamera();panel.close();};
 const run=node('button','Lari');run.type='button';run.onclick=()=>{run.textContent=h.toggleSprint()?'Matikan lari':'Lari';panel.close();};
 actions.append(camera,run,logoutButton());options.append(actions);
 fullscreen.innerHTML=svg('<path d="M8 4H6a2 2 0 0 0-2 2v2m12-4h2a2 2 0 0 1 2 2v2M4 16v2a2 2 0 0 0 2 2h2m12-4v2a2 2 0 0 1-2 2h-2"/>');
 function syncFullscreen(){
  const on=!!document.fullscreenElement,label=on?'Keluar layar penuh':'Layar penuh';
  fullscreen.setAttribute('aria-pressed',String(on));fullscreen.setAttribute('aria-label',label);fullscreen.title=label;
  fullscreen.disabled=!document.fullscreenEnabled||typeof document.documentElement.requestFullscreen!=='function';
 }
 fullscreen.onclick=async()=>{h.clear();try{if(document.fullscreenElement)await document.exitFullscreen();else await document.documentElement.requestFullscreen();}catch{fullscreen.title='Browser menolak mode layar penuh';}};
 document.addEventListener('fullscreenchange',syncFullscreen);syncFullscreen();
 let source:HTMLElement|null=null;
 let activation:ReturnType<typeof threadsContent>|undefined;
 let activationOpen=false;
 let support:ReturnType<typeof supportContent>|undefined;
 let openedFrame:HTMLIFrameElement|null=null;
 let generation=0;
 function open(label:string, trigger:HTMLElement,...content:HTMLElement[]){
  if(document.querySelector('dialog[open]'))return;
  source=trigger;h.clear();heading.textContent=label;body.replaceChildren(...content);panel.showModal();
 }
 function openActivation(platform?:'wa'|'threads',codes=false){
  const button=menu.querySelector<HTMLElement>('[data-menu="autojualan"]')!;
  if(document.querySelector('dialog[open]'))return;
  activation??=threadsContent({lobby:true,onActivationChange:h.recheck});
  activation.setPreferredPlatform(platform==='wa'?'whatsapp':platform);
  const intro=platform==='wa'?'Loket Bu Salma · Status WhatsApp':platform==='threads'?'Loket Pak Husen · Threads':'Ikuti langkah hingga Autojualan aktif.';
  open('Aktifkan Autojualan',button,node('p',intro),activation.body);
  activationOpen=true;void activation.refresh(false);if(codes)activation.openCodes();
 }
 function showSupport(button:HTMLButtonElement){
  support??=supportContent();
  open('Grup WhatsApp Member',button,support.body);
  void support.refresh();
 }
 function showAccount(feature:(typeof features)[keyof typeof features],button:HTMLButtonElement){
  const notice=node('p','Memeriksa sesi member…');notice.setAttribute('role','status');
  const retry=node('button','Coba lagi');retry.type='button';retry.hidden=true;
  open(feature.title,button,notice,retry);
  panel.classList.add('member-feature-panel');
  async function refresh(){
   const id=++generation;notice.hidden=false;notice.textContent='Memeriksa sesi member…';retry.hidden=true;
   if(!await paidMember()){
    if(id!==generation||!panel.open)return;
    notice.textContent='Akses member belum bisa diverifikasi. Coba lagi, atau masuk dengan magic link pribadi.';
    retry.hidden=false;return;
   }
   if(id!==generation||!panel.open)return;
   const frame=node('iframe');frame.className='lobby-member-frame';frame.title=feature.title;frame.referrerPolicy='no-referrer';frame.allow='clipboard-write; web-share';frame.src=feature.path;
   frame.addEventListener('load',()=>{try{frame.contentDocument?.addEventListener('keydown',e=>{if(e.key==='Escape'&&panel.open){e.preventDefault();panel.close();}});}catch{/* Keep the panel’s close button available. */}});
   openedFrame=frame;notice.hidden=true;body.append(frame);
  }
  retry.onclick=()=>void refresh();void refresh();
 }
 panel.addEventListener('close',()=>{
  if(panel.open)return;
  generation++;support?.clear();openedFrame?.remove();openedFrame=null;panel.classList.remove('member-feature-panel');
  if(activationOpen){activationOpen=false;activation?.clear();h.recheck();}
  source?.focus({preventScroll:true});
 });
 gear.onclick=()=>open('Pengaturan',gear,options);
 mountCharacterMenu(gear,{getAvatar:h.avatar,
  persist:a=>{try{localStorage.setItem(avatarKey,a);}catch{/* character can still change during this visit */}return true;},apply:h.choose,
  onOpen:h.clear,note:'Karakter ini khusus MEMBER AREA AUTOJUALAN. Progres di Distrik Manasik tidak berubah.'});
 const character=menu.querySelector<HTMLButtonElement>('#gameCharacterButton');
 if(character){const label=node('span','Karakter');label.className='hud-label';character.append(label);character.title='Ganti karakter';}
 function missions(includeGame=false){
  const ul=node('ul');
  const destinations:Guide[]=includeGame?['wa','threads','haji']:['wa','threads'];
  for(const id of destinations){
   const li=node('li');if(includeGame&&(id==='wa'||id==='haji'))li.append(node('small',id==='haji'?'PRODUK':'AUTOJUALAN'));li.append(node('strong',names[id]));
   if(h.playing()){const b=node('button','Tandai arah loket');b.type='button';b.onclick=()=>{panel.close();h.guide(id);};li.append(b);}
   ul.append(li);
  }
  return ul;
 }
 const icons:Record<string,string>={"network":"<circle cx=\"12\" cy=\"5\" r=\"3\"/><circle cx=\"5\" cy=\"19\" r=\"3\"/><circle cx=\"19\" cy=\"19\" r=\"3\"/><path d=\"M12 8v4H5v4m7-4h7v4\"/>","affiliate":"<circle cx=\"18\" cy=\"5\" r=\"3\"/><circle cx=\"6\" cy=\"12\" r=\"3\"/><circle cx=\"18\" cy=\"19\" r=\"3\"/><path d=\"m8.6 10.5 6.8-4m-6.8 7 6.8 4\"/>","commission":"<rect x=\"2\" y=\"5\" width=\"20\" height=\"14\" rx=\"2\"/><circle cx=\"12\" cy=\"12\" r=\"3\"/><path d=\"M2 9a4 4 0 0 0 4-4m12 0a4 4 0 0 0 4 4M2 15a4 4 0 0 1 4 4m12 0a4 4 0 0 1 4-4\"/>","support":"<path d=\"M20.4 11.7a8.5 8.5 0 0 1-12.6 7.5L3 20.5l1.3-4.7a8.5 8.5 0 1 1 16.1-4.1Z\"/><path d=\"M8.2 7.8c-.7.4-.9 1.3-.6 2.2.8 2.4 2.9 4.5 5.2 5.3.9.3 1.8 0 2.3-.7l.5-.8-2.4-1.2-.8.8c-1.3-.5-2.1-1.3-2.6-2.6l.7-.8-1.1-2.4-.8.2Z\"/>","autojualan":"<path d=\"M3 11v2a2 2 0 0 0 2 2h2l3 5h2l-2-5 10 4V5L7 9H5a2 2 0 0 0-2 2Z\"/><path d=\"M22 9v6\"/>","bank":"<path d=\"M12 6c-3-2-6-2-10-1v14c4-1 7-1 10 1 3-2 6-2 10-1V5c-4-1-7-1-10 1v14\"/>"};
 for(const b of document.querySelectorAll<HTMLButtonElement>('[data-menu]')){
 const key=b.dataset.menu||'';
 if(key!=='missions'){const label=key==='autojualan'?'Autojualan':key==='bank'?'Bank Konten':(b.textContent?.trim().replace(/^[^\p{L}]+/u,'')||'');
 b.textContent='';b.insertAdjacentHTML('afterbegin',svg(icons[key]||''));
 const caption=node('span',label);caption.className='hud-label';b.append(caption);}
 b.onclick=()=>{
  const id=b.dataset.menu||'';
  if(id==='autojualan'){
   openActivation();return;
  }
  if(id==='missions'){
   open('Misi Autojualan',b,node('p',h.missionCount()+' dari 5 misi selesai. Ikuti panduan misi di layar atau pilih arah loket di bawah.'),missions(true),...(h.gameReady()?[links(link('Buka Distrik Manasik',district,true))]:[]));return;
  }
  if(id==='support'){showSupport(b);return;}
  if(!Object.hasOwn(features,id))return;
  showAccount(features[id as keyof typeof features],b);
 };}
 const signOut=logoutButton();signOut.setAttribute('aria-label','Keluar akun');
 signOut.innerHTML=svg('<path d="M10 4H5v16h5M9 12h12m-5-5 5 5-5 5"/>')+'<span class="hud-label">Keluar</span>';
 menu.append(signOut);
 menu.hidden=false;
 const url=new URL(location.href);if(url.searchParams.get('aktivasi')==='1'){url.searchParams.delete('aktivasi');history.replaceState(null,'',url.href);queueMicrotask(()=>openActivation('threads'));}
 return {openActivation,openFeature:(name:keyof typeof features|'support')=>menu.querySelector<HTMLButtonElement>('[data-menu='+name+']')?.click(),openSettings:()=>gear.click(),isOpen:()=>!!document.querySelector('dialog[open]')};
}
