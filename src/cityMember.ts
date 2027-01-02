import {renderLiteMenu} from './cityLiteMenu.ts';
import {furnishHaji} from './cityHaji.ts';
import {officeDesks,extendOffices,furnishOffice} from './cityOffice.ts';
import {logoutButton} from './memberLogout.ts';
import {cityMenuNavigation,paidMenuItems} from './cityMenuNavigation.ts';
import type * as THREE from 'three';
import {checkCityAccess,type CityMember,isPaidCityMember,canUseCityBusiness,canEnterCityBuilding,lockFreeCityWorld} from './cityMemberAccess.ts';
import type {MissionSnapshot} from './memberMissionState.ts';
import type {LobbyAccess} from './autojualanLobbyAccess.ts';
import type {CityActivationPlatform} from './cityActivation.ts';
import {openCityBusinessMenu,type CityBusinessView} from './cityBusinessMenu.ts';
import type {CityBonusRoom} from './cityBonus.ts';
import {loadCityEngine,type CityEngine,type CityWorld,type CityPlayer,type CityInterior} from './cityEngine.ts';
import {applyCityPalette} from './cityPalette.ts';
import {createCityPark,type CityPark} from './cityPark.ts';
import type {CityLibrary} from './cityLibrary.ts';
import './cityMember.css';
import type {CityCinema} from './cityCinema.ts';
let cityGuide:ReturnType<typeof import('./cityGuide.ts').mountCityGuide>|undefined;
function removeGuide(){cityGuide?.destroy();cityGuide=undefined;}
let paidFeatures:typeof import('./cityPaidFeatures.ts')|null=null;

type RoomId='office'|CityBonusRoom;
type Room={id:RoomId;number:string;title:string;short:string;kind:'office'|'manasik'|'class'|'library';description:string;items:string[]};
const room=(id:RoomId,number:string,title:string,short:string,kind:Room['kind']):Room=>({id,number,title,short,kind,description:'',items:[]});
const rooms:Room[]=[room('office','01','Kantor AUTOJUALAN','Autojualan dan Affiliate','office'),room('manasik','02','HAJI DIGITAL','Belajar Manasik bersama Pak Haji','manasik'),
 ...Array.from({length:8},(_,i)=>room(('ai'+String(i+1).padStart(2,'0')) as CityBonusRoom,String(i+3).padStart(2,'0'),'Kelas AI '+(i+1),'Kelas AI '+(i+1),'class')),
 room('library','11','Perpustakaan Digital','E-book','library')];
