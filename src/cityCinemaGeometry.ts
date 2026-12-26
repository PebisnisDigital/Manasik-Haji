import type * as THREE from 'three';
import type {CityInterior,CityPortal,CityPlayer} from './cityEngine.ts';

/** Low-cost auditorium adaptation on the approved engine's native meshes.
 * Only class furniture is changed; office, library, game and exterior remain untouched.
 */
const EPS=.003,OUTLINE=.018,RATIO=16/9;
type Pos=THREE.BufferAttribute|THREE.InterleavedBufferAttribute;
type Hit={position:Pos;geometry:THREE.BufferGeometry;start:number;outline:boolean};
export type CinemaSeat={id:string;position:THREE.Vector3;approach:THREE.Vector3;yaw:number};
const HEIGHTS=[.10,.38,.66] as const;
function layout(portal:CityPortal){
 const u=portal.width/2-.25,d=portal.depth/2-.24;
 const oldCols=[1.09,1.77,2.45].map(x=>x*Math.max(.8,Math.min(1.2,u/3.5)));
 // One centered three-seat block leaves generous stairs and walking space on both sides.
 const cols=[-.86,0,.86];
 const rows=[-1.05,.35,1.75].map(z=>z*Math.max(.8,Math.min(1.27,d/3.9)));
 const edges=[rows[0]-.76,(rows[0]+rows[1])/2,(rows[1]+rows[2])/2,rows[2]+.75,d];
 return {u,d,cols,oldCols,rows,edges};
}
export function getCinemaSeats(interior:CityInterior,portal:CityPortal):CinemaSeat[]{
 const {cols,rows,edges}=layout(portal);
 if(!interior.group.userData.cityCinemaTheater)return [];
 return rows.flatMap((z,row)=>cols.map((x,col)=>{
  const position=portal.interiorOrigin.clone().set(x,.595+HEIGHTS[row],z);
  // Each front approach is a genuine walkable point between tiers (native player radius .34m).
  const approach=portal.interiorOrigin.clone().set(x,0,edges[row]+.035);
  return {id:`seat-${row+1}-${col+1}`,position:interior.group.localToWorld(position),approach:interior.group.localToWorld(approach),yaw:portal.rotationY};
 }));
}
/** Physical walking height. World x/z route collision remains unchanged. */
export function cinemaFloorHeight(portal:CityPortal,x:number,z:number):number {
 const dx=x-portal.interiorOrigin.x,dz=z-portal.interiorOrigin.z;
 const lx=dx*Math.cos(portal.rotationY)-dz*Math.sin(portal.rotationY),lz=dx*Math.sin(portal.rotationY)+dz*Math.cos(portal.rotationY);
 const {u,d,edges}=layout(portal);
 if(Math.abs(lx)>u||lz<edges[0]||lz>=d)return 0;
 if(lz<edges[1])return HEIGHTS[0];
 if(lz<edges[2])return HEIGHTS[1];
 if(lz<edges[3]||Math.abs(lx)>.72)return HEIGHTS[2];
 return HEIGHTS[2]*Math.max(0,Math.min(1,(d-lz)/(d-edges[3])));
}
function isFrameTriangle(pos:Pos,start:number,center:number[],half:number[],outset:number):boolean{
 const values=[0,1,2].map(i=>[pos.getX(start+i),pos.getY(start+i),pos.getZ(start+i)]);
 return [0,1,2].some(axis=>[-1,1].some(sign=>values.every(v=>v.every((value,k)=>{
  const delta=value-center[k];
  return k===axis?Math.abs(delta-sign*(half[k]+outset))<EPS:Math.abs(Math.abs(delta)-half[k])<EPS;
 }))));
}
type Batch=number[];
function quad(b:Batch,a:number[],c:number[],d:number[],e:number[]){b.push(...a,...c,...d,...a,...d,...e);}
function prism(b:Batch,x1:number,x2:number,z1:number,z2:number,y1:number,y2:number,base=.073){
 const a=[x1,base,z1],c=[x2,base,z1],d=[x2,base,z2],e=[x1,base,z2],A=[x1,y1,z1],C=[x2,y1,z1],D=[x2,y2,z2],E=[x1,y2,z2];
 quad(b,A,E,D,C);quad(b,a,A,C,c);quad(b,e,d,D,E);quad(b,a,e,E,A);quad(b,c,C,D,d);
}
/** Keep original chair collision footprints, move complete seat meshes to tiers.
 * Move one complete block into the center and remove the other, including collision footprints;
 * match each triangle against exact approved seat extents, never touching walls.
 */
