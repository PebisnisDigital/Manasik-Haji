import * as T from 'three';
import {createGrandOffice} from './registrationHall.ts';
import {humanActor, humanPlayer, updateHumanActors} from './characters/HumanActors.ts';

const get=<E extends HTMLElement=HTMLElement>(id:string)=>document.getElementById(id) as E;
const arena=get<HTMLCanvasElement>('arena'), world=get('scene3d'), fallback=get('fallback3d');
const status=get('worldStatus'), dialog=get<HTMLDialogElement>('npcDialog');
const guides={
 wa:{name:'Bu Salma',channel:'STATUS WHATSAPP',x:-3.6,color:0x326750,portrait:'./lp3-media/bu-salma.webp',line:'Assalamualaikum! Saya Bu Salma. Di loket ini kamu bisa menyiapkan konten jualan untuk Status WhatsApp.',steps:['Hubungkan akun WhatsApp.','Cek konten dan jam tayang Status.','Aktifkan jadwal kalau sudah siap.']},
 threads:{name:'Pak Husen',channel:'THREADS',x:3.6,color:0x644c83,portrait:'./lp3-media/pak-husen.webp',line:'Assalamualaikum! Saya Pak Husen. Di sini kamu bisa menyiapkan tulisan jualan yang akan tayang di Threads.',steps:['Hubungkan akun Threads.','Cek draf dan jam posting.','Aktifkan jadwal kalau sudah siap.']},
} as const;
type Guide=keyof typeof guides;
const guideKeys:Guide[]=['wa','threads'];
const hint='Klik lantai untuk jalan. Pilih loket untuk menemui NPC.';
const clamp=T.MathUtils.clamp;
const keys=new Set<string>();
const touchKeys=new Map<number,string>();
const dirs:Record<string,readonly [number,number]>={up:[0,-1],left:[-1,0],down:[0,1],right:[1,0]};
const keyboard:Record<string,string>={w:'up',a:'left',s:'down',d:'right',arrowup:'up',arrowleft:'left',arrowdown:'down',arrowright:'right'};
let target:T.Vector3|null=null, destination:Guide|null=null, active=true;
function talk(id:Guide){
 if(dialog.open)return;
 const g=guides[id];
 get('npcName').textContent=g.name;get('npcChannel').textContent=g.channel;
 get<HTMLImageElement>('npcPortrait').src=g.portrait;
 get('npcLine').textContent=g.line;
 get('npcSteps').replaceChildren(...g.steps.map(step=>{const li=document.createElement('li');li.textContent=step;return li;}));
 keys.clear();touchKeys.clear();status.textContent='Berbicara dengan '+g.name;
 dialog.showModal();
}
dialog.addEventListener('close',()=>{status.textContent=hint;});
function init(){
 const renderer=new T.WebGLRenderer({canvas:arena,antialias:!matchMedia('(pointer: coarse)').matches,powerPreference:'low-power'});
 renderer.outputColorSpace=T.SRGBColorSpace;renderer.toneMapping=T.ACESFilmicToneMapping;renderer.toneMappingExposure=1.15;
 const scene=new T.Scene();scene.background=new T.Color(0xb8d9ea);scene.fog=new T.Fog(0xb8d9ea,33,70);
 const camera=new T.PerspectiveCamera(55,1,.1,80);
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
 const masks=new Map<T.Object3D,Guide>();
 const npcs={} as Record<Guide,T.Group>;
 for(const id of guideKeys){
  const g=guides[id], booth=mat(g.color);
  block(3.85,.16,3.95,g.x,.08,-2.8,cream);
  const base=block(3.72,2.85,.22,g.x,1.60,-4.72,booth);masks.set(base,id);
  for(const dx of [-1.72,1.72]){const post=block(.19,2.85,.2,g.x+dx,1.60,-1.06,gold);masks.set(post,id);}
  const roof=block(3.96,.28,4.1,g.x,3.05,-2.86,booth);masks.set(roof,id);
  block(3.96,.075,.22,g.x,2.92,-.77,gold);
  sign(g.channel,g.name,g.color,g.x,2.61,-.70);
  block(2.85,1.03,.63,g.x,.66,-3.70,oak);
  block(3,.1,.77,g.x,1.22,-3.70,cream);
  const npc=humanActor(scene,0xf5ead8,id==='wa',undefined,undefined,{palette:id==='wa'?9:8,build:1,brightness:1,registration:true});
  npc.position.set(g.x,.16,-1.82);npcs[id]=npc;
  const hit=new T.Mesh(new T.BoxGeometry(1.06,1.85,.85),new T.MeshBasicMaterial());hit.position.set(g.x,.95,-1.82);hit.layers.set(1);scene.add(hit);masks.set(hit,id);
 }
 const hero=humanPlayer(scene,'female','casual');hero.position.set(0,.015,8);hero.rotation.y=Math.PI;
 const ring=new T.Mesh(new T.RingGeometry(.26,.33,28),new T.MeshBasicMaterial({color:0xf3c664,side:T.DoubleSide}));ring.rotation.x=-Math.PI/2;ring.visible=false;scene.add(ring);
 const ray=new T.Raycaster();ray.layers.enable(1);
 const point=new T.Vector2(), ground=new T.Plane(new T.Vector3(0,1,0),0);
 const aim=new T.Vector3(), camPos=new T.Vector3(), projected=new T.Vector3(), move=new T.Vector2();
 const labels=guideKeys.map(id=>({id,el:world.querySelector<HTMLButtonElement>('.world-tag[data-guide="'+id+'"]')!}));
 function go(id:Guide){
  if(!active||dialog.open)return;
  destination=id;
  target=new T.Vector3(guides[id].x,.015,.45);status.textContent='Menuju '+guides[id].name+'…';
 }
 const onKey=(e:KeyboardEvent,down:boolean)=>{
  if(!active||dialog.open||e.altKey||e.ctrlKey||e.metaKey||e.shiftKey||e.target instanceof HTMLInputElement)return;
  const d=keyboard[e.key.toLowerCase()];
  if(d){if(e.target instanceof HTMLButtonElement&&!e.key.startsWith('Arrow'))return;e.preventDefault();if(down)keys.add(d);else keys.delete(d);return;}
  if(down&&e.key==='Enter'&&(e.target===document.body||e.target===arena)){
   const closest=guideKeys.find(id=>Math.hypot(hero.position.x-guides[id].x,hero.position.z+1.82)<2.65);
   if(closest){e.preventDefault();talk(closest);}
  }
 };
 window.addEventListener('keydown',e=>onKey(e,true));
 window.addEventListener('keyup',e=>onKey(e,false));
 window.addEventListener('blur',()=>{keys.clear();touchKeys.clear();});
 for(const b of world.querySelectorAll<HTMLButtonElement>('[data-guide]'))b.addEventListener('click',()=>go(b.dataset.guide as Guide));
 for(const b of world.querySelectorAll<HTMLButtonElement>('[data-step]')){
  b.addEventListener('pointerdown',e=>{b.setPointerCapture(e.pointerId);touchKeys.set(e.pointerId,b.dataset.step!);});
  for(const event of ['pointerup','pointercancel','lostpointercapture'])b.addEventListener(event,e=>touchKeys.delete((e as PointerEvent).pointerId));
  b.addEventListener('click',e=>{if(e.detail!==0)return;const d=dirs[b.dataset.step!];target=new T.Vector3(clamp(hero.position.x+d[0],-9,9),.015,clamp(hero.position.z+d[1],-.55,12));destination=null;});
 }
 arena.addEventListener('pointerup',e=>{
  if(!active||dialog.open||e.button!==0)return;
  const rect=arena.getBoundingClientRect();
  point.set((e.clientX-rect.left)/rect.width*2-1,1-(e.clientY-rect.top)/rect.height*2);
  ray.setFromCamera(point,camera);
  const hit=ray.intersectObjects(Array.from(masks.keys()),false)[0];if(hit){go(masks.get(hit.object)!);return;}
  const p=ray.ray.intersectPlane(ground,new T.Vector3());
  if(p&&p.z>=-1&&p.z<22){destination=null;target=new T.Vector3(clamp(p.x,-9,9),.015,clamp(p.z,-.55,12));status.textContent=hint;}
 });
 world.hidden=false;fallback.hidden=true;
 let w=0,h=0,last=0,first=true,stamp=0;
 const low=matchMedia('(pointer: coarse)').matches;
 const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;
 const stop=()=>{active=false;world.hidden=true;fallback.hidden=false;renderer.setAnimationLoop(null);};
 arena.addEventListener('webglcontextlost',stop,{once:true});
 renderer.setAnimationLoop((now:number)=>{
  if(!active||document.hidden)return;
  if(low&&now-stamp<30)return;
  stamp=now;const dt=last?Math.min(.041,(now-last)/1000):0;last=now;
  const width=world.clientWidth,height=world.clientHeight;
  if(w!==width||h!==height){w=Math.max(1,width);h=Math.max(1,height);renderer.setPixelRatio(Math.min(devicePixelRatio,low?1:1.5));renderer.setSize(w,h,false);camera.aspect=w/h;camera.fov=camera.aspect<.8?62:55;camera.updateProjectionMatrix();}
  move.set(0,0);
  if(!dialog.open){
   for(const k of new Set([...keys,...touchKeys.values()])){const d=dirs[k];if(d){move.x+=d[0];move.y+=d[1];}}
   if(move.lengthSq()){target=null;if(destination)status.textContent=hint;destination=null;move.normalize();}
   else if(target){move.set(target.x-hero.position.x,target.z-hero.position.z);if(move.length()<.19){target=null;move.set(0,0);if(destination){const id=destination;destination=null;hero.rotation.y=Math.PI;talk(id);}}else move.normalize();}
   if(move.lengthSq()){hero.position.x=clamp(hero.position.x+move.x*dt*5,-9,9);hero.position.z=clamp(hero.position.z+move.y*dt*5,-.55,12);hero.rotation.y=Math.atan2(move.x,move.y);}
  }
  ring.visible=!!target&&!destination;if(target)ring.position.set(target.x,.03,target.z);
  for(const id of guideKeys){const npc=npcs[id];npc.rotation.y=clamp(Math.atan2(hero.position.x-npc.position.x,hero.position.z-npc.position.z),-1.1,1.1);}
  const portrait=camera.aspect<.82;
  camPos.set(hero.position.x*.35,portrait?7.15:6.45,hero.position.z*.8+(portrait?13.8:12.7));
  aim.set(hero.position.x*.16,portrait?3.4:2.9,-1.6);
  camera.position.lerp(camPos,first||reduced?1:1-Math.exp(-dt*4));camera.lookAt(aim);camera.updateMatrixWorld();first=false;
  for(const row of labels){const npc=npcs[row.id];projected.copy(npc.position);projected.y+=2.05;projected.project(camera);row.el.hidden=projected.z>1||Math.abs(projected.x)>.94||Math.abs(projected.y)>.86;if(!row.el.hidden){row.el.style.left=(projected.x*.5+.5)*100+'%';row.el.style.top=(.5-projected.y*.5)*100+'%';}}
  updateHumanActors(scene,dt,true,camera);renderer.render(scene,camera);
  world.dataset.ready='true';
 });
}
try{init();}catch(e){console.warn('Arena Autojualan belum bisa dibuka di perangkat ini.',e);world.hidden=true;fallback.hidden=false;}
