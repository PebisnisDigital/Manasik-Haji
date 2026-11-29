import {describe,it,expect,vi,afterEach} from 'vitest';
import {defaultSetup,decodeSetup,umrahLevels} from '../src/frontModel.ts';
import {readSetup,saveSetup,saveCharacterChoice,journeyVolume} from '../src/frontSettings.ts';
import {readCore} from '../src/coreProgress.ts';
class Memory{map=new Map<string,string>();getItem(k:string){return this.map.get(k)??null;}setItem(k:string,v:string){this.map.set(k,v);}removeItem(k:string){this.map.delete(k);}}
afterEach(()=>vi.unstubAllGlobals());
describe('front-door configuration and existing journey',()=>{
 it('accepts only supported complete settings',()=>{const s=defaultSetup();expect(decodeSetup(JSON.stringify(s))).toEqual(s);for(const bad of [{...s,version:2},{...s,graphics:'ultra'},{...s,program:'tour'},{...s,avatar:'x'},{...s,volume:-1},{...s,volume:101},{...s,volume:30.5},{...s,voice:'true'}])expect(decodeSetup(JSON.stringify(bad))).toBeNull();expect(decodeSetup('{')).toBeNull();});
 it('keeps old checkpoints while applying preferences to current systems',()=>{const m=new Memory();vi.stubGlobal('localStorage',m);m.setItem('manasik-tawaf-quest-v1','legacy');expect(saveSetup({...defaultSetup(),avatar:'female',graphics:'low',voice:false,volume:50})).toBe(true);expect(m.getItem('manasik-tawaf-quest-v1')).toBe('legacy');expect(m.getItem('umroh-graphics-v1')).toBe('low');expect(m.getItem('manasik-voice-v1')).toBe('off');expect(m.getItem('umroh-human-voice-v1')).toBe('off');expect(journeyVolume()).toBe(.25);expect(readSetup()?.avatar).toBe('female');});
 it('keeps mute at exactly zero, retaining ambience preference for a later volume change',()=>{const m=new Memory();vi.stubGlobal('localStorage',m);saveSetup({...defaultSetup(),volume:0});expect(journeyVolume()).toBe(0);expect(m.getItem('umroh-digital-ambience-v1')).toBe('off');expect(readSetup()?.ambience).toBe(true);});
 it('recovers preferences from backup without rewriting the primary',()=>{const m=new Memory();vi.stubGlobal('localStorage',m);saveSetup(defaultSetup());saveSetup({...defaultSetup(),avatar:'female'});m.setItem('manasik-journey-setup-v1','{');expect(readSetup()?.avatar).toBe('male');expect(m.getItem('manasik-journey-setup-v1')).toBe('{');});
 it.each(['manasik-journey-setup-v1','manasik-journey-setup-v1.backup'])('never replaces a future setup in %s',key=>{const m=new Memory();vi.stubGlobal('localStorage',m);const raw=JSON.stringify({version:55,opaque:'keep'});m.setItem(key,raw);expect(saveSetup(defaultSetup())).toBe(false);expect(m.getItem(key)).toBe(raw);expect(m.getItem('umroh-graphics-v1')).toBeNull();});
 it('rolls back preferences if a later preference write fails',()=>{const m=new Memory();vi.stubGlobal('localStorage',m);saveSetup(defaultSetup());const original=Object.fromEntries(m.map);const write=m.setItem.bind(m);m.setItem=(k,v)=>{if(k==='umroh-graphics-v1')throw Error('quota');write(k,v);};expect(saveSetup({...defaultSetup(),avatar:'female',graphics:'high'})).toBe(false);for(const [k,v]of Object.entries(original))expect(m.getItem(k)).toBe(v);});
 it('protects a future backup even alongside a valid older primary',()=>{const m=new Memory();vi.stubGlobal('localStorage',m);saveSetup(defaultSetup());const future=JSON.stringify({version:8,opaque:'future'});m.setItem('manasik-journey-setup-v1.backup',future);expect(saveSetup({...defaultSetup(),avatar:'female'})).toBe(false);expect(m.getItem('manasik-journey-setup-v1.backup')).toBe(future);expect(readSetup()?.avatar).toBe('male');});
 it('uses selected avatar when resuming without changing stored step, count, name or id',()=>{const m=new Memory();vi.stubGlobal('localStorage',m);const raw=JSON.stringify({version:1,id:'old',program:'umrah',avatar:'male',name:'Peserta lama',step:3});m.setItem('umroh-digital-preview-umrah',raw);m.setItem('umroh-digital-checkpoint-umrah','old-checkpoint');saveSetup({...defaultSetup(),avatar:'female',program:'umrah'});expect(readCore('umrah')).toMatchObject({id:'old',name:'Peserta lama',step:3,avatar:'female'});expect(m.getItem('umroh-digital-preview-umrah')).toBe(raw);expect(m.getItem('umroh-digital-checkpoint-umrah')).toBe('old-checkpoint');});
 it('locks Umroh to its actual current stage and derives five finished levels',()=>{const base={version:1 as const,id:'u',program:'umrah' as const,avatar:'male' as const,name:'P',step:3 as const};expect(umrahLevels(base).filter(c=>c.done)).toHaveLength(3);expect(umrahLevels(base).filter(c=>c.available).map(c=>c.number)).toEqual([4]);expect(umrahLevels({...base,step:5}).every(c=>c.done&&!c.available)).toBe(true);expect(umrahLevels(null).filter(c=>c.available).map(c=>c.number)).toEqual([1]);});
});

