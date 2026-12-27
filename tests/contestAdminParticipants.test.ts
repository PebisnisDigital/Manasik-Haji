import {describe,it,expect} from 'vitest';
import {contestParticipants,contestParticipantCounts,filterContestParticipants,normalizeContestPhone,type ContestParticipant} from '../src/contestAdminParticipants.ts';
const base=(id:string,patch:Partial<ContestParticipant>={}):ContestParticipant=>({id,name:id,email:null,phone:null,active:true,code:null,requested_at:'2026-12-27T00:00:00Z',...patch});
const members=[base('free-old',{name:'Vini',affiliate_type:'contest',email:'vini@example.test',phone:'6281234567890'}),base('paid-contest',{name:'Mira',affiliate_type:'paid',contest_registration_status:'registered',contest_registered_at:'2026-12-28T00:00:00Z'}),base('paid-other',{affiliate_type:'paid'}),base('disabled',{affiliate_type:'contest',active:false,contest_registered_at:'2026-12-29T00:00:00Z'})];
describe('contest admin participant table',()=>{
 it('counts only participants and includes enrolled paid accounts without changing their role',()=>{
  expect(contestParticipants(members).map(x=>x.id)).toEqual(['free-old','paid-contest','disabled']);
  expect(contestParticipantCounts(members)).toEqual({total:3,active:2,inactive:1});
  expect(members[1].affiliate_type).toBe('paid');
 });
 it('filters status and searches identity or normalized WA, newest contest registration first',()=>{
  expect(filterContestParticipants(members,'all','').map(x=>x.id)).toEqual(['disabled','paid-contest','free-old']);
  expect(filterContestParticipants(members,'active','').map(x=>x.id)).toEqual(['paid-contest','free-old']);
  expect(filterContestParticipants(members,'inactive','').map(x=>x.id)).toEqual(['disabled']);
  for(const query of ['vini','VINI@EXAMPLE.TEST','081234567890','+62 812-3456-7890','free-old'])expect(filterContestParticipants(members,'all',query).map(x=>x.id)).toEqual(['free-old']);
  expect(normalizeContestPhone('0812-3456-7890')).toBe('6281234567890');
 });
});
