import {describe,expect,it} from 'vitest';
import {recommendQuest,questLevelLabel,questHudHint,type QuestLevel} from '../src/adventure/questGuide.ts';
import {NUSUK_LEVELS} from '../src/adventure/nusukModel.ts';
import {checkGateProgress} from '../src/adventure/gateProgress.ts';
const route=(done=0,saved=false):QuestLevel[]=>NUSUK_LEVELS.map(l=>({number:l.number,title:l.title,done:l.number<=done,available:l.number<=done+1,saved:saved&&l.number===done+1}));
const options={hajj:true,bonusReady:false};
describe('quest recommendations',()=>{
 it('guides a new player to level 1 and preserves the 12-level route',()=>{
  const list=route();expect(list).toHaveLength(12);expect(recommendQuest(list,[],options)).toMatchObject({number:1,kind:'start'});
 });
 it('prioritizes a completed but unclaimed star, then resumes the next saved level',()=>{
  const list=route(3,true);
  expect(recommendQuest(list,[1,3],options)).toMatchObject({number:2,kind:'claim'});
  expect(recommendQuest(list,[1,2,3],options)).toMatchObject({number:4,kind:'resume'});
 });
 it('never recommends souvenir unless actual eligibility is confirmed',()=>{
  const list=route(12),stars=list.map(l=>l.number);
  expect(recommendQuest(list,stars,options)).toMatchObject({number:null,kind:'complete'});
  expect(recommendQuest(list,stars,{...options,bonusReady:true})).toMatchObject({number:13,kind:'bonus'});
  expect(recommendQuest(list,stars.slice(0,11),{...options,bonusReady:false})).toMatchObject({number:12,kind:'claim'});
 });
 it('does not suggest locked levels or alter the saved records',()=>{
  const list=route();list[0].available=false;const original=JSON.stringify(list);
  expect(recommendQuest(list,[],options).kind).toBe('blocked');expect(JSON.stringify(list)).toBe(original);
 });
 it('does not require stars for Umrah and does not recommend rewards for its completed route',()=>{
  const list=route(5).slice(0,5);
  expect(recommendQuest(list,[],{hajj:false,bonusReady:false})).toMatchObject({kind:'complete',number:null});
  expect(questLevelLabel(list[0],[],false)).toBe('Selesai');
 });
 it('checks all 12 sequential gate transitions without modifying completion',()=>{
  for(let done=0;done<12;done++){const list=route(done);expect(checkGateProgress(list,done+1).allowed).toBe(true);for(let n=done+2;n<=12;n++)expect(checkGateProgress(list,n).allowed).toBe(false);}
  expect(checkGateProgress(route(12),13).allowed).toBe(false);
 });
 it('shows queue priority, vehicle instructions and the recommended task',()=>{
  const suggestion=recommendQuest(route(),[],options);
  const c={entering:false,leaving:false,queue:null,building:null,vehicle:null,prompt:'',suggestion,target:1,title:'Miqat'};
  expect(questHudHint(c)).toContain('pembimbing');
  expect(questHudHint({...c,building:1,queue:0})).toContain('Giliran Anda');
  expect(questHudHint({...c,vehicle:'Bus'})).toContain('Bus');
  expect(questHudHint({...c,entering:true})).toContain('Memasuki');
 });
});
