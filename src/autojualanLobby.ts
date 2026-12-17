import * as T from 'three';
import {createGrandOffice} from './registrationHall.ts';
import {humanActor, humanBodies, humanPlayer, updateHumanActors} from './characters/HumanActors.ts';
import {attachAdventureControls, cameraMove} from './adventure/adventureControls.ts';
import {ThirdPersonCamera, followAlpha} from './adventure/thirdPersonCamera.ts';
import {DistrictCameraPresentation} from './adventure/districtPresentation.ts';
import {cameraPrefs} from './gameplayCamera.ts';
import {sweepGround} from './sim/GroundCollision.ts';
import {mountLobbyMenus,lobbyAvatar} from './autojualanMenus.ts';
import {createRenderBudget} from './graphicsQuality.ts';
import {Ambience} from './adventure/ambience.ts';
import {journeyAmbience} from './frontSettings.ts';

const get=<E extends HTMLElement=HTMLElement>(id:string)=>document.getElementById(id) as E;
const arena=get<HTMLCanvasElement>('arena'), world=get('scene3d'), fallback=get('fallback3d');
const status=get('worldStatus'), dialog=get<HTMLDialogElement>('npcDialog');
const guides={
 wa:{name:'Bu Salma',channel:'STATUS WHATSAPP',x:-3.6,color:0x326750,portrait:'./lp3-media/bu-salma.webp',line:'Assalamualaikum! Saya Bu Salma. Di loket ini kamu bisa menyiapkan konten jualan untuk Status WhatsApp.',steps:['Hubungkan akun WhatsApp.','Cek konten dan jam tayang Status.','Aktifkan jadwal kalau sudah siap.']},
 threads:{name:'Pak Husen',channel:'THREADS',x:3.6,color:0x644c83,portrait:'./lp3-media/pak-husen.webp',line:'Assalamualaikum! Saya Pak Husen. Di sini kamu bisa menyiapkan tulisan jualan yang akan tayang di Threads.',steps:['Hubungkan akun Threads.','Cek draf dan jam posting.','Aktifkan jadwal kalau sudah siap.']},
} as const;
type Guide=keyof typeof guides;
const guideKeys:Guide[]=['wa','threads'];
const hint='Dekati Bu Salma atau Pak Husen untuk ngobrol.';
const clamp=T.MathUtils.clamp;
const keys=new Set<string>(), joy={x:0,y:0};
let active=true, playing=false, avatar=lobbyAvatar(), clearInputs=()=>{}, chooseAvatar=(a: 'male'|'female')=>{avatar=a;};
let marked:Guide|null=null;
let resetCameraMenu=()=>{}, toggleSprintMenu=()=>false;
const visited=new Set<Guide>();
const menus=mountLobbyMenus({clear:()=>clearInputs(),resetCamera:()=>resetCameraMenu(),toggleSprint:()=>toggleSprintMenu(),avatar:()=>avatar,choose:a=>chooseAvatar(a),visited,playing:()=>playing,
 guide:id=>{marked=id;status.textContent='Ikuti penanda menuju '+guides[id].name+'.';}});
