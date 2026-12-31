import type * as THREE from 'three';
import {Box3} from 'three/src/math/Box3.js';
import {Raycaster} from 'three/src/core/Raycaster.js';
import {Vector2} from 'three/src/math/Vector2.js';
import {Vector3} from 'three/src/math/Vector3.js';
import type {CityInterior,CityPortal} from './cityEngine.ts';
import {libraryPreviews} from './cityBonus.ts';
import {libraryFrontCover} from './cityLibraryCovers.ts';
import {nearestLibraryBook} from './cityLibraryDownload.ts';

// A walk-through gallery with a wide central promenade and four display columns.
// The entrance and existing city portal remain continuous, not a teleport.
export const LIBRARY_GALLERY_WIDTH=10.2,LIBRARY_GALLERY_DEPTH=12.2;
export const LIBRARY_CASE_WIDTH=.78,LIBRARY_CASE_DEPTH=.78;
const BOOK_WIDTH=.49,BOOK_HEIGHT=.69,BOOK_DEPTH=.105;
const PLINTH_HEIGHT=.87, CASE_TOP=2.12, BOOK_CENTER=1.47;
type Placement={id:string;x:number;y:number;z:number};
export function libraryBookPlacements(depth=LIBRARY_GALLERY_DEPTH,width=LIBRARY_GALLERY_WIDTH):Placement[]{
 const xScale=width/LIBRARY_GALLERY_WIDTH,zScale=depth/LIBRARY_GALLERY_DEPTH;
 const slots=Array.from({length:7},(_,row)=>[-3.55,-1.35,1.35,3.55].map(x=>({x:x*xScale,y:BOOK_CENTER,z:(-4.92+row*1.64)*zScale}))).flat();
 return libraryPreviews.map((book,index)=>({id:book.id,...slots[index]}));
}
export interface CityLibrary{
 pick(clientX:number,clientY:number,canvas:HTMLCanvasElement,camera:THREE.PerspectiveCamera):string|null;
 colliders:THREE.Box3[];cameraColliders:THREE.Box3[];
 nearest(position:THREE.Vector3,previous?:string|null):string|null;
 update(dt:number):void;dispose():void;
}
/** Native engine constructors share the existing engine's renderer. Imported three objects are pure math. */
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
 const materials=new Map<string,THREE.MeshBasicMaterial>(),textures:THREE.CanvasTexture[]=[],images:HTMLImageElement[]=[],ownedMaterials=new Set<THREE.Material>();
 const mat=(color:string,opacity=1)=>{const m=sample.material.clone();m.color.set(color);m.map=null;m.side=0;m.toneMapped=false;m.transparent=opacity<1;m.opacity=opacity;m.depthWrite=opacity===1;m.fog=false;ownedMaterials.add(m);return m;};
 function boxGeometry(w:number,h:number,d:number){
  const x=w/2,y=h/2,z=d/2,pts=[[-x,-y,-z],[x,-y,-z],[x,y,-z],[-x,y,-z],[-x,-y,z],[x,-y,z],[x,y,z],[-x,y,z]];
  const vertices:number[]=[];
  for(const [a,b,c,e] of [[0,3,2,1],[4,5,6,7],[0,4,7,3],[1,2,6,5],[3,7,6,2],[0,1,5,4]])for(const i of [a,b,c,a,c,e])vertices.push(...pts[i]);
  const geometry=new Geometry();geometry.setAttribute('position',new Attr(new Float32Array(vertices),3));geometry.computeVertexNormals();geometry.computeBoundingSphere();return geometry;
 }
 const root=new Group();root.name='Perpustakaan AUTOJUALAN';root.userData.libraryGallery=true;
 const geometries=new Set<THREE.BufferGeometry>();
 const boxCache=new Map<string,THREE.BufferGeometry>();
 const box=(w:number,h:number,d:number)=>{const key=[w,h,d].join('|');let g=boxCache.get(key);if(!g){g=boxGeometry(w,h,d);boxCache.set(key,g);geometries.add(g);}return g;};
 const addBox=(parent:THREE.Group,w:number,h:number,d:number,x:number,y:number,z:number,m:THREE.Material,name?:string)=>{const mesh=new Mesh(box(w,h,d),m);mesh.position.set(x,y,z);if(name)mesh.name=name;parent.add(mesh);return mesh;};
 let alive=true;
 for(const ebook of libraryPreviews){
  const source=document.createElement('canvas');source.width=320;source.height=452;
  const ctx=source.getContext('2d');if(!ctx)return null;
  ctx.fillStyle='#101010';ctx.fillRect(0,0,320,452);ctx.fillStyle='#ffe900';ctx.fillRect(0,387,320,65);
  ctx.fillStyle='#fff';ctx.font='bold 27px sans-serif';ctx.textAlign='center';
  const lines:string[]=[];let line='';for(const word of ebook.title.split(' ')){if((line+word).length>16&&line){lines.push(line.trim());line='';}line+=word+' ';}if(line)lines.push(line.trim());
  lines.forEach((str,i)=>ctx.fillText(str,160,96+i*36,294));
  const texture=new Texture(source);texture.colorSpace=sample.material.map.colorSpace;texture.needsUpdate=true;textures.push(texture);
  const cover=mat('#ffffff');cover.map=texture;materials.set(ebook.id,cover);
  const src=libraryFrontCover(ebook.id);if(!src)continue;
  const img=new Image();images.push(img);img.onload=()=>{if(!alive)return;ctx.drawImage(img,0,0,320,452);texture.needsUpdate=true;};img.src=src;
 }
 // Warm-white large tiles, charcoal central inlaid promenade, slim silver border.
 const floor=mat('#e9e9e7'),tile=mat('#f5f5f3'),lineMat=mat('#d4d4d2'),walk=mat('#ececec'),dark=mat('#151719'),black=mat('#101113'),silver=mat('#aeb4b7'),chrome=mat('#e6eaee'),light=mat('#fffdf5'),glass=mat('#d8eff6',.065),reflection=mat('#ffffff',.17),shadow=mat('#090909',.12);
 const W=portal.width-.56,D=portal.depth-.54;
 addBox(root,W,.012,D,0,.052,0,floor,'gallery-floor');
 // Tile seams are batched into a single mesh, as are opaque case structures.
 const staticBatches=new Map<THREE.Material,number[]>();
 function staticBox(m:THREE.Material,w:number,h:number,d:number,x:number,y:number,z:number){
  const p=box(w,h,d).getAttribute('position');const list=staticBatches.get(m)??[];
  for(let i=0;i<p.count;i++)list.push(p.getX(i)+x,p.getY(i)+y,p.getZ(i)+z);
  staticBatches.set(m,list);
 }
 const nx=10,nz=12;
 for(let i=0;i<nx;i++)for(let j=0;j<nz;j++)staticBox(tile,W/nx-.022,.01,D/nz-.022,-W/2+(i+.5)*W/nx,.063,-D/2+(j+.5)*D/nz);
 staticBox(walk,1.52,.014,D-.18,0,.073,0);
 for(const s of [-1,1])staticBox(lineMat,.045,.015,D-.18,s*.80,.077,0);
 // Low discreet trim at the walls keeps the gallery looking architectural.
 staticBox(dark,W,.18,.06,0,.17,-D/2+.03);for(const s of [-1,1])staticBox(dark,.06,.18,D-.08,s*(W/2-.03),.17,0);
 const board=mat('#171717'),pages=mat('#eeeae2'),frontGeometry=new Plane(BOOK_WIDTH,BOOK_HEIGHT);geometries.add(frontGeometry);
 const pageGeometry=box(BOOK_WIDTH-.025,BOOK_HEIGHT-.022,BOOK_DEPTH-.018),backGeometry=box(BOOK_WIDTH,BOOK_HEIGHT,.016),spineGeometry=box(.026,BOOK_HEIGHT,BOOK_DEPTH);
 const pickable:{id:string;box:Box3}[]=[],colliders:THREE.Box3[]=[],cameraColliders:THREE.Box3[]=[],floating:THREE.Group[]=[];
 group.updateMatrixWorld(true);
 const worldBox=(x:number,z:number,w:number,d:number,bottom:number,top:number)=>new Box3(new Vector3(x-w/2,bottom,z-d/2),new Vector3(x+w/2,top,z+d/2)).applyMatrix4(group.matrixWorld);
 for(const [i,p] of libraryBookPlacements(portal.depth,portal.width).entries()){
  const caseGroup=new Group();caseGroup.name='library-vitrine-'+String(i+1).padStart(2,'0');caseGroup.userData.ebookId=p.id;caseGroup.position.set(p.x,0,p.z);root.add(caseGroup);
  const step=.82;
  staticBox(shadow,.89,.009,.89,p.x,.085,p.z);
  staticBox(dark,step,.10,step,p.x,.13,p.z);
  staticBox(black,LIBRARY_CASE_WIDTH,PLINTH_HEIGHT-.18,LIBRARY_CASE_DEPTH,p.x,(PLINTH_HEIGHT+.18)/2,p.z);
  staticBox(silver,.79,.045,.79,p.x,PLINTH_HEIGHT-.015,p.z);
  staticBox(chrome,.70,.028,.70,p.x,PLINTH_HEIGHT+.021,p.z);
  const clearH=CASE_TOP-PLINTH_HEIGHT-.105,clearY=PLINTH_HEIGHT+clearH/2+.018;
  // Separate transparent surfaces retain correct depth and book readability.
  // Four slim silver edges and cap mimic a real museum case.
  for(const sx of [-1,1])for(const sz of [-1,1])staticBox(silver,.019,clearH,.019,p.x+sx*.376,clearY,p.z+sz*.376);
  for(const sz of [-1,1])addBox(caseGroup,.75,clearH,.008,0,clearY,sz*.377,glass,'vitrine-glass');
  for(const sx of [-1,1])addBox(caseGroup,.008,clearH,.75,sx*.377,clearY,0,glass,'vitrine-glass');
  staticBox(silver,.80,.105,.80,p.x,CASE_TOP-.053,p.z);
  staticBox(chrome,.76,.024,.76,p.x,CASE_TOP+.004,p.z);
  staticBox(dark,.70,.028,.70,p.x,CASE_TOP-.114,p.z);
  for(const dx of [-.21,.21])staticBox(light,.11,.015,.15,p.x+dx,CASE_TOP-.136,p.z);
  for(const sz of [-1,1]){
   const glint=addBox(caseGroup,.032,.46,.006,-.285,1.68,sz*.384,reflection,'glass-reflection');glint.rotation.z=-.14;
  }
  // The book hovers freely, with clear empty space above the plinth.
  const g=new Group();g.name='library-book-'+String(i+1).padStart(2,'0');g.userData.ebookId=p.id;g.position.set(0,BOOK_CENTER,0);caseGroup.add(g);floating.push(g);
  const fill=new Mesh(pageGeometry,pages);fill.position.set(.005,0,0);g.add(fill);
  const back=new Mesh(backGeometry,board);back.position.z=-BOOK_DEPTH/2;g.add(back);
  const spine=new Mesh(spineGeometry,board);spine.position.x=-BOOK_WIDTH/2+.013;g.add(spine);
  const front=new Mesh(frontGeometry,materials.get(p.id)!);front.position.z=BOOK_DEPTH/2+.001;front.name='ebook-cover-'+p.id;g.add(front);
  // Each case owns its complete interaction footprint, including glass.
  pickable.push({id:p.id,box:worldBox(p.x,p.z,.80,.80,.14,CASE_TOP+.02)});
  colliders.push(worldBox(p.x,p.z,.78,.78,0,CASE_TOP));
  cameraColliders.push(worldBox(p.x,p.z,.78,.78,0,PLINTH_HEIGHT));
 }
 for(const [m,positions] of staticBatches){const g=new Geometry();g.setAttribute('position',new Attr(new Float32Array(positions),3));g.computeVertexNormals();g.computeBoundingSphere();geometries.add(g);root.add(new Mesh(g,m));}
 group.add(root);group.updateMatrixWorld(true);
 // The collection label and accessible list are retained.
 const label=objects.find(m=>Math.abs(m.position.y-1.35)<.01);
 if(label?.material.map?.image instanceof HTMLCanvasElement){
  const image=label.material.map.image,ctx=image.getContext('2d');
  if(ctx){ctx.fillStyle='#ffffff';ctx.fillRect(0,0,image.width,image.height);ctx.fillStyle='#171717';ctx.textAlign='center';ctx.textBaseline='middle';ctx.font='900 78px system-ui';ctx.fillText('TEMUKAN IDE CUAN BARU',image.width/2,image.height*.34,image.width-40);ctx.font='700 48px system-ui';ctx.fillText('27 e-book siap diunduh',image.width/2,image.height*.69,image.width-40);label.material.map.needsUpdate=true;}
 }
 const ray=new Raycaster(),ndc=new Vector2(),hit=new Vector3();
 let elapsed=0;
 return{
  colliders,cameraColliders,
  nearest(position,previous=null){return alive?nearestLibraryBook(position,pickable,previous):null;},
  update(dt){elapsed+=Math.min(.1,Math.max(0,dt));for(const [i,book] of floating.entries()){book.position.y=BOOK_CENTER+Math.sin(elapsed*1.25+i*.71)*.045;book.rotation.y=Math.sin(elapsed*.72+i*.35)*.075;}},
  pick(x,y,canvas,camera){
   const rect=canvas.getBoundingClientRect();if(!rect.width||!rect.height||x<rect.left||x>rect.right||y<rect.top||y>rect.bottom)return null;
   ndc.set((x-rect.left)/rect.width*2-1,1-(y-rect.top)/rect.height*2);ray.setFromCamera(ndc,camera);
   let best:string|null=null,distance=Infinity;
   for(const b of pickable)if(ray.ray.intersectBox(b.box,hit)){const d=hit.distanceToSquared(ray.ray.origin);if(d<distance){best=b.id;distance=d;}}
   return best;
  },
  dispose(){if(!alive)return;alive=false;root.removeFromParent();for(const img of images)img.onload=null;for(const tex of textures)tex.dispose();for(const m of ownedMaterials)m.dispose();for(const g of geometries)g.dispose();},
 };
}
