import { timeoutSignal } from '../requestTimeout.ts';
import {CITY_BOARD_POINT,CITY_BOARD_SPAWN} from './cityLayout.ts';
import {bindTicket,clearTicketOwner,syncTicketProgress,saveTicketProgress,ticketOwner,TICKET_PROGRESS_EVENT} from '../ticketProgress.ts';
import {beginReplay,endReplay,replayKey} from './levelReplay.ts';
import {playerKey} from '../playerCloud.ts';
import {SOUVENIR_NUMBER,canOpenSouvenir} from './citySouvenir.ts';
import {cityArenaHref} from './arenaDoor.ts';
import {directMissionEntry} from './cityMissionEntry.ts';
import {isExampleMode,validExampleCode,exampleKey} from './exampleAccess.ts';
import {readStars,claimStar} from './cityStars.ts';
import {recordDistrictVisit} from './districtReturn.ts';
import * as THREE from 'three';
import {loadNusukRoute} from './nusukRoute.ts';
import {NUSUK_LEVELS} from './nusukModel.ts';
import {readSetup,saveSetup} from '../frontSettings.ts';
import {defaultSetup,UMRAH_LEVELS} from '../frontModel.ts';
import {readStory,saveStory,miqatEntryUrl,withTransfer,umrahDeparture} from '../travelStory.ts';
import {readCore,coreUrl,gamePage} from '../coreProgress.ts';
import {tenantUrl} from '../tenant.ts';
import {recommendQuest,questLevelLabel,type QuestSuggestion} from './questGuide.ts';
import {checkGateProgress} from './gateProgress.ts';
import './districtBoard.css';
type Program='hajj'|'umrah';
type Level={number:number;title:string;done:boolean;available:boolean;saved:boolean;href:string};
const local=()=>['localhost','127.0.0.1'].includes(location.hostname);
const mode=new URLSearchParams(location.search).get('board');
const demo=mode==='demo'&&local(),preview=mode==='preview',example=mode==='contoh'&&isExampleMode();
const elem=<K extends keyof HTMLElementTagNameMap>(tag:K,cls='',text='')=>{const el=document.createElement(tag);if(cls)el.className=cls;if(text)el.textContent=text;return el;};
function levels(program:Program):Level[]{
 if(preview)return (program==='hajj'?NUSUK_LEVELS:UMRAH_LEVELS.map((l,i)=>({...l,number:i+1}))).map(l=>({number:l.number,title:l.title,done:false,available:l.number===1,saved:false,href:''}));
 if(program==='hajj'){
  const route=loadNusukRoute();
  return route.chapters.map((l,i)=>{const entry=i===0?miqatEntryUrl(demo):withTransfer(l.href);return {...l,available:checkGateProgress(route.chapters,l.number).allowed,href:cityArenaHref(l.number,entry.includes('district.html?transfer=')?l.href:entry)};});
 }
 const run=readCore('umrah'),step=run?.step??0;
 return UMRAH_LEVELS.map((l,i)=>({number:i+1,title:l.title,done:i<step,available:i===step,saved:!!run&&i===step,href:i===0?miqatEntryUrl(demo):run&&i===step?umrahDeparture(run.step,coreUrl(run,gamePage(run.step)??'manasik.html')):''}));
}
function progressRank(program:Program){if(program==='umrah')return (readCore('umrah')?.step??0)*13;const route=loadNusukRoute();return route.done*13+readStars(route.chapters).length;}
export async function verifyDistrictBoard():Promise<{program:Program;name:string}>{
 if(preview){clearTicketOwner();return {program:'hajj',name:'Peserta Demo'};}
 if(example){clearTicketOwner();const current=readSetup()??defaultSetup(),avatar=new URLSearchParams(location.search).get('avatar');if(!saveSetup({...current,program:'hajj',avatar:avatar==='female'||avatar==='male'?avatar:current.avatar})||!saveStory({name:'Peserta Contoh',briefed:true}))throw Error('Penyimpanan demo belum tersedia.');return {program:'hajj',name:'Peserta Contoh'};}
 if(demo){clearTicketOwner();const setup=readSetup()??defaultSetup();return {program:setup.program,name:readStory().name};}
 const res=await fetch(new URL('./api/registration',location.href),{credentials:'same-origin',cache:'no-store',signal:timeoutSignal(8000)});
 const data=await res.json(),r=data.registration;
 if(!res.ok||r?.status!=='approved'||r.access_suspended||!['hajj','umrah'].includes(r.program)||!['male','female'].includes(r.avatar))throw Error('Tiket belum aktif. Buka kembali magic link pribadi dari admin.');
 bindTicket(r.id,r.name??'',r.program);endReplay();
 if(!saveSetup({...readSetup()??defaultSetup(),program:r.program,avatar:readSetup()?.avatar??r.avatar}))throw Error('Penyimpanan karakter tidak tersedia.');
 const name=typeof r.name==='string'&&r.name.trim().length>=2&&r.name.trim().length<=60?r.name.trim():readStory().name;
 // Authentication has already succeeded. A temporary progress API failure must not block local recovery.
 try{await syncTicketProgress(()=>progressRank(r.program));}catch{/* Local member-scoped checkpoints remain available; District autosave retries. */}
 if(!saveStory({name,briefed:true}))throw Error('Penyimpanan perjalanan belum tersedia.');
 return {program:r.program,name};
}

