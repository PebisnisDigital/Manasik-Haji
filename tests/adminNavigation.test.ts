import {contestRegistrationTime,filterContestParticipants,contestParticipantCounts} from '../src/contestAdminParticipants.ts';
import {registrationTime} from '../src/memberRegistrationTime.ts';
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
  expect(html).not.toMatch(/kulwa-archive|kulwa-peserta|materikulwa|kulwaAdmin|hostKit|Arsip KULWA/i);
  expect(html).toMatch(/id="payments"[\s\S]*?id="financeOutput"/);
 });
 it('keeps contest and financial links separate from retired archive bookmarks',()=>{
  for(const [hash,page,nav] of [
   ['#finance','payments','payments'],
   ['#referrals?tab=members&type=contest','referrals','tickets'],
   ['#referrals?tab=settings&section=contest','referrals','settings'],
   ['#referrals?tab=payout','referrals','referrals'],
   ['#referrals?tab=settings','referrals','settings'],
   ['#hajji-bonus','hajji-bonus','settings'],['#autojualan?tab=campaign','autojualan','autojualan'],
   ['#not-a-page','overview','overview'],['#constructor','overview','overview']
  ]){
   const actual=resolveAdminRoute(hash);expect(actual.page).toBe(page);expect(actual.nav).toBe(nav);
  }
  for(const hash of ['#archive','#kulwa-archive','#kulwa-peserta','#materikulwa','#kulwa2','#tickets?status=kulwa','#materikulwa?modal=pricing']){
   const route=resolveAdminRoute(hash);
   expect(route.page).toBe('settings');
   expect(route.nav).toBe('settings');
   expect(route.params.toString()).toBe('');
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

describe('Member registration time',()=>{
 it('shows WIB across midnight and does not invent a date for missing data',()=>{
  expect(registrationTime('2026-12-31T17:08:44Z')).toEqual({date:'01 Jan 2027',time:'00:08 WIB'});
  expect(registrationTime('2027-01-01T00:08:44+07:00')).toEqual(registrationTime('2026-12-31T17:08:44Z'));
  expect(registrationTime('invalid')).toEqual({date:'—',time:''});
  expect(registrationTime(null).date).toBe('—');
 });
 it('orders by contest enrollment before paging, independent of paid profile age',()=>{
  const base={name:'Ayu',email:null,phone:null,active:true,code:null};
  const legacy={...base,id:'legacy',affiliate_type:'contest' as const,requested_at:'2026-12-30T20:00:00+07:00'};
  const both={...base,id:'both',affiliate_type:'paid' as const,requested_at:'2026-01-01T00:00:00Z',contest_registration_status:'registered' as const,contest_registered_at:'2026-12-30T13:00:03Z'};
  const members=Array.from({length:21},(_,i)=>({...legacy,id:'old'+i}));
  const sorted=filterContestParticipants([...members,both],'all','');
  expect(sorted[0].id).toBe('both');
  expect(registrationTime(contestRegistrationTime(sorted[0])).time).toBe('20:00 WIB');
  expect(contestRegistrationTime(legacy)).toBe(legacy.requested_at);
  expect(contestRegistrationTime({...both,contest_registered_at:null})).toBeNull();
 });
 it('includes registration time and opts the member listing into chronological pagination',()=>{
  const html=readFileSync(new URL('../admin.html',import.meta.url),'utf8');
  const source=readFileSync(new URL('../src/ticketAdmin.ts',import.meta.url),'utf8');
  expect(html).toContain('<span>Member</span><span>Waktu daftar</span>');
  expect(source).toContain("product:'autojualan',sort:'registered_desc'");
  expect(source).toContain('registrationTime(r.created)');
 });
});

import {settingsIndicators} from '../src/adminSettings.ts';
describe('Central admin settings',()=>{
 it('keeps every settings destination under Pengaturan and preserves legacy links',()=>{
  for(const [section,page] of Object.entries({payments:'settings',qris:'settings',affiliate:'referrals',contest:'referrals',payout:'referrals',automation:'autojualan',testimonials:'social-proof'})){
   const route=resolveAdminRoute('#settings?section='+section);
   expect(route.nav).toBe('settings');
   expect(route.page).toBe(page);
   if(page==='referrals'||page==='autojualan')expect(route.params.get('tab')).toBe('settings');
   if(page==='referrals')expect(route.params.get('section')).toBe(section);
  }
  expect(resolveAdminRoute('#autojualan?tab=settings').nav).toBe('settings');
  expect(resolveAdminRoute('#referrals?tab=payout').nav).toBe('referrals');
  expect(resolveAdminRoute('#settings?modal=pricing').params.get('modal')).toBe('pricing');
 });
 it('shows nine distinct statuses and never reports sandbox as live',()=>{
  const sample={price:100000,minutes:30,coupons:2,transfer:true,qris:'test' as const,affiliate:true,paid_rate:50,free_rate:30,payout:true,minimum:10000,member_group:true,contest_group:false,automatic:false,planner:true,proofs:0};
  const result=settingsIndicators(sample);
  const html=readFileSync(new URL('../admin.html',import.meta.url),'utf8');
  expect([...html.matchAll(/data-setting="([^"]+)"/g)].map(x=>x[1]).sort()).toEqual(Object.keys(result).sort());
  expect(result.qris.text).toBe('Mode uji');
  expect(result.contest.tone).toBe('check');
  expect(result.commission.text).toContain('Kontes 30%');
  expect(result.pricing.text).toContain('30 menit');
  expect(settingsIndicators({...sample,qris:'off'}).qris.tone).toBe('off');
  expect(settingsIndicators({...sample,qris:'live'}).qris.tone).toBe('on');
  expect(()=>settingsIndicators({...sample,price:NaN})).toThrow();
 });
});

import {acceptsPushDestination,isPushAudience,isVisitorPushAudience,pushAudienceLabels,pushDestinations,pushSegmentKeys,pushSegmentMetric} from '../src/adminPushAudiences.ts';
describe('Pengguna Aplikasi and consent-based admin audiences',()=>{
 it('reuses the notifications route and menu without broadening existing all recipients',()=>{
  const html=readFileSync(new URL('../admin.html',import.meta.url),'utf8');
  expect(html.match(/href="#notifications"/g)).toHaveLength(1);
  expect(html).toContain('<strong>Pengguna Aplikasi</strong>');
  expect(resolveAdminRoute('#notifications')).toMatchObject({page:'notifications',nav:'settings'});
  expect(isVisitorPushAudience('all')).toBe(false);
  expect(pushAudienceLabels.all).toBe('Semua member');
 });
 it('classifies four separate device segments and handles missing or invalid metrics as unknown',()=>{
  expect(pushSegmentKeys).toEqual(['visitor_lp','visitor_contest','free','paid']);
  const s={visitor_lp:{installed:42,opted_in:10},visitor_contest:{installed:9,opted_in:3},free:{installed:4,opted_in:4},paid:{installed:2,opted_in:0}};
  expect(pushSegmentMetric(s,'visitor_lp')).toEqual({installed:42,opted_in:10});
  expect(pushSegmentMetric(s,'paid')).toEqual({installed:2,opted_in:0});
  expect(pushSegmentMetric(undefined,'visitor_lp')).toBeNull();
  expect(pushSegmentMetric({visitor_lp:{installed:-1,opted_in:2}},'visitor_lp')).toBeNull();
  expect(pushSegmentMetric({visitor_lp:{installed:2,opted_in:NaN}},'visitor_lp')).toBeNull();
 });
 it('only permits visitor targets to open public pages, prioritizing the matching route',()=>{
  expect(pushDestinations('visitor_lp').map(d=>d.value)).toEqual(['lp','contest']);
  expect(pushDestinations('visitor_contest').map(d=>d.value)).toEqual(['contest','lp']);
  for(const a of ['visitor_lp','visitor_contest'])for(const d of ['home','jaringan','komisi','kelas','ebook','profile'])expect(acceptsPushDestination(a,d)).toBe(false);
  for(const a of ['all','free','paid','member']) {
   expect(acceptsPushDestination(a,'home')).toBe(true);
   expect(acceptsPushDestination(a,'lp')).toBe(false);
   expect(acceptsPushDestination(a,'contest')).toBe(false);
  }
  expect(isPushAudience('__proto__')).toBe(false);
  expect(acceptsPushDestination('not-real','lp')).toBe(false);
 });
});