import {initLandingReferral,landingAffiliate,resolveLandingCoupon,claimLandingCoupon,claimedLandingCoupon} from '../src/landingReferral.ts';
describe('landing-specific mission coupons',()=>{
 it('resolves separate coupon code from the affiliate alias and retains it during guide navigation',async()=>{
  vi.stubGlobal('sessionStorage',new Memory());initLandingReferral(new URLSearchParams('ref=VINI'));
  const fetcher=vi.fn(async(_url:string,_options:RequestInit)=>({ok:true,json:async()=>({coupon:{code:'VINIHEMAT',amount:490000,discount:10000}})}));vi.stubGlobal('fetch',fetcher);
  expect(await resolveLandingCoupon()).toBe('VINIHEMAT');expect(JSON.parse(String(fetcher.mock.calls[0]![1].body))).toEqual({reward_ref:'VINI'});
  expect(claimLandingCoupon('VINIHEMAT')).toBe(true);initLandingReferral(new URLSearchParams('guide=1'));
  expect(landingAffiliate()).toBe('VINI');expect(claimedLandingCoupon()).toBe('VINIHEMAT');
  initLandingReferral(new URLSearchParams('ref=OTHER'));expect(claimedLandingCoupon()).toBe('');
  initLandingReferral(new URLSearchParams());expect(landingAffiliate()).toBe('');
 });
 it('returns MAUHAJJI on the central landing and does not inherit the affiliate coupon',async()=>{
  vi.stubGlobal('sessionStorage',new Memory());initLandingReferral(new URLSearchParams('ref=VINI'));initLandingReferral(new URLSearchParams());
  const fetcher=vi.fn(async()=>({ok:true,json:async()=>({coupon:{code:'MAUHAJJI',amount:75000,discount:425000}})}));vi.stubGlobal('fetch',fetcher);
  expect(await resolveLandingCoupon()).toBe('MAUHAJJI');expect(claimLandingCoupon('MAUHAJJI')).toBe(true);
  initLandingReferral(new URLSearchParams());expect(claimedLandingCoupon()).toBe('MAUHAJJI');
 });
 it('does not silently substitute a central reward for an invalid affiliate',async()=>{
  vi.stubGlobal('sessionStorage',new Memory());initLandingReferral(new URLSearchParams('ref=UNKNOWN'));
  vi.stubGlobal('fetch',vi.fn(async()=>({ok:false,json:async()=>({error:'Link affiliate tidak aktif atau tidak valid.'})})));
  await expect(resolveLandingCoupon()).rejects.toThrow('Link affiliate tidak aktif');expect(claimedLandingCoupon()).toBe('');
 });
});

describe('in-game character preference',()=>{
 it('changes only scoped setup; keeps progress, graphics and audio untouched',()=>{const m=new Memory();vi.stubGlobal('localStorage',m);expect(saveSetup({...defaultSetup(),program:'umrah',graphics:'low',volume:30,voice:false})).toBe(true);m.setItem('manasik-tawaf-quest-v1','keep');m.setItem('hajji-game-audio-v1','{"enabled":false,"volume":0}');const before=Object.fromEntries(m.map);expect(saveCharacterChoice('female')).toBe(true);expect(readSetup()).toMatchObject({avatar:'female',program:'umrah',graphics:'low',volume:30,voice:false});for(const [k,v] of Object.entries(before))if(k!=='manasik-journey-setup-v1')expect(m.getItem(k)).toBe(v);});
 it('protects future setup and reports write failure',()=>{const m=new Memory();vi.stubGlobal('localStorage',m);const k='manasik-journey-setup-v1';m.setItem(k,JSON.stringify({version:5}));expect(saveCharacterChoice('female')).toBe(false);m.removeItem(k);m.setItem=()=>{throw Error('quota')};expect(saveCharacterChoice('female')).toBe(false);});
});
