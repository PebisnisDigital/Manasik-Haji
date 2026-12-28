import type * as THREE from 'three';
import type {CityInterior,CityPortal,CityWorld} from './cityEngine.ts';

// Local +Z faces the doorway. Keep the central aisle and door swing clear.
export const officeDesks=[
 {id:'wa',name:'Bu Salma',label:'WhatsApp',side:-1,z:3.2,model:0},
 {id:'threads',name:'Pak Hasan',label:'Threads',side:-1,z:0,model:1},
 {id:'instagram',name:'Pak Mali',label:'Instagram',side:-1,z:-3.2,model:2},
 {id:'affiliate',name:'Bu Rani',label:'LINK',side:1,z:3.6,model:0},
 {id:'promosi',name:'Pak Dimas',label:'Bahan Promosi',side:1,z:1.2,model:1},
 {id:'network',name:'Bu Sari',label:'Jaringan',side:1,z:-1.2,model:0},
 {id:'commission',name:'Pak Arif',label:'Komisi & Pencairan',side:1,z:-3.6,model:2}
] as const;
export const officeDepth=12;
const deskX=2.08,stopX=.95;
type Batch=THREE.Mesh<THREE.BufferGeometry,THREE.MeshBasicMaterial>;

// The city batches its static walls by paint. Move only each office's rear
// edge, keeping the original glass frontage, threshold and street unchanged.
export function extendOffices(scene:THREE.Scene,world:CityWorld){
 extendBuilding(scene,world,'office',officeDepth);
 extendBuilding(scene,world,'manasik',8.4);
}
function extendBuilding(scene:THREE.Scene,world:CityWorld,id:'office'|'manasik',depth:number){
 const p=world.portals.find(v=>v.id===id);
 const city=scene.getObjectByName('Kawasan Pelatihan AUTOJUALAN');
 const side=id==='office'?-1:1;
 if(!p||!city||Math.abs(p.rotationY+side*Math.PI/2)>.001||p.depth>=depth)return;
 const rear=p.interiorOrigin.x+side*p.depth/2,shift=side*(depth-p.depth);
 const atRear=(x:number,z:number)=>Math.abs(x-rear)<.43&&Math.abs(z-p.interiorOrigin.z)<p.width/2+.45;
 const walls=new Set(['fff8e7','f6efdc','211e1c']);
 city.traverse(object=>{
  const mesh=object as Batch;
  if(!mesh.isMesh||Array.isArray(mesh.material))return;
  const cover=mesh.parent?.name==='house-cover-'+id&&!mesh.material.map;
  if(!cover&&(mesh.parent!==city||!walls.has(mesh.material.color.getHexString())))return;
  const g=mesh.geometry,pos=g.getAttribute('position');
  let changed=false;
  for(let i=0;i<pos.count;i++){
   if(!atRear(pos.getX(i),pos.getZ(i)))continue;
   pos.setX(i,pos.getX(i)+shift);changed=true;
  }
  if(changed){pos.needsUpdate=true;g.computeBoundingBox();g.computeBoundingSphere();}
 });
 // Both collision lists share the same wall boxes.
 const edge=side===1?'max':'min',opposite=side===1?'min':'max';
 for(const b of new Set([...world.colliders,...world.cameraColliders])){
  if(!atRear(b[edge].x,b.min.z)||!atRear(b[edge].x,b.max.z))continue;
  b[edge].x+=shift;if(Math.abs(b[opposite].x-rear)<.43)b[opposite].x+=shift;
 }
 p.bounds[edge].x+=shift;p.interiorOrigin.x+=shift/2;p.depth=depth;
}

