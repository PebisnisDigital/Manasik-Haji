import {filterContestParticipants,contestParticipantCounts} from '../src/contestAdminParticipants.ts';
import {describe,it,expect} from 'vitest';
import {readFileSync} from 'node:fs';
import {memberProducts,adminPages,adminNav,resolveAdminRoute} from '../src/adminNavigation.ts';
describe('AUTOJUALAN admin navigation',()=>{
 it('has six primary business menus and unique stable page IDs',()=>{
  expect(adminNav).toEqual(['overview','tickets','autojualan','referrals','payments','settings']);
  const html=readFileSync(new URL('../admin.html',import.meta.url),'utf8');
  expect([...html.matchAll(/data-admin-nav="([^"]+)"/g)].map(m=>m[1])).toEqual([...adminNav]);
  expect([...html.matchAll(/data-admin-page="([^"]+)"/g)].map(m=>m[1]).sort()).toEqual([...adminPages].sort());
  expect(html).not.toContain('id="district-admin-host"');
  expect(html).toMatch(/id="kulwa-archive"[\s\S]*?id="kulwaAdminForm"/);
  expect(html).toMatch(/id="payments"[\s\S]*?id="financeOutput"/);
 });
 it('keeps legacy deep links, separates archive, contest and financial routes',()=>{
  for(const [hash,page,nav] of [
   ['#finance','payments','payments'],
   ['#referrals?tab=members&type=contest','referrals','tickets'],
   ['#referrals?tab=settings&section=contest','referrals','settings'],
   ['#referrals?tab=payout','referrals','referrals'],
   ['#referrals?tab=settings','referrals','settings'],
   ['#tickets?status=kulwa','tickets','settings'],
   ['#kulwa-peserta','kulwa-peserta','settings'],['#materikulwa','materikulwa','settings'],
   ['#hajji-bonus','hajji-bonus','settings'],['#autojualan?tab=campaign','autojualan','autojualan'],
   ['#not-a-page','overview','overview'],['#constructor','overview','overview']
  ]){
   const actual=resolveAdminRoute(hash);expect(actual.page).toBe(page);expect(actual.nav).toBe(nav);
  }
  for(const hash of ['#kulwa','#kontes']){
   const legacy=resolveAdminRoute(hash);
   expect(legacy.nav).toBe('tickets');
   expect(legacy.page).toBe('referrals');
   expect(legacy.params.toString()).toBe(resolveAdminRoute('#tickets?product=50juta').params.toString());
  }
  expect(resolveAdminRoute('#autojualan?tab=calendar&issues=1').params.get('issues')).toBe('1');
 });
});

describe('Member product views',()=>{
 it('keeps both product lists under Member, including deep links',()=>{
  expect(memberProducts.map(p=>p.label)).toEqual(['Kontes 50 Juta','Autojualan']);
  for(const p of memberProducts){
   const r=resolveAdminRoute('#tickets?product='+p.id);
   expect(r.nav).toBe('tickets');
   expect(r.page).toBe(p.id==='50juta'?'referrals':'tickets');
   if(p.id==='50juta')expect(r.params.get('type')).toBe('contest');
  }
  expect(resolveAdminRoute('#tickets?status=reported').params.get('status')).toBe('reported');
  expect(resolveAdminRoute('#tickets?product=50juta&tab=payout').params.get('tab')).toBe('members');
 });
 it('includes dual enrollments once and excludes unrelated paid affiliates',()=>{
  const base={name:'Dina',requested_at:'2026-12-01',phone:null,email:null,code:null,active:true};
  const members=[
   {...base,id:'paid-only',affiliate_type:'paid' as const},
   {...base,id:'both',affiliate_type:'paid' as const,contest_registration_status:'registered' as const},
   {...base,id:'free',affiliate_type:'contest' as const,active:false}
  ];
  expect(contestParticipantCounts(members)).toEqual({total:2,active:1,inactive:1});
  expect(filterContestParticipants(members,'active','Dina').map(m=>m.id)).toEqual(['both']);
  expect(filterContestParticipants(members,'inactive','').map(m=>m.id)).toEqual(['free']);
 });
});