function talk(id:Guide){
 if(dialog.open)return;
 const g=guides[id];visited.add(id);if(marked===id)marked=null;
 get('lobbyProgress').textContent='★ '+visited.size+' / 2';get('npcName').textContent=g.name;get('npcChannel').textContent=g.channel;
 get<HTMLImageElement>('npcPortrait').src=g.portrait;
 get('npcLine').textContent=g.line;
 get('npcSteps').replaceChildren(...g.steps.map(step=>{const li=document.createElement('li');li.textContent=step;return li;}));
 keys.clear();status.textContent='Berbicara dengan '+g.name;
 dialog.showModal();
}
dialog.addEventListener('close',()=>{status.textContent=hint;});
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
 const cameraWalls=[new T.Box3(new T.Vector3(-11,0,-11),new T.Vector3(11,14,-6.35))];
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
 createGrandOffice(scene,false,{title:'AUTOJUALAN',subtitle:'PUSAT KONTEN & JADWAL',emblem:false});
 block(18,3.84,4.5,0,1.92,-8.7,cream);
 for(const x of [-6,0,6]){
  block(2.5,2.6,.12,x,1.3,-6.38,oak);
  block(2.65,.16,.22,x,2.66,-6.33,gold);
 }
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
  sign(g.channel,g.name,g.color,g.x,2.61,-.70);
  block(2.85,1.03,.63,g.x,.66,-3.70,oak);
  block(3,.1,.77,g.x,1.22,-3.70,cream);
  const npc=humanActor(scene,0xf5ead8,id==='wa',undefined,undefined,{palette:id==='wa'?9:8,build:1,brightness:1,registration:true});
  npc.position.set(g.x,.16,-1.82);npcs[id]=npc;
 }
 const boardZ=-3.56;
 const boardMat=mat(0x161614);
 block(3.47,1.56,.15,0,1.52,boardZ,boardMat);
 for(const x of [-1.36,1.36]){block(.12,1.00,.14,x,.50,boardZ,gold);block(.35,.09,.31,x,.055,boardZ,oak);}
 const boardImage=document.createElement('canvas');boardImage.width=864;boardImage.height=392;
 const ink=boardImage.getContext('2d')!;
 ink.fillStyle='#161615';ink.fillRect(0,0,864,392);ink.strokeStyle='#d9b970';ink.lineWidth=11;ink.strokeRect(9,9,846,374);
 ink.lineWidth=2;ink.strokeRect(24,24,816,344);
 ink.fillStyle='#eacb84';ink.font='700 23px sans-serif';ink.fillText('AUTOJUALAN',49,67);
 ink.fillStyle='#f5edde';ink.font='800 48px sans-serif';ink.fillText('PAPAN PERJALANAN',46,129);
 for(const [i,id] of (['wa','threads'] as const).entries()){
  const x=i===0?48:444,g=guides[id];
  ink.fillStyle='#332b1b';ink.fillRect(x,177,370,145);ink.strokeStyle='#b79a5d';ink.strokeRect(x,177,370,145);
  ink.fillStyle='#f0d08a';ink.font='800 23px sans-serif';ink.fillText('LOKET 0'+(i+1),x+18,216);
  ink.fillStyle='#f9f5ea';ink.font='700 28px sans-serif';ink.fillText(g.channel,x+18,257);
  ink.font='22px sans-serif';ink.fillText(g.name,x+18,293);
 }
 const boardTexture=new T.CanvasTexture(boardImage);boardTexture.colorSpace=T.SRGBColorSpace;
 const boardSign=new T.Mesh(new T.PlaneGeometry(3.43,1.54),new T.MeshBasicMaterial({map:boardTexture,toneMapped:false}));
 boardSign.position.set(0,1.52,boardZ+.081);scene.add(boardSign);
 let hero=humanPlayer(scene,avatar,'casual');hero.position.set(0,.015,8);hero.rotation.y=heading;
 const characters=new Map([ [avatar,hero] ]);
 chooseAvatar=a=>{if(a===avatar)return;const old=hero;scene.remove(old);hero=characters.get(a)??humanPlayer(scene,a,'casual');scene.add(hero);characters.set(a,hero);hero.position.copy(old.position);hero.rotation.y=heading;avatar=a;world.dataset.avatar=a;};
 world.dataset.avatar=avatar;
 const destination=new T.Mesh(new T.RingGeometry(.48,.60,36),new T.MeshBasicMaterial({color:0xffc44d,side:T.DoubleSide}));destination.rotation.x=-Math.PI/2;scene.add(destination);
 const action=get<HTMLButtonElement>('npcAction'),actionText=get('npcActionText'),mapPlayer=document.getElementById('lobbyMapPlayer')!;
 const projected=new T.Vector3(),eye=new T.Vector3(),lookTo=new T.Vector3();
 const bodies=humanBodies(scene,hero);
 const layout=(x:number,z:number)=>Math.abs(x)<=10&&z>=-3.04&&z<=14&&!(Math.abs(x)<1.92&&z<-3.01)&&
   !guideKeys.some(id=>[-1.72,1.72].some(dx=>Math.hypot(x-(guides[id].x+dx),z+1.06)<.36));
 function near(){
  let selected:Guide|null=null, d=2.65;
  for(const id of guideKeys){const p=npcs[id].position,range=Math.hypot(hero.position.x-p.x,hero.position.z-p.z);
   if(range<d){selected=id;d=range;}}
  return selected;
 }
 const boardNear=()=>Math.hypot(hero.position.x,hero.position.z-boardZ)<2.65;
 function interact(){
  if(!controls.playable())return;
  const id=near();if(id){controls.clear();talk(id);}else if(boardNear()){controls.clear();menus.openMissions();}
 }
 function resetCamera(){
  yaw=heading;rig.reset();
 }
 const controls=attachAdventureControls({canvas:arena,keys,joy,active:()=>active&&!menus.isOpen(),
  look:(dx,dy)=>{yaw-=dx*.004;rig.orbitPitch(dy);},interact,pause:()=>menus.openSettings()});
 document.body.classList.add('simplePlay');
 const pad=document.body.querySelector('.arenaLookPad');if(pad)world.append(pad);
 let sprinting=false;
 resetCameraMenu=resetCamera;
 toggleSprintMenu=()=>{sprinting=!sprinting;return sprinting;};
 clearInputs=()=>{controls.clear();sprinting=false;};
 action.onclick=interact;
 const ray=new T.Raycaster(),point=new T.Vector2();let tap:{x:number;y:number}|null=null;
 arena.addEventListener('pointerdown',e=>{tap=e.button===0?{x:e.clientX,y:e.clientY}:null;});
 arena.addEventListener('pointercancel',()=>{tap=null;});
 arena.addEventListener('pointerup',e=>{
  if(!tap||!boardNear()||!controls.playable()||Math.hypot(tap.x-e.clientX,tap.y-e.clientY)>7){tap=null;return;}
  tap=null;const r=arena.getBoundingClientRect();
  point.set((e.clientX-r.left)/r.width*2-1,1-(e.clientY-r.top)/r.height*2);
  ray.setFromCamera(point,camera);
  if(ray.intersectObject(boardSign).length){controls.clear();menus.openMissions();}
 });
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
  for(const id of guideKeys){const npc=npcs[id];const angle=Math.atan2(hero.position.x-npc.position.x,hero.position.z-npc.position.z);npc.rotation.y=clamp(angle,-1.9,1.9);}
  hero.visible=cameraPrefs.mode!=='first'&&!dialog.open;
  presentation.update(hero.position,yaw,dt);rig.framing=presentation.framing;
  if(dialog.open&&closest){
   const p=npcs[closest].position;
   eye.set(hero.position.x,1.57,hero.position.z);
   camera.position.lerp(eye,followAlpha(9,dt));lookTo.set(p.x,1.58,p.z);camera.lookAt(lookTo);camera.updateMatrixWorld();
  }else rig.update(presentation.focus.x,presentation.focus.z,presentation.focus.yaw,dt,{eye:1.52});
  const boardInReach=!closest&&boardNear();
  action.hidden=(!closest&&!boardInReach)||menus.isOpen();
  if((closest||boardInReach)&&!menus.isOpen()){
   if(closest){projected.copy(npcs[closest].position);projected.y+=2.1;}else projected.set(0,2.42,boardZ);projected.project(camera);
   if(projected.z<1&&projected.z>-1&&Math.abs(projected.x)<.73&&Math.abs(projected.y)<.78){
    action.style.left=(projected.x*.5+.5)*100+'%';action.style.top=(.5-projected.y*.5)*100+'%';
   }else{action.style.left='50%';action.style.top='85%';}
   const label=closest?'Bicara dengan '+guides[closest].name:'Baca Papan Perjalanan';
   if(actionText.textContent!==label){actionText.textContent=label;action.setAttribute('aria-label',label);}
   const message=closest?'Dekat '+guides[closest].name+' · '+(low?'ketuk Bicara':'tekan E untuk bicara'):'Baca Papan Perjalanan';
   if(status.textContent!==message)status.textContent=message;
  }else if(!menus.isOpen()){
   const message=marked?'Ikuti penanda menuju '+guides[marked].name+'.':hint;
   if(status.textContent!==message)status.textContent=message;
  }
  status.toggleAttribute('data-route',!!marked&&!closest&&!boardInReach);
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
