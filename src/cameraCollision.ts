import * as THREE from 'three';

/** Limit a camera boom to the segment before the first solid obstacle.
 * Reuse scratch vectors: no per-blocker allocations in the render loop. */
export function createCameraCollision(blockers:readonly THREE.Box3[],margin=.18){
 const direction=new THREE.Vector3(),ray=new THREE.Ray(),hit=new THREE.Vector3(),expanded=new THREE.Box3();
 return (pivot:THREE.Vector3,position:THREE.Vector3)=>{
  direction.copy(position).sub(pivot);
  const distance=direction.length();
  if(!Number.isFinite(distance)||distance<1e-8)return position.copy(pivot);
  direction.multiplyScalar(1/distance);ray.set(pivot,direction);
  let allowed=distance;
  for(const box of blockers){
   expanded.copy(box).expandByScalar(margin);
   // During scripted door transitions a pivot may overlap a building proxy.
   // Collapse the boom rather than pushing the camera farther into the wall.
   if(expanded.containsPoint(pivot)){allowed=0;break;}
   if(ray.intersectBox(expanded,hit)){
    const d=hit.distanceTo(pivot);
    if(d<=distance)allowed=Math.min(allowed,Math.max(0,d-.06));
   }
  }
  return position.copy(pivot).addScaledVector(direction,allowed);
 };
}
export function cameraEase(rate:number,dt:number){
 return Number.isFinite(dt)&&dt>0?1-Math.exp(-rate*Math.min(dt,.1)):0;
}
