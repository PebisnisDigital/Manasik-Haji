import {describe,it,expect} from 'vitest';
import {cityMenuNavigation,paidMenuItems} from '../src/cityMenuNavigation.ts';
describe('MENU history',()=>{
 it('keeps the original eight member actions and all four shortcuts',()=>{
  expect(paidMenuItems.map(([,label])=>label)).toEqual([
   'Profil','Affiliate','Jaringan','Komisi','Kamera','Grafis','Volume','Bank Konten',
   'Autojualan','Grup WA','Misi & Gedung','Karakter'
  ]);
  expect(new Set(paidMenuItems.map(([id])=>id)).size).toBe(paidMenuItems.length);
 });
 it('returns to the menu once, then closes it without re-opening the old feature',()=>{
  const nav=cityMenuNavigation();
  for(const [id] of paidMenuItems){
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
