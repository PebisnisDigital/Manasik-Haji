import {describe,it,expect} from 'vitest';
import {screenHomography,findCinemaScreen} from '../src/cityCinema.ts';
import type {CityInterior,CityPortal} from '../src/cityEngine.ts';

describe('in-world cinema screen projection',()=>{
 it('maps the logical rectangle to the projected perspective corners exactly',()=>{
  const points:[{x:number;y:number},{x:number;y:number},{x:number;y:number},{x:number;y:number}]=[{x:15,y:30},{x:320,y:10},{x:290,y:205},{x:40,y:190}];
  const width=1200,height=480,m=screenHomography(points,width,height)!;
  const transform=(x:number,y:number)=>{const w=m[3]*x+m[7]*y+m[15];return{x:(m[0]*x+m[4]*y+m[12])/w,y:(m[1]*x+m[5]*y+m[13])/w};};
  [[0,0],[width,0],[width,height],[0,height]].forEach(([x,y],i)=>{
   const result=transform(x,y);expect(result.x).toBeCloseTo(points[i].x,6);expect(result.y).toBeCloseTo(points[i].y,6);
  });
 });
 it('refuses degenerate, invalid dimension and nonfinite projections',()=>{
  const same=[{x:1,y:1},{x:1,y:1},{x:1,y:1},{x:1,y:1}] as [{x:number;y:number},{x:number;y:number},{x:number;y:number},{x:number;y:number}];
  expect(screenHomography(same,640,360)).toBeNull();
  expect(screenHomography(same,0,360)).toBeNull();
  expect(screenHomography(same,640,Infinity)).toBeNull();
 });
 it('finds only the exact cinema plane rather than unrelated props',()=>{
  const depth=10.29;
  const plane={isMesh:true,geometry:{type:'PlaneGeometry',parameters:{height:2.15,width:6.93}},position:{x:0,y:2.12,z:-depth/2+0.477},userData:{cityCinema16x9:true}};
  const wrong={...plane,position:{x:0,y:2.54,z:depth/2-.055}};
  const unadapted={...plane,userData:{}};
  const building={group:{children:[wrong,unadapted,plane]}} as unknown as CityInterior;
  expect(findCinemaScreen(building,{depth} as CityPortal)).toBe(plane);
  expect(findCinemaScreen({group:{children:[wrong,unadapted]}} as unknown as CityInterior,{depth} as CityPortal)).toBeNull();
 });
});
