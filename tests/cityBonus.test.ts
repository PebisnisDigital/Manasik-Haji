import {describe,it,expect} from 'vitest';
import {ebookPreviews,lessonPreviews,getCityGameAccess,savedGameStars,verifiedBonusMember,lessonExampleVideo} from '../src/cityBonus.ts';
const member={registration:{id:'HJ-123456789ABC',status:'approved',access_suspended:false,program:'hajj'}};
const approved={affiliate_ready:true,packages:[{destination:'threads',dispatch_state:'approved',total:20,published:1,cancelled:0}]};
const connected={accountId:'provider-id',platform:'threads',status:'connected'};
function fake(campaign:unknown,connection:unknown):typeof fetch{
 return async input=>new Response(JSON.stringify(String(input).includes('auto-status')?campaign:connection),{status:200});
}
describe('city bonus safeguards',()=>{
 it('requires an approved non-suspended server registration',()=>{
  expect(verifiedBonusMember(member)?.program).toBe('hajj');
  expect(verifiedBonusMember({registration:{...member.registration,access_suspended:true}})).toBeNull();
  expect(verifiedBonusMember({registration:{...member.registration,status:'pending'}})).toBeNull();
  expect(verifiedBonusMember({registration:{...member.registration,access_suspended:undefined}})).toBeNull();
 });
 it('never publishes nonexistent actual download or lesson links',()=>{
  expect(Object.keys(lessonPreviews)).toHaveLength(8);
  expect(ebookPreviews).toHaveLength(2);
  expect([...Object.values(lessonPreviews),...ebookPreviews].every(x=>!Object.hasOwn(x,'url'))).toBe(true);
 });
 it('maps all eight classes to the fixed, privacy-enhanced example player; never other rooms',()=>{
  const rooms=Object.keys(lessonPreviews);
  expect(rooms).toHaveLength(8);
  for(const room of rooms){
   const video=lessonExampleVideo(room);
   expect(video?.embed).toBe('https://www.youtube-nocookie.com/embed/2s5dapDuZSg?rel=0&playsinline=1');
   expect(video?.watch).toBe('https://www.youtube.com/watch?v=2s5dapDuZSg');
   expect(video?.embed).not.toContain('autoplay');
  }
  for(const room of ['library','manasik','office','unknown','__proto__','https://evil.test'])expect(lessonExampleVideo(room)).toBeNull();
 });
 it('uses verified provider connection and approved matching campaign, not local clicks',async()=>{
  expect(await getCityGameAccess(fake(approved,connected))).toBe('active');
  expect(await getCityGameAccess(fake(approved,{...connected,disconnectRequested:true}))).toBe('locked');
  expect(await getCityGameAccess(fake(approved,{...connected,platform:'whatsapp'}))).toBe('locked');
  expect(await getCityGameAccess(fake({...approved,packages:[]},connected))).toBe('locked');
  expect(await getCityGameAccess(fake(approved,{}))).toBe('unavailable');
 });
 it('counts only durable stored stars, handles missing/corrupt state; never certifies completion',()=>{
  expect(savedGameStars({progress:{snapshot:{'manasik-city-stars-v1':'[1,2,2,13,-1]'}}})).toBe(2);
  expect(savedGameStars({progress:null})).toBe(0);
  expect(savedGameStars({progress:{snapshot:{'manasik-city-stars-v1':'bad'}}})).toBeNull();
  expect(savedGameStars({})).toBeNull();
 });
});
