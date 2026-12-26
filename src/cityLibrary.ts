import type * as THREE from 'three';
import {Box3,Raycaster,Vector2,Vector3} from 'three';
import type {CityInterior,CityPortal} from './cityEngine.ts';
import {ebookPreviews} from './cityBonus.ts';

// The two source PNGs are the existing, approved AUTOJUALAN cover mockups.
// Crop only each front cover; do not texture the books with the mockup background.
const FRONT_CROPS:Readonly<Record<string,readonly [number,number,number,number]>>={
 whatsapp:[245,171,751,1061],
 'passive-income':[258,143,782,1105],
};
const SHELVES=[-1.68,1.68] as const;
const ROWS=[.22,.77,1.32] as const;
const COLS=[-.40,0,.40] as const;
const BOOK_WIDTH=.327,BOOK_HEIGHT=.462,BOOK_DEPTH=.133;
type Placement={id:string;x:number;y:number;z:number};
export function libraryBookPlacements(depth:number):Placement[]{
 const z=-depth/2+.27+.065+.56;
 return SHELVES.flatMap((center,shelf)=>ROWS.flatMap((base,row)=>COLS.map((col,index)=>({
  id:ebookPreviews[(shelf+row+index)%ebookPreviews.length].id,
  x:center+col,y:base+.04+BOOK_HEIGHT/2,z,
 }))));
}
/** Only the exact original placeholder spine boxes/outline triangles are replaced. */
function removeGenericBooks(interior:CityInterior,depth:number){
 const back=-depth/2+.27+.065,boxes=SHELVES.flatMap(shelf=>ROWS.flatMap(base=>Array.from({length:5},(_,n)=>{
  const h=.31+n%3*.058;return {x:shelf-.48+n*.235,y:base+.04+h/2,z:back+.46,h};
 })));
 for(const obj of interior.group.children){
  const mesh=obj as THREE.Mesh<THREE.BufferGeometry>;
  if(!mesh.isMesh||mesh.geometry.index||mesh.geometry.type!=='BufferGeometry'||mesh.position.lengthSq()>.00001)continue;
  const p=mesh.geometry.getAttribute('position');if(!p)continue;let dirty=false;
  for(let i=0;i+2<p.count;i+=3){
   if(!boxes.some(b=>[i,i+1,i+2].every(v=>Math.abs(p.getX(v)-b.x)<=.111&&Math.abs(p.getY(v)-b.y)<=b.h/2+.026&&Math.abs(p.getZ(v)-b.z)<=.126)))continue;
   const x=p.getX(i),y=p.getY(i),z=p.getZ(i);
   p.setXYZ(i+1,x,y,z);p.setXYZ(i+2,x,y,z);dirty=true;
  }
  if(dirty){p.needsUpdate=true;mesh.geometry.computeBoundingBox();mesh.geometry.computeBoundingSphere();}
 }
}
export interface CityLibrary{pick(clientX:number,clientY:number,canvas:HTMLCanvasElement,camera:THREE.PerspectiveCamera):string|null;dispose():void}
/** Build from native engine constructors only; imported Three objects are pure ray math, not WebGL resources. */
export function createCityLibrary(interior:CityInterior,portal:CityPortal):CityLibrary|null{
 const group=interior.group;
 const objects=group.children.filter((o):o is THREE.Mesh<THREE.BufferGeometry,THREE.MeshBasicMaterial>=>{
  const m=o as THREE.Mesh<THREE.BufferGeometry,THREE.MeshBasicMaterial>;
  return !!m.isMesh&&!Array.isArray(m.material)&&m.material.type==='MeshBasicMaterial'&&m.geometry.type==='PlaneGeometry'&&!!m.material.map;
 });
 const sample=objects[0],batch=group.children.find(o=>(o as THREE.Mesh).isMesh&&(o as THREE.Mesh).geometry.type==='BufferGeometry') as THREE.Mesh<THREE.BufferGeometry>|undefined;
 if(!sample||!batch||!sample.material.map)return null;
 const Mesh=sample.constructor as new(g:THREE.BufferGeometry,m:THREE.Material)=>THREE.Mesh;
 const Group=group.constructor as new()=>THREE.Group;
 const Plane=sample.geometry.constructor as new(w:number,h:number)=>THREE.PlaneGeometry;
 const Geometry=batch.geometry.constructor as new()=>THREE.BufferGeometry;
 const Attr=batch.geometry.getAttribute('position').constructor as new(a:Float32Array,n:number)=>THREE.BufferAttribute;
 const Texture=sample.material.map.constructor as new(canvas:HTMLCanvasElement)=>THREE.CanvasTexture;
 const mat=(color:string)=>{const m=sample.material.clone();m.color.set(color);m.map=null;m.side=0;m.toneMapped=false;return m;};
 // Native box geometry made from outward-facing triangles. Reused across all identical copies.
 function boxGeometry(w:number,h:number,d:number){
  const x=w/2,y=h/2,z=d/2,pts=[[-x,-y,-z],[x,-y,-z],[x,y,-z],[-x,y,-z],[-x,-y,z],[x,-y,z],[x,y,z],[-x,y,z]];
  const vertices:number[]=[];
  for(const [a,b,c,e] of [[0,3,2,1],[4,5,6,7],[0,4,7,3],[1,2,6,5],[3,7,6,2],[0,1,5,4]])for(const i of [a,b,c,a,c,e])vertices.push(...pts[i]);
  const geometry=new Geometry();geometry.setAttribute('position',new Attr(new Float32Array(vertices),3));geometry.computeVertexNormals();geometry.computeBoundingSphere();return geometry;
 }
 const root=new Group();root.name='Perpustakaan: buku bonus AUTOJUALAN';
 const materials=new Map<string,THREE.MeshBasicMaterial>(),textures:THREE.CanvasTexture[]=[],images:HTMLImageElement[]=[];
 let alive=true;
 for(const ebook of ebookPreviews){
  const source=document.createElement('canvas');source.width=256;source.height=362;
  const ctx=source.getContext('2d');if(!ctx)return null;
  ctx.fillStyle='#101010';ctx.fillRect(0,0,256,362);ctx.fillStyle='#ffe900';ctx.fillRect(0,310,256,52);
  ctx.fillStyle='#fff';ctx.font='bold 24px sans-serif';ctx.textAlign='center';
  const lines:string[]=[];let line='';for(const word of ebook.title.split(' ')){if((line+word).length>16&&line){lines.push(line.trim());line='';}line+=word+' ';}lines.push(line.trim());
  lines.forEach((str,i)=>ctx.fillText(str,128,90+i*32,240));
  const texture=new Texture(source);texture.colorSpace=sample.material.map.colorSpace;texture.needsUpdate=true;textures.push(texture);
  const cover=mat('#ffffff');cover.map=texture;materials.set(ebook.id,cover);
  const img=new Image();images.push(img);img.onload=()=>{
   if(!alive)return;
   const crop=FRONT_CROPS[ebook.id];
   if(crop&&img.naturalWidth===1122&&img.naturalHeight===1402)ctx.drawImage(img,...crop,0,0,256,362);
   else ctx.drawImage(img,0,0,256,362);
   texture.needsUpdate=true;
  };img.src='/lp3-media/'+ebook.cover;
 }
 const board=mat('#151515'),pages=mat('#ebe9df'),frontGeometry=new Plane(BOOK_WIDTH,BOOK_HEIGHT);
 const pageGeometry=boxGeometry(BOOK_WIDTH-.018,BOOK_HEIGHT-.018,BOOK_DEPTH-.018),backGeometry=boxGeometry(BOOK_WIDTH,BOOK_HEIGHT,.014);
 const spineGeometry=boxGeometry(.025,BOOK_HEIGHT,BOOK_DEPTH);
 const pickable:{id:string;box:Box3}[]=[];
 removeGenericBooks(interior,portal.depth);
 for(const [i,p] of libraryBookPlacements(portal.depth).entries()){
  const g=new Group();g.name='library-book-'+String(i+1).padStart(2,'0');g.userData.ebookId=p.id;g.position.set(p.x,p.y,p.z);root.add(g);
  const fill=new Mesh(pageGeometry,pages);fill.position.set(.004,0,0);g.add(fill);
  const back=new Mesh(backGeometry,board);back.position.z=-BOOK_DEPTH/2;g.add(back);
  const spine=new Mesh(spineGeometry,board);spine.position.x=-BOOK_WIDTH/2+.013;g.add(spine);
  const front=new Mesh(frontGeometry,materials.get(p.id)!);front.position.z=BOOK_DEPTH/2+.0005;front.name='ebook-cover-'+p.id;g.add(front);
  const localBox=new Box3(new Vector3(p.x-BOOK_WIDTH/2,p.y-BOOK_HEIGHT/2,p.z-BOOK_DEPTH/2-.008),new Vector3(p.x+BOOK_WIDTH/2,p.y+BOOK_HEIGHT/2,p.z+BOOK_DEPTH/2+.008));
  pickable.push({id:p.id,box:localBox.applyMatrix4(group.matrixWorld)});
 }
 group.add(root);group.updateMatrixWorld(true);
 // The existing center placard gives a discoverable instruction, without adding UI clutter.
 const label=objects.find(m=>Math.abs(m.position.y-1.35)<.01);
 if(label?.material.map?.image instanceof HTMLCanvasElement){
  const image=label.material.map.image,ctx=image.getContext('2d');
  if(ctx){ctx.fillStyle='#ffffff';ctx.fillRect(0,0,image.width,image.height);ctx.fillStyle='#171717';ctx.textAlign='center';ctx.textBaseline='middle';ctx.font='900 78px system-ui';ctx.fillText('BONUS E-BOOK',image.width/2,image.height*.34,image.width-40);ctx.font='700 48px system-ui';ctx.fillText('Klik buku · 2 judul',image.width/2,image.height*.69,image.width-40);label.material.map.needsUpdate=true;}
 }
 const ray=new Raycaster(),ndc=new Vector2(),hit=new Vector3();
 return{
  pick(x,y,canvas,camera){
   const rect=canvas.getBoundingClientRect();if(!rect.width||!rect.height||x<rect.left||x>rect.right||y<rect.top||y>rect.bottom)return null;
   ndc.set((x-rect.left)/rect.width*2-1,1-(y-rect.top)/rect.height*2);ray.setFromCamera(ndc,camera);
   let best:string|null=null,distance=Infinity;
   for(const b of pickable)if(ray.ray.intersectBox(b.box,hit)){const d=hit.distanceToSquared(ray.ray.origin);if(d<distance){best=b.id;distance=d;}}
   return best;
  },
  dispose(){alive=false;for(const img of images)img.onload=null;for(const tex of textures)tex.dispose();},
 };
}

