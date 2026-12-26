import type * as THREE from 'three';
import type {CityWorld} from './cityEngine.ts';

/** The local-clock engine supplies minutes using the player's real device time. */
export function streetlightLevel(minutes:number):number {
 if(!Number.isFinite(minutes))return 0;
 const m=(minutes%1440+1440)%1440;
 const smooth=(v:number)=>{v=Math.min(1,Math.max(0,v));return v*v*(3-2*v);};
 return m>=17*60+30?smooth((m-(17*60+30))/30):m<6*60?1-smooth((m-(5*60+30))/30):0;
}
export const CITY_LAMP_Z=[8.7,-3.35,-15.65,-27.95,-40.25,-52.55] as const;
export const CITY_PARK_CENTER={x:15.3,z:10.5} as const;
export interface CityPark {update(dt:number,minutes:number,inside?:boolean):void;dispose():void;readonly lampCount:number;readonly lightLevel:number}

type Batch={positions:number[]};
type Material=THREE.MeshBasicMaterial|THREE.MeshToonMaterial;
type Mesh=THREE.Mesh<THREE.BufferGeometry,Material>;
function vertex(b:Batch,x:number,y:number,z:number){b.positions.push(x,y,z);}
function triangle(b:Batch,a:number[],c:number[],d:number[]){vertex(b,a[0],a[1],a[2]);vertex(b,c[0],c[1],c[2]);vertex(b,d[0],d[1],d[2]);}
function box(b:Batch,x:number,y:number,z:number,w:number,h:number,d:number){
 const a=x-w/2,c=x+w/2,l=y-h/2,u=y+h/2,f=z-d/2,g=z+d/2;
 const pts=[[a,l,f],[c,l,f],[c,u,f],[a,u,f],[a,l,g],[c,l,g],[c,u,g],[a,u,g]];
 for(const [i,j,k,m] of [[0,3,2,1],[4,5,6,7],[0,4,7,3],[1,2,6,5],[3,7,6,2],[0,1,5,4]]){
  triangle(b,pts[i],pts[j],pts[k]);triangle(b,pts[i],pts[k],pts[m]);
 }
}
/** Rings/cylinders are built once in native engine geometries; no per-prop draw calls. */
function cylinder(b:Batch,x:number,y:number,z:number,r:number,h:number,segments=18,inner=0){
 const low=y-h/2,high=y+h/2;
 for(let i=0;i<segments;i++){
  const p=i*2*Math.PI/segments,q=(i+1)*2*Math.PI/segments;
  const a=[x+r*Math.cos(p),low,z+r*Math.sin(p)],c=[x+r*Math.cos(q),low,z+r*Math.sin(q)];
  const d=[a[0],high,a[2]],e=[c[0],high,c[2]];
  triangle(b,a,d,e);triangle(b,a,e,c);
  if(inner>0){
   const i1=[x+inner*Math.cos(p),high,z+inner*Math.sin(p)],i2=[x+inner*Math.cos(q),high,z+inner*Math.sin(q)];
   triangle(b,d,i1,i2);triangle(b,d,i2,e);
   const i3=[i1[0],low,i1[2]],i4=[i2[0],low,i2[2]];
   triangle(b,i3,i4,i2);triangle(b,i3,i2,i1);
  }else triangle(b,[x,high,z],e,d);
 }
}
function droplet(b:Batch,x:number,y:number,z:number,r:number){
 const top=[x,y+r,z],bottom=[x,y-r,z],p=[[x+r,y,z],[x,y,z+r],[x-r,y,z],[x,y,z-r]];
 for(let i=0;i<4;i++){triangle(b,top,p[(i+1)%4],p[i]);triangle(b,bottom,p[i],p[(i+1)%4]);}
}
function fountainWater(time:number):Batch {
 const b:Batch={positions:[]},cx=CITY_PARK_CENTER.x,cz=CITY_PARK_CENTER.z;
 for(let arm=0;arm<6;arm++)for(let i=0;i<4;i++){
  const t=((time*.58+i*.25+arm*.14)%1+1)%1,a=arm*Math.PI/3;
  const r=.16+t*.99,y=.44+Math.sin(Math.PI*t)*1.04;
  droplet(b,cx+Math.cos(a)*r,y,cz+Math.sin(a)*r,.047-i*.003);
 }
 for(let i=0;i<5;i++){const t=(time*.8+i*.2)%1;droplet(b,cx,.48+4*t*(1-t)*1.44,cz,.045);}
 return b;
}
/**
 * Use only constructors from the recovered engine itself: a second Three.js runtime
 * could collide on WebGL cache identifiers. Static meshes batch by paint; one small
 * 15 Hz vertex buffer animates the water. The lamp bulbs are unlit material plus
 * concentric translucent ground pools, never costly shadow-casting point lights.
 */
