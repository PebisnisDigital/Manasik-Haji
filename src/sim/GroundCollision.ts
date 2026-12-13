/** Ground-plane character physics. Kinematic discs, swept substeps and wall sliding.
 * Scripted animation/ritual counters remain independent. All dimensions are metres.
 */
export type GroundPoint={x:number;z:number};
export type SolidBody=GroundPoint&{radius?:number};
export const HUMAN_RADIUS=.32;
const sq=(x:number)=>x*x;
export function clearGroundPoint(p:GroundPoint,bodies:readonly SolidBody[],radius=HUMAN_RADIUS){return Number.isFinite(p.x)&&Number.isFinite(p.z)&&bodies.every(b=>sq(p.x-b.x)+sq(p.z-b.z)>=sq(radius+(b.radius??HUMAN_RADIUS))-1e-8);}
/** Recover only to the last verified nearby position, never across a new wall or into another body. */
export function recoverLocalGround(current:GroundPoint,last:GroundPoint|null,bodies:readonly SolidBody[],walkable:(x:number,z:number)=>boolean,maxDistance=.8):GroundPoint|null{
 if(!last||!Number.isFinite(current.x)||!Number.isFinite(current.z)||Math.hypot(last.x-current.x,last.z-current.z)>maxDistance||!walkable(last.x,last.z)||!clearGroundPoint(last,bodies))return null;
 if(walkable(current.x,current.z)&&clearGroundPoint(current,bodies))return null;
 const dx=last.x-current.x,dz=last.z-current.z,steps=Math.max(1,Math.ceil(Math.hypot(dx,dz)/.06));let reachedClear=walkable(current.x,current.z);
 for(let i=1;i<=steps;i++){const clear=walkable(current.x+dx*i/steps,current.z+dz*i/steps);if(reachedClear&&!clear)return null;if(clear)reachedClear=true;}
 return {...last};
}
/** Check short route segments, not only endpoints. */
export function clearGroundSegment(from:GroundPoint,to:GroundPoint,walkable:(x:number,z:number)=>boolean){const d=Math.hypot(to.x-from.x,to.z-from.z);if(!Number.isFinite(d))return false;const steps=Math.max(1,Math.ceil(d/.06));for(let i=0;i<=steps;i++)if(!walkable(from.x+(to.x-from.x)*i/steps,from.z+(to.z-from.z)*i/steps))return false;return true;}
export function bodyClear(from:GroundPoint,to:GroundPoint,bodies:readonly SolidBody[],radius=HUMAN_RADIUS){
 for(const b of bodies){const limit=radius+(b.radius??HUMAN_RADIUS),after=sq(to.x-b.x)+sq(to.z-b.z);
  if(after>=limit*limit-1e-8)continue;
  // A pre-existing overlap can be escaped but never made deeper.
  const before=sq(from.x-b.x)+sq(from.z-b.z);
  if(after<before+1e-9)return false;
 }
 return true;
}
export function sweepGround(start:GroundPoint,target:GroundPoint,bodies:readonly SolidBody[],walkable:(x:number,z:number)=>boolean=()=>true,radius=HUMAN_RADIUS){
 let x=start.x,z=start.z,hit=false;
 const dx=target.x-x,dz=target.z-z,length=Math.hypot(dx,dz);
 if(!Number.isFinite(length)||length<1e-8)return {x,z,hit};
 const steps=Math.max(1,Math.ceil(length/.12)),sx=dx/steps,sz=dz/steps;
 const local=bodies.filter(b=>Math.abs(b.x-start.x)<=length+radius+(b.radius??HUMAN_RADIUS)&&Math.abs(b.z-start.z)<=length+radius+(b.radius??HUMAN_RADIUS));
 const ok=(a:number,b:number)=>walkable((x+a)/2,(z+b)/2)&&walkable(a,b)&&bodyClear({x,z},{x:(x+a)/2,z:(z+b)/2},local,radius)&&bodyClear({x:(x+a)/2,z:(z+b)/2},{x:a,z:b},local,radius);
 for(let i=0;i<steps;i++){if(ok(x+sx,z+sz)){x+=sx;z+=sz;continue;}
  hit=true;
  if(Math.abs(sx)>=Math.abs(sz)){if(Math.abs(sx)>1e-9&&ok(x+sx,z))x+=sx;if(Math.abs(sz)>1e-9&&ok(x,z+sz))z+=sz;}
  else{if(Math.abs(sz)>1e-9&&ok(x,z+sz))z+=sz;if(Math.abs(sx)>1e-9&&ok(x+sx,z))x+=sx;}
 }
 return {x,z,hit};
}
/** Scripted pedestrians yield on contact, then try going around if there is room. */
export function walkGroundTowards(start:GroundPoint,goal:GroundPoint,maxStep:number,bodies:readonly SolidBody[],
 walkable:(x:number,z:number)=>boolean=()=>true,radius=HUMAN_RADIUS,detour=true){
 const dx=goal.x-start.x,dz=goal.z-start.z,distance=Math.hypot(dx,dz);
 if(distance<=.025||maxStep<=0)return {x:start.x,z:start.z,hit:false,arrived:distance<=.025};
 const step=Math.min(distance,maxStep),x=dx/distance,z=dz/distance;
 const target={x:start.x+x*step,z:start.z+z*step};
 let moved=sweepGround(start,target,bodies,walkable,radius);
 // Near a waypoint stay on the assigned slot instead of oscillating around it.
 if(detour&&moved.hit&&distance>.65&&Math.hypot(moved.x-start.x,moved.z-start.z)<step*.3){
  for(const side of [1,-1]){
   const around=sweepGround(start,{x:start.x+(x*.22+z*side*.97)*step,z:start.z+(z*.22-x*side*.97)*step},bodies,walkable,radius);
   if(Math.hypot(around.x-start.x,around.z-start.z)>step*.4){moved=around;break;}
  }
 }
 return {...moved,arrived:Math.hypot(goal.x-moved.x,goal.z-moved.z)<=.025};
}
let lastContact=-Infinity;
/** One gentle notice per encounter window, never invalidate a ritual or reset progress. */
export function reportContact(hit:boolean){
 if(!hit||typeof document==='undefined')return;
 const now=performance.now();if(now-lastContact<2200)return;lastContact=now;
 document.dispatchEvent(new CustomEvent('simple-play-notice',{detail:'Jalan terhalang. Beri ruang dan lewat dengan tertib.'}));
}

/** Try both sides first, then nearby front/rear access; never relocate the vehicle. */
export function vehicleExitCandidates(v:GroundPoint&{yaw:number},halfWidth:number,halfLength:number):GroundPoint[]{
 const side=halfWidth+1.1,end=halfLength+1.1,c=Math.cos(v.yaw),s=Math.sin(v.yaw);
 return [[-side,0],[side,0],[-side,halfLength*.65],[side,halfLength*.65],[-side,-halfLength*.65],[side,-halfLength*.65],[0,-end],[0,end]].map(([a,b])=>({x:v.x+c*a+s*b,z:v.z-s*a+c*b}));
}
