import type * as THREE from 'three';
import type {CityEngine,CityInterior,CityPortal} from './cityEngine.ts';

type Mesh=THREE.Mesh<THREE.BufferGeometry,THREE.MeshBasicMaterial>;
type Point=[number,number,number];
const green='#096751',pine='#073f38',gold='#f2bb54',ivory='#fff3d8';

// Use the city's own geometry constructors. One vertex-colored batch per
// space keeps the fluted domes, arches and static guide cheap on mobile.
function shapes(sample:Mesh,batch:Mesh){
 const vertices:number[]=[],colors:number[]=[];
 const tint=sample.material.color.clone();
 function vertex(v:Point,paint:string,light:number){
  tint.set(paint);vertices.push(...v);colors.push(tint.r*light,tint.g*light,tint.b*light);
 }
 function quad(a:Point,b:Point,c:Point,d:Point,paint:string,light=1){
  for(const v of [a,b,c,a,c,d])vertex(v,paint,light);
 }
 function box(x:number,y:number,z:number,w:number,h:number,d:number,paint:string){
  const l=x-w/2,r=x+w/2,b=y-h/2,t=y+h/2,f=z+d/2,k=z-d/2;
  quad([l,b,f],[r,b,f],[r,t,f],[l,t,f],paint);
  quad([l,b,k],[r,b,k],[r,t,k],[l,t,k],paint,.7);
  for(const i of [l,r])quad([i,b,k],[i,b,f],[i,t,f],[i,t,k],paint,.64);
  for(const j of [t,b])quad([l,j,k],[l,j,f],[r,j,f],[r,j,k],paint,j===t?1.18:.58);
 }
 function turn(x:number,z:number,profile:[number,number][],paint:string,n=16,fluted=false){
  for(let i=0;i<n;i++){
   const angle=i*Math.PI*2/n;
   const at=(j:number,k:number):Point=>{
    const a=(i+k)*Math.PI*2/n,[y,r]=profile[j],radius=fluted&&(i+k)%2?r*.967:r;
    return [x+radius*Math.cos(a),y,z+radius*Math.sin(a)];
   };
   for(let j=1;j<profile.length;j++){
    const shade=(.87+.23*Math.sin(angle+.65))*(fluted&&i%2?.76:1);
    quad(at(j-1,0),at(j-1,1),at(j,1),at(j,0),paint,shade);
   }
  }
 }
 function arch(x:number,z:number,width:number,base:number,rise:number,paint:string,thickness:number){
  for(const side of [-1,1]){
   const at=(i:number,outer:number):Point=>{
    const a=i*Math.PI/24;
    return [x+side*(width/2+outer)*Math.cos(a),base+(rise+outer)*(1-Math.pow(1-Math.sin(a),.41)),z];
   };
   for(let i=0;i<12;i++)quad(at(i,0),at(i+1,0),at(i+1,thickness),at(i,thickness),paint);
  }
 }
 // Bake the stationary avatar once. Preserve the reversed faces used
 // for its cartoon outlines without drawing every body part separately.
 function guide(root:THREE.Group,parent:THREE.Group){
  const indices:number[]=[];
  const point=root.position.clone();
  root.updateMatrixWorld(true);
  root.traverseVisible(o=>{
   const m=o as Mesh;
   if(!m.isMesh||m.material.transparent)return;
   const g=m.geometry,pos=g.getAttribute('position'),idx=g.index,start=vertices.length/3;
   const color=m.material.color.clone(),shade=color.getHexString();
   if(shade==='292629')color.set(ivory);
   if(shade==='211f22')color.set('#cdded4');
   if(shade==='ffd500')color.set(green);
   for(let i=0;i<pos.count;i++){
    point.fromBufferAttribute(pos,i).applyMatrix4(m.matrixWorld);
    vertices.push(point.x,point.y,point.z);colors.push(color.r,color.g,color.b);
   }
   const at=(i:number)=>start+(idx?idx.getX(i):i);
   for(let i=0;i<(idx??pos).count;i+=3){
    const a=at(i),b=at(i+1),c=at(i+2);
    if(m.material.side!==1)indices.push(a,b,c);
    if(m.material.side!==0)indices.push(c,b,a);
   }
  });
  const mesh=finish(parent,'PAK HAJI');
  mesh.geometry.setIndex(indices);mesh.material.side=0;
 }
 function finish(parent:THREE.Group,name:string){
  const Geometry=batch.geometry.constructor as new()=>THREE.BufferGeometry;
  const Attribute=batch.geometry.getAttribute('position').constructor as new(a:Float32Array,n:number)=>THREE.BufferAttribute;
  const geometry=new Geometry();
  geometry.setAttribute('position',new Attribute(new Float32Array(vertices),3));
  geometry.setAttribute('color',new Attribute(new Float32Array(colors),3));
  const m=sample.clone();m.geometry=geometry;m.material=sample.material.clone();
  m.material.map=null;m.material.vertexColors=true;m.material.color.set('#ffffff');
  m.material.side=2;m.material.transparent=false;m.material.depthWrite=true;
  m.visible=true;m.position.set(0,0,0);m.rotation.set(0,0,0);m.scale.setScalar(1);m.name=name;parent.add(m);return m;
 }
 return {box,turn,arch,quad,finish,guide};
}