export type DistrictBoardAccess=Awaited<ReturnType<typeof verifyDistrictBoard>>;
export const BOARD_POINT=CITY_BOARD_POINT,BOARD_SPAWN=CITY_BOARD_SPAWN;
export const BOARD_SOLID={...BOARD_POINT,w:10.2,d:.65};
export function createWorldJourneyBoard(scene:THREE.Scene,access:DistrictBoardAccess,toast:(text:string)=>void,onSelect?:(number:number)=>void){
 const {program,name}=access;
 const width=10,height=5.05,base=.75;
 const group=new THREE.Group();group.position.set(BOARD_POINT.x,base+height/2,BOARD_POINT.z);scene.add(group);
 const dark=new THREE.MeshStandardMaterial({color:0x171717,roughness:.62}),gold=new THREE.MeshStandardMaterial({color:0xb5975b,roughness:.45,metalness:.32});
 function box(w:number,h:number,d:number,x:number,y:number,z:number,m:THREE.Material){const mesh=new THREE.Mesh(new THREE.BoxGeometry(w,h,d),m);mesh.position.set(x,y,z);mesh.castShadow=true;mesh.receiveShadow=true;group.add(mesh);return mesh;}
 box(width+.32,height+.32,.30,0,0,0,gold);box(width+.10,height+.10,.34,0,0,0,dark);
 for(const x of [-4.45,4.45]){box(.28,base+.28,.34,x,-height/2-base/2,0,gold);box(.9,.14,.72,x,-height/2-base+.07,0,dark);}
 const c=document.createElement('canvas');c.width=2048;c.height=1034;const ctx=c.getContext('2d')!;
 const texture=new THREE.CanvasTexture(c);texture.colorSpace=THREE.SRGBColorSpace;texture.anisotropy=4;
 const face=new THREE.Mesh(new THREE.PlaneGeometry(width,height),new THREE.MeshBasicMaterial({map:texture,toneMapped:false}));face.position.z=.181;group.add(face);
 const dialog=elem('dialog','overlay boardReadDialog');dialog.hidden=true;dialog.setAttribute('aria-label','Peta perjalanan');
 const sheet=elem('section','districtJourneyBoard'),top=elem('header','boardHeader'),brand=elem('span','boardBrand','HAJJI.DIGITAL'),count=elem('span','boardProgress'),heading=elem('h1','','Peta Perjalanan'),subtitle=elem('p','boardSubtitle'),grid=elem('div','boardLevels'),guide=elem('section','boardQuestGuide'),foot=elem('footer','boardFooter'),close=elem('button','boardBack','Kembali ke kawasan');close.type='button';
 top.append(brand,count);sheet.append(top,heading,subtitle,guide,grid,foot);dialog.append(sheet);document.body.append(dialog);
 let list:Level[]=[],launching=false,cachedBonusReady=false,cachedStars:number[]=[];
 let cachedSuggestion:QuestSuggestion=recommendQuest([],[],{hajj:program==='hajj',bonusReady:false,preview});
 const suggestion=()=>cachedSuggestion;
 const targetTitle=(n:number)=>n===SOUVENIR_NUMBER?'Gedung Oleh-Oleh':list.find(l=>l.number===n)?.title??'Gedung '+n;
 const hitZones:{x:number;y:number;w:number;h:number;number:number}[]=[];
 const closeMap=()=>{dialog.hidden=true;if(dialog.open)dialog.close();};close.onclick=closeMap;dialog.addEventListener('cancel',e=>{e.preventDefault();closeMap();});
 function check(number:number){const fresh=levels(program),result=checkGateProgress(fresh,number);return {...result,preview,example,done:fresh.some(l=>l.number===number&&l.done),starred:readStars(fresh).includes(number),title:fresh.find(l=>l.number===number)?.title??'Level '+number,previousTitle:fresh.find(l=>l.number===number-1)?.title??'',total:fresh.length};}
 function launch(number:number,code='',replayRequested=false){
  if(launching)return false;
  if(number===SOUVENIR_NUMBER){if(!bonusReady()){toast(bonusMessage());return false;}if(!recordDistrictVisit(SOUVENIR_NUMBER)){toast('Catatan pintu masuk belum tersimpan.');return false;}try{sessionStorage.setItem(exampleKey('hajji-district-return'),demo?'demo':'magic');}catch{return false;}launching=true;location.assign(tenantUrl('./oleh-oleh.html?city=1'));return true;}
  if(example&&!validExampleCode(code)){toast('Kode contoh belum benar.');return false;}
  if(!check(number).allowed){toast('Checkpoint sebelumnya belum selesai.');return false;}
  if(preview){toast('Pratinjau: level hanya bisa dimainkan melalui tiket terverifikasi.');return false;}
  const level=levels(program).find(x=>x.number===number);
  if(!level?.available||!level.href){toast('Selesaikan level sebelumnya terlebih dahulu.');return false;}
  if(program==='hajj'&&onSelect&&number>=4){const id=NUSUK_LEVELS[number-1]?.id;const arrival=id==='dam'||id==='hajj-tahallul'?'aqabah':id;if(arrival&&!saveStory({},'hajj:'+arrival)){toast('Kedatangan belum tersimpan. Coba lagi.');return false;}}
  if(program==='hajj'&&!recordDistrictVisit(number)){toast('Catatan pintu masuk belum tersimpan. Coba lagi.');return false;}
  const replay=replayRequested&&program==='hajj'&&level.done?beginReplay(number):null;
  if(replayRequested&&!replay){toast('Latihan ulang belum siap. Coba lagi.');return false;}
  if(!replayRequested)endReplay();
  if(replay){try{for(const base of ['manasik-travel-story-v1','manasik-player-appearance-v1']){const key=playerKey(base),value=localStorage.getItem(key);if(value!==null)localStorage.setItem(replayKey(base,key,replay),value);}}catch{endReplay();toast('Penyimpanan latihan ulang belum tersedia.');return false;}}
  const destination=directMissionEntry(level.href,readSetup()?.avatar??'male',name,replay);if(!destination){endReplay();toast('Arena belum siap. Checkpoint tetap tersimpan.');return false;}
  launching=true;try{sessionStorage.setItem(exampleKey('hajji-district-return'),example?'contoh':mode==='demo'?'demo':'magic');}catch{}location.assign(destination);return true;
 }
 function select(number:number){const level=levels(program).find(l=>l.number===number);if(!level?.available){toast('Selesaikan level sebelumnya terlebih dahulu.');return;}if(onSelect){closeMap();onSelect(number);}else launch(number);}
 function bonusReady(){return program==='hajj'&&!preview&&!example&&canOpenSouvenir(loadNusukRoute().complete,readStars(levels(program)),example,preview);}
 function bonusMessage(){return example?'Mode CONTOH tidak menerbitkan hadiah peserta berbayar.':preview?'Pratinjau gedung oleh-oleh.': 'Kumpulkan seluruh 12 bintang untuk membuka oleh-oleh.';}
 function bonus(){if(!bonusReady()){toast(bonusMessage());return;}if(onSelect){closeMap();onSelect(SOUVENIR_NUMBER);return;}location.assign(tenantUrl('./oleh-oleh.html'));}
 const boardLogo=new Image();boardLogo.onload=()=>draw();boardLogo.src='./hajji-logo-v2.svg';
 function draw(){
  list=levels(program);const completed=list.filter(l=>l.done).length,stars=program==='hajj'?readStars(list):[];cachedStars=stars;cachedBonusReady=program==='hajj'&&canOpenSouvenir(completed===12,stars,example,preview);cachedSuggestion=recommendQuest(list,cachedStars,{hajj:program==='hajj',bonusReady:cachedBonusReady,preview});
  const w=c.width,h=c.height;ctx.fillStyle='#141414';ctx.fillRect(0,0,w,h);ctx.strokeStyle='#c9ac6c';ctx.lineWidth=8;ctx.strokeRect(16,16,w-32,h-32);
  ctx.textAlign='left';ctx.fillStyle='#edc97b';ctx.font='bold 31px system-ui';if(boardLogo.complete&&boardLogo.naturalWidth)ctx.drawImage(boardLogo,66,25,260,70);else ctx.fillText('HAJJI.DIGITAL',66,70);
  ctx.fillStyle='#ffffff';ctx.font='bold 66px system-ui';ctx.fillText(program==='hajj'?'PETA PERJALANAN HAJI':'PETA PERJALANAN UMROH',66,151);
  ctx.font='32px system-ui';ctx.fillStyle='#e9dec8';ctx.fillText('Pilih tujuan gedung · '+(program==='hajj'?'★ '+stars.length+' / 12 bintang':completed+' / '+list.length+' selesai'),69,205);
  const cols=4,gap=25,tw=(w-132-3*gap)/4,th=205,y0=262;
  hitZones.length=0;
  // A continuous route snakes through the numbered stops.
  const centers=list.map((_,i)=>{const row=Math.floor(i/cols),col=row%2?cols-1-i%cols:i%cols;return [66+col*(tw+gap)+tw/2,y0+row*(th+gap)+th/2];});
  ctx.strokeStyle='#aa9158';ctx.lineWidth=14;ctx.beginPath();centers.forEach(([x,y],i)=>i?ctx.lineTo(x,y):ctx.moveTo(x,y));ctx.stroke();
  for(let i=0;i<list.length;i++){
   const l=list[i],row=Math.floor(i/cols),col=row%2?cols-1-i%cols:i%cols,x=66+col*(tw+gap),y=y0+row*(th+gap);
   hitZones.push({x,y,w:tw,h:th,number:l.number});
   ctx.fillStyle=l.done?'#42351e':l.available?'#e9c77c':'#292929';ctx.fillRect(x,y,tw,th);
   ctx.strokeStyle=l.available||l.done?'#d6b46b':'#77716a';ctx.lineWidth=3;ctx.strokeRect(x,y,tw,th);
   ctx.fillStyle=l.available&&!l.done?'#25211b':'#ffffff';ctx.font='bold 55px system-ui';ctx.fillText(String(l.number).padStart(2,'0'),x+22,y+63);
   ctx.font='bold 32px system-ui';const words=l.title.split(' ');let line='',yy=y+108;
   for(const word of words){const next=line?line+' '+word:word;if(ctx.measureText(next).width>tw-42&&line){ctx.fillText(line,x+22,yy,tw-42);yy+=39;line=word;}else line=next;}ctx.fillText(line,x+22,yy,tw-42);
   ctx.font='bold 25px system-ui';ctx.fillStyle=l.done?'#edc97b':l.available?'#473512':'#e9dec8';ctx.fillText(questLevelLabel(l,stars,program==='hajj',preview).toUpperCase(),x+22,y+185,tw-42);
  }
  ctx.fillStyle='#edc97b';ctx.font='bold 26px system-ui';ctx.fillText(program==='hajj'?'GEDUNG OLEH-OLEH · '+(bonusReady()?'TERBUKA':example?'MODE LATIHAN':'KUMPULKAN 12 BINTANG'):'JALUR LATIHAN UMROH',66,989);
  if(program==='hajj')hitZones.push({x:66,y:936,w:1000,h:65,number:0});
  if(preview||example){ctx.textAlign='right';ctx.font='23px system-ui';ctx.fillText(example?'MODE CONTOH · GRATIS':'PRATINJAU DESAIN',w-66,989);ctx.textAlign='left';}
  texture.needsUpdate=true;
  count.textContent=program==='hajj'?'★ '+stars.length+' / 12 BINTANG':completed+' / '+list.length+' LEVEL';heading.textContent=program==='hajj'?'Peta Perjalanan Haji':'Peta Perjalanan Umroh';subtitle.textContent=(preview?'Pratinjau tanpa transaksi':example?'Mode CONTOH · gratis':demo?'Demo lokal':'Selamat datang, '+name)+' · Pilih gedung tujuan.';
  const suggested=suggestion();guide.replaceChildren(elem('strong','',suggested.label),elem('p','',suggested.detail));if(suggested.number!==null){const n=suggested.number,b=elem('button','boardNext',suggested.kind==='claim'?'Ambil bintang':suggested.kind==='bonus'?'Ambil oleh-oleh':suggested.kind==='resume'?'Lanjutkan misi':'Mulai misi');b.type='button';b.onclick=()=>n===SOUVENIR_NUMBER?bonus():select(n);guide.append(b);}
  grid.replaceChildren();for(const l of list){const b=elem('button','boardLevel '+(l.done?'done':l.available?'available':'locked'));b.type='button';b.dataset.level=String(l.number);b.disabled=!l.available||(!preview&&!l.href);b.append(elem('span','boardNumber',String(l.number).padStart(2,'0')),elem('strong','boardLevelTitle',l.title),elem('small','boardLevelStatus',questLevelLabel(l,stars,program==='hajj',preview)));b.onclick=()=>select(l.number);grid.append(b);}
  foot.replaceChildren(close);if(program==='hajj'){const b=elem('button','boardBonus',bonusReady()?'Kunjungi Gedung Oleh-Oleh':'Gedung Oleh-Oleh · '+stars.length+'/12 bintang');b.disabled=!cachedBonusReady;b.onclick=bonus;foot.append(b);}
 }
 const ray=new THREE.Raycaster(),pointer=new THREE.Vector2();
 function tap(clientX:number,clientY:number,camera:THREE.Camera,canvas:HTMLCanvasElement){
  const r=canvas.getBoundingClientRect();pointer.set((clientX-r.left)/r.width*2-1,1-(clientY-r.top)/r.height*2);ray.setFromCamera(pointer,camera);
  const hit=ray.intersectObject(face)[0];if(!hit?.uv)return false;
  const x=hit.uv.x*c.width,y=(1-hit.uv.y)*c.height;
  const tile=hitZones.find(t=>x>=t.x&&x<=t.x+t.w&&y>=t.y&&y<=t.y+t.h);
  if(tile){if(tile.number===0)bonus();else select(tile.number);}else open();
  return true;
 }
 function open(){draw();dialog.hidden=false;if(!dialog.open)dialog.showModal();close.focus();}
 draw();group.updateMatrixWorld(true);window.addEventListener('storage',draw);window.addEventListener(TICKET_PROGRESS_EVENT,draw);window.addEventListener('pageshow',e=>{if(e.persisted){launching=false;draw();}});
 document.documentElement.dataset.districtBoardReady='true';
 return {tap,open,launch,check,bonusReady,bonusMessage,refresh:draw,stars:()=>program==='hajj'&&!preview?readStars(levels(program)):[],claim:(n:number)=>{if(preview||program!=='hajj')return {stars:[],awarded:false,stored:false};const result=claimStar(levels(program),n);draw();return result;},sync:async()=>{if(ticketOwner()&&!demo&&!preview&&!example){await saveTicketProgress(progressRank(program));draw();}},available:()=>[...list.filter(l=>l.available).map(l=>l.number),...(cachedBonusReady?[SOUVENIR_NUMBER]:[])],suggestion,targetTitle,next:()=>suggestion().number??list.at(-1)?.number??1,progress:()=>({done:list.filter(l=>l.done).length,total:list.length}),dispose:()=>{window.removeEventListener('storage',draw);window.removeEventListener(TICKET_PROGRESS_EVENT,draw);dialog.remove();texture.dispose();}};
}
