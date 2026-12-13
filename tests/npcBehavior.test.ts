import {describe,expect,it} from 'vitest';
import {advanceQueueClock,stepRoamingNpc,guardQueueMessage} from '../src/adventure/npcBehavior.ts';
import {joinQueue} from '../src/queueTicket.ts';

describe('NPC behavior and queue fairness',()=>{
 it('advances FIFO only on a completed service cycle and freezes for player turn',()=>{
  const a=advanceQueueClock(7.59,.04,7.6,joinQueue(2));
  expect(a.completed).toBe(1);expect(a.ticket?.ahead).toBe(1);
  const b=advanceQueueClock(15.19,.04,7.6,a.ticket);
  expect(b.ticket?.ahead).toBe(0);
  expect(advanceQueueClock(b.clock,2,7.6,b.ticket).clock).toBe(b.clock);
 });
 it('clamps large frame gaps and ignores paused or invalid time',()=>{
  expect(advanceQueueClock(1,100,7.6,null).clock).toBeCloseTo(1.08);
  expect(advanceQueueClock(1,NaN,7.6,null).clock).toBe(1);
  expect(advanceQueueClock(1,0,7.6,null).clock).toBe(1);
 });
 it('moves toward a waypoint at bounded speed with actual travel facing',()=>{
  const r=stepRoamingNpc({x:0,z:0,index:0,blockedFor:0},[4,0,0,4],.1,[],()=>true);
  expect(r.travel).toBeCloseTo(.075);expect(r.yaw).toBeCloseTo(Math.PI/2);
 });
 it('tries another waypoint after being blocked without teleporting',()=>{
  let n={x:0,z:0,index:0,blockedFor:0};
  for(let i=0;i<31;i++)n=stepRoamingNpc(n,[4,0,-4,0],.1,[],(x,z)=>x<=0&&Math.abs(z)<.0001);
  expect(n.index).toBe(1);expect(n.x).toBeLessThanOrEqual(0);
  expect(Math.abs(n.x)).toBeLessThan(.2);
 });
 it('never moves through a wall or advances while paused',()=>{
  const n={x:0,z:0,index:0,blockedFor:0};
  expect(stepRoamingNpc(n,[4,0],.1,[],x=>x<=0).x).toBe(0);
  expect(stepRoamingNpc(n,[4,0],0,[],()=>true).travel).toBe(0);
 });
 it('uses actual queue rank and bonus readiness for guard messages',()=>{
  expect(guardQueueMessage('allow','Pak Asep',3)).toBe('3 orang di depan');
  expect(guardQueueMessage('wait','',0)).toBe('Giliran Anda');
  expect(guardQueueMessage('allow','Asep Permana',null)).toBe('Silakan masuk, Asep');
  expect(guardQueueMessage('wait','',null,true,false)).toBe('Periksa 12 bintang');
  expect(guardQueueMessage('wait','',null,true,true)).toBe('Oleh-oleh siap diambil');
 });
});
