import {Box3,Matrix4,Raycaster,Vector2,Vector3} from 'three';
import type * as THREE from 'three';
import type {CityPlayer,CityPortal} from './cityEngine.ts';
import {cinemaFloorHeight,type CinemaSeat} from './cityCinemaGeometry.ts';
import './citySeats.css';

type Options={host:HTMLElement;canvas:HTMLCanvasElement;scene:THREE.Scene;camera:THREE.PerspectiveCamera;player:CityPlayer;route:(seat:CinemaSeat)=>boolean;cancelRoute:()=>void};
/** Fit the full physical 16:9 screen inside either portrait or landscape.
 * This uses the actual camera-space corners, not CSS scaling or a video overlay.
 */
export function frameCinemaView(camera:THREE.PerspectiveCamera,portal:CityPortal,baseFov:number):void{
 const yaw=portal.rotationY,front=new Vector3(-Math.sin(yaw),0,-Math.cos(yaw)),right=new Vector3(Math.cos(yaw),0,-Math.sin(yaw));
 const screen=portal.interiorOrigin.clone().addScaledVector(front,portal.depth/2-.477);screen.y=portal.interiorOrigin.y+2.12;
 const height=Math.min(3.96,(portal.width-2.27)/(16/9)),width=height*16/9;
 camera.lookAt(screen);camera.updateMatrixWorld(true);
 let tangent=0;
 for(const x of [-1,1])for(const y of [-1,1]){
  const p=screen.clone().addScaledVector(right,x*width/2);p.y+=y*height/2;p.applyMatrix4(camera.matrixWorldInverse);
  if(p.z>=-.01)continue;
  tangent=Math.max(tangent,Math.abs(p.x/p.z)/Math.max(.1,camera.aspect),Math.abs(p.y/p.z));
 }
 const required=2*Math.atan(tangent*1.08*Math.max(1,camera.zoom))*180/Math.PI;
 camera.fov=Math.max(baseFov,Math.min(156,required));camera.updateProjectionMatrix();
}
const horizontalDistance=(a:THREE.Vector3,b:THREE.Vector3)=>Math.hypot(a.x-b.x,a.z-b.z);
export function seatLabel(id:string){return 'Kursi '+id.replace(/^seat[-_:]/i,'');}
type Pose={root:THREE.Group;body:THREE.Group;position:THREE.Vector3;rotation:number;bodyY:number;legs:{object:THREE.Group;x:number}[];arms:{object:THREE.Group;x:number}[];shadow:{object:THREE.Object3D;visible:boolean}[];geometry:{mesh:THREE.Mesh;original:THREE.BufferGeometry;bent:THREE.BufferGeometry}[]};

/** Bend the existing avatar meshes around their hip and knee pivots; no duplicate avatar or false progress. */
function seatPose(scene:THREE.Scene,player:CityPlayer,seat:CinemaSeat):Pose|null{
 const holder=scene.children.find(child=>child.position===player.position);
 const root=holder?.children[0] as THREE.Group|undefined;
 const body=root?.children[0] as THREE.Group|undefined;
 if(!root||!body)return null;
 const legs=body.children.filter(child=>(child as THREE.Group).isGroup&&child.position.y>.8&&child.position.y<1) as THREE.Group[];
 if(legs.length!==2)return null;
 const pose:Pose={root,body,position:root.position.clone(),rotation:body.rotation.y,bodyY:body.position.y,legs:[],arms:[],shadow:[],geometry:[]};
 try{
  body.position.y=0;
  for(const leg of legs){pose.legs.push({object:leg,x:leg.rotation.x});leg.rotation.x=0;}
  root.updateMatrixWorld(true);
  for(const leg of legs){
   const inverseLeg=new Matrix4().copy(leg.matrixWorld).invert();
   leg.traverse(obj=>{
    const mesh=obj as THREE.Mesh;
    if(!mesh.isMesh||!mesh.geometry?.getAttribute('position'))return;
    const original=mesh.geometry,bent=original.clone(),p=bent.getAttribute('position');
    const toLeg=new Matrix4().multiplyMatrices(inverseLeg,mesh.matrixWorld),fromLeg=toLeg.clone().invert(),v=new Vector3();
    for(let i=0;i<p.count;i++){
     v.fromBufferAttribute(p,i).applyMatrix4(toLeg);
     const down=Math.max(0,-v.y),knee=.39,upper=Math.min(knee,down),lower=Math.max(0,down-knee);
     v.y=-upper*.19-lower*.88+(v.y>0?v.y:0);
     v.z-=upper*.95+lower*.10;
     v.applyMatrix4(fromLeg);p.setXYZ(i,v.x,v.y,v.z);
    }
    p.needsUpdate=true;bent.computeVertexNormals();bent.computeBoundingBox();bent.computeBoundingSphere();
    pose.geometry.push({mesh,original,bent});mesh.geometry=bent;
   });
  }
  for(const child of body.children){if((child as THREE.Group).isGroup&&child.position.y>1.3&&child.position.y<1.5){pose.arms.push({object:child as THREE.Group,x:child.rotation.x});child.rotation.x=.55;}}
  for(const child of root.children){if(child!==body){pose.shadow.push({object:child,visible:child.visible});child.visible=false;}}
  body.rotation.y=seat.yaw;
  // The standing torso extends below the hip, so align its base with the upholstery.
  root.position.set(seat.position.x-player.position.x,seat.position.y-player.position.y-(player.character==='female'?.65:.82),seat.position.z-player.position.z);
  root.updateMatrixWorld(true);return pose;
 }catch{restorePose(pose);return null;}
}
function restorePose(pose:Pose){
 for(const {mesh,original,bent} of pose.geometry){mesh.geometry=original;bent.dispose();}
 for(const {object,x} of [...pose.arms,...pose.legs])object.rotation.x=x;
 pose.body.position.y=pose.bodyY;
 for(const {object,visible} of pose.shadow)object.visible=visible;
 pose.root.position.copy(pose.position);pose.body.rotation.y=pose.rotation;pose.root.updateMatrixWorld(true);
}

