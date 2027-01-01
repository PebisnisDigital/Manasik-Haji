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

import {filterReferrals,validReferrals,isExpiredCheckout} from '../src/directReferrals.ts';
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
 it('accepts authorised unpaid contacts, tolerates omitted contacts and rejects malformed or paid contacts',()=>{
  const contact={email:'rina@example.invalid',phone:'6281200000000'};
  const pending={name:'Contoh',contest:null,sale:{...sale,state:'pending',commission:0},contact};
  expect(validReferrals([pending])).toBe(true);
  expect(validReferrals([{name:'Contoh',contest:date,sale:null,contact}])).toBe(true);
  expect(validReferrals([{...pending,contact:{email:'javascript:bad',phone:'6281200000000'}}])).toBe(false);
  expect(validReferrals([{...pending,contact:{email:null,phone:'javascript:bad'}}])).toBe(false);
  expect(validReferrals([{...pending,sale}])).toBe(false);
  expect(validReferrals([{...pending,sale,contact:null}])).toBe(true);
 });
 it('keeps expired unpaid invoices in the lead list and retains authorised contacts',()=>{
  const contact={email:'rina@example.invalid',phone:'6281200000000'};
  const expired={name:'Expired fixture',contest:null,sale:{...sale,state:'pending' as const,commission:0,checkout_expired:true},contact};
  const pending={...expired,sale:{...expired.sale,checkout_expired:false}};
  const paid={...expired,sale:{...sale,checkout_expired:false},contact:null};
  const entries=[expired,pending,paid];
  expect(validReferrals(entries)).toBe(true);
  expect(isExpiredCheckout(expired.sale)).toBe(true);
  expect(filterReferrals(entries,'waiting')).toEqual([expired,pending]);
  expect(filterReferrals(entries,'expired')).toEqual([expired]);
  expect(filterReferrals(entries,'paid')).toEqual([paid]);
  expect(validReferrals([{...expired,sale:{...expired.sale,checkout_expired:'true'}}])).toBe(false);
  const source=readFileSync('src/directReferrals.ts','utf8');
  expect(source).toContain("r.sale.state==='pending'");
  expect(source).toContain("expired:isExpiredCheckout(r.sale)");
 });
 it('derives both referral sources independently from the active session',()=>{
  const sql=readFileSync('server/autojualan-direct-referrals.sql','utf8');
  expect(sql).toContain('i.inviter_id=p_owner');
  expect(sql).toContain('CASE WHEN r.referrer_id=p_owner');
  expect(sql).toContain('direct_referrals(r.id)');
  expect(sql).toContain('FROM PUBLIC,anon,authenticated');
  expect(sql).not.toMatch(/\b(?:phone|email|secret_hash)\b/);
  const contacts=readFileSync('server/autojualan-direct-referral-contacts.sql','utf8');
  expect(contacts).toMatch(/affiliate_referral_eligible\(p_owner\)/);
  expect(contacts).toMatch(/m\.registration_id=p_owner AND m\.active AND m\.approved_at IS NOT NULL/);
  expect(contacts).toMatch(/r\.referrer_id=p_owner AND r\.program IN \('hajj','umrah'\) AND r\.status='pending'/);
  expect(contacts).toMatch(/i\.registration_id IS NOT NULL AND r\.program='affiliate_only' AND r\.status='affiliate_only' AND r\.amount=0/);
  expect(contacts).toContain("NOT coalesce(r.access_suspended,false)");
  expect(contacts).toContain('FROM PUBLIC,anon,authenticated');
  expect(contacts).not.toMatch(/secret_hash|bank_reference/);

 });
});
