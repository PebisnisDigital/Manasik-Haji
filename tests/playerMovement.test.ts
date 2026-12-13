import {describe,expect,it} from 'vitest';
import {cameraMove,stickVector,stepManualVelocity} from '../src/playerMovement.ts';

describe('shared player movement',()=>{
 it('ignores joystick jitter and normalizes diagonal stick travel',()=>{
  expect(stickVector(.05,.06)).toEqual({x:0,y:0});
  const a=stickVector(.5,0);expect(a.x).toBeCloseTo((.5-.14)/.86);
  const b=stickVector(2,2);expect(Math.hypot(b.x,b.y)).toBeCloseTo(1);
  expect(stickVector(NaN,1)).toEqual({x:0,y:0});
 });
 it('does not allow diagonal or combined keyboard and touch speed boosts',()=>{
  for(const yaw of [0,Math.PI/2,Math.PI,-Math.PI/3]){
   for(const [f,r] of [[1,0],[1,1],[2,2]]){const p=cameraMove(f,r,yaw);expect(Math.hypot(p.x,p.z)).toBeCloseTo(1);}
  }
  expect(cameraMove(1,0,0)).toEqual({x:0,z:1});
  expect(cameraMove(0,1,0)).toEqual({x:-1,z:0});
  expect(cameraMove(0,0,0)).toEqual({x:0,z:0});
 });
 it('accelerates consistently at 24/30/60/120 FPS',()=>{
  const samples=[24,30,60,120].map(hz=>{let v={x:0,z:0};for(let n=0;n<hz/2;n++)v=stepManualVelocity(v,{x:0,z:2.8},1/hz);return v.z;});
  for(const sample of samples)expect(sample).toBeCloseTo(samples[0],9);
 });
 it('stops immediately on release, pause or invalid input',()=>{
  const v={x:1,z:2};expect(stepManualVelocity(v,{x:0,z:0},.016)).toEqual({x:0,z:0});
  expect(stepManualVelocity(v,{x:0,z:2},.016,false)).toEqual({x:0,z:0});
  expect(stepManualVelocity(v,{x:0,z:2},NaN)).toEqual({x:0,z:0});
 });
 it('never travels backwards after a sharp reversal or exceeds a lower speed cap',()=>{
  expect(stepManualVelocity({x:0,z:4.4},{x:0,z:-2.8},.016).z).toBeLessThan(0);
  const v=stepManualVelocity({x:0,z:4.4},{x:0,z:.5},.016);
  expect(Math.hypot(v.x,v.z)).toBeLessThanOrEqual(.5);
 });
});
