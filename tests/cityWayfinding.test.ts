import {describe,expect,it} from 'vitest';
import {directionText,navigationCue,shouldRequestRoute} from '../src/adventure/cityWayfinding.ts';
import {citySegmentClear,cityRoute} from '../src/adventure/cityNavigation.ts';
const p={x:0,z:0},goal={x:10,z:10};
describe('city wayfinding',()=>{
 it('gives turn cues relative to heading, including wrapped yaw',()=>{
  expect(directionText(p,{x:0,z:10},0)).toBe('Lurus');
  expect(directionText(p,{x:10,z:0},0)).toBe('Belok kiri');
  expect(directionText(p,{x:-10,z:0},0)).toBe('Belok kanan');
  expect(directionText(p,{x:0,z:-10},0)).toBe('Putar balik');
  expect(directionText(p,{x:0,z:10},Math.PI*2)).toBe('Lurus');
 });
 it('uses the next reachable turn instead of a straight line through a building',()=>{
  const wall={x:5,z:5,w:4,d:4},clear=(a:typeof p,b:typeof p)=>citySegmentClear(a,b,[wall]);
  const cue=navigationCue(p,0,goal,[p,{x:0,z:10},goal],clear,false);
  expect(cue.kind).toBe('route');expect(cue.waypoint).toEqual({x:0,z:10});
  expect(cue.distance).toBe(20);
  expect(navigationCue(p,0,goal,[],clear,false)).toMatchObject({kind:'unavailable',waypoint:null});
  expect(navigationCue(p,0,goal,[],clear,true)).toMatchObject({kind:'searching',waypoint:null});
 });
 it('allows safe direct guidance without a worker and detects arrival only on clear ground',()=>{
  expect(navigationCue(p,0,goal,[],()=>true,false)).toMatchObject({kind:'direct',waypoint:goal});
  expect(navigationCue({x:9,z:10},0,goal,[],()=>true,false)).toMatchObject({kind:'arrived',waypoint:null});
  expect(navigationCue({x:9,z:10},0,goal,[],()=>false,false).kind).toBe('unavailable');
 });
 it('checks thin walls even between sampled grid points',()=>{
  const wall={x:.43,z:0,w:.02,d:1};
  expect(citySegmentClear(p,{x:2,z:0},[wall],0)).toBe(false);
  expect(citySegmentClear({x:0,z:2},{x:2,z:2},[wall],0)).toBe(true);
 });
 it('retries missing routes even when stationary, throttles requests and rejects stale waiting loops',()=>{
  const base={worker:true,changed:false,forced:false,pending:false,elapsed:2600,moved:0,deviation:Infinity,hasRoute:false,usable:false};
  expect(shouldRequestRoute(base)).toBe(true);
  expect(shouldRequestRoute({...base,elapsed:100})).toBe(false);
  expect(shouldRequestRoute({...base,pending:true})).toBe(false);
  expect(shouldRequestRoute({...base,pending:true,elapsed:8001})).toBe(true);
  expect(shouldRequestRoute({...base,forced:true,elapsed:0})).toBe(true);
  expect(shouldRequestRoute({...base,worker:false,forced:true})).toBe(false);
  expect(shouldRequestRoute({...base,hasRoute:true,usable:true,deviation:0,moved:6})).toBe(false);
 });
 it('returns a route whose segments do not cut the obstacle',()=>{
  const wall={x:0,z:0,w:12,d:12};
  const path=cityRoute({x:-15,z:0},{x:15,z:0},[],[wall]);
  expect(path.length).toBeGreaterThan(2);
  for(let i=1;i<path.length;i++)expect(citySegmentClear(path[i-1],path[i],[wall],.4)).toBe(true);
 });
});
