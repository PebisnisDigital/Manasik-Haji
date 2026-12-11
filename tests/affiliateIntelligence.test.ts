import {describe,it,expect} from 'vitest';
import {jakartaDate,planProspects,followupMessage,type IntelligenceProspect} from '../src/affiliateIntelligence.ts';
const now=new Date('2026-12-11T03:00:00Z');
function p(id:string,overrides:Partial<IntelligenceProspect>={}):IntelligenceProspect{return {prospect_key:id,name:'Prospek',source:'kulwa',payment:'lead',stage:'new',priority:'normal',contact_allowed:true,created_at:'2026-12-10T03:00:00Z',updated_at:null,reminder_on:null,...overrides};}
describe('Pak Haji daily plan',()=>{
 it('uses Jakarta calendar dates across UTC midnight',()=>expect(jakartaDate(new Date('2026-12-10T18:00:00Z'))).toBe('2026-12-11'));
 it('prioritizes due reminders',()=>expect(planProspects([p('warm',{stage:'interested'}),p('due',{reminder_on:'2026-12-11'})],now).items.map(x=>x.p.prospect_key)).toEqual(['due','warm']));
 it('excludes paid, verification, closed, nonconsenting and future reminders',()=>expect(planProspects([p('paid',{payment:'approved'}),p('verify',{payment:'reported'}),p('stop',{stage:'do_not_contact'}),p('no',{stage:'not_interested'}),p('consent',{contact_allowed:false}),p('later',{reminder_on:'2026-12-12'}),p('yes')],now).items.map(x=>x.p.prospect_key)).toEqual(['yes']));
 it('flags stale records as review, not a prediction',()=>expect(planProspects([p('old',{created_at:'2026-12-01T03:00:00Z',stage:'contacted'})],now).cold).toBe(1));
 it('uses payment context before interest status',()=>expect(followupMessage({name:'A',source:'game',payment:'pending',stage:'interested'})).toContain('belum lunas'));
 it('uses no KULWA claim for a game prospect',()=>expect(followupMessage({name:'A',source:'game',payment:'lead',stage:'contacted'})).not.toContain('KULWA'));
});
