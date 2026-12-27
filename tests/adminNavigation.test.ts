import {describe,it,expect} from 'vitest';
import {readFileSync} from 'node:fs';
import {adminPages,adminNav,resolveAdminRoute} from '../src/adminNavigation.ts';
describe('AUTOJUALAN admin navigation',()=>{
 it('has seven primary business menus and unique stable page IDs',()=>{
  expect(adminNav).toEqual(['overview','tickets','autojualan','referrals','kulwa','payments','settings']);
  const html=readFileSync(new URL('../admin.html',import.meta.url),'utf8');
  expect([...html.matchAll(/data-admin-nav="([^"]+)"/g)].map(m=>m[1])).toEqual([...adminNav]);
  expect([...html.matchAll(/data-admin-page="([^"]+)"/g)].map(m=>m[1]).sort()).toEqual([...adminPages].sort());
  expect(html).not.toContain('id="district-admin-host"');
  expect(html).toMatch(/id="kulwa-archive"[\s\S]*?id="kulwaAdminForm"/);
  expect(html).toMatch(/id="payments"[\s\S]*?id="ticketTotal"/);
 });
 it('keeps legacy deep links, separates archive, contest and financial routes',()=>{
  for(const [hash,page,nav] of [
   ['#finance','payments','payments'],['#kulwa','kulwa','kulwa'],['#kontes','kulwa','kulwa'],
   ['#referrals?tab=members&type=contest','referrals','kulwa'],['#referrals?type=contest','referrals','kulwa'],
   ['#referrals?tab=settings&section=contest','referrals','kulwa'],
   ['#referrals?tab=payout','referrals','referrals'],
   ['#referrals?tab=settings','referrals','referrals'],['#referrals?tab=transactions','referrals','referrals'],
   ['#tickets?status=kulwa','tickets','settings'],
   ['#kulwa-peserta','kulwa-peserta','settings'],['#materikulwa','materikulwa','settings'],
   ['#hajji-bonus','hajji-bonus','settings'],['#autojualan?tab=campaign','autojualan','autojualan'],
   ['#not-a-page','overview','overview'],['#constructor','overview','overview']
  ]){
   const actual=resolveAdminRoute(hash);expect(actual.page).toBe(page);expect(actual.nav).toBe(nav);
  }
  expect(resolveAdminRoute('#autojualan?tab=calendar&issues=1').params.get('issues')).toBe('1');
 });
});
