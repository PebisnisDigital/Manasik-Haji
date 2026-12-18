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

const get=<E extends HTMLElement=HTMLElement>(id:string)=>document.getElementById(id) as E;
const arena=get<HTMLCanvasElement>('arena'), world=get('scene3d'), fallback=get('fallback3d');
const status=get('worldStatus'), dialog=get<HTMLDialogElement>('npcDialog');
const guides={
 wa:{name:'Bu Salma',channel:'STATUS WHATSAPP',x:-4.92,color:0x326750},
 threads:{name:'Pak Husen',channel:'THREADS',x:-.84,color:0x644c83},
 haji:{name:'Pak Haji',channel:'HAJJI.DIGITAL',x:4.55,color:0x896225},
} as const;
type Guide=keyof typeof guides;
const guideKeys:Guide[]=['wa','threads','haji'];
const hint='Dekati Bu Salma, Pak Husen, atau Pak Haji untuk ngobrol.';
const clamp=T.MathUtils.clamp;
const keys=new Set<string>(), joy={x:0,y:0};
let active=true, playing=false, avatar=lobbyAvatar(), clearInputs=()=>{}, chooseAvatar=(a: 'male'|'female')=>{avatar=a;};
let marked:Guide|null=null;
let resetCameraMenu=()=>{}, toggleSprintMenu=()=>false;
const visited=new Set<Guide>();
let access:LobbyAccess='checking', checking:Promise<void>|undefined, lastChecked=0, speaking:Guide|null=null;
const menus=mountLobbyMenus({gameReady:()=>access==='active',recheck:()=>void refreshAccess(true),clear:()=>clearInputs(),resetCamera:()=>resetCameraMenu(),toggleSprint:()=>toggleSprintMenu(),avatar:()=>avatar,choose:a=>chooseAvatar(a),visited,playing:()=>playing,
 guide:id=>{marked=id;status.textContent='Ikuti penanda menuju '+guides[id].name+'.';}});