const roomById=(id:string)=>rooms.find(r=>r.id===id);
type Entrance={id:string;label:string;position:THREE.Vector3};
type Character='female'|'male';
const desks:Record<string,string>={...Object.fromEntries(officeDesks.map(d=>[d.id,d.name+' · '+d.label])),lesson:'Materi',exit:'Pintu keluar',arrival:'Dalam gedung'};
const $=<T extends HTMLElement=HTMLElement>(id:string)=>document.getElementById(id) as T;
const canvas=$<HTMLCanvasElement>('city-canvas'),sceneArea=$('city-world'),dialog=$<HTMLDialogElement>('city-dialog'),app=$('city-app'),gate=$('city-access-screen');
const preferencesKey='autojualan:city-member:preferences:v1';
let member:CityMember|null=null,engine:CityEngine|null=null,controller:CityPlayer|null=null,world:CityWorld|null=null;
let renderer:THREE.WebGLRenderer|null=null,scene:THREE.Scene|null=null,camera:THREE.PerspectiveCamera|null=null;
let localTime:ReturnType<CityEngine['createLocalTime']>|null=null,tower:ReturnType<CityEngine['createClockTower']>|null=null;
let interiorRoom:Room|null=null,cameraPortalId:string|null=null,insidePortalId:string|null=null,arrivalTarget:Entrance|null=null,near:Entrance|null=null,destinationId:string|null=null;
let practicalMode=false,restoreFocus:HTMLElement|null=null,cleanupPanel:(()=>void)|null=null,resizeObserver:ResizeObserver|null=null;
let checkingAccess=false,started=false,working=false,disposed=false,lastChecked=0,refreshGeneration=0;
let quality:'auto'|'hemat'|'tinggi'='auto',sensitivity=1,zoom=1,volume=75,character:Character='female',savedCharacter:Character|undefined;
try{const v=JSON.parse(localStorage.getItem(preferencesKey)??'{}');if(['auto','hemat','tinggi'].includes(v.quality))quality=v.quality;if(Number.isFinite(v.sensitivity))sensitivity=Math.max(.6,Math.min(1.6,v.sensitivity));if(Number.isFinite(v.zoom))zoom=Math.max(.85,Math.min(1.25,v.zoom));if(Number.isFinite(v.volume))volume=Math.max(0,Math.min(100,v.volume));if(v.character==='male'||v.character==='female')savedCharacter=v.character;}catch{}
function savePrefs(){try{localStorage.setItem(preferencesKey,JSON.stringify({quality,sensitivity,zoom,volume,character}));}catch{}}
const interiors=new Map<string,CityInterior>(),activeEntrances:Entrance[]=[];
let cinema:CityCinema|null=null,park:CityPark|null=null,library:CityLibrary|null=null;
let seating:ReturnType<typeof import('./citySeats.ts').createCinemaSeats>|null=null;
const bookTools=$('library-book-tools'),bookTitle=$('library-book-title'),bookDownload=$<HTMLButtonElement>('library-book-download');
let nearbyBookId:string|null=null;
function currentNearbyBook(previous=nearbyBookId):string|null{
 if(!cityAccess()||!controller||!library||interiorRoom?.kind!=='library'||practicalMode||dialog.open||document.hidden||destinationId)return null;
 return library.nearest(controller.position,previous);
}
function setNearbyBook(id:string|null){
 if(id===nearbyBookId&&bookTools.hidden===!id)return;
 const book=id&&cityAccess()&&paidFeatures?paidFeatures.libraryPreviews.find(b=>b.id===id):undefined;
 nearbyBookId=book?.id??null;bookTools.hidden=!book;
 if(!book){delete bookTools.dataset.ebook;delete bookDownload.dataset.ebook;delete bookDownload.dataset.available;bookTitle.textContent='';updateNear(near);return;}
 const available=!!paidFeatures?.resolveLibraryDownload(book.id);
 bookTools.dataset.ebook=book.id;bookDownload.dataset.ebook=book.id;bookDownload.dataset.available=String(available);
 bookTitle.textContent=book.title;bookTitle.title=book.title;bookDownload.textContent=available?'Download':'Unduh · Belum tersedia';
 bookDownload.setAttribute('aria-label',available?'Download '+book.title:'Unduhan '+book.title+' belum tersedia, buka detail');
 $('near-enter').hidden=true;
}
bookDownload.onclick=()=>{
 const selected=nearbyBookId;const current=currentNearbyBook();
 if(!selected||current!==selected){setNearbyBook(current);return;}
 safeStop();
 if(cityAccess()&&paidFeatures&&!paidFeatures.openLibraryDownload(selected))openLibraryBook(selected);
};
function syncSeatRoom(){
 if(!cityAccess()||!world||!interiorRoom||interiorRoom.kind!=='class'||practicalMode){seating?.setRoom(null);return;}
 const portal=world.portals.find(p=>p.id===interiorRoom?.id),inside=interiors.get(interiorRoom.id);
 if(portal&&inside&&gameFeatures)seating?.setRoom(portal,gameFeatures.getCinemaSeats(inside,portal));
}
function closeCinema(){cinema?.dispose();cinema=null;}
function syncCinema(){
 syncSeatRoom();
 if(!cityAccess()||!interiorRoom||interiorRoom.kind!=='class'||practicalMode||!engine||!world||document.hidden){closeCinema();return;}
 if(cinema)return;
 const portal=world.portals.find(p=>p.id===interiorRoom?.id),interior=interiors.get(interiorRoom.id);
 if(portal&&interior&&gameFeatures)cinema=gameFeatures.mountCityCinema(sceneArea,engine,interior,portal,interiorRoom.title,safeStop,{volume,onVolumeChange:v=>{volume=v;savePrefs();}},adminOnly());
}
let snapshot:MissionSnapshot={stage:'checking',codesReady:false,connected:false,campaignApproved:false,published:0,total:0},activationAccess:LobbyAccess='checking';
const autojualanActive=()=>member?.program==='admin'||activationAccess==='active'&&snapshot.connected&&snapshot.campaignApproved&&(snapshot.stage==='active'||snapshot.stage==='complete');
const adminOnly=()=>member?.program==='admin';
const cityAccess=()=>isPaidCityMember(member)||adminOnly();
const canEnter=(id:string)=>!!roomById(id)&&canEnterCityBuilding(member,id);
function doorState(id:string):'locked'|'available'|'complete'{return !canEnter(id)?'locked':id==='office'&&autojualanActive()?'complete':'available';}
function missionCount(){return Number(snapshot.codesReady)+Number(!!snapshot.platform)+Number(snapshot.connected)+Number(snapshot.connected&&snapshot.campaignApproved)+Number(snapshot.connected&&snapshot.campaignApproved&&snapshot.published>0);}
function missionText(){if(adminOnly())return 'Akses kota untuk superadmin';if(snapshot.stage==='unavailable')return 'Status belum tersedia · Periksa lagi';if(snapshot.stage==='checking')return 'Memeriksa status Autojualan…';if(autojualanActive())return 'Autojualan aktif · Manasik tersedia';if(snapshot.stage==='codes')return 'Siapkan kode affiliate & kupon';if(snapshot.stage==='choose')return 'Pilih WhatsApp, Threads, atau Instagram';if(snapshot.stage==='connect'||snapshot.stage==='recover')return 'Periksa koneksi akun';return 'Aktifkan jadwal Autojualan';}
function deskLabel(id:string){return id==='lesson'&&interiorRoom?.kind==='manasik'?'Pak Haji':id==='lesson'&&interiorRoom?.kind==='library'?'E-book':desks[id]??id;}
function safeStop(){controller?.stop();controller?.clearRoute();}
function refreshEntrances(){
 if(!world)return;
 if(!cityAccess()){activeEntrances.splice(0);return;}
 if(interiorRoom){const portal=world.portals.find(p=>p.id===interiorRoom?.id),inside=interiors.get(interiorRoom.id);
  activeEntrances.splice(0,activeEntrances.length,...(inside?.entrances??[]));if(portal)activeEntrances.push({id:'exit',label:'Pintu keluar',position:portal.outside});
 }else activeEntrances.splice(0,activeEntrances.length,...world.portals.map(p=>({id:p.id,label:'Gedung '+(roomById(p.id)?.number??''),position:canEnter(p.id)?p.inside:p.outside})));
 if(arrivalTarget)activeEntrances.push(arrivalTarget);
}
function updateMission(){
 cityGuide?.update(snapshot,!!interiorRoom);
 for(const r of rooms)world?.setHouseState(r.id,doorState(r.id));
 if(world&&!interiorRoom)refreshEntrances();updateNear(near);
 $('office-directory').hidden=practicalMode||interiorRoom?.kind!=='office';
}
function updateNear(entry:Entrance|null){
 near=entry?.id==='arrival'?null:entry;const button=$<HTMLButtonElement>('near-enter');button.hidden=true;
 if(!cityAccess()||practicalMode||destinationId||!near||nearbyBookId)return;
 if(interiorRoom&&near.id!=='exit'&&!(interiorRoom.kind==='class'&&near.id==='lesson')){button.hidden=false;button.textContent=(interiorRoom.kind==='office'||interiorRoom.kind==='manasik'?'Temui ':'Buka ')+deskLabel(near.id);button.dataset.houseState='available';}
 else if(!interiorRoom&&roomById(near.id)&&!canEnter(near.id)){button.hidden=false;button.textContent='Gedung '+roomById(near.id)!.number+' · Terkunci';button.dataset.houseState='locked';}
 button.setAttribute('aria-label',button.textContent??'Interaksi');
}
function cleanPanel(){const done=cleanupPanel;cleanupPanel=null;done?.();}
const menuNavigation=cityMenuNavigation();
function closeDialog(){cityGuide?.panel(false);menuNavigation.clear();cleanPanel();if(dialog.open)dialog.close();}
function backOrClose(){
 const origin=menuNavigation.takeParent();
 if(!origin||!member){closeDialog();return;}
 showMenu();
 document.getElementById(origin)?.focus();
}
function showDialog(title:string,description='',activation=false){
 if(!activation)cityGuide?.panel(true);
 delete dialog.dataset.guide;dialog.removeAttribute('aria-describedby');
 safeStop();setNearbyBook(null);cleanPanel();if(!dialog.open)restoreFocus=document.activeElement instanceof HTMLElement?document.activeElement:null;
 $('dialog-title').textContent=title;$('dialog-info').textContent=description;$('dialog-body').replaceChildren();$('dialog-done').hidden=true;
 const back=menuNavigation.inSubmenu();
 $('dialog-back').hidden=!back;
 dialog.querySelector('small')!.hidden=back;
 $('dialog-close').setAttribute('aria-label',back?'Kembali ke menu':'Tutup');
 if(!dialog.open)dialog.showModal();
 dialog.scrollTop=0;
 $(back?'dialog-back':'dialog-close').focus({preventScroll:true});
}
function makeButton(id:string,label:string,action:()=>void){const b=document.createElement('button');b.type='button';b.id=id;b.className='primary';b.textContent=label;b.addEventListener('click',action);return b;}
function panel(title:string,description=''){showDialog(title,description);const content=document.createElement('div');content.className='settings-actions';$('dialog-body').append(content);return content;}
function openActivation(platform?:CityActivationPlatform,startWithCodes=false){
 if(!cityAccess()||!paidFeatures)return;if(adminOnly()){adminAccountNotice('Aktivasi AUTOJUALAN');return;}showDialog('Aktivasi AUTOJUALAN','',true);cityGuide?.panel(true,$('dialog-body'));const content=document.createElement('div');$('dialog-body').append(content);
 const activation=paidFeatures.mountCityActivation(content,{startWithCodes,onClose:backOrClose,backLabel:practicalMode||menuNavigation.inSubmenu()?'Kembali ke menu':'Kembali ke kota',onStateChange:()=>void refreshState(true)});cleanupPanel=()=>activation.close();void activation.open(platform);
}
function openBonus(r:Room){if(!cityAccess()||!paidFeatures||r.id==='office')return;showDialog(practicalMode?r.title:'Gedung '+r.number+' · '+r.title);const content=document.createElement('div');$('dialog-body').append(content);cleanupPanel=paidFeatures.openCityBonus(content,r.id);}
function openLibraryBook(id:string){
 if(!cityAccess()||!paidFeatures||interiorRoom?.kind!=='library')return;
 const book=paidFeatures.libraryPreviews.find(b=>b.id===id);if(!book)return;
 showDialog(book.title);const content=document.createElement('div');$('dialog-body').append(content);cleanupPanel=paidFeatures.openCityBonus(content,'library',book.id);
}
function showLocked(id:string){const r=roomById(id);if(!r)return;safeStop();destinationId=null;updateMission();if(!cityAccess()){showDialog('Gedung '+r.number,'Akses ini khusus member AUTOJUALAN berbayar.');$('dialog-done').hidden=false;return;}showDialog('Gedung '+r.number,'Akses gedung belum tersedia.');$('dialog-done').hidden=false;}
let greetedByHaji=false;
function talkToPakHaji(){
 if(!cityAccess()||interiorRoom?.kind!=='manasik'||dialog.open)return;
 greetedByHaji=true;
 showDialog('Pak Haji','Mau belajar Manasik Haji?');
 dialog.dataset.guide='haji';dialog.setAttribute('aria-describedby','dialog-info');
 const actions=document.createElement('div');actions.className='haji-actions';
 const yes=makeButton('haji-yes','Ya',()=>{
  if(cityAccess()&&interiorRoom?.kind==='manasik')location.assign(adminOnly()?'/district.html?board=preview':'/district.html?board=magic');
 });
 actions.append(yes,makeButton('haji-no','Tidak',closeDialog));$('dialog-body').append(actions);
}
function greetOnArrival(){
 if(greetedByHaji||interiorRoom?.kind!=='manasik'||destinationId==='exit'||destinationId==='arrival'||!controller)return;
 const marker=interiors.get('manasik')?.entrances.find(e=>e.id==='lesson');
 if(marker&&controller.position.distanceToSquared(marker.position)<1.55**2)talkToPakHaji();
}
function interactInterior(id:string){
 if(!interiorRoom||!cityAccess())return;if(id==='exit'){exitHouse();return;}safeStop();destinationId=null;
 if(interiorRoom.kind==='office'){
  const desk=officeDesks.find(d=>d.id===id);
  if(!desk)return;
  if(desk.side===-1)openActivation(desk.id==='wa'?'whatsapp':desk.id);
  else openMemberMenu(desk.id,desk.label);
 }else if(id==='lesson'){
  if(interiorRoom.kind==='class'){syncCinema();return;}
  if(interiorRoom.kind==='manasik'){talkToPakHaji();return;}
  openBonus(interiorRoom);
 }
}
function renderRoomList(parent:HTMLElement){
 parent.replaceChildren();for(const r of rooms){
  const b=document.createElement('button');b.type='button';b.className='room-button housing-card';b.dataset.room=r.id;b.dataset.houseState=doorState(r.id);
  const num=document.createElement('span');num.className='room-number';num.textContent='GEDUNG '+r.number;
  const title=document.createElement('strong');title.textContent=r.title;const badge=document.createElement('span');badge.className='room-tag';
  badge.textContent=r.id==='office'&&autojualanActive()?'Aktif':r.kind==='class'||r.kind==='library'?'Ruang tersedia':'Terbuka';
  const description=document.createElement('small');description.textContent=r.kind==='class'?(r.id==='ai01'&&!adminOnly()?'Materi kelas tersedia':'Video contoh tersedia'):r.kind==='library'?'27 e-book siap diunduh':r.short;
  b.append(num,badge,title,description);b.onclick=()=>{closeDialog();goTo(r.id);};parent.append(b);
 }
}
function renderInteriorList(parent:HTMLElement){
 if(!interiorRoom)return;
 parent.replaceChildren();parent.classList.toggle('officeDirectory',interiorRoom.kind==='office');
 if(interiorRoom.kind==='office'){
  for(const side of [-1,1]){
   const column=document.createElement('div'),heading=document.createElement('h3');
   heading.textContent=side===-1?'Autojualan':'Affiliate';
   column.append(heading);
   for(const d of officeDesks.filter(d=>d.side===side)){
    const b=makeButton(parent.id==='practical-rooms'?'practical-'+d.id:'desk-'+d.id,'',()=>{closeDialog();interactInterior(d.id);});
    b.dataset.desk=d.id;
    const title=document.createElement('strong'),name=document.createElement('small');
    title.textContent=d.label;name.textContent=d.name;b.append(title,name);column.append(b);
   }
   parent.append(column);
  }
  const leave=makeButton(parent.id==='practical-rooms'?'practical-exit':'desk-exit','Keluar kantor',()=>{closeDialog();exitHouse();});
  leave.dataset.desk='exit';parent.append(leave);return;
 }
 const ids=['lesson','exit'];
 for(const id of ids){const b=document.createElement('button');b.type='button';b.className='room-button housing-card';b.dataset.desk=id;
  const title=document.createElement('strong');title.textContent=deskLabel(id);const info=document.createElement('small');info.textContent=id==='exit'?'Kembali ke luar gedung':id==='lesson'?(interiorRoom.kind==='manasik'?'Belajar Manasik Haji':interiorRoom.kind==='class'?(interiorRoom.id==='ai01'&&!adminOnly()?'Materi kelas di layar':'Video contoh di layar'):'Lihat koleksi bonus'):'Koneksi dan jadwal promosi';
  b.append(title,info);b.onclick=()=>{closeDialog();goTo(id);};parent.append(b);
 }
}
function exitHouse(){if(interiorRoom)goTo('exit');}
function goTo(id:string){
 if(!cityAccess())return;
 if(!controller)return;seating?.stand();safeStop();refreshEntrances();const entry=activeEntrances.find(e=>e.id===id);
 if(interiorRoom&&id!=='exit'&&(controller.nearest?.id===id||(entry&&controller.position.distanceTo(entry.position)<(interiorRoom.kind==='office' ? .45 : 1.35)))){interactInterior(id);return;}
 if(!interiorRoom&&!canEnter(id)&&controller.nearest?.id===id){showLocked(id);return;}
 if(controller.goTo(id)){
  if(id==='lesson'&&interiorRoom?.kind==='manasik')greetedByHaji=false;
  updateMission();
 }
}
function setIndoorRoom(r:Room|null){
 if(r&&!canEnter(r.id))return;
 if(interiorRoom?.id===r?.id)return;
 greetedByHaji=false;
 const previous=insidePortalId,wasMoving=destinationId,crossed=world?.portals.find(p=>p.id===(r?.id??previous));
 seating?.setRoom(null);setNearbyBook(null);closeCinema();interiorRoom=r;insidePortalId=r?.id??null;destinationId=null;near=null;localTime?.setIndoor(!!r);controller?.clearRoute();arrivalTarget=null;
 if(r&&crossed){cameraPortalId=crossed.id;controller?.setIndoor(true,{rotationY:crossed.rotationY,bounds:crossed.bounds});}else if(!r)controller?.setIndoor(!!cameraPortalId);
 refreshEntrances();
 if(controller&&crossed&&((r&&wasMoving===r.id)||(!r&&wasMoving==='exit'))&&engine){
  const point=r?crossed.inside.clone().addScaledVector(new engine.Vector3(-Math.sin(crossed.rotationY),0,-Math.cos(crossed.rotationY)),r.kind==='class'?1.35:.6):crossed.outside.clone();
  // Stop beside the aisle so the player's character doesn't hide the guide.
  if(r?.kind==='manasik'){
   const marker=interiors.get(r.id)?.entrances.find(e=>e.id==='lesson');
   if(marker)point.copy(marker.position).add(new engine.Vector3(-.72,0,.82).applyAxisAngle(new engine.Vector3(0,1,0),crossed.rotationY));
  }
  arrivalTarget={id:'arrival',label:r?'Dalam gedung':'Luar gedung',position:point};refreshEntrances();if(!controller.goTo('arrival')||destinationId!=='arrival'){arrivalTarget=null;refreshEntrances();}
 }syncCinema();updateMission();

}
function detectCrossing(){
 if(!cityAccess()||!world||!controller)return;const pos=controller.position;
 for(const p of world.portals){
  const inside=interiors.get(p.id),dist=p.threshold.distanceToSquared(pos);
  if(!inside){if(dist<36||p.bounds.containsPoint(pos))prepareRoom(p);continue;}
  if(insidePortalId!==p.id&&p.id!=='manasik'&&dist>324&&!p.bounds.containsPoint(pos)){releaseRoom(p.id,inside);continue;}
  inside.group.visible=p.interiorOrigin.distanceToSquared(pos)<625||insidePortalId===p.id;
 }
 const found=world.portals.find(p=>(canEnter(p.id)||(cityAccess()&&p.id===insidePortalId))&&p.bounds.containsPoint(pos));
 const approaching=found??world.portals.find(p=>canEnter(p.id)&&p.threshold.distanceToSquared(pos)<3.24);const cameraRoom=approaching?.id??null;
 if(cameraRoom!==cameraPortalId){cameraPortalId=cameraRoom;controller.setIndoor(!!approaching,found?{rotationY:found.rotationY,bounds:found.bounds}:undefined);}
 if(found?.id===insidePortalId||(!found&&!insidePortalId))return;if(found){const r=roomById(found.id);if(r)setIndoorRoom(r);}else setIndoorRoom(null);
}
function showMissions(){if(!cityAccess())return;
 showDialog('Misi & Gedung',snapshot.message??missionText());const box=document.createElement('div');box.className='mission-panel';
 const count=document.createElement('span');count.id='mission-count';count.className='mission-count';count.textContent=missionCount()+'/5';
 const detail=document.createElement('div');const small=document.createElement('small');small.textContent='Misi AUTOJUALAN';const title=document.createElement('strong');title.id='mission-label';title.textContent=missionText();detail.append(small,title);
 const target=interiorRoom?'exit':autojualanActive()?'manasik':'office';const move=makeButton('mission-go',interiorRoom?'Keluar':'Menuju',()=>{closeDialog();goTo(target);});box.append(count,detail,move);$('dialog-body').append(box);
 $('dialog-body').append(makeButton('mission-refresh','Periksa status',()=>void refreshState(true).then(()=>{if(dialog.open&&$('dialog-title').textContent==='Misi & Gedung')showMissions();})));
 const heading=document.createElement('h3');heading.className='room-list-heading';heading.textContent=interiorRoom?'Tujuan dalam gedung':'11 Gedung';$('dialog-body').append(heading);
 const list=document.createElement('div');list.className='room-list-grid';$('dialog-body').append(list);if(interiorRoom)renderInteriorList(list);else renderRoomList(list);
}
function adminAccountNotice(title:string){
 showDialog(title,'Akses admin aktif. Fitur akun pribadi memerlukan data member yang terhubung ke email admin.');
}
function openMemberMenu(view:CityBusinessView,title:string){
 if(adminOnly()){adminAccountNotice(title);return;}
 if(!canUseCityBusiness(member,view))return;showDialog(title);const host=document.createElement('div');host.className='city-business-host';$('dialog-body').append(host);cleanupPanel=openCityBusinessMenu(host,view,cityAccess()?'paid':'affiliate_only');
}
function showProfile(){
 if(!cityAccess())return;
 if(practicalMode){
  if(adminOnly()){showDialog('Profil','Akses admin aktif.');const back=document.createElement('a');back.href='/admin';back.textContent='Kembali ke admin';$('dialog-body').append(back);}
  else openMemberMenu('profile','Profil Saya');
  return;
 }
 const host=panel('Profile'),details=document.createElement('div');
 host.append(details);
 if(adminOnly()){
  details.textContent='Superadmin · Akses kota tanpa transaksi member';
  const back=document.createElement('a');back.href='/admin';back.className='city-legacy-link';back.textContent='Kembali ke admin';
  host.append(makeButton('missions-button','Misi & Gedung',showMissions),back);
  return;
 }
 cleanupPanel=openCityBusinessMenu(details,'profile');
 host.append(makeButton('missions-button','Misi & Gedung',showMissions),
  makeButton('profile-bank','Bank Konten',()=>openMemberMenu('bankkonten','Bank Konten')),
  makeButton('profile-support','Grup WA',showSupport));
}
const portraits=new Map<Character,string>();
function makePortraits(){
 if(!engine||portraits.size===2)return;let thumb:THREE.WebGLRenderer|null=null;
 try{thumb=new engine.WebGLRenderer({alpha:true,antialias:true,preserveDrawingBuffer:true,powerPreference:'low-power'});thumb.outputColorSpace=engine.SRGBColorSpace;thumb.toneMapping=0;thumb.setSize(164,186,false);
 const previewScene=new engine.Scene();thumb.setClearColor(0,0);previewScene.add(new engine.HemisphereLight(0xffffff,0xffe5be,1.35));const light=new engine.DirectionalLight(0xffffff,1.55);light.position.set(-3,4,-4);previewScene.add(light);
 for(const key of ['female','male'] as const){const model=engine.makeAvatar(key);previewScene.add(model.root);
 const box=new engine.Box3().setFromObject(model.root),center=box.getCenter(new engine.Vector3()),size=box.getSize(new engine.Vector3());const view=new engine.PerspectiveCamera(32,164/186,.05,40),dist=Math.max(size.y,1)*1.85;
 view.position.set(dist*.27,center.y+.16,-dist);view.lookAt(center);thumb.render(previewScene,view);portraits.set(key,thumb.domElement.toDataURL('image/png'));previewScene.remove(model.root);
 const seen=new Set<THREE.Material|THREE.BufferGeometry>();model.root.traverse(o=>{if((o as THREE.Mesh).isMesh){const mesh=o as THREE.Mesh;if(!seen.has(mesh.geometry)){seen.add(mesh.geometry);mesh.geometry.dispose();}for(const material of Array.isArray(mesh.material)?mesh.material:[mesh.material])if(!seen.has(material)){seen.add(material);material.dispose();}}});}
 }catch{/* Text choices remain accessible. */}finally{thumb?.dispose();thumb?.forceContextLoss();}
}
function showCharacters(){if(!cityAccess())return;showDialog('Pilih karakter','Ganti karakter tanpa mengulang eksplorasi.');makePortraits();const grid=document.createElement('div');grid.className='character-grid';for(const key of ['female','male'] as const){
 const b=document.createElement('button');b.type='button';b.className='character-choice';b.dataset.character=key;b.setAttribute('aria-pressed',String(character===key));const caption=key==='female'?'Perempuan':'Laki-laki',portrait=portraits.get(key);
 if(portrait){const img=document.createElement('img');img.src=portrait;img.alt='Tampilan karakter '+caption;b.append(img);}const title=document.createElement('strong');title.textContent=caption;b.append(title);const badge=document.createElement('span');badge.className='room-tag';badge.textContent=character===key?'Dipilih':'Pilih';b.append(badge);
 b.onclick=()=>{character=key;seating?.stand();controller?.setCharacter(key);savePrefs();closeDialog();};grid.append(b);} $('dialog-body').append(grid);}
