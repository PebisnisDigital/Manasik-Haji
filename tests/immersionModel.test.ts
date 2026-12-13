import {describe,expect,it} from 'vitest';
import {AMBIENCE_PROFILES,stepDistance,starCelebration} from '../src/adventure/immersionModel.ts';
describe('quiet game feedback',()=>{
 it('uses distinct travel profiles and avoids bird sounds at night',()=>{expect(AMBIENCE_PROFILES['night-travel'].birds).toBe(0);expect(AMBIENCE_PROFILES['night-travel'].wind).toBeLessThan(AMBIENCE_PROFILES['day-travel'].wind);expect(AMBIENCE_PROFILES.city.traffic).toBeLessThan(AMBIENCE_PROFILES['day-travel'].traffic);});
 it('produces footsteps by actual distance regardless of frame rate',()=>{for(const fps of [24,30,60,120]){let remainder=0,steps=0;for(let i=0;i<fps*4;i++){const n=stepDistance(remainder,2.8/fps,true);remainder=n.remainder;steps+=Number(n.play);}expect(steps).toBe(18);}});
 it('does not emit steps while stationary, paused or jumping positions',()=>{expect(stepDistance(.2,0,true).play).toBe(false);expect(stepDistance(.5,.2,false)).toEqual({remainder:0,play:false});expect(stepDistance(.5,20,true)).toEqual({remainder:0,play:false});expect(stepDistance(.5,NaN,true).play).toBe(false);});
 it('celebrates only a newly earned valid star',()=>{expect(starCelebration(3,3,true)?.title).toBe('Bintang Level 3 diterima');expect(starCelebration(3,3,false)).toBeNull();expect(starCelebration(13,12,true)).toBeNull();expect(starCelebration(1,13,true)).toBeNull();});
 it('distinguishes the final 12-star milestone',()=>{expect(starCelebration(12,12,true)).toMatchObject({complete:true,detail:'12 / 12 bintang perjalanan'});expect(starCelebration(11,11,true)?.complete).toBe(false);});
});
