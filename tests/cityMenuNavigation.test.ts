import {describe,it,expect} from 'vitest';
import {cityMenuNavigation} from '../src/cityMenuNavigation.ts';
describe('MENU history',()=>{
 it('returns to the menu once, then closes it without re-opening the old feature',()=>{
  const nav=cityMenuNavigation();
  for(const id of ['menu-affiliate','menu-komisi','menu-profil','menu-bank-konten']){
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