function range(host:HTMLElement,id:string,label:string,min:number,max:number,step:number,value:number,format:(v:number)=>string,onInput:(v:number)=>void){
 const text=document.createElement('label');text.htmlFor=id;text.textContent=label;text.className='setting-range-label';const out=document.createElement('output');out.setAttribute('for',id);out.textContent=format(value);text.append(out);
 const input=document.createElement('input');input.type='range';input.id=id;input.min=String(min);input.max=String(max);input.step=String(step);input.value=String(value);input.setAttribute('aria-label',label);input.oninput=()=>{const v=Number(input.value);out.textContent=format(v);onInput(v);};host.append(text,input);}
function cameraSettings(){controller?.setCameraSettings({sensitivity,zoom});savePrefs();}
function showCamera(){if(!cityAccess())return;const host=panel('Kamera','Atur gerakan kamera dan jarak pandang.');range(host,'camera-sensitivity','Sensitivitas',.6,1.6,.1,sensitivity,v=>Math.round(v*100)+'%',v=>{sensitivity=v;cameraSettings();});range(host,'camera-zoom','Jarak kamera',.85,1.25,.05,zoom,v=>Math.round(v*100)+'%',v=>{zoom=v;cameraSettings();});host.append(makeButton('camera-recenter','Pusatkan kamera',()=>{controller?.recenterCamera();closeDialog();}));}
function showGraphics(){if(!cityAccess())return;const host=panel('Grafis','Pilih resolusi render sesuai kemampuan perangkat.');const select=document.createElement('select');select.id='graphics-quality';select.setAttribute('aria-label','Kualitas grafis');for(const [value,label] of [['auto','Otomatis'],['hemat','Hemat'],['tinggi','Tinggi']] as const){const option=document.createElement('option');option.value=value;option.textContent=label;select.append(option);}select.value=quality;select.onchange=()=>{quality=select.value as typeof quality;savePrefs();resize();};host.append(select);}
function showVolume(){if(!cityAccess())return;const host=panel('Volume','Atur suara video kelas. Volume 0% membisukan.');range(host,'volume-level','Volume',0,100,5,volume,v=>v+'%',v=>{volume=v;savePrefs();cinema?.setVolume(v);});}
function showSupport(){
 if(!cityAccess()||!paidFeatures)return;
 showDialog('Grup WhatsApp Member');
 const support=paidFeatures.supportContent();
 $('dialog-body').append(support.body);
 cleanupPanel=support.clear;
 void support.refresh();
}
function showMenu(){
 if(!cityAccess())return;
 menuNavigation.clear();
 const host=panel('MENU');host.classList.add('cityMenuGrid');
 host.append(makeButton('game-lite','Beralih ke 2D',()=>void selectMode('lite')));
 const actions={
  'menu-profil':showProfile,'menu-karakter':showCharacters,
  'menu-grafis':showGraphics,'menu-kamera':showCamera,'menu-volume':showVolume
 };
 for(const [id,title] of paidMenuItems){
  if(id==='menu-logout'){
   const logout=logoutButton();logout.id=id;logout.textContent=title;host.append(logout);continue;
  }
  const b=makeButton(id,title,()=>{menuNavigation.enter(id);actions[id]();});
  b.dataset.submenu=title;host.append(b);
 }
}
type Mode='lite'|'game';
let mode:Mode|null=null,attempt=0,stage='entry',gameTimeout=0;
let gameFeatures:typeof import('./cityGameFeatures.ts')|null=null;
let paintRoom:ReturnType<typeof applyCityPalette>|undefined;
const progress=$<HTMLProgressElement>('game-progress');
function statusScreen(title:string,message=''){
 gate.hidden=false;app.inert=true;
 $('city-access-title').textContent=title;$('city-access-message').textContent=message;
 for(const id of ['city-access-retry','city-access-link','version-picker','game-progress','loading-lite'])$(id).hidden=true;
}
function chooseMode(){
 app.hidden=true;statusScreen('Mau masuk lewat mana?');
 $('version-picker').hidden=false;
}
function loading(step:number,title:string){
 stage=title;statusScreen(title);progress.hidden=false;progress.value=step;
 $('loading-lite').hidden=false;
}
function showApp(){
 gate.hidden=true;app.hidden=false;app.inert=false;
}
function openLite(){
 const host=$('practical-rooms');
 renderLiteMenu(host,{
  activate:()=>openActivation(),business:openMemberMenu,
  lessons:()=>{
   const box=panel('Kelas AI');box.classList.add('lite-lessons');
   let index=0;
   for(const r of rooms)if(r.kind==='class')box.append(makeButton('lite-'+r.id,(++index)+'. '+r.title,()=>openBonus(r)));
  },
  library:()=>openBonus(roomById('library')!),
  manasik:()=>{if(cityAccess())location.assign(adminOnly()?'/district.html?board=preview':'/district.html?board=magic');},
  support:showSupport,profile:showProfile
 });
 showApp();$('practical').scrollTop=0;$('practical-title').focus({preventScroll:true});
}
function resumeActivation(){
 const url=new URL(location.href),activation=url.searchParams.get('aktivasi');
 if(activation==='1'||activation==='instagram'){
  url.searchParams.delete('aktivasi');history.replaceState(null,'',url.pathname+url.search+url.hash);
  openActivation(activation==='instagram'?'instagram':'threads');
 }
}
function onContextLost(event:Event){event.preventDefault();showGraphicsFailure('WebGL context lost');}
function clearWorld(){
 window.clearTimeout(gameTimeout);
 canvas.removeEventListener('webglcontextlost',onContextLost);
 removeGuide();setNearbyBook(null);closeCinema();resizeObserver?.disconnect();
 renderer?.setAnimationLoop(null);seating?.dispose();controller?.destroy();park?.dispose();library?.dispose();
 localTime?.dispose();tower?.dispose();for(const inside of interiors.values())inside.dispose();
 world?.dispose();renderer?.dispose();
 interiors.clear();activeEntrances.length=0;paintRoom=undefined;portraits.clear();
 seating=null;controller=null;library=null;park=null;tower=null;localTime=null;world=null;
 renderer=null;scene=null;camera=null;interiorRoom=null;insidePortalId=cameraPortalId=destinationId=null;
 arrivalTarget=near=null;started=false;working=false;resizeObserver=null;
}
function showGraphicsFailure(reason:string,error?:unknown){
 if(mode!=='game'||disposed)return;
 // Record only technical stages, never credentials, member identifiers or URLs.
 const diagnostic={stage,reason,type:error instanceof Error?error.name:'',time:Date.now()};
 console.warn('Member Area 3D',diagnostic);
 try{sessionStorage.setItem('autojualan:city:last-error',JSON.stringify(diagnostic));}catch{}
 void selectMode('lite','Game belum bisa dimuat. Kamu tetap bisa memakai menu 2D.');
}
async function selectMode(next:Mode,notice=''){
 if(!cityAccess()||disposed)return;
 const id=++attempt;
 closeDialog();
 const previous=mode;
 mode=next;practicalMode=next==='lite';
 if(previous==='game')clearWorld();
 app.dataset.mode=next;sceneArea.hidden=practicalMode;$('practical').hidden=!practicalMode;
 $('lite-notice').textContent=notice;$('lite-notice').hidden=!notice;
 if(!paidFeatures){
  statusScreen('Menyiapkan menu…');
  try{
   const features=await import('./cityPaidFeatures.ts');
   if(disposed||attempt!==id||!cityAccess())return;
   paidFeatures=features;
   for(const r of rooms)if(r.kind==='class'){
    const lesson=features.lessonPreviews[r.id as keyof typeof features.lessonPreviews];
    if(lesson)r.title=lesson.title;
   }
  }catch{
   if(id===attempt){mode=null;chooseMode();$('city-access-message').textContent='Menu belum termuat. Periksa koneksi lalu pilih lagi.';}
   return;
  }
 }
 updateRoleMenu();
 if(practicalMode){openLite();resumeActivation();return;}
 loading(1,'Memuat game…');
 gameTimeout=window.setTimeout(()=>{if(id===attempt&&!started)showGraphicsFailure('timeout');},25000);
 void refreshState(true);
 await startWorld(id);
}
function gameReady(){
 if(mode!=='game'||!member||started)return;
 started=true;working=false;window.clearTimeout(gameTimeout);stage='game';
 showApp();canvas.focus({preventScroll:true});
 if(isPaidCityMember(member)&&paidFeatures&&!cityGuide){
  cityGuide=paidFeatures.mountCityGuide(app,{memberId:member.id,activate:codes=>openActivation(undefined,codes),retry:()=>void refreshState(true),visit:openMemberMenu});
  cityGuide.update(snapshot,!!interiorRoom);
 }
 resumeActivation();
}
function prepareRoom(portal:CityWorld['portals'][number]){
 if(!scene||!world||!engine||!gameFeatures||interiors.has(portal.id)||!canEnter(portal.id))return;
 const r=roomById(portal.id);if(!r)return;
 stage='room-'+r.id;
 const inside=engine.createCityInterior(r,portal.interiorOrigin,portal.rotationY,{width:portal.width,depth:portal.depth});
 interiors.set(portal.id,inside);
 if(r.kind==='office')furnishOffice(inside,portal);
 if(r.kind==='manasik')furnishHaji(scene,inside,portal,engine);
 if(r.kind==='class')gameFeatures.resizeCinemaScreen(inside,portal);
 scene.add(inside.group);paintRoom?.(inside.group);
 world.colliders.push(...inside.colliders);world.cameraColliders.push(...inside.colliders);
 if(r.kind==='library'){
  library=gameFeatures.createCityLibrary(inside,portal);
  if(library){world.colliders.push(...library.colliders);world.cameraColliders.push(...library.cameraColliders);}
 }
 stage='game';
}
function releaseRoom(id:string,inside:CityInterior){
 if(!world)return;
 const removed=new Set(inside.colliders);
 if(id==='library'&&library){
  for(const box of [...library.colliders,...library.cameraColliders])removed.add(box);
  library.dispose();library=null;
 }
 // The movement controller retains the original array references.
 for(const list of [world.colliders,world.cameraColliders]){
  for(let i=list.length-1;i>=0;i--)if(removed.has(list[i]))list.splice(i,1);
 }
 inside.dispose();interiors.delete(id);
}
function liteGraphics(){
 const memory=(navigator as Navigator&{deviceMemory?:number}).deviceMemory;
 return quality==='hemat'||(quality==='auto'&&((memory??8)<=4||(navigator.hardwareConcurrency||8)<=4||window.innerWidth<600));
}
const nextPaint=()=>new Promise<void>(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve())));
function resize(){if(!renderer||!camera||sceneArea.hidden)return;const w=Math.max(1,sceneArea.clientWidth),h=Math.max(1,sceneArea.clientHeight);camera.aspect=w/h;camera.fov=w/h<.85?84:68;camera.updateProjectionMatrix();renderer.setPixelRatio(liteGraphics()?.75:quality==='tinggi'?Math.min(Math.max(window.devicePixelRatio||1,1.5),2):Math.min(window.devicePixelRatio||1,w<600?1.25:1.5));renderer.setSize(w,h,false);}
async function startWorld(id:number){
 if(!member||started||working)return;
 working=true;
 const stale=()=>attempt!==id||disposed||!member;
 try{
 const [loaded,features]=await Promise.all([loadCityEngine(),import('./cityGameFeatures.ts')]);
 if(stale())return;
 engine=loaded;gameFeatures=features;
 loading(2,'Menyiapkan tampilan 3D…');
 await nextPaint();if(stale())return;
 canvas.addEventListener('webglcontextlost',onContextLost);
 scene=new engine.Scene();renderer=new engine.WebGLRenderer({canvas,alpha:true,antialias:!liteGraphics(),powerPreference:'low-power'});renderer.outputColorSpace=engine.SRGBColorSpace;renderer.toneMapping=0;
 app.hidden=false;
 loading(3,'Membangun kota…');
 await nextPaint();if(stale())return;
 world=engine.createCityWorld(scene);if(cityAccess())extendOffices(scene,world);if(!cityAccess())lockFreeCityWorld(world);localTime=engine.createLocalTime(scene,{autoUpdate:false});tower=engine.createClockTower(scene);world.colliders.push(...tower.colliders);world.cameraColliders.push(...tower.colliders);
 localTime.update(0,new Date());tower.update(new Date());const clock=scene.getObjectByName('city-clock-tower'),hour=clock?.getObjectByName('hour-hand-0'),minute=clock?.getObjectByName('minute-hand-0');
 // The mosque facade is attached to its room. Other rooms wait until the player approaches.
 const mosque=world.portals.find(p=>p.id==='manasik');
 if(mosque)prepareRoom(mosque);
 stage='palette';paintRoom=applyCityPalette(scene,world,tower,interiors.values(),localTime);
 loading(4,'Menyiapkan karakter…');
 await nextPaint();if(stale())return;
 // The park is an independent exterior adapter: the approved city engine stays unchanged.
 try{park=createCityPark(scene,world);park?.update(0,localTime.snapshot.minutes);}catch{park=null;}
 camera=new engine.PerspectiveCamera(50,1,.07,110);refreshEntrances();
 controller=engine.createCityPlayer({scene,camera,canvas,spawn:world.spawn,colliders:world.colliders,cameraColliders:world.cameraColliders,entrances:activeEntrances,bounds:world.bounds,character,arrivalRadius:id=>(roomById(id)||id==='exit'||id==='arrival') ? 0.20 : officeDesks.some(d=>d.id===id) ? .4 : 1.35,joystick:$('walk-joystick'),lookJoystick:$('look-joystick'),onNear:updateNear,onEnter:e=>{if(interiorRoom&&e.id!=='exit')interactInterior(e.id);},onRoute:id=>{destinationId=id;if(id===null&&arrivalTarget){arrivalTarget=null;refreshEntrances();}updateMission();}});
 if(cityAccess()&&gameFeatures)seating=gameFeatures.createCinemaSeats({host:sceneArea,canvas,scene,camera,player:controller});
 cameraSettings();resize();updateMission();resizeObserver=new ResizeObserver(resize);resizeObserver.observe(sceneArea);
 let last=performance.now(),lastDiag=0;renderer.setAnimationLoop(()=>{if(stale())return;try{const now=performance.now(),dt=Math.min(.065,Math.max(0,(now-last)/1000));last=now;if(!member||document.hidden||practicalMode||dialog.open){setNearbyBook(null);return;}
 if(!seating?.isSeated&&controller){controller.update(dt);if(cityAccess()&&gameFeatures&&world&&camera&&scene){const p=world.portals.find(p=>p.id.startsWith('ai')&&p.bounds.containsPoint(controller!.position)&&interiors.get(p.id)?.group.userData.cityCinemaTheater===true);gameFeatures.applyCinemaFloorPose(controller,camera,scene,p,dt);}}detectCrossing();greetOnArrival();const date=new Date();localTime?.update(dt,date,camera?.position);tower?.update(date);if(localTime)park?.update(dt,localTime.snapshot.minutes,!!interiorRoom);
 if(camera){const goal=cameraPortalId?(camera.aspect<.85?88:74):(camera.aspect<.85?84:68);camera.fov+=(goal-camera.fov)*(1-Math.exp(-dt*5));camera.updateProjectionMatrix();}
 if(controller&&camera&&now-lastDiag>100){lastDiag=now;canvas.dataset.playerX=controller.position.x.toFixed(2);canvas.dataset.playerZ=controller.position.z.toFixed(2);canvas.dataset.currentRoom=interiorRoom?.id??'exterior';canvas.dataset.cameraDistance=camera.position.distanceTo(controller.position).toFixed(2);canvas.dataset.sceneMode='continuous';canvas.dataset.graphicsQuality=quality;canvas.dataset.pixelRatio=String(renderer?.getPixelRatio());canvas.dataset.cameraSensitivity=String(sensitivity);canvas.dataset.cameraZoom=String(zoom);canvas.dataset.volume=String(volume);if(park){canvas.dataset.streetlights=String(park.lampCount);canvas.dataset.streetlightLevel=park.lightLevel.toFixed(2);}if(localTime){canvas.dataset.timePhase=localTime.snapshot.phase;canvas.dataset.localTime=localTime.snapshot.time;}if(clock){canvas.dataset.towerTime=String(clock.userData.localTime??'');if(hour&&minute){canvas.dataset.towerHour=hour.rotation.z.toFixed(4);canvas.dataset.towerMinute=minute.rotation.z.toFixed(4);}}}
 seating?.update();if(interiorRoom?.kind==='library')library?.update(dt);setNearbyBook(currentNearbyBook());if(renderer&&scene&&camera){cinema?.update(camera);renderer.render(scene,camera);if(!started)gameReady();}
 }catch(error){if(!stale())showGraphicsFailure('render',error);}});
 }catch(error){if(!stale())showGraphicsFailure('startup',error);}
}
async function refreshState(force=false){
 if(!isPaidCityMember(member)||!paidFeatures||(!force&&Date.now()-lastChecked<16000))return;const generation=++refreshGeneration;lastChecked=Date.now();
 const cache=new Map<string,Promise<Response>>();const shared:typeof fetch=async(input,init)=>{const key=String(input);let r=cache.get(key);if(!r){r=fetch(input,init);cache.set(key,r);}return (await r).clone();};
 const [access,state]=await Promise.all([paidFeatures.lobbyAccess(shared),paidFeatures.loadMemberMission(shared)]);if(!cityAccess()||generation!==refreshGeneration)return;activationAccess=access;snapshot=state;updateMission();
}
function showAccessFailure(status:'denied'|'unavailable'){removeGuide();seating?.setRoom(null);setNearbyBook(null);closeCinema();member=null;refreshGeneration++;activationAccess='checking';snapshot={stage:'checking',codesReady:false,connected:false,campaignApproved:false,published:0,total:0};lastChecked=0;safeStop();closeDialog();app.hidden=true;app.inert=true;gate.hidden=false;$('city-access-title').textContent=status==='denied'?'Akses member belum aktif':'Akses belum dapat diperiksa';$('city-access-message').textContent=status==='denied'?(boundAccess==='affiliate_only'?'Gunakan Magic Link pribadi dari admin untuk masuk kembali.':'Member berbayar maupun Affiliate Kontes: gunakan Magic Link pribadi dari admin.'):'Coba lagi saat koneksi tersedia.';$('city-access-retry').hidden=false;const accessLink=$<HTMLAnchorElement>('city-access-link');accessLink.href='/?member=required&tujuan=autojualan';accessLink.textContent='Masuk kembali';accessLink.hidden=false;}
let boundMemberId:string|null=null,boundAccess:'approved'|'affiliate_only'|'admin'|null=null;
function updateRoleMenu(){const menu=$<HTMLButtonElement>('city-menu');const role='MENU';app.dataset.memberRole=adminOnly()?'admin':cityAccess()?'paid':'affiliate_only';canvas.setAttribute('aria-label',cityAccess()?'Arena 3D, gunakan panah atau WASD untuk berjalan langsung masuk melalui pintu terbuka':'Arena 3D Kontes, gunakan panah atau WASD untuk menjelajah kawasan. Semua gedung terkunci.');menu.querySelector('span')!.textContent=role;menu.setAttribute('aria-label',role+' AUTOJUALAN');}
async function verify(){
 if(checkingAccess||disposed)return;
 checkingAccess=true;
 const result=await checkCityAccess();
 checkingAccess=false;
 if(disposed)return;
 if(result.status==='affiliate_only'){app.hidden=true;app.inert=true;safeStop();location.replace('/affiliasi');return;}
 if(result.status!=='approved'&&result.status!=='admin'){
  ++attempt;mode=null;clearWorld();statusScreen('');showAccessFailure(result.status);return;
 }
 if(boundMemberId&&(boundMemberId!==result.member.id||boundAccess!==result.status)){
  app.hidden=true;app.inert=true;safeStop();closeDialog();closeCinema();location.reload();return;
 }
 if(!boundMemberId)character=savedCharacter??result.member.avatar;
 boundMemberId=result.member.id;boundAccess=result.status;member=result.member;
 if(!mode){if((result.status==='approved'||result.status==='admin')&&new URLSearchParams(location.search).get('mode')==='3d')void selectMode('game');else chooseMode();return;}
 if(!paidFeatures||working)return;
 if(mode==='game'&&started){showApp();syncCinema();void refreshState();}
}
$('choose-lite').onclick=$('loading-lite').onclick=()=>void selectMode('lite');
$('choose-game').onclick=$('lite-game').onclick=()=>void selectMode('game');
let bookPointer:{id:string;pointer:number;x:number;y:number}|null=null;
function pickLibraryBook(e:PointerEvent){
 return cityAccess()&&interiorRoom?.kind==='library'&&!practicalMode&&!dialog.open&&camera&&library?library.pick(e.clientX,e.clientY,canvas,camera):null;
}
canvas.addEventListener('pointerdown',e=>{
 const id=e.button===0?pickLibraryBook(e):null;
 if(!id)return;bookPointer={id,pointer:e.pointerId,x:e.clientX,y:e.clientY};e.preventDefault();e.stopImmediatePropagation();
},true);
canvas.addEventListener('pointerup',e=>{
 if(bookPointer?.pointer!==e.pointerId)return;
 const previous=bookPointer;bookPointer=null;e.preventDefault();e.stopImmediatePropagation();
 if(Math.hypot(e.clientX-previous.x,e.clientY-previous.y)<12&&pickLibraryBook(e)===previous.id)openLibraryBook(previous.id);
},true);
canvas.addEventListener('pointercancel',()=>{bookPointer=null;},true);
canvas.addEventListener('pointermove',e=>{if(e.pointerType==='mouse')canvas.style.cursor=pickLibraryBook(e)?'pointer':'';},true);
$('office-directory').onclick=()=>{
 if(!cityAccess()||interiorRoom?.kind!=='office')return;
 showDialog('Kantor AUTOJUALAN','Pilih pegawai yang ingin ditemui.');
 const list=document.createElement('div');$('dialog-body').append(list);renderInteriorList(list);
};
$('city-access-retry').onclick=()=>{void verify();};
document.querySelectorAll<HTMLButtonElement>('[data-menu="MENU"]').forEach(b=>b.onclick=showMenu);
$('near-enter').onclick=()=>{if(near){if(interiorRoom&&near.id!=='exit'&&near.id!=='arrival')interactInterior(near.id);else if(!canEnter(near.id))showLocked(near.id);}};
$('dialog-close').onclick=backOrClose;
$('dialog-back').onclick=backOrClose;
$('dialog-done').onclick=backOrClose;
dialog.addEventListener('cancel',event=>{event.preventDefault();backOrClose();});
dialog.addEventListener('city-member-menu-close',backOrClose);
dialog.addEventListener('close',()=>{
 if(dialog.open)return;
 menuNavigation.clear();cleanPanel();$('dialog-body').replaceChildren();
 controller?.stop();restoreFocus?.focus();restoreFocus=null;
});
window.addEventListener('blur',()=>controller?.stop());window.addEventListener('focus',()=>{if(!document.hidden&&!dialog.open)void verify();});document.addEventListener('visibilitychange',()=>{if(document.hidden){controller?.stop();setNearbyBook(null);closeCinema();}else void verify();});
const authTimer=window.setInterval(()=>{if(!document.hidden)void verify();},30000);
window.addEventListener('pagehide',event=>{removeGuide();setNearbyBook(null);closeCinema();if(event.persisted){app.hidden=true;app.inert=true;closeDialog();return;}disposed=true;clearInterval(authTimer);cleanPanel();clearWorld();});
void verify();
