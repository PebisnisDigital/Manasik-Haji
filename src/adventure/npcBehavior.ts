import {walkGroundTowards,type GroundPoint,type SolidBody} from '../sim/GroundCollision.ts';
import {serveQueue,type QueueTicket} from '../queueTicket.ts';

export function advanceQueueClock(clock:number,dt:number,period:number,ticket:QueueTicket|null){
 const previous=Math.floor(clock/period);
 const next=clock+(ticket?.ahead===0?0:Number.isFinite(dt)?Math.max(0,Math.min(dt,.08)):0);
 const cycle=Math.floor(next/period);
 return {clock:next,cycle,completed:cycle-previous,ticket:ticket&&cycle>previous?serveQueue(ticket):ticket};
}

/** Roaming NPCs yield to the player; after prolonged obstruction try the next waypoint.
 * Only ordinary collision-resolved travel is allowed. */
export function stepRoamingNpc(n:GroundPoint&{index:number;blockedFor:number},route:readonly number[],dt:number,bodies:readonly SolidBody[],walkable:(x:number,z:number)=>boolean){
 const count=Math.floor(route.length/2),step=Number.isFinite(dt)?Math.max(0,Math.min(dt,.1)):0;
 if(!count||step===0)return {...n,travel:0,yaw:null as number|null};
 let index=n.index%count,blockedFor=n.blockedFor;
 const goal={x:route[index*2],z:route[index*2+1]},distance=Math.hypot(goal.x-n.x,goal.z-n.z);
 if(distance<.15)return {...n,index:(index+1)%count,blockedFor:0,travel:0,yaw:null as number|null};
 const desired=Math.min(distance,step*.75),moved=walkGroundTowards(n,goal,desired,bodies,walkable);
 const travel=Math.hypot(moved.x-n.x,moved.z-n.z);
 blockedFor=travel<desired*.25?blockedFor+step:0;
 if(blockedFor>=3){index=(index+1)%count;blockedFor=0;}
 return {x:moved.x,z:moved.z,index,blockedFor,travel,yaw:travel>1e-5?Math.atan2(moved.x-n.x,moved.z-n.z):null};
}
export function guardQueueMessage(phase:string,name:string,ahead:number|null,souvenir=false,bonusReady=false){
 if(souvenir)return bonusReady?'Oleh-oleh siap diambil':'Periksa 12 bintang';
 if(ahead===0)return 'Giliran Anda';
 if(ahead!==null)return ahead+' orang di depan';
 if(phase==='check')return 'Periksa progres…';
 if(phase==='allow')return 'Silakan masuk, '+name.split(' ')[0];
 return 'Silakan ikut antrean';
}
