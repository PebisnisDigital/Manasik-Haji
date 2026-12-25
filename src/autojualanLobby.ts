import * as T from 'three';
import {createAutojualanOffice,officeBounds} from './autojualanOffice.ts';
import {humanActor, humanBodies, humanPlayer, updateHumanActors} from './characters/HumanActors.ts';
import {attachAdventureControls, cameraMove} from './adventure/adventureControls.ts';
import {ThirdPersonCamera, followAlpha} from './adventure/thirdPersonCamera.ts';
import {DistrictCameraPresentation} from './adventure/districtPresentation.ts';
import {cameraPrefs} from './gameplayCamera.ts';
import {sweepGround} from './sim/GroundCollision.ts';
import {mountLobbyMenus,lobbyAvatar} from './autojualanMenus.ts';
import {lobbyAccess,type LobbyAccess} from './autojualanLobbyAccess.ts';
import {createRenderBudget} from './graphicsQuality.ts';
import {Ambience} from './adventure/ambience.ts';
import {journeyAmbience} from './frontSettings.ts';
import {loadMemberMission,type MissionSnapshot} from './memberMissionState.ts';
import {mountMemberMissionUI} from './memberMissionUI.ts';
import {createMissionVoice} from './memberMissionVoice.ts';

const get=<E extends HTMLElement=HTMLElement>(id:string)=>document.getElementById(id) as E;
const arena=get<HTMLCanvasElement>('arena'), world=get('scene3d'), fallback=get('fallback3d');
const status=get('worldStatus'), dialog=get<HTMLDialogElement>('npcDialog');
const guides={
 wa:{name:'Bu Salma',channel:'STATUS WHATSAPP',x:-4.92,color:0x326750},
 threads:{name:'Pak Husen',channel:'THREADS',x:-.84,color:0x644c83},
 haji:{name:'Pak Haji',channel:'Manasik 3D',x:4.55,color:0x896225},
} as const;
type Guide=keyof typeof guides;
const guideKeys:Guide[]=['wa','threads','haji'];
const hint=matchMedia('(pointer:coarse)').matches?'Joystick kiri: jalan · kanan: lihat arah':'WASD / panah: jalan · geser layar: lihat arah';
const clamp=T.MathUtils.clamp;
const keys=new Set<string>(), joy={x:0,y:0};
let active=true, playing=false, avatar=lobbyAvatar(), clearInputs=()=>{}, chooseAvatar=(a: 'male'|'female')=>{avatar=a;};
let marked:Guide|null=null;
let resetCameraMenu=()=>{}, toggleSprintMenu=()=>false;
let access:LobbyAccess='checking', checking:Promise<void>|undefined, lastChecked=0, speaking:Guide|null=null;
let snapshot:MissionSnapshot={stage:'checking',codesReady:false,connected:false,campaignApproved:false,published:0,total:0};
const gameReady=()=>access==='active'&&snapshot.connected&&snapshot.campaignApproved&&(snapshot.stage==='active'||snapshot.stage==='complete');
const voice=createMissionVoice();
let guidanceEngaged=false, spokenStage:MissionSnapshot["stage"]|undefined;
function missionCount(){
 return Number(snapshot.codesReady)+Number(Boolean(snapshot.platform))+Number(snapshot.connected)+Number(snapshot.campaignApproved&&snapshot.connected)+Number(snapshot.campaignApproved&&snapshot.connected&&snapshot.published>0);
}
function markGuide(id:Guide){marked=id;status.textContent='Ikuti penanda menuju '+guides[id].name+'.';}
const menus=mountLobbyMenus({gameReady,recheck:()=>void refreshAccess(true),clear:()=>clearInputs(),resetCamera:()=>resetCameraMenu(),toggleSprint:()=>toggleSprintMenu(),avatar:()=>avatar,choose:a=>chooseAvatar(a),missionCount,playing:()=>playing,guide:markGuide});
const mission=mountMemberMissionUI(get('memberMissionHost'),{
 onAction(action){
  guidanceEngaged=true;
  if(action==='refresh'){void refreshAccess(true);return;}
  if(action==='haji'){
   if(gameReady()){location.assign('./district.html?board=magic');return;}
   void refreshAccess(true);return;
  }
  if(action==='network'||action==='commission'||action==='bank'||action==='support'){menus.openFeature(action);return;}
  const platform=snapshot.platform==='whatsapp'?'wa':snapshot.platform==='threads'?'threads':undefined;
  menus.openActivation(action==='choose'?undefined:platform,action==='codes');
 },
 onGuide(id){guidanceEngaged=true;if(playing){markGuide(id);mission.setCompact(true);}else if(id==='haji'){talk(id);}else menus.openActivation(id);},
 onSpeak:text=>{guidanceEngaged=true;spokenStage=snapshot.stage;voice.speak(text);},
 onSoundToggle:()=>{const enabled=voice.toggle();if(enabled)guidanceEngaged=true;syncNpcSound();return enabled;},
 isSoundOn:()=>voice.isOn(),
 isVoiceAvailable:()=>voice.available()
});
mission.update(snapshot);
function invitation(id:Guide){
 if(gameReady())return id==='haji'?'Yuk, Kak, masuk ke Game Manasik 3D.':'Autojualan sudah aktif, Kak. Silakan ke Pak Haji.';
 if(id==='haji')return access==='checking'?'Cek status Autojualan dulu, Kak.':access==='unavailable'?'Status belum bisa dicek, Kak.':'Aktifkan Autojualan dulu, Kak.';
 return id==='wa'?'Sini Kak, aktifkan Autojualannya di WA.':'Sini Kak, aktifkan Autojualannya di Threads.';
}
type ChatAction='npcNext'|'npcActivate'|'npcRecheck'|'npcGoWA'|'npcGoThreads'|'npcGoHaji'|'npcGameEntry';
const chatActions:ChatAction[]=['npcNext','npcActivate','npcRecheck','npcGoWA','npcGoThreads','npcGoHaji','npcGameEntry'];
let chatPage=0,lastChatKind='';
function chatFor(id:Guide):{key:string;lines:string[];actions:ChatAction[]}{
 if(id==='haji'){
  if(gameReady())return {key:'haji-active',lines:['Sini, Kak. Autojualan sudah aktif. Yuk, mulai latihan di Game Manasik 3D!'],actions:['npcGameEntry']};
  if(access==='checking')return {key:'haji-checking',lines:['Sebentar, Kak. Saya cek dulu apakah Autojualan sudah aktif.'],actions:[]};
  if(access==='unavailable')return {key:'haji-unavailable',lines:['Maaf, Kak. Statusnya belum bisa saya cek. Coba lagi, ya.'],actions:['npcRecheck']};
  return {key:'haji-locked',lines:['Aktifkan Autojualan dulu, Kak. Temui Bu Salma di loket WA atau Pak Husen di loket Threads.'],actions:['npcGoWA','npcGoThreads','npcRecheck']};
 }
 if(gameReady())return {key:id+'-active',lines:['Autojualan sudah aktif, Kak. Pak Haji siap mengantar ke bonus Manasik 3D.'],actions:['npcGoHaji','npcActivate']};
 if(snapshot.stage==='checking'||snapshot.stage==='unavailable')return {key:id+'-status',lines:[snapshot.stage==='checking'?'Saya sedang memeriksa misi Kakak.':'Status misi belum tersedia. Cek kembali dulu, ya.'],actions:['npcRecheck']};
 const platform=id==='wa'?'WhatsApp':'Threads';
 return {key:id+'-setup',lines:[
  !snapshot.codesReady?'Kak, siapkan kode affiliate dan kupon dulu. Setelah itu pilih satu kolam.':id==='wa'?'Yuk, siapkan Status WhatsApp Kakak sebagai kolam.':'Yuk, siapkan Threads Kakak sebagai kolam.',
  'Hubungkan akun '+platform+' milik Kakak, lalu periksa jadwal kontennya.',
  'Kalau sudah cocok, beri izin dan aktifkan. Konten mulai dijadwalkan setelah Kakak setuju.'
 ],actions:['npcActivate']};
}
function fillConversation(id:Guide){
 const chat=chatFor(id);
 if(lastChatKind!==chat.key){lastChatKind=chat.key;chatPage=0;}
 chatPage=Math.min(chatPage,chat.lines.length-1);
 get('npcName').textContent=guides[id].name;
 const line=get('npcLine');if(line.textContent!==chat.lines[chatPage])line.textContent=chat.lines[chatPage];
 get('npcChatStep').textContent=chat.lines.length>1?(chatPage+1)+' / '+chat.lines.length:'';
 const visible=chatPage<chat.lines.length-1?['npcNext']:chat.actions;
 for(const id of chatActions)get(id).hidden=!visible.includes(id);
 get('npcActivate').textContent=gameReady()?'Lihat progres Autojualan':!snapshot.codesReady?'Atur kode & lanjutkan':'Buka panduan aktivasi';
}
function syncNpcSound(){
 const on=voice.isOn()&&voice.available();
 const available=voice.available();
 get('npcSound').textContent=available?(on?'Suara hidup':'Suara mati'):'Suara tidak tersedia';
 get('npcSound').setAttribute('aria-pressed',String(on));
 get<HTMLButtonElement>('npcSound').disabled=!available;
 get('npcReplay').hidden=!available;
}
function speakNpc(){if(voice.isOn()&&voice.available())voice.speak(get('npcLine').textContent??'');}
function refreshAccess(force=false){
 if(checking)return checking;
 if(!force&&Date.now()-lastChecked<16000)return Promise.resolve();
 const previous=gameReady();
 // Both independent read-only checks share identical responses during this refresh.
 // The existing gate still independently validates the package and connection.
 const cached=new Map<string,Promise<Response>>();
 const sharedFetch:typeof fetch=async (input,init)=>{
  const key=typeof input==='string'?input:input instanceof URL?input.href:input.url;
  let pending=cached.get(key);
  if(!pending){pending=fetch(input,init);cached.set(key,pending);}
  return (await pending).clone();
 };
 checking=Promise.all([lobbyAccess(sharedFetch),loadMemberMission(sharedFetch)]).then(([next,state])=>{
  access=next;snapshot=state;lastChecked=Date.now();
  if(gameReady()&&!previous)marked='haji';
  if(!gameReady()&&previous&&marked==='haji')marked=null;
  get('fallbackGameLink').hidden=!gameReady();get('fallbackGameNote').hidden=gameReady();
  get('lobbyProgress').textContent=state.stage==='unavailable'?'Periksa lagi':missionCount()+' / 5 misi';
  mission.update(state);
  if(speaking&&dialog.open)fillConversation(speaking);
  if(guidanceEngaged&&voice.isOn()&&voice.available()&&!menus.isOpen()&&state.stage!=='checking'&&spokenStage!==state.stage){
   spokenStage=state.stage;const title=get('memberMissionHost').querySelector('.memberMissionTitle')?.textContent??'';
   const desc=get('memberMissionHost').querySelector('.memberMissionDesc')?.textContent??'';voice.speak(title+'. '+desc);
  }
 }).finally(()=>{checking=undefined;});
 return checking;
}
function talk(id:Guide){
 if(menus.isOpen())return;
 speaking=id;chatPage=0;lastChatKind='';if(marked===id)marked=null;
 fillConversation(id);syncNpcSound();
 clearInputs();status.textContent='Berbicara dengan '+guides[id].name;
 dialog.showModal();speakNpc();void refreshAccess();
}
get('npcActivate').onclick=()=>{guidanceEngaged=true;const id=speaking;if(!id||id==='haji')return;voice.stop();dialog.close();menus.openActivation(id,!snapshot.codesReady);};
get('npcRecheck').onclick=()=>{void refreshAccess(true);};
get('npcNext').onclick=()=>{guidanceEngaged=true;if(!speaking)return;chatPage++;fillConversation(speaking);speakNpc();if(get('npcNext').hidden)get('npcActivate').focus({preventScroll:true});};
get('npcReplay').onclick=()=>{guidanceEngaged=true;if(voice.available()){if(!voice.isOn())voice.toggle();speakNpc();}syncNpcSound();mission.update(snapshot);};
get('npcSound').onclick=()=>{guidanceEngaged=true;const on=voice.toggle();syncNpcSound();mission.update(snapshot);if(on&&voice.available())speakNpc();};
get('npcChatClose').onclick=()=>dialog.close();
for(const id of ['npcGameEntry','fallbackGameLink'])get(id).addEventListener('click',e=>{if(!gameReady()){e.preventDefault();void refreshAccess(true);}});
function markFromChat(id:Guide){
 voice.stop();dialog.close();
 if(playing){markGuide(id);return;}
 // A practical-mode user can go directly to the required action.
 if(id==='haji'){if(gameReady())location.assign('./district.html?board=magic');return;}
 menus.openActivation(id);
}
get('npcGoWA').onclick=()=>markFromChat('wa');
get('npcGoThreads').onclick=()=>markFromChat('threads');
get('npcGoHaji').onclick=()=>markFromChat('haji');
dialog.addEventListener('close',()=>{if(!dialog.open)speaking=null;voice.stop();status.textContent=hint;});
get('lobbyPanel').addEventListener('close',()=>{voice.stop();void refreshAccess(true);});
window.addEventListener('pageshow',()=>void refreshAccess());
window.addEventListener('focus',()=>void refreshAccess());
document.addEventListener('visibilitychange',()=>{if(!document.hidden)void refreshAccess();else voice.stop();});
window.addEventListener('pagehide',()=>voice.stop());
window.setInterval(()=>{if(!document.hidden&&!menus.isOpen())void refreshAccess();},30000);
document.querySelectorAll<HTMLButtonElement>('[data-lobby-guide]').forEach(b=>b.onclick=()=>talk(b.dataset.lobbyGuide as Guide));
const modeButton=get<HTMLButtonElement>('lobbyMode'),modeKey='autojualan-lobby-mode-v1';
function preferredPractical(){try{return localStorage.getItem(modeKey)==='practical';}catch{return false;}}
function syncMode(practical:boolean){modeButton.hidden=false;modeButton.textContent=practical?'Kembali ke 3D':'Mode praktis';modeButton.setAttribute('aria-pressed',String(practical));}
modeButton.onclick=()=>{const practical=playing;voice.stop();try{localStorage.setItem(modeKey,practical?'practical':'3d');}catch{/* mode works via one-time URL below */}const u=new URL(location.href);if(practical)u.searchParams.set('mode','praktis');else u.searchParams.delete('mode');if(u.href===location.href)location.reload();else location.assign(u.href);};
void refreshAccess();
function showFallback(){
 world.hidden=true;fallback.hidden=false;document.body.dataset.lobbyEntry='fallback';syncMode(true);mission.setCompact(false);
}
function init(){
 const renderer=new T.WebGLRenderer({canvas:arena,antialias:!matchMedia('(pointer: coarse)').matches,powerPreference:'low-power'});
 const budget=createRenderBudget(renderer);
 const audio=new Ambience();
 const audioSync=()=>{if(journeyAmbience()&&playing)void audio.start();else audio.stop();};
 world.addEventListener('pointerdown',audioSync);
 window.addEventListener('hajji-game-audio-change',audioSync);
 document.addEventListener('visibilitychange',()=>{if(document.hidden)audio.stop();});
 renderer.outputColorSpace=T.SRGBColorSpace;renderer.toneMapping=T.ACESFilmicToneMapping;renderer.toneMappingExposure=1.15;
 const scene=new T.Scene();scene.background=new T.Color(0xb8d9ea);scene.fog=new T.Fog(0xb8d9ea,33,70);
 const camera=new T.PerspectiveCamera(61,1,.1,80);
 const cameraWalls=[officeBounds()];
 const rig=new ThirdPersonCamera(camera,cameraWalls),presentation=new DistrictCameraPresentation();
 let yaw=Math.PI,heading=Math.PI;
 const low=matchMedia('(pointer: coarse)').matches;
 if(low)world.dataset.touch='true';
 const hemi=new T.HemisphereLight(0xf3f9ff,0xa19a74,2.25);scene.add(hemi);
 const sun=new T.DirectionalLight(0xffe8bc,2.1);sun.position.set(-8,15,10);scene.add(sun);
 const mat=(color:number)=>new T.MeshStandardMaterial({color,roughness:.82});
 const cream=mat(0xefdfc1),oak=mat(0x4f3826),gold=mat(0xb79050), pavingA=mat(0xc5b99c),pavingB=mat(0xd2c4a7);
 function block(w:number,h:number,d:number,x:number,y:number,z:number,m:T.Material){
  const o=new T.Mesh(new T.BoxGeometry(w,h,d),m);o.position.set(x,y,z);scene.add(o);return o;
 }
 function sign(title:string,label:string,color:number,x:number,y:number,z:number){
  const c=document.createElement('canvas');c.width=640;c.height=200;
  const p=c.getContext('2d');if(!p)return;
  p.fillStyle='#'+color.toString(16).padStart(6,'0');p.fillRect(0,0,c.width,c.height);
  p.strokeStyle='#f2d18b';p.lineWidth=8;p.strokeRect(10,10,620,180);
  p.textAlign='center';p.fillStyle='#ffffff';p.font='bold 58px sans-serif';p.fillText(title,320,90,600);
  p.fillStyle='#ffe7af';p.font='35px sans-serif';p.fillText(label,320,151,585);
  const tex=new T.CanvasTexture(c);tex.colorSpace=T.SRGBColorSpace;
  const panel=new T.Mesh(new T.PlaneGeometry(3.35,1.04),new T.MeshBasicMaterial({map:tex,toneMapped:false}));
  panel.position.set(x,y,z);scene.add(panel);
 }
 function sectionLabel(title:string,x:number,width:number,color:string){
  const y=3.66,z=-.79,c=document.createElement('canvas');c.width=1024;c.height=192;
  const p=c.getContext('2d');if(!p)return;
  p.fillStyle=color;p.fillRect(0,0,c.width,c.height);p.strokeStyle='#dfc081';p.lineWidth=7;p.strokeRect(10,10,c.width-20,c.height-20);
  p.fillStyle='#fff3d7';p.textAlign='center';p.font='850 106px system-ui, sans-serif';p.fillText(title,c.width/2,133,c.width-88);
  const texture=new T.CanvasTexture(c);texture.colorSpace=T.SRGBColorSpace;
  const sign=new T.Mesh(new T.PlaneGeometry(width,.55),new T.MeshBasicMaterial({map:texture,toneMapped:false}));
  sign.name=title;sign.position.set(x,y,z+.073);scene.add(sign);
  const frame=mat(0x4d4231);
  block(width+.12,.62,.10,x,y,z,frame);
  for(const sx of [-1,1])block(.065,.7,.07,x+sx*(width*.36),3.28,z,gold);
 }
 createAutojualanOffice(scene);
 const floor=new T.Mesh(new T.PlaneGeometry(64,64),pavingA);floor.rotation.x=-Math.PI/2;floor.position.y=-.04;scene.add(floor);
 const tiles=new T.InstancedMesh(new T.BoxGeometry(1.965,.08,1.965),pavingB,216);
 const matrix=new T.Matrix4();let tile=0;
 for(let ix=-8;ix<8;ix++)for(let iz=-3;iz<12;iz++)if((ix+iz)%2===0)tiles.setMatrixAt(tile++,matrix.makeTranslation(ix*2+.98,-.042,iz*2+.98));
 tiles.count=tile;scene.add(tiles);
 block(1.5,.012,13,0,.003,5,mat(0xbea97e));
 const npcs={} as Record<Guide,T.Group>;
 for(const id of guideKeys){
  const g=guides[id], booth=mat(g.color);
  block(3.85,.16,3.95,g.x,.08,-2.8,cream);
  block(3.72,2.85,.22,g.x,1.60,-4.72,booth);
  for(const dx of [-1.72,1.72]){block(.19,2.85,.2,g.x+dx,1.60,-1.06,gold);}
  block(3.96,.28,4.1,g.x,3.05,-2.86,booth);
  block(3.96,.075,.22,g.x,2.92,-.77,gold);
  sign(g.channel,id==='haji'?'Game Manasik Haji 3D · Pak Haji':g.name,g.color,g.x,2.61,-.70);
  block(2.85,1.03,.63,g.x,.66,-3.70,oak);
  block(3,.1,.77,g.x,1.22,-3.70,cream);
  const npc=humanActor(scene,0xf5ead8,id==='wa',undefined,undefined,{palette:id==='wa'?9:id==='haji'?2:8,build:1,brightness:1,registration:true});
  npc.position.set(g.x,.16,-1.82);npcs[id]=npc;
 }
 sectionLabel('AUTOJUALAN',(guides.wa.x+guides.threads.x)/2,3.85,'#244b43');
 sectionLabel('PRODUK',guides.haji.x,2.32,'#59401c');
 let hero=humanPlayer(scene,avatar,'casual');hero.position.set(0,.015,8);hero.rotation.y=heading;
 const characters=new Map([ [avatar,hero] ]);
 chooseAvatar=a=>{if(a===avatar)return;const old=hero;scene.remove(old);hero=characters.get(a)??humanPlayer(scene,a,'casual');scene.add(hero);characters.set(a,hero);hero.position.copy(old.position);hero.rotation.y=heading;avatar=a;world.dataset.avatar=a;};
 world.dataset.avatar=avatar;
 const destination=new T.Mesh(new T.RingGeometry(.48,.60,36),new T.MeshBasicMaterial({color:0xffc44d,side:T.DoubleSide}));destination.rotation.x=-Math.PI/2;scene.add(destination);
 const arrow=new T.Mesh(new T.ConeGeometry(.26,.65,4),new T.MeshBasicMaterial({color:0xffd33d}));arrow.rotation.z=Math.PI;scene.add(arrow);
 const mapPlayer=document.getElementById('lobbyMapPlayer')!;
 const bubbles=guideKeys.map(id=>({id,el:get('bubble-'+id),line:get('bubble-'+id).querySelector('span')!}));
 let dismissed:Guide|null=null,nextGuide:Guide|null=null,nearSince=0;
 const projected=new T.Vector3(),eye=new T.Vector3(),lookTo=new T.Vector3();
 const bodies=humanBodies(scene,hero);
 const layout=(x:number,z:number)=>Math.abs(x)<=10&&z>=-3.04&&z<=14&&
   !guideKeys.some(id=>[-1.72,1.72].some(dx=>Math.hypot(x-(guides[id].x+dx),z+1.06)<.36));
 function near(){
  let selected:Guide|null=null, d=2.65;
  for(const id of guideKeys){const p=npcs[id].position,range=Math.hypot(hero.position.x-p.x,hero.position.z-p.z);
   if(range<d){selected=id;d=range;}}
  return selected;
 }
 function resetCamera(){
  yaw=heading;rig.reset();
 }
 const controls=attachAdventureControls({canvas:arena,keys,joy,active:()=>active&&!menus.isOpen(),
  look:(dx,dy)=>{yaw-=dx*.004;rig.orbitPitch(dy);},interact:()=>{const id=near();if(id)talk(id);},pause:()=>menus.openSettings()});
 document.body.classList.add('simplePlay');
 const pad=document.body.querySelector('.arenaLookPad');if(pad)world.append(pad);
 let sprinting=false;
 resetCameraMenu=resetCamera;
 toggleSprintMenu=()=>{sprinting=!sprinting;return sprinting;};
 clearInputs=()=>{controls.clear();sprinting=false;};
 dialog.addEventListener('close',()=>rig.reset());
 world.hidden=false;fallback.hidden=true;playing=true;document.body.classList.add('lobby-playing');syncMode(false);mission.setCompact(true);
 let w=0,h=0,last=0;
 const stop=()=>{active=playing=false;audio.stop();budget.dispose();controls.dispose();document.body.classList.remove('simplePlay','lobby-playing');showFallback();renderer.setAnimationLoop(null);};
 arena.addEventListener('webglcontextlost',stop,{once:true});
 renderer.setAnimationLoop((now:number)=>{
  if(!active||document.hidden)return;
  const dt=last?Math.min(.041,(now-last)/1000):0;last=now;
  const width=world.clientWidth,height=world.clientHeight;
  if(w!==width||h!==height){w=Math.max(1,width);h=Math.max(1,height);budget.resize(w,h);camera.aspect=w/h;camera.updateProjectionMatrix();}
  if(controls.playable()){
   const forward=Number(keys.has('KeyW')||keys.has('ArrowUp'))-Number(keys.has('KeyS')||keys.has('ArrowDown'))-joy.y;
   const right=Number(keys.has('KeyD')||keys.has('ArrowRight'))-Number(keys.has('KeyA')||keys.has('ArrowLeft'))+joy.x;
   const m=cameraMove(forward,right,yaw),speed=sprinting||keys.has('ShiftLeft')||keys.has('ShiftRight')?4.4:2.8;
   if(Math.hypot(m.x,m.z)>1e-4){
    const p=hero.position,moved=sweepGround(p,{x:p.x+m.x*speed*dt,z:p.z+m.z*speed*dt},bodies,layout);
    if(Math.hypot(p.x-moved.x,p.z-moved.z)>.0001){
     const desired=Math.atan2(m.x,m.z),turn=desired-heading;heading+=Math.atan2(Math.sin(turn),Math.cos(turn))*followAlpha(14,dt);
     p.x=moved.x;p.z=moved.z;hero.rotation.y=heading;if(journeyAmbience())audio.step();
    }
   }
  }
  const closest=near();
  if(dismissed){const pos=npcs[dismissed].position;if(Math.hypot(hero.position.x-pos.x,hero.position.z-pos.z)>3.20)dismissed=null;}
  if(controls.playable()&&closest&&closest!==dismissed){
   if(nextGuide!==closest){nextGuide=closest;nearSince=now;}
   else if(now-nearSince>=390){dismissed=closest;nextGuide=null;talk(closest);}
  }else nextGuide=null;
  for(const id of guideKeys){const npc=npcs[id];const angle=Math.atan2(hero.position.x-npc.position.x,hero.position.z-npc.position.z);npc.rotation.y=clamp(angle,-1.9,1.9);}
  hero.visible=cameraPrefs.mode!=='first'&&!dialog.open;
  presentation.update(hero.position,yaw,dt);rig.framing=presentation.framing;
  if(dialog.open&&closest){
   const p=npcs[closest].position;
   const dx=hero.position.x-p.x,dz=hero.position.z-p.z,distance=Math.max(.25,Math.hypot(dx,dz));
   eye.set(hero.position.x+dx/distance*.62,1.57,hero.position.z+dz/distance*.62);
   camera.position.lerp(eye,followAlpha(9,dt));lookTo.set(p.x,1.43,p.z);camera.lookAt(lookTo);camera.updateMatrixWorld();
  }else rig.update(presentation.focus.x,presentation.focus.z,presentation.focus.yaw,dt,{eye:1.52});
  const menuOpen=menus.isOpen();
  for(const b of bubbles){
   if(menuOpen||gameReady()&&b.id!=='haji'){b.el.hidden=true;continue;}
   const pos=npcs[b.id].position;projected.copy(pos);projected.y+=2.05;projected.project(camera);
   const distance=Math.hypot(hero.position.x-pos.x,hero.position.z-pos.z);
   b.el.hidden=projected.z>=1||projected.z< -1||Math.abs(projected.x)>.98||Math.abs(projected.y)>.85||distance>19;
   if(!b.el.hidden){
    b.el.style.left=clamp((projected.x*.5+.5)*w,64,w-64)+'px';
    b.el.style.top=clamp((.5-projected.y*.5)*h-(low&&b.id==='wa'?21:0),80,h-104)+'px';
    const text=invitation(b.id);if(b.line.textContent!==text)b.line.textContent=text;
   }
  }
  if(!menuOpen){const message=marked?'Ikuti penanda menuju '+guides[marked].name+'.':hint;
   if(status.textContent!==message)status.textContent=message;
  }
  status.toggleAttribute('data-route',!!marked&&!closest);
  destination.visible=arrow.visible=!!marked;if(marked){destination.position.set(guides[marked].x,.024,.6);arrow.position.set(guides[marked].x,3.85,.6);}
  mapPlayer.setAttribute('transform','translate('+ (58+hero.position.x*5.5).toFixed(1)+' '+(43+hero.position.z*3.1).toFixed(1)+') rotate('+((Math.PI-heading)*180/Math.PI).toFixed(1)+')');
  updateHumanActors(scene,dt,true,camera);budget.draw(now,scene,camera,menus.isOpen());
  if(!world.dataset.ready){
   world.dataset.ready='true';
   document.body.dataset.lobbyEntry='arena';
  }
 });

}
if(new URL(location.href).searchParams.get('mode')==='praktis'||preferredPractical()){showFallback();}else try{init();}catch(e){console.warn('Arena Autojualan belum bisa dibuka di perangkat ini.',e);showFallback();}