export function createCityPark(scene:THREE.Scene,world:CityWorld):CityPark|null {
 const city=scene.getObjectByName('Kawasan Pelatihan AUTOJUALAN');
 if(!city)return null;
 let sample:Mesh|undefined,basic:THREE.MeshBasicMaterial|undefined,toon:THREE.MeshToonMaterial|undefined;
 city.traverse(o=>{
  const m=o as Mesh;
  if(!m.isMesh||Array.isArray(m.material))return;
  if(!sample&&m.geometry?.type==='BufferGeometry'&&m.geometry.getAttribute('position'))sample=m;
  if(m.material.type==='MeshBasicMaterial'&&!m.material.map&&!basic)basic=m.material as THREE.MeshBasicMaterial;
  if(m.material.type==='MeshToonMaterial'&&!m.material.map&&!toon)toon=m.material as THREE.MeshToonMaterial;
 });
 if(!sample||!basic||!toon)return null;
 const Geometry=sample.geometry.constructor as new()=>THREE.BufferGeometry;
 const Attribute=sample.geometry.getAttribute('position').constructor as new(a:Float32Array,size:number)=>THREE.BufferAttribute;
 const NativeMesh=sample.constructor as new(g:THREE.BufferGeometry,m:Material)=>Mesh;
 const NativeGroup=city.constructor as new()=>THREE.Group;
 const root=new NativeGroup();root.name='AUTOJUALAN park and street lamps';
 const materials=new Set<Material>(),geometries=new Set<THREE.BufferGeometry>(),extra:THREE.Box3[]=[];
 const paints=new Map<string,{batch:Batch;material:Material}>();
 const mat=(color:string,unlit=false,opacity=1):Material=>{
  const m=(unlit?basic!:toon!).clone();m.color.set(color);m.map=null;m.transparent=opacity<1;m.opacity=opacity;m.depthWrite=opacity===1;m.depthTest=true;m.side=0;m.fog=true;m.toneMapped=false;materials.add(m);return m;
 };
 const paint=(color:string,unlit=false)=>{const key=color+(unlit?'!':'');let p=paints.get(key);if(!p){p={batch:{positions:[]},material:mat(color,unlit)};paints.set(key,p);}return p.batch;};
 function mesh(b:Batch,m:Material,name:string){
  const geometry=new Geometry(),position=new Attribute(new Float32Array(b.positions),3);
  geometry.setAttribute('position',position);geometry.computeVertexNormals();geometry.computeBoundingSphere();geometries.add(geometry);
  const item=new NativeMesh(geometry,m);item.name=name;item.castShadow=false;item.receiveShadow=false;root.add(item);return item;
 }
 const blocker=(x:number,z:number,w:number,d:number,h:number)=>{
  const model=world.colliders[0];if(!model)return;
  const b=model.clone();b.min.set(x-w/2,0,z-d/2);b.max.set(x+w/2,h,z+d/2);
  // Do not place a new obstruction on any existing game collider.
  if(!world.colliders.some(c=>c.intersectsBox(b)))extra.push(b);
 };
 const charcoal=paint('#242729'),grey=paint('#b7b9b8'),white=paint('#f4f5f1'),green=paint('#74a55b'),greenDark=paint('#407c4d'),wood=paint('#92755b');
 const cx=CITY_PARK_CENTER.x,cz=CITY_PARK_CENTER.z;
 // Park occupies the unused arrival-side lot. All paths meet the existing pavement.
 box(green,cx,.031,cz,7.7,.055,7);box(grey,10.25,.034,8.75,2.7,.056,1.2);
 box(grey,cx,.065,cz-1.75,7.7,.03,1.22);
 box(grey,cx,.064,cz+2.15,7.7,.03,1.05);
 for(const x of [cx-2.72,cx+2.72])box(grey,x,.063,cz+.25,1.06,.03,4.3);
 cylinder(grey,cx,.074,cz,2.67,.03,24);
 cylinder(charcoal,cx,.14,cz,1.63,.22,24);
 cylinder(white,cx,.31,cz,1.52,.19,24,1.29);
 cylinder(paint('#a6ddeb'),cx,.238,cz,1.29,.02,24);
 cylinder(charcoal,cx,.37,cz,.36,.29,12);cylinder(white,cx,.54,cz,.24,.13,12);
 blocker(cx,cz,2.96,2.96,.55);
 // Slatted benches north of the pool, with the front facing the fountain.
 for(const x of [cx-1.65,cx+1.65]){
  for(const off of [-.62,.62]){box(charcoal,x+off,.24,cz+2.75,.12,.44,.5);box(charcoal,x+off,.54,cz+2.99,.12,.95,.09);}
  for(let i=0;i<4;i++)box(wood,x,.49,cz+2.48+i*.145,1.65,.075,.12);
  for(let i=0;i<3;i++)box(wood,x,.67+i*.115,cz+3.03,1.65,.09,.07);
  blocker(x,cz+2.75,1.65,.72,1.05);
 }
 // Pocket gardens and trimmed shrubs sit off the accessible routes.
 for(const [x,z] of [[cx-3.25,cz-2.9],[cx+3.25,cz-2.9],[cx+3.32,cz+2.9],[cx-3.25,cz+2.95]]){
  cylinder(white,x,.12,z,.47,.18,12);
  cylinder(greenDark,x,.33,z,.34,.34,9);
  for(let i=0;i<3;i++){const a=i*2*Math.PI/3;droplet(green,x+Math.cos(a)*.16,.5,z+Math.sin(a)*.16,.21);}
 }
 // Slim, modern black lamps on the outer edge of each sidewalk, between gateways.
 const bulbs:Batch={positions:[]},pools:Batch[]=[{positions:[]},{positions:[]},{positions:[]}];
 const lampPositions:number[][]=[];
 for(const x of [-4.58,4.58])for(const z of CITY_LAMP_Z)lampPositions.push([x,z]);
 lampPositions.push([cx-3.55,cz-2.6],[cx+3.55,cz+2.4]);
 for(const [x,z] of lampPositions){
  const side=x<0?1:-1,arm=x+side*.37;
  cylinder(charcoal,x,.11,z,.17,.18,10);cylinder(charcoal,x,1.46,z,.065,2.72,8);
  box(charcoal,arm,2.79,z,.85,.09,.12);box(charcoal,arm+side*.16,2.74,z,.54,.105,.38);
  box(white,arm+side*.16,2.677,z,.43,.038,.29);box(bulbs,arm+side*.16,2.651,z,.42,.025,.28);
  for(let i=0;i<3;i++)cylinder(pools[i],arm+side*.22,.106+i*.001,z,[1.65,1.15,.65][i],.002,20);
  blocker(x,z,.32,.32,2.85);
 }
 for(const [name,p] of paints)mesh(p.batch,p.material,'park-paint-'+name);
 const lampMesh=mesh(bulbs,mat('#fff5dc',true),'city-streetlight-bulbs');
 const poolMeshes=pools.map((p,i)=>mesh(p,mat('#fff4d6',true,[.09,.10,.14][i]),'city-streetlight-pool-'+i));
 const water=mesh(fountainWater(0),mat('#e1f6ff',true),'city-park-fountain-water');
 const position=water.geometry.getAttribute('position') as THREE.BufferAttribute;
 position.setUsage(35048); // DynamicDrawUsage; only one small vertex upload.
 let elapsed=0,lastWater=-1,level=-1,disposed=false;
 const update=(dt:number,minutes:number,inside=false)=>{
  if(disposed)return;
  const next=streetlightLevel(minutes);
  if(Math.abs(next-level)>.01){level=next;lampMesh.visible=level>.01;lampMesh.material.opacity=1;lampMesh.material.color.set('#fff5dc');for(let i=0;i<poolMeshes.length;i++){poolMeshes[i].material.opacity=[.09,.10,.14][i]*level;poolMeshes[i].visible=level>.01;}}
  root.visible=!inside;
  if(inside)return;
  elapsed=(elapsed+Math.max(0,Math.min(dt,.065)))%120;
  if(lastWater>elapsed||elapsed-lastWater>=1/15||lastWater<0){lastWater=elapsed;const b=fountainWater(elapsed);(position.array as Float32Array).set(b.positions);position.needsUpdate=true;}
 };
 // Add only new static obstacles when the full adapter succeeded.
 scene.add(root);world.colliders.push(...extra);world.cameraColliders.push(...extra);
 update(0,0);
 return {update,get lampCount(){return lampPositions.length},get lightLevel(){return Math.max(0,level)},dispose(){
  if(disposed)return;disposed=true;root.removeFromParent();
  for(const b of extra)for(const list of [world.colliders,world.cameraColliders]){const i=list.indexOf(b);if(i>=0)list.splice(i,1);}
  for(const g of geometries)g.dispose();for(const m of materials)m.dispose();
 }};
}
