import {describe,expect,it} from 'vitest';
import * as THREE from 'three';
import {createCameraCollision,cameraEase} from '../src/cameraCollision.ts';
import {ThirdPersonCamera} from '../src/adventure/thirdPersonCamera.ts';
const v=(x:number,y:number,z:number)=>new THREE.Vector3(x,y,z);
const box=(a:number,b:number)=>new THREE.Box3(v(a,-2,-2),v(b,3,2));
describe('camera safety',()=>{
 it('shortens the boom before the nearest wall, independent of blocker order',()=>{
  const collide=createCameraCollision([box(5,6),box(2,3)],.18);
  const p=collide(v(0,1,0),v(10,1,0));expect(p.x).toBeCloseTo(1.76);
 });
 it('does not shorten an unobstructed finite segment',()=>{
  const collide=createCameraCollision([box(5,6)]);
  expect(collide(v(0,1,0),v(3,1,0)).toArray()).toEqual([3,1,0]);
  expect(collide(v(0,1,0),v(-3,1,0)).toArray()).toEqual([-3,1,0]);
 });
 it('collapses safely when the pivot overlaps a proxy or a wall is extremely close',()=>{
  const collide=createCameraCollision([box(0,2)]);
  expect(collide(v(1,1,0),v(6,1,0)).toArray()).toEqual([1,1,0]);
  const close=createCameraCollision([box(.2,2)],.18);
  expect(close(v(0,1,0),v(6,1,0)).x).toBe(0);
 });
 it('constrains the smoothed District camera on a sharp orbit',()=>{
  const wall=new THREE.Box3(v(-2,-1,-4),v(2,8,-2)),camera=new THREE.PerspectiveCamera();
  const rig=new ThirdPersonCamera(camera,[wall]);
  rig.update(0,0,Math.PI,.016);rig.update(0,0,0,.1);
  rig.update(0,0,0,.1);rig.update(0,0,0,.1);
  expect(camera.position.z).toBeGreaterThan(-2);
  expect(camera.position.toArray().every(Number.isFinite)).toBe(true);
 });
 it('keeps smoothing consistent at normal frame rates and bounds long frame spikes',()=>{
  const samples=[24,30,60,120].map(hz=>{let x=0;for(let i=0;i<hz;i++)x+=(1-x)*cameraEase(7,1/hz);return x;});
  for(const x of samples)expect(x).toBeCloseTo(samples[0],10);
  expect(cameraEase(7,10)).toBe(cameraEase(7,.1));
  expect(cameraEase(7,NaN)).toBe(0);
 });
});
