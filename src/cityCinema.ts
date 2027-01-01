import type * as THREE from 'three';
import {AddEquation,CustomBlending,ZeroFactor} from 'three/src/constants.js';
import type {CityEngine,CityInterior,CityPortal} from './cityEngine.ts';
import {lessonExampleVideo,loadLessonVideo,type LessonVideo} from './cityBonus.ts';
import './cityCinema.css';
import {cinemaEmbedURL,connectCinemaAudio,type CinemaAudioOptions} from './cityCinemaAudio.ts';

export type ScreenPoint={x:number;y:number};
type Quad=[ScreenPoint,ScreenPoint,ScreenPoint,ScreenPoint];
/** CSS projective transform: logical rectangle → projected screen corners (TL, TR, BR, BL). */
export function screenHomography(points:Quad,width:number,height:number):number[]|null{
 if(!Number.isFinite(width)||!Number.isFinite(height)||width<=0||height<=0||points.some(p=>!Number.isFinite(p.x)||!Number.isFinite(p.y)))return null;
 const [p0,p1,p2,p3]=points;
 const dx1=p1.x-p2.x,dx2=p3.x-p2.x,dx3=p0.x-p1.x+p2.x-p3.x;
 const dy1=p1.y-p2.y,dy2=p3.y-p2.y,dy3=p0.y-p1.y+p2.y-p3.y;
 const determinant=dx1*dy2-dx2*dy1;
 if(Math.abs(determinant)<0.001)return null;
 const g=(dx3*dy2-dx2*dy3)/determinant,h=(dx1*dy3-dx3*dy1)/determinant;
 if([1,1+g,1+h,1+g+h].some(v=>v<=0.001))return null;
 const matrix=[
  (p1.x-p0.x+g*p1.x)/width,(p1.y-p0.y+g*p1.y)/width,0,g/width,
  (p3.x-p0.x+h*p3.x)/height,(p3.y-p0.y+h*p3.y)/height,0,h/height,
  0,0,1,0,p0.x,p0.y,0,1,
 ];
 return matrix.every(Number.isFinite)?matrix:null;
}

type ScreenMesh=THREE.Mesh<THREE.PlaneGeometry>;
/** Screen is the separate plane in each approved cinema mesh, not the merged wall or door placard. */
export function findCinemaScreen(interior:CityInterior,portal:CityPortal):ScreenMesh|null{
 const screen=interior.group.children.find(child=>{
  const mesh=child as ScreenMesh;
  return mesh.isMesh&&mesh.geometry?.type==='PlaneGeometry'&&mesh.userData.cityCinema16x9===true&&Math.abs(mesh.position.x)<0.001&&
   Math.abs(mesh.position.z-(-portal.depth/2+0.477))<0.005;
 });
 return (screen as ScreenMesh|undefined)??null;
}