function mosque(s:ReturnType<typeof shapes>,front:number,half:number){
 const {box,turn,arch,quad}=s;
 const z=front-2.96;
 turn(0,z,[[4.19,2.19],[4.43,2.19],[4.55,1.99],[4.97,1.99]],ivory,32);
 turn(0,z,[[4.42,2.22],[4.51,2.22],[4.56,2]],gold,32);
 turn(0,z,[[4.86,2.04],[4.99,2.12],[5.06,2.12],[5.12,1.91]],gold,32);
 turn(0,z,[[5.07,1.92],[5.42,2.08],[5.87,2.1],[6.28,1.94],[6.7,1.59],[7.03,1.06],[7.29,.49],[7.63,.055]],'#09866a',48,true);
 turn(0,z,[[7.38,.31],[7.54,.14],[7.65,.15],[7.76,.055],[7.99,.045]],gold);
 const crescent=(i:number,inner:boolean):Point=>{
  const a=(.27+i*1.46/24)*Math.PI;
  return [.35*Math.cos(a)+(inner?.16*(1-Math.pow(Math.abs(i/12-1),2)):0),8.31+.35*Math.sin(a),z];
 };
 for(let i=0;i<24;i++)quad(crescent(i,false),crescent(i+1,false),crescent(i+1,true),crescent(i,true),gold);
 for(const side of [-1,1]){
  const x=side*(half-.29),tz=front+.02;
  turn(x,tz,[[.02,.46],[.59,.46],[.77,.35],[4.96,.32],[5.18,.5],[5.37,.5],[5.47,.29],[6.06,.29]],ivory,12);
  for(const [y,r] of [[.56,.47],[3.38,.38],[4.58,.38],[5.19,.52],[6,.35]])turn(x,tz,[[y,r],[y+.115,r]],gold,12);
  turn(x,tz,[[5.47,.3],[5.94,.3]],pine,12);
  turn(x,tz,[[6.1,.31],[6.32,.415],[6.54,.34],[6.94,0]],green,16,true);
  turn(x,tz,[[6.8,.075],[7.12,0]],gold,10);
  const col=side*1.45;
  turn(col,front+1.07,[[.05,.18],[.34,.18],[.45,.127],[2.39,.127],[2.55,.18],[2.75,.18]],ivory,10);
  for(const y of [.29,2.42])turn(col,front+1.07,[[y,.19],[y+.09,.19]],gold,10);
  arch(side*2.12,front+.34,1.48,2.09,1.15,green,.14);
  for(const dx of [-.81,.81])box(side*2.12+dx,1.29,front+.34,.14,1.61,.07,green);
 }
 box(0,4.08,front+.38,6.08,1.06,.29,pine);
 box(0,3.02,front+1.3,3.37,.16,.16,gold);
 arch(0,front+1.4,2.6,2.22,1.08,pine,.19);
 arch(0,front+1.41,2.62,2.22,1.08,gold,.06);
 for(const side of [-1,1])box(side*1.4,1.34,front+1.39,.19,1.78,.09,pine);
}

