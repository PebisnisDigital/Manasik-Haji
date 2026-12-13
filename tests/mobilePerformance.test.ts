import {describe,expect,it} from 'vitest';
import {nextFrameDeadline,performanceWindow,activeUploadRange} from '../src/mobilePerformance.ts';
import {drawNamePlate} from '../src/characters/NamePlate.ts';
describe('mobile performance budget',()=>{
 it.each([60,90,120])('schedules about 24 fps at %i Hz rather than rounding down',hz=>{
  let deadline=-Infinity,frames=0;
  for(let i=0;i<hz*10;i++){const next=nextFrameDeadline(i*1000/hz,deadline,24);if(next!==null){deadline=next;frames++;}}
  expect(frames).toBeGreaterThanOrEqual(239);expect(frames).toBeLessThanOrEqual(241);
 });
 it('does not burst render after a long background gap',()=>{
  const next=nextFrameDeadline(10000,50,24)!;expect(next).toBeCloseTo(10000+1000/24);
  expect(nextFrameDeadline(10001,next,24)).toBeNull();expect(nextFrameDeadline(NaN,next,24)).toBeNull();
 });
 it('preserves a normal 60 fps cadence and discards invalid measurement intervals',()=>{
  let deadline=-Infinity,frames=0;for(let i=0;i<60;i++){const n=nextFrameDeadline(i*1000/60,deadline,60);if(n!==null){deadline=n;frames++;}}
  expect(frames).toBe(60);expect(performanceWindow(100,141.7)).toBeCloseTo(41.7);expect(performanceWindow(100,2000)).toBe(0);
 });
 it('limits GPU upload to the current active instance range',()=>{
  expect(activeUploadRange(12,4)).toEqual({start:0,count:48});expect(activeUploadRange(0,3).count).toBe(0);
 });
 it('draws a nameplate without modern roundRect support',()=>{
  let rectCalled=false;const ctx={canvas:{width:256,height:64},clearRect(){},createLinearGradient(){return {addColorStop(){}};},beginPath(){},rect(){rectCalled=true;},fill(){},stroke(){},measureText(){return {width:30};},fillText(){}} as unknown as CanvasRenderingContext2D;
  expect(()=>drawNamePlate(ctx,'Pak Asep')).not.toThrow();expect(rectCalled).toBe(true);
 });
});
