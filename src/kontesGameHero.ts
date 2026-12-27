import type * as THREE from 'three';
import {loadCityEngine,type CityAvatar,type CityClockTower,type CityLocalTime,type CityWorld} from './cityEngine.ts';
import {applyCityPalette} from './cityPalette.ts';
import {createCityPark,type CityPark} from './cityPark.ts';
import './kontesGameHero.css';

/** Public attract-mode. Only the published visual scene engine is loaded:
 * never create the interactive player controller, a private interior or
 * member session, and never perform network/API mutations.
 */
type MotionPose={x:number;y:number;z:number;yaw:number;stride:number;walking:number;bubble:number};
/** A bounded route stays on the centre of the asphalt, away from every building. */
export function contestDemoPose(seconds:number):MotionPose{
 const t=Math.max(0,Number.isFinite(seconds)?seconds:0);
 const cycle=14,phase=(t%cycle)/cycle,angle=phase*Math.PI*2+Math.PI/2;
 const z=-2-3.7*Math.cos(angle),x=.62*Math.sin(angle);
 const vx=.62*Math.cos(angle),vz=3.7*Math.sin(angle);
 const yaw=Math.atan2(-vx,-vz);
 // A small, natural hop intermittently, never on or over a building.
 const hop=t%11-3.2,y=hop>=0&&hop<=.64?.37*Math.sin(hop/.64*Math.PI):0;
 const walking=.38+.62*Math.min(1,Math.hypot(vx,vz)/2);
 return {x,y,z,yaw,stride:t*9.6,walking,bubble:Math.floor(t/5)%3};
}
const invitations=['Yuk, ikut Kontes 50 Juta!','Daftar affiliate gratis!','Kejar target Rp50 juta bersama.'];
export async function initContestGameHero(root:HTMLElement|null=document.getElementById('contest-game-scene')):Promise<()=>void>{
 if(!root||root.dataset.gameHeroReady==='true')return ()=>{};
 root.dataset.gameHeroReady='true';
 const canvas=document.createElement('canvas');canvas.className='kt-demo-canvas';canvas.setAttribute('aria-hidden','true');
 const bubble=document.createElement('div');bubble.className='kt-demo-bubble';bubble.setAttribute('aria-hidden','true');bubble.hidden=true;
 root.replaceChildren(canvas,bubble);root.classList.add('contest-game-scene');
 let disposed=false,failed=false,frame=0,last=0,elapsed=0,rendered=0;
 let renderer:THREE.WebGLRenderer|null=null,scene:THREE.Scene|null=null,camera:THREE.PerspectiveCamera|null=null;
 let world:CityWorld|null=null,avatar:CityAvatar|null=null,tower:CityClockTower|null=null,localTime:CityLocalTime|null=null,park:CityPark|null=null;
 let observer:IntersectionObserver|null=null,resizer:ResizeObserver|null=null,modalObserver:MutationObserver|null=null;
 let visible=true,reduce:MediaQueryList|null=null;
 const now=()=>new Date(); // same live local-clock sky as the member city, never user account data
 const stop=()=>{if(frame)cancelAnimationFrame(frame);frame=0;last=0;};
 const release=()=>{
  stop();observer?.disconnect();resizer?.disconnect();modalObserver?.disconnect();
  document.removeEventListener('visibilitychange',sync);window.removeEventListener('resize',resize);window.removeEventListener('pagehide',cleanup);
  if(reduce?.removeEventListener)reduce.removeEventListener('change',sync);else reduce?.removeListener?.(sync);
  canvas.removeEventListener('webglcontextlost',onContextLost);
  park?.dispose();localTime?.dispose();tower?.dispose();world?.dispose();
  if(avatar){
   const resources=new Set<THREE.BufferGeometry|THREE.Material|THREE.Texture>();
   avatar.root.traverse(object=>{
    const mesh=object as THREE.Mesh;
    if(mesh.isMesh){resources.add(mesh.geometry);for(const mat of Array.isArray(mesh.material)?mesh.material:[mesh.material]){
     resources.add(mat);const mapped=mat as THREE.MeshToonMaterial;if(mapped.gradientMap)resources.add(mapped.gradientMap);
    }}
   });
   for(const resource of resources)resource.dispose();avatar.root.removeFromParent();
  }
  renderer?.dispose();renderer=null;
 };
 function cleanup(){if(disposed)return;disposed=true;release();root?.replaceChildren();if(root){delete root.dataset.gameReady;delete root.dataset.gameHeroReady;}}
 function fail(){if(failed||disposed)return;failed=true;release();root?.replaceChildren();if(root){delete root.dataset.gameReady;root.dataset.gameFallback='true';}}
 function onContextLost(event:Event){event.preventDefault();fail();}
 function active(){return !disposed&&!failed&&visible&&!document.hidden&&!reduce?.matches&&!document.querySelector('dialog[open]');}
 function fitCamera(pose:MotionPose){
  if(!camera)return;
  // Front-of-street camera, slightly above the avatar so the houses and
  // iconic clock tower remain visible. Camera always points down the avenue.
  const narrow=camera.aspect<.85;
  camera.position.set(pose.x*.16,narrow?2.58:2.62,pose.z+(narrow?6.2:6.3));
  camera.lookAt(0,narrow?.12:.1,pose.z-10.5);
 }
 function render(dt:number){
  if(!renderer||!scene||!camera||!avatar||!root||failed||disposed)return;
  const pose=contestDemoPose(elapsed);
  avatar.root.position.set(pose.x,pose.y,pose.z);
  avatar.body.rotation.y=pose.yaw;
  avatar.body.position.y=Math.abs(Math.sin(pose.stride))*pose.walking*.035;
  avatar.arms.forEach((part,i)=>{part.rotation.x=Math.sin(pose.stride+i*Math.PI)*pose.walking*.35-(pose.y>0?.38:0);});
  avatar.legs.forEach((part,i)=>{part.rotation.x=Math.sin(pose.stride+(1-i)*Math.PI)*pose.walking*.42;});
  fitCamera(pose);
  const date=now();localTime?.update(dt,date,camera.position);tower?.update(date);if(localTime)park?.update(dt,localTime.snapshot.minutes,false);
  renderer.render(scene,camera);
  rendered++;canvas.dataset.frame=String(rendered);canvas.dataset.avatarX=pose.x.toFixed(3);canvas.dataset.avatarY=pose.y.toFixed(3);canvas.dataset.avatarZ=pose.z.toFixed(3);
  // The bubble is deliberately part of the decorative demo, not a control.
  // It is absent in reduced-motion mode, on tiny heights, and while the dialog is open.
  const bubbleTime=elapsed%5,show=!reduce?.matches&&bubbleTime<2.9&&root.clientHeight>310&&!document.querySelector('dialog[open]');
  if(show){
   const head=avatar.root.position.clone();head.y+=1.75;head.project(camera);
   const narrow=camera.aspect<.85;const x=Math.max(16,Math.min(84,(head.x*.5+.5)*100+(narrow?20:12))),y=Math.max(22,Math.min(narrow?80:72,(.5-head.y*.5)*100-5));
   bubble.style.left=x+'%';bubble.style.top=y+'%';bubble.textContent=invitations[pose.bubble];bubble.hidden=false;
  }else bubble.hidden=true;
  if(root.dataset.gameReady!=='true'){root.dataset.gameReady='true';delete root.dataset.gameFallback;}
 }
 function resize(){
  if(!root||!renderer||!camera||failed||disposed)return;
  const w=Math.max(1,root.clientWidth),h=Math.max(1,root.clientHeight);
  if(w<2||h<2)return;
  camera.aspect=w/h;camera.fov=w/h<.85?74:60;camera.updateProjectionMatrix();
  renderer.setPixelRatio(Math.min(window.devicePixelRatio||1,w<650?1:1.35));
  renderer.setSize(w,h,false);
  try{render(0);}catch{fail();}
 }
 function tick(ts:number){
  frame=0;if(!active())return;
  if(last===0||ts-last>=33){
   const dt=last?Math.min(.1,(ts-last)/1000):0;last=ts;elapsed+=dt;
   try{render(dt);}catch{fail();return;}
  }
  if(active())frame=requestAnimationFrame(tick);
 }
 function sync(){
  stop();if(!renderer||failed||disposed)return;
  if(active()){frame=requestAnimationFrame(tick);}else if(reduce?.matches&&visible&&!document.hidden){
   // A resting front-facing avatar, no moving cloud/bubble, one static frame.
   elapsed=0;try{render(0);}catch{fail();}
  }else bubble.hidden=true;
 }
 try{
  const engine=await loadCityEngine();if(disposed)return cleanup;
  scene=new engine.Scene();
  renderer=new engine.WebGLRenderer({canvas,alpha:false,antialias:window.innerWidth>=700,powerPreference:'low-power'});
  renderer.outputColorSpace=engine.SRGBColorSpace;renderer.toneMapping=0;
  world=engine.createCityWorld(scene);localTime=engine.createLocalTime(scene,{autoUpdate:false});tower=engine.createClockTower(scene);
  // Decorative exterior only: do not create an office/class/library interior.
  applyCityPalette(scene,world,tower,[],localTime);
  for(const portal of world.portals)world.setHouseState(portal.id,'locked');
  try{park=createCityPark(scene,world);}catch{park=null;}
  avatar=engine.makeAvatar('female');scene.add(avatar.root);
  camera=new engine.PerspectiveCamera(60,1,.07,110);
  reduce=window.matchMedia('(prefers-reduced-motion: reduce)');
  canvas.addEventListener('webglcontextlost',onContextLost,{once:true});
  document.addEventListener('visibilitychange',sync);window.addEventListener('resize',resize);window.addEventListener('pagehide',cleanup,{once:true});
  if(reduce.addEventListener)reduce.addEventListener('change',sync);else reduce.addListener?.(sync);
  if(typeof ResizeObserver==='function'){resizer=new ResizeObserver(resize);resizer.observe(root);}
  if(typeof IntersectionObserver==='function'){observer=new IntersectionObserver(entries=>{visible=entries.some(e=>e.isIntersecting);sync();},{threshold:.01});observer.observe(root);}
  // Stop the GPU while the actual registration dialog is visible.
  if(typeof MutationObserver==='function'){modalObserver=new MutationObserver(sync);for(const dialog of document.querySelectorAll('dialog'))modalObserver.observe(dialog,{attributes:true,attributeFilter:['open']});}
  resize();sync();
 }catch{fail();}
 return cleanup;
}
void initContestGameHero();