// Reuse the approved engine's seated employees, desks, chairs, laptops and
// floor markers. Rebatch triangles by material so copies share draw calls.
export function furnishOffice(room:CityInterior,p:CityPortal){
 const {group,colliders,entrances}=room;
 const signs=group.children.filter(o=>(o as Batch).isMesh&&(o as Batch).material.map) as Batch[];
 const sample=signs[0];
 const back=-p.depth/2+.27,deskZ=back+1.92;
 const groups=[0,1,2].map(model=>officeDesks.filter(d=>d.model===model));
 const accents=new Set(['16a567','3c3940','c54992']);
 const scale=Math.min(1,(p.depth-1.8)/10.2);
 for(const node of group.children){
  const mesh=node as Batch;
  if(!mesh.isMesh||mesh.material.map)continue;
  const g=mesh.geometry,pos=g.getAttribute('position'),norm=g.getAttribute('normal');
  g.computeBoundingBox();
  if(g.boundingBox!.max.y<.04)continue; // native tiled floor
  // Keep platform colors on the left. Use a shared yellow trim on the
  // affiliate desks and matching floor markers without adding draw calls.
  const paint=mesh.material.color;
  const trim=accents.has(paint.getHexString())?paint.clone().set('#ffea00'):null;
  const points:number[]=[],normals:number[]=[],colors:number[]=[];
  for(let i=0;i<pos.count;i+=3){
   const x=(pos.getX(i)+pos.getX(i+1)+pos.getX(i+2))/3;
   const z=(pos.getZ(i)+pos.getZ(i+1)+pos.getZ(i+2))/3;
   const source=x<-1.075?0:x>1.075?2:1;
   const fromDesk=z>back+.22&&z<deskZ+2.04;
   if(!fromDesk&&z<p.depth/2-1.63)continue; // old sign frames and bench
   for(const d of fromDesk?groups[source]:[null]){
    for(let j=i;j<i+3;j++){
     const px=pos.getX(j),pz=pos.getZ(j),nx=norm?.getX(j)??0,nz=norm?.getZ(j)??0;
     if(trim){
      const c=d?.side===1?trim:paint;colors.push(c.r,c.g,c.b);
     }
     if(d){
      const localZ=pz-deskZ;
      const pad=localZ>.84?deskX-stopX-1.45:0;
      points.push(d.side*(deskX-localZ-pad),pos.getY(j),d.z*scale+d.side*(px-(source-1)*2.15));
      normals.push(-d.side*nz,norm?.getY(j)??0,d.side*nx);
     }else{
      points.push(px,pos.getY(j),pz);normals.push(nx,norm?.getY(j)??0,nz);
     }
    }
   }
  }
  if(!points.length){mesh.visible=false;continue;}
  const Attribute=pos.constructor as new(a:Float32Array,n:number)=>THREE.BufferAttribute;
  if(trim){
   g.setAttribute('color',new Attribute(new Float32Array(colors),3));
   paint.set('#ffffff');mesh.material.vertexColors=true;
  }
  g.setAttribute('position',new Attribute(new Float32Array(points),3));
  if(norm)g.setAttribute('normal',new Attribute(new Float32Array(normals),3));
  g.computeBoundingBox();g.computeBoundingSphere();
 }
 for(const s of signs)s.visible=false;
 const textures:THREE.Texture[]=[];
 function sign(lines:string[],x:number,y:number,z:number,yaw:number,w:number,h:number,bg:string,fg:string){
  const canvas=document.createElement('canvas');canvas.width=512;canvas.height=Math.round(512*h/w);
  const ctx=canvas.getContext('2d')!;
  ctx.fillStyle='#151619';ctx.fillRect(0,0,512,canvas.height);
  ctx.fillStyle=bg;ctx.fillRect(5,5,502,canvas.height-10);
  ctx.fillStyle=fg;ctx.textAlign='center';ctx.textBaseline='middle';
  lines.forEach((text,i)=>{
   ctx.font='800 '+Math.floor(Math.min(70,canvas.height*(lines.length===1?.62:i===0?.35:.24)))+'px system-ui,sans-serif';
   ctx.fillText(text,256,canvas.height*(lines.length===1?.5:i===0?.34:.735),472);
  });
  const m=sample.clone();m.visible=true;
  m.material=sample.material.clone();
  const Texture=sample.material.map!.constructor as new(canvas:HTMLCanvasElement)=>THREE.CanvasTexture;
  const tex=new Texture(canvas);tex.colorSpace=sample.material.map!.colorSpace;
  tex.needsUpdate=true;textures.push(tex);m.material.map=tex;
  const size=sample.geometry as THREE.PlaneGeometry;
  m.scale.set(w/size.parameters.width,h/size.parameters.height,1);
  m.position.set(x,y,z);m.rotation.y=yaw;m.name=lines.join(' · ');group.add(m);
 }
 const yellow='#ffea00',ink='#18191a';
 sign(['KANTOR AUTOJUALAN'],0,3.04,back+.04,0,5.8,.65,ink,'#ffffff');
 sign(['←  AUTOJUALAN'],-1.49,2.27,back+.05,0,2.92,.66,yellow,ink);
 sign(['AFFILIATE  →'],1.49,2.27,back+.05,0,2.92,.66,ink,yellow);
 const point=(x:number,z:number,y=0)=>p.interiorOrigin.clone().set(x,y,z).applyMatrix4(group.matrixWorld);
 entrances.length=0;colliders.length=0;
 const block=(x:number,z:number,w:number,d:number,height:number)=>{
  colliders.push(p.bounds.clone().setFromPoints([point(x-w/2,z-d/2),point(x+w/2,z+d/2,height)]));
 };
 for(const d of officeDesks){
  const z=d.z*scale,x=d.side*deskX;
  const left=d.side===-1;
  sign([d.label,d.name],d.side*2.56,2.36-z*.097,z,-d.side*.9,1.88,.72,left?yellow:ink,left?ink:yellow);
  sign([d.name],d.side*(deskX-.41),.53,z,-d.side*Math.PI/2,1.35,.35,ink,'#ffffff');
  block(x,z,.94,1.78,1.28);block(x+d.side*.92,z,.78,.78,1.51);
  entrances.push({id:d.id,label:d.name+' · '+d.label,position:point(d.side*stopX,z)});
 }
 for(const side of [-1,1])block(side*(p.width/2-.67),p.depth/2-.99,.46,.46,.9);
 const dispose=room.dispose;
 room.dispose=()=>{textures.forEach(t=>t.dispose());dispose();};
}