export function createCinemaSeats(options:Options){
 const {host,canvas,scene,camera,player,route,cancelRoute}=options;
 let seats:CinemaSeat[]=[],portal:CityPortal|null=null,pending:CinemaSeat|null=null,seated:CinemaSeat|null=null,pose:Pose|null=null;
 let lastCharacter=player.character,down:Vector2|null=null,entryFocus=false;
 const baseFov=()=>camera.aspect<.85?88:74;
 function stopEntryFocus(){if(entryFocus){entryFocus=false;camera.fov=baseFov();camera.updateProjectionMatrix();}}
 const view=document.createElement('div');view.className='cinema-seat-tools';view.hidden=true;
 const label=document.createElement('label');label.className='cinema-seat-label';label.textContent='Kursi';
 const select=document.createElement('select');select.id='cinema-seat-select';select.setAttribute('aria-label','Pilih kursi bioskop');label.append(select);
 const button=document.createElement('button');button.type='button';button.textContent='Duduk';
 const message=document.createElement('small');message.setAttribute('role','status');
 view.append(label,button,message);host.append(view);
 const ray=new Raycaster(),hit=new Vector3(),pointer=new Vector2(),box=new Box3();
 function status(text:string){message.textContent=text;message.hidden=!text;}
 function stand(){stopEntryFocus();if(pose){restorePose(pose);pose=null;}if(seated){camera.fov=baseFov();camera.updateProjectionMatrix();}seated=null;button.textContent='Duduk';select.disabled=false;canvas.dataset.cinemaSeat='';}
 function cancel(){if(pending){pending=null;cancelRoute();button.textContent='Duduk';status('');}}
 function choose(seat:CinemaSeat){
  if(!portal||!seats.includes(seat))return false;
  if(seated?.id===seat.id)return true;
  stand();cancel();select.value=seat.id;pending=seat;
  if(horizontalDistance(player.position,seat.approach)<=.26){sit(seat);return true;}
  button.textContent='Batal';status('Menuju '+seatLabel(seat.id).toLowerCase());
  if(!route(seat)){pending=null;button.textContent='Duduk';status('Belum dapat menuju kursi. Dekati lorong.');return false;}
  return true;
 }
 function sit(seat:CinemaSeat){
  pending=null;cancelRoute();player.stop();player.clearRoute();
  pose=seatPose(scene,player,seat);
  if(!pose){button.textContent='Duduk';status('Kursi belum dapat digunakan.');return;}
  seated=seat;lastCharacter=player.character;button.textContent='Berdiri';select.disabled=true;status('');
  canvas.dataset.cinemaSeat=seat.id;
  canvas.focus({preventScroll:true});
 }
 function setRoom(next:CityPortal|null,nextSeats:CinemaSeat[]=[]){
  if(portal?.id===next?.id)return;
  cancel();stand();portal=next;seats=next?nextSeats:[];entryFocus=!!next&&seats.length>0;
  select.replaceChildren();
  for(const seat of seats){const option=document.createElement('option');option.value=seat.id;option.textContent=seatLabel(seat.id);select.append(option);}
  if(seats.length){const nearest=[...seats].sort((a,b)=>horizontalDistance(player.position,a.approach)-horizontalDistance(player.position,b.approach))[0];select.value=nearest.id;}
  view.hidden=!portal||!seats.length;status('');
 }
 button.onclick=()=>{if(seated){stand();return;}if(pending){cancel();return;}const seat=seats.find(s=>s.id===select.value);if(seat)choose(seat);};
 function key(event:KeyboardEvent){
  if(!portal||event.altKey||event.ctrlKey||event.metaKey||event.target instanceof Element&&event.target.closest('input,select,textarea,[contenteditable],dialog'))return;
  if(document.querySelector('dialog[open]'))return;
  if(['w','a','s','d','arrowup','arrowdown','arrowleft','arrowright'].includes(event.key.toLowerCase())){cancel();stand();}
  else if(event.key.toLowerCase()==='e'||event.key===' '){if(event.target instanceof Element&&event.target.closest('button'))return;if(seated){event.preventDefault();event.stopImmediatePropagation();stand();return;}if(pending||view.contains(document.activeElement))return;if(horizontalDistance(player.position,seats.find(s=>s.id===select.value)?.approach??player.position)>.9)return;const seat=seats.find(s=>s.id===select.value);if(seat){event.preventDefault();event.stopImmediatePropagation();choose(seat);}}
 }
 function touchWalk(){if(portal){cancel();stand();}}
 function pointerDown(event:PointerEvent){if(!portal||event.button!==0)return;down=new Vector2(event.clientX,event.clientY);}
 function pointerUp(event:PointerEvent){
  if(!portal||!down)return;const start=down;down=null;
  if(Math.hypot(event.clientX-start.x,event.clientY-start.y)>6){stopEntryFocus();return;}
  if(seated){event.stopImmediatePropagation();event.preventDefault();return;}
  const rect=canvas.getBoundingClientRect();if(!rect.width||!rect.height)return;pointer.set((event.clientX-rect.left)/rect.width*2-1,-((event.clientY-rect.top)/rect.height*2-1));
  ray.setFromCamera(pointer,camera);
  let chosen:CinemaSeat|null=null,distance=Infinity;
  for(const seat of seats){
   box.min.set(seat.position.x-.31,seat.position.y-.12,seat.position.z-.31);box.max.set(seat.position.x+.31,seat.position.y+.67,seat.position.z+.31);
   if(ray.ray.intersectBox(box,hit)){const d=ray.ray.origin.distanceTo(hit);if(d<distance){distance=d;chosen=seat;}}
  }
  if(chosen){event.stopImmediatePropagation();event.preventDefault();choose(chosen);}else {cancel();stopEntryFocus();}
 }
 function pointerCancel(){down=null;}
 window.addEventListener('keydown',key,true);
 const joystick=host.querySelector('#walk-joystick')??document.getElementById('walk-joystick');
 joystick?.addEventListener('pointerdown',touchWalk,true);
 const lookJoystick=host.querySelector('#look-joystick')??document.getElementById('look-joystick');
 lookJoystick?.addEventListener('pointerdown',stopEntryFocus,true);
 canvas.addEventListener('pointerdown',pointerDown,true);canvas.addEventListener('pointerup',pointerUp,true);canvas.addEventListener('pointercancel',pointerCancel,true);
 return {
  setRoom,stand, cancel,
  get isSeated(){return !!seated;},
  /** Runs before renderer; regular route updates pause ONLY while actually sitting. */
  update(){
   if(!portal)return;
   if(pending&&horizontalDistance(player.position,pending.approach)<=.29)sit(pending);
   if(!seated){
    if(entryFocus){
     // As the player crosses the rear gate, look into the auditorium instead
     // of toward the cover/facade. This view tracks the real walking avatar.
     const forward=new Vector3(-Math.sin(portal.rotationY),0,-Math.cos(portal.rotationY));
     const holder=scene.children.find(child=>child.position===player.position);
     const body=holder?.children[0]?.children[0];if(body)body.rotation.y=portal.rotationY;
     camera.position.copy(player.position).addScaledVector(forward,-.48);
     camera.position.x=Math.max(portal.bounds.min.x+.16,Math.min(portal.bounds.max.x-.16,camera.position.x));
     camera.position.z=Math.max(portal.bounds.min.z+.16,Math.min(portal.bounds.max.z-.16,camera.position.z));
     camera.position.y=cinemaFloorHeight(portal,player.position.x,player.position.z)+2.07;
     camera.position.y=Math.min(camera.position.y,portal.bounds.max.y-.12);
     frameCinemaView(camera,portal,baseFov());
    }
    return;
   }
   if(lastCharacter!==player.character){if(pose){restorePose(pose);pose=null;}pose=seatPose(scene,player,seated);lastCharacter=player.character;if(!pose){stand();return;}}
   // Actual eye-height seating camera, slightly ahead of the face, directed at the physical screen.
   const forward=new Vector3(-Math.sin(seated.yaw),0,-Math.cos(seated.yaw));
   camera.position.copy(seated.position).addScaledVector(forward,.19);camera.position.y+=1.03;
   frameCinemaView(camera,portal,baseFov());
  },
  dispose(){cancel();stand();setRoom(null);window.removeEventListener('keydown',key,true);joystick?.removeEventListener('pointerdown',touchWalk,true);lookJoystick?.removeEventListener('pointerdown',stopEntryFocus,true);canvas.removeEventListener('pointerdown',pointerDown,true);canvas.removeEventListener('pointerup',pointerUp,true);canvas.removeEventListener('pointercancel',pointerCancel,true);view.remove();}
 };
}
