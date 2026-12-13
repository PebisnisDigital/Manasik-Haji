import {describe,expect,it,vi} from 'vitest';
import {prepareLite,recoveryDestination,RECOVERY_GRAPHICS_KEY} from '../src/gameRecovery.ts';

describe('game recovery without progress mutation',()=>{
 it('only writes graphics preference, never checkpoints',()=>{
  const state=new Map([['manasik-hajj-miqat-v1','checkpoint'],['manasik-city-visit-v1','2']]);
  expect(prepareLite({setItem:(k,v)=>{state.set(k,v);}})).toBe(true);
  expect(state.get(RECOVERY_GRAPHICS_KEY)).toBe('low');
  expect(state.get('manasik-hajj-miqat-v1')).toBe('checkpoint');
  expect(state.get('manasik-city-visit-v1')).toBe('2');
 });
 it('handles disabled browser storage',()=>{
  const write=vi.fn(()=>{throw new Error('blocked');});
  expect(prepareLite({setItem:write})).toBe(false);
  expect(write).toHaveBeenCalledOnce();
 });
 it('keeps valid return context but never loops district into itself',()=>{
  expect(recoveryDestination(false,'./district.html?board=magic')).toBe('./district.html?board=magic');
  expect(recoveryDestination(false,'./district.html?board=contoh')).toBe('./district.html?board=contoh');
  expect(recoveryDestination(false,null)).toBeNull();
  expect(recoveryDestination(true,'./district.html?board=magic')).toBeNull();
 });
});