export function furnishHaji(scene:THREE.Scene,room:CityInterior,p:CityPortal,engine:CityEngine){
 const group=room.group,cover=scene.getObjectByName('house-cover-manasik');
 const meshes=group.children.filter(o=>(o as Mesh).isMesh) as Mesh[];
 const signs=meshes.filter(m=>m.material.map),sample=signs[0],batch=meshes.find(m=>!m.material.map);
 const lesson=room.entrances.find(e=>e.id==='lesson');
 if(!sample||!batch||!lesson||!cover)return;
 const textures:THREE.Texture[]=[];
 function sign(parent:THREE.Group,text:string,y:number,z:number,w:number,h:number){
  const canvas=document.createElement('canvas');canvas.width=768;canvas.height=Math.round(768*h/w);
  const ctx=canvas.getContext('2d')!,mid=canvas.height/2;
  ctx.fillStyle=pine;ctx.fillRect(0,0,768,2*mid);
  ctx.strokeStyle=gold;ctx.lineWidth=5;ctx.strokeRect(5,5,758,2*mid-10);
  ctx.fillStyle=gold;
  for(const x of [52,716]){
   ctx.save();ctx.translate(x,mid);ctx.fillRect(-13,-13,26,26);ctx.rotate(Math.PI/4);ctx.fillRect(-13,-13,26,26);ctx.restore();
  }
  ctx.font='900 '+Math.min(95,Math.round(mid*1.22))+'px system-ui,sans-serif';
  ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillStyle=ivory;ctx.fillText(text,384,mid,582);
  const Texture=sample.material.map!.constructor as new(canvas:HTMLCanvasElement)=>THREE.CanvasTexture;
  const tex=new Texture(canvas);tex.colorSpace=sample.material.map!.colorSpace;tex.needsUpdate=true;textures.push(tex);
  const label=sample.clone(),size=sample.geometry as THREE.PlaneGeometry;
  label.name=text;label.visible=true;label.material=sample.material.clone();label.material.map=tex;
  label.scale.set(w/size.parameters.width,h/size.parameters.height,1);
  label.position.set(0,y,z);label.rotation.set(0,0,0);parent.add(label);
 }
 const facade=group.clone(false);facade.name='HAJI DIGITAL · Masjid';cover.add(facade);
 for(const o of cover.children)if((o as Mesh).material?.map)o.visible=false;
 const exterior=shapes(sample,batch);
 mosque(exterior,p.depth/2,p.width/2);exterior.finish(facade,'Kubah dan menara');
 sign(facade,'HAJI DIGITAL',4.08,p.depth/2+.54,5.64,.97);

 // Replace the launch screen with a staffed reception. Keep the waiting area.
 for(const m of signs)if(Math.abs(m.position.x)<.1)m.visible=false;
 const back=-p.depth/2+.24,inside=shapes(sample,batch);
 sign(group,'MANASIK HAJI',2.74,back+.26,5.84,.68);
 inside.box(0,1.49,back+.31,4.59,1,.04,pine);
 for(const x of [-1.78,-.91,.91,1.78]){
  inside.arch(x,back+.34,.68,1.39,.46,gold,.033);
  for(const side of [-1,1])inside.box(x+side*.355,1.23,back+.34,.033,.33,.02,gold);
 }
 const guide=engine.makeAvatar('male').root;
 guide.position.set(0,.06,-1.22);guide.rotation.y=Math.PI;
 shapes(sample,batch).guide(guide,group);
 inside.turn(0,-1.22,[[1.8,.15],[1.95,.14],[1.975,0]],pine);
 inside.turn(0,-1.22,[[1.82,.151],[1.836,.151]],gold);
 inside.box(0,.53,-.57,1.91,.96,.72,green);
 inside.box(0,1.04,-.57,2.08,.12,.85,gold);
 inside.box(0,.15,-.57,1.95,.12,.76,pine);
 sign(group,'PAK HAJI',.62,-.19,1.65,.49);
 // Move the native yellow interaction tile to the visitor side of the desk.
 const visitorZ=.74;
 for(const m of meshes){
  if(m.material.map)continue;
  const g=m.geometry,pos=g.getAttribute('position');
  let changed=false;
  for(let i=0;i<pos.count;i++){
   if(pos.getY(i)<.0524||pos.getY(i)>.081||Math.abs(pos.getX(i))>.46||Math.abs(pos.getZ(i)-back-1.44)>.41)continue;
   pos.setZ(i,pos.getZ(i)+visitorZ-back-1.44);changed=true;
  }
  if(changed){pos.needsUpdate=true;g.computeBoundingBox();g.computeBoundingSphere();}
 }
 inside.finish(group,'Resepsionis');
 const point=(x:number,y:number,z:number)=>p.interiorOrigin.clone().set(x,y,z).applyMatrix4(group.matrixWorld);
 lesson.label='Temui Pak Haji';lesson.position.copy(point(0,0,visitorZ));
 room.colliders.push(p.bounds.clone().setFromPoints([point(-1.04,0,-1.61),point(1.04,1.98,-.145)]));
 const dispose=room.dispose;
 room.dispose=()=>{textures.forEach(t=>t.dispose());facade.traverse(o=>{const m=o as Mesh;if(m.isMesh){if(m.geometry!==sample.geometry)m.geometry.dispose();m.material.dispose();}});facade.removeFromParent();dispose();};
}