export function resizeCinemaScreen(interior:CityInterior,portal:CityPortal):boolean{
 if(interior.group.userData.cityCinemaTheater)return true;
 const screen=interior.group.children.find(child=>{
  const mesh=child as THREE.Mesh<THREE.PlaneGeometry>;
  return mesh.isMesh&&mesh.geometry?.type==='PlaneGeometry'&&Math.abs(mesh.position.x)<EPS&&Math.abs(mesh.position.y-2.25)<EPS&&
   Math.abs(mesh.position.z-(-portal.depth/2+.477))<.005&&Math.abs(mesh.geometry.parameters.height-2.15)<EPS;
 }) as THREE.Mesh<THREE.PlaneGeometry,THREE.MeshBasicMaterial>|undefined;
 if(!screen||Array.isArray(screen.material))return false;
 const oldWidth=screen.geometry.parameters.width,height=screen.geometry.parameters.height;
 const oldFrameWidth=Math.min(7.15,portal.width-.99);
 const targetHeight=Math.min(3.96,(portal.width-2.27)/RATIO),width=targetHeight*RATIO,newFrameWidth=width+(oldFrameWidth-oldWidth);
 const newCenter=2.12,newFrameHeight=targetHeight+.20;
 const center=[0,2.25,-portal.depth/2+.395],half=[oldFrameWidth/2,2.35/2,.14/2];
 const hits:Hit[]=[],chairHits:{p:Pos;g:THREE.BufferGeometry;i:number;row:number;sign:number;col:number}[]=[];
 const {u,d,cols,oldCols,rows,edges}=layout(portal);
 let sample:THREE.Mesh<THREE.BufferGeometry>|undefined;
 for(const child of interior.group.children){
  const mesh=child as THREE.Mesh<THREE.BufferGeometry>;
  if(!mesh.isMesh||mesh===screen||mesh.geometry.index||mesh.geometry.type==='PlaneGeometry')continue;
  if(mesh.position.lengthSq()>.00001||mesh.rotation.x||mesh.rotation.y||mesh.rotation.z||mesh.scale.x!==1||mesh.scale.y!==1||mesh.scale.z!==1)continue;
  const p=mesh.geometry.getAttribute('position');if(!p)continue;sample??=mesh;
  for(let i=0;i+2<p.count;i+=3){
   if(isFrameTriangle(p,i,center,half,0))hits.push({geometry:mesh.geometry,position:p,start:i,outline:false});
   else if(isFrameTriangle(p,i,center,half,OUTLINE))hits.push({geometry:mesh.geometry,position:p,start:i,outline:true});
   else {
    const midX=(p.getX(i)+p.getX(i+1)+p.getX(i+2))/3;
    const sign=midX<0?-1:1;
    const col=oldCols.reduce((best,x,index)=>Math.abs(midX-sign*x)<Math.abs(midX-sign*oldCols[best])?index:best,0);
    const row=rows.findIndex(z=>[0,1,2].every(j=>Math.abs(p.getX(i+j)-sign*oldCols[col])<.37&&Math.abs(p.getZ(i+j)-z)<.43&&p.getY(i+j)>.045&&p.getY(i+j)<1.36));
    if(row>=0)chairHits.push({p,g:mesh.geometry,i,row,sign,col});
   }
  }
 }
 if(!sample||hits.filter(h=>!h.outline).length!==12||hits.filter(h=>h.outline).length!==12||HEIGHTS.some((_,row)=>[-1,1].some(sign=>oldCols.some((_,col)=>chairHits.filter(h=>h.row===row&&h.sign===sign&&h.col===col).length<60))))return false;
 const changed=new Set<THREE.BufferGeometry>();
 for(const h of hits){
  for(let i=h.start;i<h.start+3;i++){
   const x=h.position.getX(i),y=h.position.getY(i)-center[1];
   const extraX=h.outline&&Math.abs(Math.abs(x)-half[0]-OUTLINE)<EPS?OUTLINE:0;
   const extraY=h.outline&&Math.abs(Math.abs(y)-half[1]-OUTLINE)<EPS?OUTLINE:0;
   h.position.setX(i,Math.sign(x)*(newFrameWidth/2+extraX));
   h.position.setY(i,newCenter+Math.sign(y)*(newFrameHeight/2+extraY));
  }
  h.position.needsUpdate=true;changed.add(h.geometry);
 }
 for(const hit of chairHits){
  if(hit.sign<0){
   const dx=cols[hit.col]+oldCols[hit.col];
   for(let i=hit.i;i<hit.i+3;i++){hit.p.setX(i,hit.p.getX(i)+dx);hit.p.setY(i,hit.p.getY(i)+HEIGHTS[hit.row]);}
  }else{
   // Collapse discarded triangles, retaining all original non-seat vertex indices and attributes.
   const x=hit.p.getX(hit.i),y=hit.p.getY(hit.i),z=hit.p.getZ(hit.i);
   for(let i=hit.i;i<hit.i+3;i++)hit.p.setXYZ(i,x,y,z);
  }
  hit.p.needsUpdate=true;changed.add(hit.g);
 }
 for(const geometry of changed){geometry.computeBoundingBox();geometry.computeBoundingSphere();}
 screen.position.y=newCenter;screen.scale.x*=width/oldWidth;screen.scale.y*=targetHeight/height;
 screen.userData.cityCinema16x9=true;screen.userData.cityCinemaWallWidth=width;screen.userData.cityCinemaWallHeight=targetHeight;
 // Use the bundled Three constructors; never introduce a second renderer runtime.
 const Geometry=sample.geometry.constructor as new()=>THREE.BufferGeometry;
 const Attribute=sample.geometry.getAttribute('position').constructor as new(a:Float32Array,size:number)=>THREE.BufferAttribute;
 const NativeMesh=sample.constructor as new(g:THREE.BufferGeometry,m:THREE.MeshBasicMaterial)=>THREE.Mesh;
 // Add an inner wall finish rather than repainting shared city exterior
 // batches. The rear shell leaves the existing doorway and exit path open.
 const shell:Batch=[],sconces:Batch=[],ceiling:Batch=[];
 const wx=u-.008,wz=d-.008,top=4.255;
 quad(shell,[-wx,.03,-wz],[wx,.03,-wz],[wx,top,-wz],[-wx,top,-wz]);
 for(const side of [-1,1]){
  const x=side*wx;
  quad(shell,[x,.03,-wz],[x,.03,wz],[x,top,wz],[x,top,-wz]);
  const from=side<0?-wx:.83,to=side<0?-.83:wx;
  quad(shell,[from,.03,wz],[to,.03,wz],[to,top,wz],[from,top,wz]);
 }
 quad(shell,[-.83,2.24,wz],[.83,2.24,wz],[.83,top,wz],[-.83,top,wz]);
 quad(ceiling,[-wx,top,-wz],[-wx,top,wz],[wx,top,wz],[wx,top,-wz]);
 // Low, unobtrusive visual sconces: no point lights or shadow passes.
 for(const sign of [-1,1]){
  const x=sign*(wx-.072);
  for(const z of [-2.36,-.73,.9,2.52]){
   quad(sconces,[x,2.74,z-.21],[x,2.74,z+.21],[x,2.785,z+.21],[x,2.785,z-.21]);
  }
 }
 // The class engine paints each auditorium separately; no outside/shared
 // palette or Manasik material is changed. Sustain readable seat edges.
 const cinemaPaint:Record<string,string>={
  '6c2734':'#222429','9e3f43':'#3b3d43','ffd518':'#f5d936','38313a':'#2a2d33',
  '2b997b':'#41444a','8061c3':'#41444a','398fbe':'#41444a','c78a28':'#41444a',
  'cd6860':'#41444a','268f94':'#41444a','b66ea5':'#41444a','799756':'#41444a',
  'f9ac4b':'#4a4d53','cb5360':'#51545b','a73b49':'#383b42','66545c':'#60636a',
  '92273e':'#111318','7a2336':'#34363d','6d6570':'#565960','ffd886':'#e1bf45'
 };
 for(const child of interior.group.children){
  const mesh=child as THREE.Mesh;
  if(!mesh.isMesh||mesh===screen||Array.isArray(mesh.material))continue;
  const paint=mesh.material as THREE.MeshBasicMaterial;
  if(paint.map||!paint.color)continue;
  const shade=cinemaPaint[paint.color.getHexString()];
  if(shade)paint.color.set(shade);
 }
 const floor:Batch=[],trim:Batch=[],nosings:Batch=[];
 for(let row=0;row<3;row++){
  prism(floor,-u,u,edges[row],edges[row+1],HEIGHTS[row]+.045,HEIGHTS[row]+.045);
  // Yellow step noses follow both side aisles, leaving the centered seats unobstructed.
  for(const side of [-1,1]){
   const left=side<0?-u+.30:1.46,right=side<0?-1.46:u-.30;
   prism(nosings,left,right,edges[row]+.01,edges[row]+.055,HEIGHTS[row]+.054,HEIGHTS[row]+.054,HEIGHTS[row]+.045);
   prism(trim,side*1.46-.035,side*1.46+.035,edges[row]+.025,edges[row]+.22,HEIGHTS[row]+.055,HEIGHTS[row]+.055,HEIGHTS[row]+.045);
  }
 }
 // Highest rear landing and sloped center entrance; level with the existing threshold.
 const rear=HEIGHTS[2]+.045;
 for(const side of [-1,1])prism(floor,side===1?.72:-u,side===1?u:-.72,edges[3],d,rear,rear);
 prism(floor,-.72,.72,edges[3],d,rear,.045);
 const material=screen.material.clone();material.map=null;material.color.set('#303237');material.side=2;
 const strip=material.clone();strip.color.set('#f5d547');
 const walls=material.clone();walls.color.set('#202227');
 const roof=material.clone();roof.color.set('#181a1f');
 const wallLights=material.clone();wallLights.color.set('#bca763');
 for(const [batch,paint,name] of [[floor,material,'cinema-tier-platforms'],[trim,strip,'cinema-aisle-step-lights'],[nosings,strip,'cinema-stair-nosings'],[shell,walls,'cinema-inner-wall-finish'],[ceiling,roof,'cinema-ceiling'],[sconces,wallLights,'cinema-sconces']] as const){
  const geometry=new Geometry();geometry.setAttribute('position',new Attribute(new Float32Array(batch),3));geometry.computeVertexNormals();geometry.computeBoundingSphere();
  const mesh=new NativeMesh(geometry,paint);mesh.name=name;interior.group.add(mesh);
 }
 // Shift the nine kept collision boxes to the center and discard exactly the nine unused ones.
 for(let i=interior.colliders.length-1;i>=0;i--){
  const collider=interior.colliders[i],mid=collider.min.clone().add(collider.max).multiplyScalar(.5);
  const local=interior.group.worldToLocal(mid),row=rows.findIndex(z=>Math.abs(local.z-z)<EPS);
  const col=oldCols.findIndex(x=>Math.abs(Math.abs(local.x)-x)<EPS);
  if(row<0||col<0)continue;
  if(local.x>0){interior.colliders.splice(i,1);continue;}
  const dx=cols[col]+oldCols[col];
  collider.translate(mid.set(dx*Math.cos(portal.rotationY),0,-dx*Math.sin(portal.rotationY)));
  collider.max.y+=HEIGHTS[row];
 }
 interior.group.userData.cityCinemaTheater=true;
 return true;
}

/** Visual only: route coordinates, room bounds, collision and magic-link state
 * stay on the approved horizontal controller. The camera translates together
 * with the native avatar, so walking up/down tiers preserves its framing.
 * Call once immediately after each real controller.update (not seated frames).
 */
const poseHeights=new WeakMap<THREE.Object3D,number>();
export function applyCinemaFloorPose(controller:CityPlayer,camera:THREE.PerspectiveCamera,scene:THREE.Scene,portal:CityPortal|undefined,dt:number):void{
 const avatar=scene.children.find(o=>o.position===controller.position)?.children[0];
 if(!avatar)return;
 const target=portal?cinemaFloorHeight(portal,controller.position.x,controller.position.z):0;
 const prior=poseHeights.get(avatar)??0;
 const next=Math.abs(prior-target)<.003?target:prior+(target-prior)*(1-Math.exp(-Math.max(.001,dt)*15));
 poseHeights.set(avatar,next);
 avatar.position.y=next;
 camera.position.y+=next;
}
