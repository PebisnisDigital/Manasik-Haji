import {describe,it,expect} from 'vitest';
import {readFileSync} from 'node:fs';
import {validMemberNetwork} from '../src/memberNetwork.ts';
const build=()=>({direct_total:2,direct_paid:1,direct_waiting:1,onward_total:3,onward_active:2,depth_limited:false,rows:[{name:'Member fixture',state:'approved',registered_on:'2026-12-25',onward:3,onward_active:2},{name:'Fixture kedua',state:'pending',registered_on:'2026-12-26',onward:0,onward_active:0}]});
describe('Jaringan member',()=>{
 it('accepts real-shaped totals, empty state and page data',()=>{expect(validMemberNetwork(build())).toBe(true);expect(validMemberNetwork({direct_total:0,direct_paid:0,direct_waiting:0,onward_total:0,onward_active:0,depth_limited:false,rows:[]})).toBe(true);});
 it('fails closed for malformed, negative or inconsistent totals',()=>{expect(validMemberNetwork(null)).toBe(false);expect(validMemberNetwork({...build(),direct_total:1})).toBe(false);expect(validMemberNetwork({...build(),onward_active:4})).toBe(false);expect(validMemberNetwork({...build(),rows:[{name:'x',state:'unknown',registered_on:'2026-12-25',onward:0,onward_active:0}]})).toBe(false);});
 it('isolates network root to authenticated member session and never sends a root identifier',()=>{const sql=readFileSync('server/autojualan-affiliate-network.sql','utf8');const network=sql.slice(0,sql.indexOf('CREATE OR REPLACE FUNCTION hajji_ticket_private.gateway'));expect(network).toMatch(/WHERE r\.referrer_id=p_owner/);expect(network).toMatch(/NOT \(r\.id=ANY\(t\.seen\)\)/);expect(network).toMatch(/REVOKE ALL ON FUNCTION hajji_ticket_private.affiliate_network/);expect(network).not.toMatch(/\b(?:email|phone|secret_hash)\b/);expect(sql).toMatch(/if op='affiliate-network' then\s+if r.id is null or r.status is distinct from 'approved' or r.access_suspended/);expect(sql).toMatch(/affiliate_network\(r.id,coalesce/);const ts=readFileSync('src/memberNetwork.ts','utf8');expect(ts).toMatch(/JSON.stringify\(\{offset:requested\}\)/);});
 it('keeps Jaringan in the protected city and retires the old member shells',()=>{
  expect(readFileSync('src/cityBusinessMenu.ts','utf8')).toMatch(/network:\{title:'Jaringan Saya',path:'.*view=jaringan'/);
  for(const file of ['member-lite.html','autojualan.html']){
   const html=readFileSync(file,'utf8');
   expect(html).toContain('content="0;url=./member-city.html"');
   expect(html).not.toContain('<script');
  }
  expect(readFileSync('api/registration/index.js','utf8')).toContain("'affiliate-network'");
 });
});

import {filterReferrals,validReferrals} from '../src/directReferrals.ts';
describe('Combined direct referrals',()=>{
 const date='2026-12-26';
 const sale={date,state:'approved' as const,amount:100000,commission:30000};
 const rows=[{name:'Ayu',contest:date,sale:null},{name:'Ayu',contest:date,sale},{name:'Dina',contest:null,sale:{...sale,state:'reported' as const,commission:0}}];
 it('shows both registrations together and keeps different people with the same name',()=>{
  expect(validReferrals(rows)).toBe(true);
  expect(filterReferrals(rows,'all')).toHaveLength(3);
  expect(filterReferrals(rows,'all',' aYU ')).toHaveLength(2);
  expect(filterReferrals(rows,'contest')).toEqual(rows.slice(0,2));
  expect(filterReferrals(rows,'sale')).toEqual(rows.slice(1));
  expect(filterReferrals(rows,'paid')).toEqual([rows[1]]);
  expect(filterReferrals(rows,'waiting')).toEqual([rows[2]]);
 });
 it('rejects incomplete entries without treating contest signups as unpaid orders',()=>{
  expect(validReferrals([])).toBe(true);
  expect(validReferrals([{name:'A',sale:null,contest:null}])).toBe(false);
  expect(validReferrals([{name:'A',contest:date,sale:{...sale,state:'unknown'}}])).toBe(false);
 });
 it('derives both referral sources independently from the active session',()=>{
  const sql=readFileSync('server/autojualan-direct-referrals.sql','utf8');
  expect(sql).toContain('i.inviter_id=p_owner');
  expect(sql).toContain('CASE WHEN r.referrer_id=p_owner');
  expect(sql).toContain('direct_referrals(r.id)');
  expect(sql).toContain('FROM PUBLIC,anon,authenticated');
  expect(sql).not.toMatch(/\b(?:phone|email|secret_hash)\b/);
 });
});
