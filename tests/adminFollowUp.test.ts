import {describe,it,expect} from 'vitest';import {followUpPhone,adminFollowUpMessage,adminFollowUpUrl,canAdminFollowUp} from '../src/adminFollowUp.ts';
describe('admin payment follow-up',()=>{
 it('shows only for pending nonsuspended members',()=>{expect(canAdminFollowUp({status:'pending',access_suspended:false})).toBe(true);for(const status of ['reported','approved'])expect(canAdminFollowUp({status,access_suspended:false})).toBe(false);expect(canAdminFollowUp({status:'pending',access_suspended:true})).toBe(false);});
 it('normalizes Indonesian phone formats',()=>{for(const value of ['0812 3456 7890','+62 812-3456-7890','6281234567890'])expect(followUpPhone(value)).toBe('6281234567890');for(const value of ['abc081234567890','123','https://wa.me/6281234567890'])expect(followUpPhone(value)).toBe('');});
 it('personalizes reminder with actual invoice amount',()=>{const msg=adminFollowUpMessage({name:'Peserta Contoh',amount:75000});expect(msg).toContain('Peserta Contoh');expect(msg).toContain('75.000');expect(msg).not.toContain('token=');});
 it('encodes the edited message and rejects invalid destinations or empty text',()=>{const msg='Halo & apa kabar?\nSudah bayar?';const url=new URL(adminFollowUpUrl('081234567890',msg));expect(url.origin).toBe('https://wa.me');expect(url.pathname).toBe('/6281234567890');expect(url.searchParams.get('text')).toBe(msg);expect(adminFollowUpUrl('abc',msg)).toBe('');expect(adminFollowUpUrl('081234567890',' ')).toBe('');});
});

import {crmQueueAge,crmStopContact,crmAllowsSchedule,isDue,wibDate} from '../src/adminFollowUp.ts';
describe('admin CRM safeguards and WIB queue',()=>{
 it('formats recency without guessing invalid dates',()=>{
  const now=Date.parse('2026-12-26T01:00:00+07:00');
  expect(crmQueueAge('2026-12-26T00:50:00+07:00',now)).toBe('<1 jam lalu');
  expect(crmQueueAge('2026-12-25T23:00:00+07:00',now)).toBe('2 jam lalu');
  expect(crmQueueAge('2026-12-25T00:00:00+07:00',now)).toBe('1 hari lalu');
  expect(crmQueueAge('bad',now)).toContain('tidak tersedia');
 });
 it('uses Jakarta date at UTC midnight boundary',()=>{
  expect(wibDate(new Date('2026-12-25T17:00:00Z'))).toBe('2026-12-26');
  expect(wibDate(new Date('2026-12-25T16:59:59Z'))).toBe('2026-12-25');
 });
 it('suppresses follow-ups after an opt-out or payment claim',()=>{
  expect(crmStopContact('dont_contact')).toBe(true);expect(crmStopContact('not_interested')).toBe(true);
  expect(crmAllowsSchedule('payment_claimed')).toBe(false);expect(crmAllowsSchedule('not_interested')).toBe(false);
  expect(isDue({last_at:null,outcome:'payment_claimed',next_on:'2026-12-25'},'2026-12-26')).toBe(false);
  expect(isDue({last_at:null,outcome:'dont_contact',next_on:'2026-12-25'},'2026-12-26')).toBe(false);
  expect(isDue({last_at:null,outcome:'replied',next_on:'2026-12-26'},'2026-12-26')).toBe(true);
  expect(isDue({last_at:null,outcome:'sent',next_on:'2026-12-27'},'2026-12-26')).toBe(false);
 });
});
