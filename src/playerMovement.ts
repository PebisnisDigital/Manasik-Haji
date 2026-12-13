/** Shared radial input and frame-rate independent manual locomotion. */
export type MoveVector={x:number;z:number};
export function stickVector(x:number,y:number,dead=.14):{x:number;y:number}{
 if(!Number.isFinite(x)||!Number.isFinite(y))return {x:0,y:0};
 const d=Math.max(0,Math.min(.95,Number.isFinite(dead)?dead:.14)),m=Math.hypot(x,y);
 if(m<=d)return {x:0,y:0};
 const scale=(Math.min(1,m)-d)/(1-d)/m;
 return {x:x*scale,y:y*scale};
}
/** Camera forward is +Z at yaw zero; screen right is -X. */
export function cameraMove(forward:number,right:number,yaw:number):MoveVector{
 if(![forward,right,yaw].every(Number.isFinite))return {x:0,z:0};
 const length=Math.max(1,Math.hypot(forward,right));
 return {x:(Math.sin(yaw)*forward-Math.cos(yaw)*right)/length,z:(Math.cos(yaw)*forward+Math.sin(yaw)*right)/length};
}
/** Short acceleration ramp, but releasing or blocking input stops immediately. */
export function stepManualVelocity(previous:MoveVector,wish:MoveVector,dt:number,active=true):MoveVector{
 if(!active||!Number.isFinite(dt)||dt<=0||![wish.x,wish.z,previous.x,previous.z].every(Number.isFinite)||Math.hypot(wish.x,wish.z)<1e-6)return {x:0,z:0};
 const limit=Math.hypot(wish.x,wish.z);
 const a=1-Math.exp(-18*Math.min(dt,.1));
 const x=previous.x+(wish.x-previous.x)*a,z=previous.z+(wish.z-previous.z)*a;
 // No residual travel against a new direction after a sharp reversal.
 if(x*wish.x+z*wish.z<=0)return {x:wish.x*a,z:wish.z*a};
 const scale=Math.min(1,limit/Math.max(1e-9,Math.hypot(x,z)));
 return {x:x*scale,z:z*scale};
}
