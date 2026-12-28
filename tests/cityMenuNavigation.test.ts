import {describe,it,expect} from 'vitest';
import {cityMenuNavigation,paidMenuItems} from '../src/cityMenuNavigation.ts';
describe('MENU history',()=>{
 it('limits the city menu to the six requested controls',()=>{
  expect(paidMenuItems.map(([,label])=>label)).toEqual([
   'Profile','Karakter','Grafis','Kamera','Volume','Logout'
  ]);
  expect(new Set(paidMenuItems.map(([id])=>id)).size).toBe(paidMenuItems.length);
 });
 it('returns to the menu once, then closes it without re-opening the old feature',()=>{
  const nav=cityMenuNavigation();
  for(const [id] of paidMenuItems){
   if(id==='menu-logout')continue;
   nav.enter(id);
   expect(nav.inSubmenu()).toBe(true);
   expect(nav.takeParent()).toBe(id);
   expect(nav.inSubmenu()).toBe(false);
   expect(nav.takeParent()).toBeNull();
  }
 });
 it('discards pending navigation on session loss or an unrelated world panel',()=>{
  const nav=cityMenuNavigation();nav.enter('menu-affiliate');nav.clear();
  expect(nav.takeParent()).toBeNull();
 });
});

import {officeDesks,officeDepth} from '../src/cityOffice.ts';
import {cityBusinessPages} from '../src/cityBusinessMenu.ts';
describe('Office floor plan as seen from the entrance',()=>{
 it('keeps the three original staff on the left and routes each affiliate desk on the right',()=>{
  expect(officeDesks.filter(d=>d.side===-1).map(d=>d.id)).toEqual(['wa','threads','instagram']);
  expect(officeDesks.filter(d=>d.side===1).map(d=>d.id)).toEqual(['affiliate','promosi','network','commission']);
  for(const d of officeDesks)if(d.side===1)expect(cityBusinessPages[d.id].path).toMatch(/^\/affiliate\.html\?embedded=1&view=/);
 });
 it('maintains separation between adjacent desks and clearance from the door',()=>{
  for(const d of officeDesks){
   expect(Math.abs(d.z)).toBeLessThan(officeDepth/2-2);
   for(const other of officeDesks)if(d.side===other.side&&d.id!==other.id)expect(Math.abs(d.z-other.z)).toBeGreaterThan(2.3);
  }
 });
});
