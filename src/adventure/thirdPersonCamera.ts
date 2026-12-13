import {cameraPrefs,cameraRevision,cameraDistance} from '../gameplayCamera.ts';
import * as THREE from 'three';
import {createCameraCollision,cameraEase} from '../cameraCollision.ts';
export const followAlpha=(rate:number,dt:number)=>1-Math.exp(-rate*Math.max(0,dt));
export class ThirdPersonCamera {
  pitch=.29;
  framing={distance:7.2,height:1.65,side:.48,lead:1.1};
  private initialized=false;private settingsRevision=-1;private previousFirst=false;
  private focus=new THREE.Vector3();private desired=new THREE.Vector3();
  private constrain:ReturnType<typeof createCameraCollision>;
  constructor(private camera:THREE.PerspectiveCamera,blockers:readonly THREE.Box3[]=[]){this.constrain=createCameraCollision(blockers,.24);}
  orbitPitch(dy:number){if(Number.isFinite(dy))this.pitch=THREE.MathUtils.clamp(this.pitch+dy*.003,.045,.75);}
  reset(){this.initialized=false;this.pitch=cameraPrefs.pitch;this.settingsRevision=-1;}
  update(x:number,z:number,yaw:number,dt:number,settings?:{indoor?:boolean;vehicle?:boolean;eye?:number}){
    const first=!!settings&&!settings.vehicle&&cameraPrefs.mode==='first';
    if(settings&&this.settingsRevision!==cameraRevision){this.pitch=cameraPrefs.pitch;this.settingsRevision=cameraRevision;this.initialized=false;}
    if(first!==this.previousFirst){this.initialized=false;this.previousFirst=first;}
    if(first){const eye=settings?.eye??1.62;this.camera.position.set(x,eye,z);this.focus.set(x+Math.sin(yaw)*5,eye-Math.tan(this.pitch-.19)*5,z+Math.cos(yaw)*5);this.camera.lookAt(this.focus);this.camera.updateMatrixWorld();return;}
    this.focus.set(x,this.framing.height,z);
    const {side,height,lead}=this.framing;const distance=settings&&!settings.vehicle?cameraDistance(!!settings.indoor):this.framing.distance;
    this.desired.set(x-Math.sin(yaw)*Math.cos(this.pitch)*distance-Math.cos(yaw)*side,
      height+Math.sin(this.pitch)*distance,z-Math.cos(yaw)*Math.cos(this.pitch)*distance+Math.sin(yaw)*side);
    this.constrain(this.focus,this.desired);
    if(!this.initialized){this.camera.position.copy(this.desired);this.initialized=true;}
    else this.camera.position.lerp(this.desired,cameraEase(7,dt));
    // Recheck the smoothed position, so an orbit cannot cut across a wall corner.
    this.constrain(this.focus,this.camera.position);
    this.focus.x+=Math.sin(yaw)*lead;this.focus.z+=Math.cos(yaw)*lead;
    if(this.camera.position.distanceToSquared(this.focus)>1e-8)this.camera.lookAt(this.focus);this.camera.updateMatrixWorld();
  }
}
