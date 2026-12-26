import {describe,it,expect} from 'vitest';
import * as THREE from 'three';
import {createCityPark,streetlightLevel,CITY_LAMP_Z} from '../src/cityPark.ts';
import type {CityWorld} from '../src/cityEngine.ts';

describe('city park',()=>{
 it('lights gradually after sunset and fades before morning',()=>{
  expect(streetlightLevel(12*60)).toBe(0);
  expect(streetlightLevel(17*60+45)).toBeCloseTo(.5);
  expect(streetlightLevel(18*60)).toBe(1);
  expect(streetlightLevel(0)).toBe(1);
  expect(streetlightLevel(4*60)).toBe(1);
  expect(streetlightLevel(5*60+45)).toBeCloseTo(.5);
  expect(streetlightLevel(6*60)).toBe(0);
  expect(streetlightLevel(NaN)).toBe(0);
 });
 it('adds only batched park decoration and isolated colliders; no real lights',()=>{
  const scene=new THREE.Scene(),original=new THREE.Group();original.name='Kawasan Pelatihan AUTOJUALAN';scene.add(original);
  const geometry=new THREE.BufferGeometry().copy(new THREE.BoxGeometry().toNonIndexed());
  original.add(new THREE.Mesh(geometry,new THREE.MeshToonMaterial()),new THREE.Mesh(geometry,new THREE.MeshBasicMaterial()));
  const old=new THREE.Box3(new THREE.Vector3(-20,0,-10),new THREE.Vector3(-19,1,-9));
  const colliders=[old],cameraColliders=[old];
  const park=createCityPark(scene,{colliders,cameraColliders} as CityWorld)!;
  expect(park).not.toBeNull();expect(park.lampCount).toBe(CITY_LAMP_Z.length*2+2);
  const root=scene.getObjectByName('AUTOJUALAN park and street lamps')!;
  expect(root.children.length).toBeLessThan(15);
  expect(root.children.every(c=>!(c as THREE.Light).isLight)).toBe(true);
  expect(colliders.length).toBeGreaterThan(1);
  park.update(.065,12*60);expect(scene.getObjectByName('city-streetlight-bulbs')?.visible).toBe(false);
  park.update(.065,20*60);expect(scene.getObjectByName('city-streetlight-bulbs')?.visible).toBe(true);
  const p=(scene.getObjectByName('city-park-fountain-water') as THREE.Mesh).geometry.getAttribute('position');
  const prior=Array.from(p.array);park.update(.065,20*60);park.update(.065,20*60);expect(Array.from(p.array)).not.toEqual(prior);
  park.dispose();expect(scene.getObjectByName(root.name)).toBeUndefined();expect(colliders).toEqual([old]);expect(cameraColliders).toEqual([old]);
 });
});
