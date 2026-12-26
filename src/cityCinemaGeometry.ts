import type * as THREE from 'three';
import type {CityInterior,CityPortal} from './cityEngine.ts';

/** Physical 16:9 screen and matching frame within the approved auditorium.
 * The engine batches frame faces together with other furniture, so identify
 * the exact box triangles by their six original planes and endpoint vertices.
 * Never touch the original engine, walls, speakers, rows, signage or doors.
 */
const EPS=.003,OUTLINE=.018,RATIO=16/9;
type Pos=THREE.BufferAttribute|THREE.InterleavedBufferAttribute;
type Hit={position:Pos;geometry:THREE.BufferGeometry;start:number;outline:boolean};
function isFrameTriangle(pos:Pos,start:number,center:number[],half:number[],outset:number):boolean{
 const values=[0,1,2].map(i=>[pos.getX(start+i),pos.getY(start+i),pos.getZ(start+i)]);
 return [0,1,2].some(axis=>[-1,1].some(sign=>values.every(v=>v.every((value,k)=>{
  const delta=value-center[k];
  return k===axis?Math.abs(delta-sign*(half[k]+outset))<EPS:Math.abs(Math.abs(delta)-half[k])<EPS;
 }))));
}
export function resizeCinemaScreen(interior:CityInterior,portal:CityPortal):boolean{
 const screen=interior.group.children.find(child=>{
  const mesh=child as THREE.Mesh<THREE.PlaneGeometry>;
  return mesh.isMesh&&mesh.geometry?.type==='PlaneGeometry'&&Math.abs(mesh.position.x)<EPS&&Math.abs(mesh.position.y-2.25)<EPS&&
   Math.abs(mesh.position.z-(-portal.depth/2+.477))<.005&&Math.abs(mesh.geometry.parameters.height-2.15)<EPS;
 }) as THREE.Mesh<THREE.PlaneGeometry>|undefined;
 if(!screen)return false;
 if(screen.userData.cityCinema16x9===true)return true;
 const oldWidth=screen.geometry.parameters.width,height=screen.geometry.parameters.height;
 const oldFrameWidth=Math.min(7.15,portal.width-.99),width=height*RATIO,newFrameWidth=width+(oldFrameWidth-oldWidth);
 if(width>=oldWidth||newFrameWidth>=oldFrameWidth||newFrameWidth<=0)return false;
 const center=[0,2.25,-portal.depth/2+.395],half=[oldFrameWidth/2,2.35/2,.14/2];
 const hits:Hit[]=[];
 for(const child of interior.group.children){
  const mesh=child as THREE.Mesh;
  if(!mesh.isMesh||mesh===screen||mesh.geometry.index||mesh.geometry.type==='PlaneGeometry')continue;
  // Merged frame geometries have baked local transforms, not object transforms.
  if(mesh.position.lengthSq()>.00001||mesh.rotation.x||mesh.rotation.y||mesh.rotation.z||mesh.scale.x!==1||mesh.scale.y!==1||mesh.scale.z!==1)continue;
  const position=mesh.geometry.getAttribute('position');
  if(!position)continue;
  for(let i=0;i+2<position.count;i+=3){
   if(isFrameTriangle(position,i,center,half,0))hits.push({geometry:mesh.geometry,position,start:i,outline:false});
   else if(isFrameTriangle(position,i,center,half,OUTLINE))hits.push({geometry:mesh.geometry,position,start:i,outline:true});
  }
 }
 // Each rectangular box has 12 triangles. Abort if a future engine changes
 // the geometry, rather than accidentally reshaping nearby objects.
 if(hits.filter(h=>!h.outline).length!==12||hits.filter(h=>h.outline).length!==12)return false;
 const changed=new Set<THREE.BufferGeometry>();
 for(const h of hits){
  for(let i=h.start;i<h.start+3;i++){
   const x=h.position.getX(i),sign=x<0?-1:1;
   const extra=h.outline&&Math.abs(Math.abs(x)-half[0]-OUTLINE)<EPS?OUTLINE:0;
   h.position.setX(i,sign*(newFrameWidth/2+extra));
  }
  h.position.needsUpdate=true;changed.add(h.geometry);
 }
 for(const geometry of changed){geometry.computeBoundingBox();geometry.computeBoundingSphere();}
 screen.scale.x*=width/oldWidth;
 screen.userData.cityCinema16x9=true;
 return true;
}