export type CityCinema={update(camera:THREE.PerspectiveCamera):void;setVolume(value:number):void;dispose():void};
export function mountCityCinema(host:HTMLElement,engine:CityEngine,interior:CityInterior,portal:CityPortal,title:string,onControlMode?:()=>void,audioOptions:CinemaAudioOptions={volume:75},previewOnly=false):CityCinema|null{
 const found=findCinemaScreen(interior,portal),example=lessonExampleVideo(portal.id);
 if(!found||found.userData.cityCinema16x9!==true||!example)return null;
 const screen:ScreenMesh=found;
 const {width:worldWidth,height:worldHeight}=screen.geometry.parameters;
 // The 3D frame has been resized to 16:9; use native player dimensions without sidebars.
 const height=480,width=height*16/9;
 const originalMaterial=screen.material,originalOrder=screen.renderOrder;
 if(Array.isArray(originalMaterial))return null;
 // A depth-tested clear of RGBA, drawn after opaque world/characters. The DOM video
 // sits UNDER the WebGL canvas and is only visible through these screen pixels.
 const hole=originalMaterial.clone();hole.transparent=true;hole.depthTest=true;hole.depthWrite=false;hole.colorWrite=true;hole.opacity=1;hole.alphaTest=0;
 hole.blending=CustomBlending;hole.blendEquation=AddEquation;hole.blendSrc=ZeroFactor;hole.blendDst=ZeroFactor;
 hole.blendEquationAlpha=AddEquation;hole.blendSrcAlpha=ZeroFactor;hole.blendDstAlpha=ZeroFactor;
 const root=document.createElement('div');root.className='city-cinema-screen';root.dataset.room=portal.id;
 root.style.width=width+'px';root.style.height=height+'px';root.style.visibility='hidden';
 const iframe=document.createElement('iframe');iframe.title='Materi kelas AI — '+title;iframe.referrerPolicy='origin';
 iframe.allow='autoplay; encrypted-media; picture-in-picture; fullscreen';iframe.allowFullscreen=true;
 const label=document.createElement('span');label.className='city-cinema-label';label.textContent='MEMUAT MATERI KELAS';
 const fallback=document.createElement('a');fallback.className='city-cinema-fallback';fallback.textContent='Buka di YouTube';fallback.target='_blank';fallback.rel='noopener noreferrer';
 const toolbar=document.createElement('div');toolbar.className='city-cinema-toolbar';toolbar.hidden=true;
 const controls=document.createElement('button');controls.className='city-cinema-controls';controls.type='button';controls.textContent='Kontrol video';controls.setAttribute('aria-pressed','false');controls.disabled=true;
 const sound=document.createElement('button');sound.type='button';sound.className='city-cinema-controls city-cinema-audio';sound.setAttribute('aria-live','polite');sound.disabled=true;sound.textContent='Menyiapkan video…';
 fallback.hidden=true;toolbar.append(sound,controls,fallback);root.append(iframe,label);host.append(root,toolbar);
 let audio:ReturnType<typeof connectCinemaAudio>|null=null,currentVolume=audioOptions.volume;
 function prepareVideo(video:LessonVideo|null){
  if(disposed)return;
  if(!video){label.textContent='MATERI BELUM DAPAT DIMUAT · MASUK ULANG';sound.textContent='Video belum tersedia';return;}
  iframe.title=(video.example?'Video contoh — ':'Materi kelas AI — ')+title;
  iframe.src=cinemaEmbedURL(video.embed,window.location.origin);
  label.textContent=video.example?'VIDEO CONTOH':'MATERI KELAS AI';
  fallback.href=video.watch;controls.disabled=false;
  audio=connectCinemaAudio(iframe,sound,{...audioOptions,volume:currentVolume});
 }
 const canvas=host.querySelector<HTMLCanvasElement>('#city-canvas');
 let interactive=false;
 function setInteractive(enabled:boolean,restoreFocus=false){
  interactive=enabled;host.classList.toggle('city-cinema-interactive',enabled);controls.setAttribute('aria-pressed',String(enabled));
  controls.textContent=enabled?'Kembali bermain':'Kontrol video';fallback.hidden=!enabled;iframe.tabIndex=enabled?0:-1;
  if(enabled){onControlMode?.();iframe.focus();}
  else if(restoreFocus)canvas?.focus();
 }
 controls.onclick=()=>setInteractive(!interactive,true);
 iframe.tabIndex=-1;
 const corners=[
  new engine.Vector3(-worldWidth/2,worldHeight/2,0),
  new engine.Vector3(worldWidth/2,worldHeight/2,0),
  new engine.Vector3(worldWidth/2,-worldHeight/2,0),
  new engine.Vector3(-worldWidth/2,-worldHeight/2,0),
 ];
 const cameraPosition=new engine.Vector3(),worldCorner=new engine.Vector3(),face=new engine.Vector3();
 let disposed=false;
 // Admin preview retains the existing demo; approved members receive classes 1 through 5 from the gated API.
 if((portal.id==='ai01'||portal.id==='ai02'||portal.id==='ai03'||portal.id==='ai04'||portal.id==='ai05')&&!previewOnly)void loadLessonVideo(portal.id).then(prepareVideo);else prepareVideo(example);
 function setHole(active:boolean){
  screen.material=active?hole:originalMaterial;screen.renderOrder=active?10000:originalOrder;
 }
 const hide=()=>{root.style.visibility='hidden';toolbar.hidden=true;setHole(false);if(interactive)setInteractive(false,true);};
 function update(camera:THREE.PerspectiveCamera){
  if(disposed)return;
  const W=host.clientWidth,H=host.clientHeight;
  if(W<1||H<1){hide();return;}
  screen.updateWorldMatrix(true,false);camera.updateMatrixWorld();
  camera.getWorldPosition(cameraPosition);face.copy(cameraPosition);screen.worldToLocal(face);
  if(face.z<=camera.near){hide();return;}
  const points:ScreenPoint[]=[];
  for(const corner of corners){
   screen.localToWorld(worldCorner.copy(corner));
   worldCorner.project(camera);
   if(!Number.isFinite(worldCorner.z)||worldCorner.z<=-1||worldCorner.z>=1){hide();return;}
   points.push({x:(worldCorner.x+1)*W/2,y:(1-worldCorner.y)*H/2});
  }
  const xs=points.map(p=>p.x),ys=points.map(p=>p.y);
  if(Math.max(...xs)<0||Math.min(...xs)>W||Math.max(...ys)<0||Math.min(...ys)>H){hide();return;}
  // Guard against degenerate or near-plane projection, then use native perspective CSS.
  const matrix=screenHomography(points as Quad,width,height);
  if(!matrix){hide();return;}
  root.style.transform='matrix3d('+matrix.join(',')+')';root.style.visibility='visible';toolbar.hidden=false;
  setHole(true);
 }
 return {update,setVolume(value){currentVolume=value;audio?.setVolume(value);},dispose(){if(disposed)return;disposed=true;audio?.dispose();setHole(false);if(interactive)setInteractive(false,true);root.remove();toolbar.remove();hole.dispose();}};
}
