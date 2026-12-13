import type {Point} from './districtModel.ts';
import {followCityRoute} from './cityRouteFollow.ts';

export type NavigationCue={kind:'arrived'|'route'|'direct'|'searching'|'unavailable';text:string;distance:number;waypoint:Point|null};
export function directionText(p:Point,target:Point,yaw:number){
 const angle=Math.atan2(target.x-p.x,target.z-p.z)-yaw;
 const delta=Math.atan2(Math.sin(angle),Math.cos(angle));
 const abs=Math.abs(delta);
 if(abs<Math.PI/6)return 'Lurus';
 if(abs>Math.PI*5/6)return 'Putar balik';
 return delta>0?'Belok kiri':'Belok kanan';
}
export function navigationCue(p:Point,yaw:number,goal:Point,points:readonly Point[],clear:(a:Point,b:Point)=>boolean,pending:boolean):NavigationCue{
 const direct=Math.hypot(p.x-goal.x,p.z-goal.z);
 if(direct<=2&&clear(p,goal))return {kind:'arrived',text:'Pintu tujuan sudah dekat',distance:direct,waypoint:null};
 const follow=followCityRoute(p,points);
 const waypoint=follow.tail.find(q=>Math.hypot(q.x-p.x,q.z-p.z)>.75);
 if(waypoint&&follow.deviation<=4&&clear(p,waypoint))return {kind:'route',text:directionText(p,waypoint,yaw),distance:follow.remaining,waypoint};
 if(clear(p,goal))return {kind:'direct',text:directionText(p,goal,yaw),distance:direct,waypoint:goal};
 return {kind:pending?'searching':'unavailable',text:pending?'Mencari jalur…':'Jalur belum tersedia · buka peta',distance:direct,waypoint:null};
}
export function shouldRequestRoute(o:{worker:boolean;changed:boolean;forced:boolean;pending:boolean;elapsed:number;moved:number;deviation:number;hasRoute:boolean;usable:boolean}){
 if(!o.worker)return false;
 if(o.changed||o.forced)return true;
 if(o.pending)return o.elapsed>=8000;
 if(!o.hasRoute||!o.usable)return o.elapsed>=2500;
 return o.elapsed>=1600&&o.moved>3&&o.deviation>4;
}
