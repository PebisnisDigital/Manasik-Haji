import {describe,expect,it} from 'vitest';
import * as THREE from 'three';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';
import {resizeCinemaScreen} from '../src/cityCinemaGeometry.ts';
import type {CityInterior,CityPortal} from '../src/cityEngine.ts';

function cinema(width=9.31,depth=10.29){
 const group=new THREE.Group(),pane=new THREE.Mesh(new THREE.PlaneGeometry(Math.min(6.93,width-1.21),2.15));
 pane.position.set(0,2.25,-depth/2+.477);group.add(pane);
 const placement=new THREE.Vector3(0,2.25,-depth/2+.395);
 function box(outline=false){
  const g=new THREE.BoxGeometry(Math.min(7.15,width-.99),2.35,.14);
  if(outline){
   const p=g.getAttribute('position'),n=g.getAttribute('normal');
   for(let i=0;i<p.count;i++)p.setXYZ(i,p.getX(i)+n.getX(i)*.018,p.getY(i)+n.getY(i)*.018,p.getZ(i)+n.getZ(i)*.018);
  }
  g.translate(...placement.toArray());
  const flat=g.toNonIndexed();g.dispose();return flat;
 }
 const furniture=new THREE.BoxGeometry(.43,.79,.18).translate(-3.55,2.47,-depth/2+.415).toNonIndexed();
 const frame=mergeGeometries([box(),furniture])!;
 const outline=mergeGeometries([box(true),furniture.clone()])!;
 group.add(new THREE.Mesh(frame),new THREE.Mesh(outline));
 const interior={group,entrances:[],colliders:[],dispose(){}} as CityInterior;
 return{interior,portal:{width,depth} as CityPortal,pane,frame,outline};
}

describe('physical cinema 16:9 frame',()=>{
 for(const [width,depth] of [[9.31,10.29],[7.6,8.4]])it('resizes only frame and screen in '+width+'m room',()=>{
  const {interior,portal,pane,frame,outline}=cinema(width,depth);
  const p=frame.getAttribute('position'),o=outline.getAttribute('position');
  const before=Array.from(p.array).slice(36*3),obefore=Array.from(o.array).slice(36*3);
  expect(resizeCinemaScreen(interior,portal)).toBe(true);
  expect(pane.geometry.parameters.width*pane.scale.x/pane.geometry.parameters.height).toBeCloseTo(16/9,8);
  expect(Array.from(p.array).slice(36*3)).toEqual(before);
  expect(Array.from(o.array).slice(36*3)).toEqual(obefore);
  expect(Math.max(...Array.from(p.array).slice(0,108).filter((_,i)=>i%3===0))*2).toBeCloseTo(2.15*16/9+.22,5);
  const scale=pane.scale.x;expect(resizeCinemaScreen(interior,portal)).toBe(true);expect(pane.scale.x).toBe(scale);
 });
 it('fails without altering the plane if the expected merged frame is absent',()=>{
  const {interior,portal,pane}=cinema();interior.group.remove(interior.group.children[1]);
  expect(resizeCinemaScreen(interior,portal)).toBe(false);expect(pane.scale.x).toBe(1);
 });
});
