import {describe,expect,it} from 'vitest';
import {bodyClear,clearGroundPoint,clearGroundSegment,recoverLocalGround,sweepGround,vehicleExitCandidates} from '../src/sim/GroundCollision.ts';
describe('ground collision and safe recovery',()=>{
 it('prevents crossing a narrow wall at walking or sprint speed',()=>{
  const walkable=(x:number)=>x<.25||x>.35;
  const r=sweepGround({x:0,z:0},{x:1,z:0},[],walkable);
  expect(r.hit).toBe(true);expect(r.x).toBeLessThan(.25);
 });
 it('slides along walls without entering them',()=>{
  const r=sweepGround({x:0,z:0},{x:1,z:1},[],x=>x<.3);
  expect(r.hit).toBe(true);expect(r.x).toBeLessThan(.3);expect(r.z).toBeCloseTo(1);
 });
 it('permits leaving an existing body overlap but rejects moving deeper',()=>{
  const b=[{x:0,z:0}];expect(bodyClear({x:.1,z:0},{x:.2,z:0},b)).toBe(true);
  expect(bodyClear({x:.2,z:0},{x:.1,z:0},b)).toBe(false);
  expect(clearGroundPoint({x:.8,z:0},b)).toBe(true);
 });
 it('recovers only to a nearby verified free position when currently trapped',()=>{
  const b=[{x:0,z:0}],p={x:0,z:0},safe={x:.7,z:0};
  expect(recoverLocalGround(p,safe,b,()=>true)).toEqual(safe);
  expect(recoverLocalGround(p,{x:2,z:0},b,()=>true)).toBeNull();
  expect(recoverLocalGround(safe,p,b,()=>true)).toBeNull();
  expect(recoverLocalGround(p,safe,b,x=>x<.3||x>.4)).toBeNull();
 });
 it('validates the entire auto-walk segment rather than a midpoint alone',()=>{
  expect(clearGroundSegment({x:0,z:0},{x:1,z:0},x=>x<.2||x>.35)).toBe(false);
  expect(clearGroundSegment({x:0,z:0},{x:1,z:0},()=>true)).toBe(true);
 });
 it('provides front and rear exit options when both sides are blocked',()=>{
  const candidates=vehicleExitCandidates({x:0,z:0,yaw:0},1,2);
  expect(candidates).toHaveLength(8);
  const exit=candidates.find(p=>Math.abs(p.x)<.1&&Math.abs(p.z)>2);
  expect(exit).toEqual({x:0,z:-3.1});
 });
});
