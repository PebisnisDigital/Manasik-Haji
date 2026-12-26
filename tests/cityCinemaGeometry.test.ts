import {describe,expect,it} from 'vitest';
import * as THREE from 'three';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';
import {resizeCinemaScreen,getCinemaSeats,cinemaFloorHeight} from '../src/cityCinemaGeometry.ts';
import {nearbyCinemaSeat} from '../src/citySeats.ts';
import type {CityInterior,CityPortal} from '../src/cityEngine.ts';

/** Native auditorium geometry recipe (same dimensions, chairs and collision footprints as approved engine). */
function cinema(width=9.31,depth=10.29,rotationY=0){
 const group=new THREE.Group();group.position.set(4,0,9);group.rotation.y=rotationY;group.updateMatrixWorld(true);
 const pane=new THREE.Mesh(new THREE.PlaneGeometry(Math.min(6.93,width-1.21),2.15),new THREE.MeshBasicMaterial());
 pane.position.set(0,2.25,-depth/2+.477);group.add(pane);
 const placement=new THREE.Vector3(0,2.25,-depth/2+.395);
 function box(outline=false){
  const g=new THREE.BoxGeometry(Math.min(7.15,width-.99),2.35,.14);
  if(outline){const p=g.getAttribute('position'),n=g.getAttribute('normal');for(let i=0;i<p.count;i++)p.setXYZ(i,p.getX(i)+n.getX(i)*.018,p.getY(i)+n.getY(i)*.018,p.getZ(i)+n.getZ(i)*.018);}
  g.translate(...placement.toArray());const flat=g.toNonIndexed();g.dispose();return flat;
 }
 const u=width/2-.25,d=depth/2-.24,rows=[-1.05,.35,1.75].map(z=>z*Math.max(.8,Math.min(1.27,d/3.9))),cols=[1.09,1.77,2.45].map(x=>x*Math.max(.8,Math.min(1.2,u/3.5)));
 const furniture=new THREE.BoxGeometry(.43,.79,.18).translate(-3.55,2.47,-depth/2+.415).toNonIndexed();
 const colliders:THREE.Box3[]=[],chairs:THREE.BufferGeometry[]=[];
 for(const z of rows)for(const sign of [-1,1])for(const x0 of cols){const x=x0*sign;
  for(const [X,Y,Z,w,h,l] of [[x,.24,z,.53,.3,.51],[x,.52,z-.035,.56,.15,.55],[x,.92,z+.22,.57,.7,.16],[x,1.205,z+.22,.49,.12,.16],[x-.307,.55,z,.065,.44,.5],[x+.307,.55,z,.065,.44,.5],[x-.307,.78,z-.04,.082,.07,.45],[x+.307,.78,z-.04,.082,.07,.45]]){
   chairs.push(new THREE.BoxGeometry(w,h,l).translate(X,Y,Z).toNonIndexed());
  }
  colliders.push(new THREE.Box3(new THREE.Vector3(x-.33,0,z-.315),new THREE.Vector3(x+.33,1.28,z+.315)).applyMatrix4(group.matrixWorld));
 }
 const frame=mergeGeometries([box(),furniture,...chairs])!,outline=mergeGeometries([box(true),furniture.clone()])!;
 group.add(new THREE.Mesh(frame),new THREE.Mesh(outline));
 const interior={group,entrances:[],colliders,dispose(){}} as CityInterior;
 return{interior,portal:{width,depth,rotationY,interiorOrigin:group.position.clone()} as CityPortal,pane,frame,outline};
}
describe('physical cinema wall-sized screen and stepped seating',()=>{
 for(const [width,depth] of [[9.31,10.29],[7.6,8.4]])it('resizes auditorium while preserving unrelated furniture in '+width+'m room',()=>{
  const {interior,portal,pane,frame,outline}=cinema(width,depth);
  const p=frame.getAttribute('position'),o=outline.getAttribute('position');
  // The unrelated side speaker follows the 36 vertices of the original frame.
  const before=Array.from(p.array).slice(108,216),obefore=Array.from(o.array).slice(108);
  expect(resizeCinemaScreen(interior,portal)).toBe(true);
  const physicalWidth=pane.geometry.parameters.width*pane.scale.x,physicalHeight=pane.geometry.parameters.height*pane.scale.y;
  expect(physicalWidth/physicalHeight).toBeCloseTo(16/9,8);
  expect(physicalWidth).toBeGreaterThan(width*.65);expect(physicalHeight).toBeGreaterThan(2.9);
  expect(pane.position.y).toBeCloseTo(2.12,6);
  expect(Array.from(p.array).slice(108,216)).toEqual(before);expect(Array.from(o.array).slice(108)).toEqual(obefore);
  expect(Math.max(...Array.from(p.array).slice(0,108).filter((_,i)=>i%3===0))*2).toBeCloseTo(physicalWidth+.22,5);
  const scale=pane.scale.clone(),count=interior.group.children.length;
  expect(resizeCinemaScreen(interior,portal)).toBe(true);expect(pane.scale).toEqual(scale);expect(interior.group.children.length).toBe(count);
 });
 for(const rotationY of [0,Math.PI])it('places nine centered seats on three stepped tiers, with clear approach points and side aisles, yaw '+rotationY,()=>{
  const {interior,portal}=cinema(9.31,10.29,rotationY);
  expect(resizeCinemaScreen(interior,portal)).toBe(true);
  const seats=getCinemaSeats(interior,portal);
  expect(seats.length).toBe(9);expect(new Set(seats.map(s=>s.id)).size).toBe(9);expect(interior.colliders).toHaveLength(9);
  for(const row of [1,2,3]){
   const positions=seats.filter(s=>s.id.startsWith('seat-'+row+'-')).map(s=>interior.group.worldToLocal(s.position.clone()).x);
   expect(positions.length).toBe(3);expect(positions[0]).toBeCloseTo(-.86,6);expect(positions[1]).toBeCloseTo(0,6);expect(positions[2]).toBeCloseTo(.86,6);
  }expect(new Set(seats.map(s=>s.position.y.toFixed(3))).size).toBe(3);
  for(const seat of seats){
   expect(seat.position.y-cinemaFloorHeight(portal,seat.position.x,seat.position.z)).toBeCloseTo(.595,6);
   expect(seat.approach.y).toBeCloseTo(0,6);expect(seat.yaw).toBe(rotationY);
   expect(interior.colliders.some(box=>seat.approach.x>box.min.x-.34&&seat.approach.x<box.max.x+.34&&seat.approach.z>box.min.z-.34&&seat.approach.z<box.max.z+.34)).toBe(false);
   expect(nearbyCinemaSeat(seats,seat.approach)?.id).toBe(seat.id);
   expect(nearbyCinemaSeat(seats,seat.approach.clone().add(new THREE.Vector3(4,0,0)))).toBeNull();
  }
  expect(interior.group.getObjectByName('cinema-tier-platforms')).toBeTruthy();
  expect(interior.group.getObjectByName('cinema-stair-nosings')).toBeTruthy();
  expect(interior.group.getObjectByName('cinema-aisle-step-lights')).toBeTruthy();
 });
 it('fails closed on unrelated non-cinema geometry without modifying the room',()=>{
  const {interior,portal,pane}=cinema();interior.group.remove(interior.group.children[1]);
  expect(resizeCinemaScreen(interior,portal)).toBe(false);expect(pane.scale.x).toBe(1);expect(getCinemaSeats(interior,portal)).toHaveLength(0);
 });
});
