import type * as THREE from 'three';
export type CityCharacter = 'male'|'female';
export type CityHouseState = 'locked'|'available'|'complete';
export interface CityBounds {minX:number;maxX:number;minZ:number;maxZ:number}
export interface CityEntrance {id:string;label:string;position:THREE.Vector3}
export interface CityPortal {
  id:string;inside:THREE.Vector3;outside:THREE.Vector3;bounds:THREE.Box3;
  rotationY:number;interiorOrigin:THREE.Vector3;width:number;depth:number;threshold:THREE.Vector3;
}
export interface CityRoom {
  id:string;number:string;title:string;short:string;kind:'office'|'class'|'manasik'|'library';
}
export interface CityWorld {
  entrances:CityEntrance[];colliders:THREE.Box3[];cameraColliders:THREE.Box3[];
  portals:CityPortal[];bounds:CityBounds;spawn:THREE.Vector3;
  setIndoor(id:string|null):void;setHouseState(id:string,state:CityHouseState):void;dispose():void;
}
export interface CityPlayerOptions {
  scene:THREE.Scene;camera:THREE.PerspectiveCamera;canvas:HTMLElement;
  spawn:THREE.Vector3;colliders:THREE.Box3[];cameraColliders?:THREE.Box3[];
  entrances:CityEntrance[];bounds?:CityBounds;character?:CityCharacter;indoor?:boolean;
  joystick?:HTMLElement;lookJoystick?:HTMLElement;arrivalRadius?:(id:string)=>number;
  onNear?:(entry:CityEntrance|null)=>void;onEnter?:(entry:CityEntrance)=>void;onRoute?:(id:string|null)=>void;
}
export interface CityPlayer {
  update(dt:number):void;goTo(id:string):boolean;interact():boolean;reset():void;destroy():void;
  readonly position:THREE.Vector3;readonly nearest:CityEntrance|null;readonly character:CityCharacter;
  setCharacter(character:CityCharacter):void;clearRoute():void;stop():void;
  setCameraSettings(settings?:{sensitivity?:number;zoom?:number}):void;
  readonly cameraSettings:{sensitivity:number;zoom:number};recenterCamera():void;
  setIndoor(indoor:boolean,region?:number|{rotationY:number;bounds:THREE.Box3}):void;
}
export interface CityInterior {group:THREE.Group;entrances:CityEntrance[];colliders:THREE.Box3[];dispose():void}
export interface CityClockTower {update(date:Date):void;colliders:THREE.Box3[];dispose():void}
export interface CityLocalTime {
  update(dt?:number,date?:Date,cameraPosition?:THREE.Vector3):void;setIndoor(indoor:boolean):void;
  readonly snapshot:{phase:string;time:string;date:string;minutes:number};dispose():void;
}
export interface CityAvatar {root:THREE.Group;body:THREE.Group;arms:THREE.Group[];legs:THREE.Group[]}
export interface CityEngine {
  Scene:typeof THREE.Scene;WebGLRenderer:typeof THREE.WebGLRenderer;PerspectiveCamera:typeof THREE.PerspectiveCamera;
  Vector3:typeof THREE.Vector3;Box3:typeof THREE.Box3;HemisphereLight:typeof THREE.HemisphereLight;
  DirectionalLight:typeof THREE.DirectionalLight;MathUtils:typeof THREE.MathUtils;SRGBColorSpace:typeof THREE.SRGBColorSpace;
  createCityWorld(scene:THREE.Scene):CityWorld;createClockTower(scene:THREE.Scene):CityClockTower;
  createLocalTime(scene:THREE.Scene,options?:{clock?:()=>Date;autoUpdate?:boolean}):CityLocalTime;
  createCityPlayer(options:CityPlayerOptions):CityPlayer;
  createCityInterior(room:CityRoom,origin:THREE.Vector3,yaw:number,size?:{width:number;depth:number}):CityInterior;
  makeAvatar(character:CityCharacter):CityAvatar;
}
let enginePromise:Promise<CityEngine>|undefined;
export function loadCityEngine():Promise<CityEngine> {
  if(!enginePromise){
    const url='/member-city-assets/approved-engine.mjs';
    enginePromise=import(/* @vite-ignore */ url).then(module=>{
      for(const name of ['createCityWorld','createCityPlayer','createCityInterior','createClockTower','createLocalTime','makeAvatar','Scene','WebGLRenderer','PerspectiveCamera','Vector3','Box3','HemisphereLight','DirectionalLight']){
        if(typeof module[name]!=='function')throw new Error('Approved visual engine unavailable: '+name);
      }
      return module as CityEngine;
    }).catch(error=>{enginePromise=undefined;throw error;});
  }
  return enginePromise;
}
