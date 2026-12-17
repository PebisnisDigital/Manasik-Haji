import {gearIcon,mountGameplaySettings} from './gameplaySettings.ts';
import {mountCharacterMenu} from './characterMenu.ts';
type Guide='wa'|'threads';
type Avatar='male'|'female';
const avatarKey='autojualan-lobi-avatar-v1';
export const lobbyAvatar=():Avatar=>{try{return localStorage.getItem(avatarKey)==='male'?'male':'female';}catch{return 'female';}};
type Hooks={clear:()=>void; avatar:()=>Avatar; choose:(a:Avatar)=>void; visited:ReadonlySet<Guide>; guide:(id:Guide)=>void; playing:()=>boolean};
const district='./district.html?board=magic';
const member='./akses-member.html';
const features={
 affiliate:{title:'Affiliate Saya',note:'Lihat kode, link promosi, dan hasil affiliate dari akun member.',path:'./affiliate.html?view=affiliate',action:'Buka dashboard Affiliate'},
 commission:{title:'Komisi Saya',note:'Lihat saldo dan riwayat komisi dari akun member. Lobi uji tidak menampilkan data komisi.',path:'./affiliate.html?view=commission',action:'Buka dashboard Komisi'},
 support:{title:'Grup WhatsApp Member',note:'Tautan grup hanya tampil untuk member. Masuk ke Distrik Manasik lalu buka ikon Grup WA.',path:district,action:'Buka Distrik Manasik'},
 bank:{title:'Bank Konten',note:'Materi promosi lengkap tetap tersedia lewat akses member yang sudah ada.',path:'./bankkonten.html',action:'Buka Bank Konten'},
} as const;
const names={wa:'Bu Salma · Status WhatsApp',threads:'Pak Husen · Threads'} as const;
const menu=document.querySelector<HTMLElement>('.lobby-menu')!;
const panel=document.querySelector<HTMLDialogElement>('#lobbyPanel')!;
const heading=document.querySelector<HTMLElement>('#lobbyPanelTitle')!;
const body=document.querySelector<HTMLElement>('#lobbyPanelBody')!;
const gear=document.querySelector<HTMLButtonElement>('#lobbyGear')!;
const node=<K extends keyof HTMLElementTagNameMap>(tag:K,text?:string)=>{const el=document.createElement(tag);if(text!==undefined)el.textContent=text;return el;};
function link(label:string,path:string,primary=false){const a=node('a',label);a.href=path;if(primary)a.className='menu-primary';return a;}
function links(...nodes:HTMLElement[]){const el=node('div');el.className='menu-links';el.append(...nodes);return el;}
export function mountLobbyMenus(h:Hooks){
 const options=node('div');mountGameplaySettings(options,{affiliate:false});
 gear.innerHTML=gearIcon+'Pengaturan';
 let source:HTMLElement|null=null;
 function open(label:string, trigger:HTMLElement,...content:HTMLElement[]){
  if(document.querySelector('dialog[open]'))return;
  source=trigger;h.clear();heading.textContent=label;body.replaceChildren(...content);panel.showModal();
 }
 panel.addEventListener('close',()=>source?.focus({preventScroll:true}));
 gear.onclick=()=>open('Pengaturan',gear,options);
 mountCharacterMenu(gear,{getAvatar:h.avatar,
  persist:a=>{try{localStorage.setItem(avatarKey,a);}catch{/* character can still change during this visit */}return true;},apply:h.choose,
  onOpen:h.clear,note:'Karakter ini khusus lobi Autojualan. Progres di Distrik Manasik tidak berubah.'});
 const character=menu.querySelector<HTMLButtonElement>('#gameCharacterButton');
 if(character){character.append(node('span','Karakter'));character.title='Ganti karakter';}
 function missions(){
  const ul=node('ul');
  for(const id of ['wa','threads'] as const){
   const li=node('li');li.append(node('strong',names[id]),node('small',h.visited.has(id)?'Sudah ditemui':'Belum ditemui'));
   if(h.playing()){const b=node('button','Tandai loket');b.type='button';b.onclick=()=>{panel.close();h.guide(id);};li.append(b);}
   ul.append(li);
  }
  return ul;
 }
 const icons:Record<string,string>={
  missions:'<rect x="4" y="3" width="15" height="18" rx="2"/><path d="M8 8h7m-7 4h7m-7 4h5"/>',
  affiliate:'<circle cx="18" cy="5" r="3"/><circle cx="6" cy="12" r="3"/><circle cx="18" cy="19" r="3"/><path d="m8.6 10.5 6.8-4m-6.8 7 6.8 4"/>',
  commission:'<rect x="2" y="5" width="20" height="14" rx="2"/><circle cx="12" cy="12" r="3"/>',
  support:'<path d="M21 11.5a9 9 0 0 1-13.7 7.7L3 21l1.2-4.6A9 9 0 1 1 21 11.5Z"/><path d="M9 8c0 3 3 6 6 6"/>',
  autojualan:'<path d="M3 10h4l11-5v14L7 14H3zM7 14l2 6h3l-1.8-4.8"/>',
  bank:'<path d="M12 6c-3-2-6-2-10-1v14c4-1 7-1 10 1 3-2 6-2 10-1V5c-4-1-7-1-10 1v14"/>'
 };
 for(const b of menu.querySelectorAll<HTMLButtonElement>('[data-menu]')){
 const icon=b.querySelector('span');if(icon)icon.innerHTML='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'+icons[b.dataset.menu||'']+'</svg>';
 b.onclick=()=>{
  const id=b.dataset.menu||'';
  if(id==='autojualan'){
   open('Autojualan',b,node('p','Pilih loket untuk mencoba alur WhatsApp atau Threads. Koneksi dan penjadwalan sungguhan tetap hanya lewat akses member.'),missions(),links(link('Buka Autojualan di Distrik',district+'&autojualan=1',true),link('Akses member',member)));return;
  }
  if(id==='missions'){
   open('Papan Perjalanan',b,node('p','Misi lobi: temui kedua pemandu Autojualan. Untuk level manasik dan Gedung Oleh-Oleh, masuk ke Distrik.'),missions(),links(link('Buka Distrik Manasik',district,true)));return;
  }
  if(!Object.hasOwn(features,id))return;
  const f=features[id as keyof typeof features];
  open(f.title,b,node('p',f.note),links(link(f.action,f.path,true),link('Akses member',member)));
 };}
 menu.hidden=false;
 return {openSettings:()=>gear.click(),isOpen:()=>!!document.querySelector('dialog[open]')};
}