function invitation(id:Guide){
 if(access==='active')return id==='haji'?'Sini Kak, masuk ke HAJJI.DIGITAL.':'Autojualan sudah aktif, Kak. Silakan ke Pak Haji.';
 if(id==='haji')return access==='checking'?'Cek status Autojualan dulu, Kak.':access==='unavailable'?'Status belum bisa dicek, Kak.':'Aktifkan Autojualan dulu, Kak.';
 return id==='wa'?'Sini Kak, aktifkan Autojualannya di WA.':'Sini Kak, aktifkan Autojualannya di Threads.';
}
type ChatAction='npcNext'|'npcActivate'|'npcRecheck'|'npcGoWA'|'npcGoThreads'|'npcGoHaji'|'npcGameEntry';
const chatActions:ChatAction[]=['npcNext','npcActivate','npcRecheck','npcGoWA','npcGoThreads','npcGoHaji','npcGameEntry'];
let chatPage=0,lastChatKind='';
function chatFor(id:Guide):{key:string;lines:string[];actions:ChatAction[]}{
 if(id==='haji'){
  if(access==='active')return {key:'haji-active',lines:['Sini, Kak. Autojualan sudah aktif. Yuk, masuk ke HAJJI.DIGITAL dan mulai latihan manasik!'],actions:['npcGameEntry']};
  if(access==='checking')return {key:'haji-checking',lines:['Sebentar, Kak. Saya cek dulu apakah Autojualan sudah aktif.'],actions:[]};
  if(access==='unavailable')return {key:'haji-unavailable',lines:['Maaf, Kak. Statusnya belum bisa saya cek. Coba lagi, ya.'],actions:['npcRecheck']};
  return {key:'haji-locked',lines:['Aktifkan Autojualan dulu, Kak. Temui Bu Salma di loket WA atau Pak Husen di loket Threads.'],actions:['npcGoWA','npcGoThreads','npcRecheck']};
 }
 if(access==='active')return {key:id+'-active',lines:['Autojualannya sudah aktif, Kak. Silakan ke loket Produk dan temui Pak Haji.'],actions:['npcGoHaji']};
 const platform=id==='wa'?'WhatsApp':'Threads';
 return {key:id+'-setup',lines:[
  id==='wa'?'Sini, Kak. Kita aktifkan Autojualannya di Status WA.':'Sini, Kak. Kita aktifkan Autojualannya di Threads.',
  'Hubungkan akun '+platform+' dulu, ya. Setelah terhubung, Kakak bisa cek konten dan jam tayangnya.',
  'Kalau sudah cocok, tekan Aktifkan Autojualan dan beri izin. Konten baru masuk jadwal setelah Kakak setuju.'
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
}
function refreshAccess(force=false){
 if(checking)return checking;
 if(!force&&Date.now()-lastChecked<16000)return Promise.resolve();
 const previous=access;
 checking=lobbyAccess().then(next=>{
  access=next;lastChecked=Date.now();
  if(next==='active'&&previous!=='active')marked='haji';
  if(next!=='active'&&previous==='active'&&marked==='haji')marked=null;
  get('fallbackGameLink').hidden=next!=='active';get('fallbackGameNote').hidden=next==='active';
  if(speaking&&dialog.open)fillConversation(speaking);
 }).finally(()=>{checking=undefined;});
 return checking;
}
function talk(id:Guide){
 if(menus.isOpen())return;
 speaking=id;chatPage=0;lastChatKind='';visited.add(id);if(marked===id)marked=null;
 get('lobbyProgress').textContent='★ '+visited.size+' / '+guideKeys.length;
 fillConversation(id);
 clearInputs();status.textContent='Berbicara dengan '+guides[id].name;
 dialog.showModal();void refreshAccess();
}
get('npcActivate').onclick=()=>{const id=speaking;if(!id||id==='haji'||access==='active')return;dialog.close();menus.openActivation(id);};
get('npcRecheck').onclick=()=>{if(access==='active')return;void refreshAccess(true);};
get('npcNext').onclick=()=>{if(!speaking)return;chatPage++;fillConversation(speaking);if(get('npcNext').hidden)get('npcActivate').focus({preventScroll:true});};
get('npcChatClose').onclick=()=>dialog.close();
function markFromChat(id:Guide){
 marked=id;status.textContent='Ikuti penanda menuju '+guides[id].name+'.';dialog.close();
}
get('npcGoWA').onclick=()=>markFromChat('wa');
get('npcGoThreads').onclick=()=>markFromChat('threads');
get('npcGoHaji').onclick=()=>markFromChat('haji');
dialog.addEventListener('close',()=>{if(!dialog.open)speaking=null;status.textContent=hint;});
window.addEventListener('pageshow',()=>void refreshAccess());
window.addEventListener('focus',()=>void refreshAccess());
document.addEventListener('visibilitychange',()=>{if(!document.hidden)void refreshAccess();});
void refreshAccess();
function showFallback(){
 world.hidden=true;fallback.hidden=false;document.body.dataset.lobbyEntry='fallback';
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
  look:(dx,dy)=>{yaw-=dx*.004;rig.orbitPitch(dy);},interact:()=>{},pause:()=>menus.openSettings()});
 document.body.classList.add('simplePlay');
 const pad=document.body.querySelector('.arenaLookPad');if(pad)world.append(pad);
 let sprinting=false;
 resetCameraMenu=resetCamera;
 toggleSprintMenu=()=>{sprinting=!sprinting;return sprinting;};
 clearInputs=()=>{controls.clear();sprinting=false;};
 dialog.addEventListener('close',()=>rig.reset());
 world.hidden=false;fallback.hidden=true;playing=true;document.body.classList.add('lobby-playing');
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
   if(menuOpen||access==='active'&&b.id!=='haji'){b.el.hidden=true;continue;}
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
  destination.visible=!!marked;if(marked)destination.position.set(guides[marked].x,.024,.6);
  mapPlayer.setAttribute('transform','translate('+ (58+hero.position.x*5.5).toFixed(1)+' '+(43+hero.position.z*3.1).toFixed(1)+') rotate('+((Math.PI-heading)*180/Math.PI).toFixed(1)+')');
  updateHumanActors(scene,dt,true,camera);budget.draw(now,scene,camera,menus.isOpen());
  if(!world.dataset.ready){
   world.dataset.ready='true';
   document.body.dataset.lobbyEntry='arena';
  }
 });

}
try{init();}catch(e){console.warn('Arena Autojualan belum bisa dibuka di perangkat ini.',e);showFallback();}
