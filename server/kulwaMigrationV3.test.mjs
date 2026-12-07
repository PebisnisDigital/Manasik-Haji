import test from 'node:test';
import assert from 'node:assert/strict';
import {calendarSlot,planKulwaMigration} from './kulwaMigrationV3.mjs';
const account='a'.repeat(24),id='b'.repeat(24);
const at='2026-12-08T13:00:00Z';
const plan={id:'fixture',account_id:account,repliz_id:id,platform:'threads',target_id:'feed',destination:'threads',schedule_at:at,delivery_state:'scheduled',body:'old',start_date:'2026-12-05',duration:30,daily_times:['06:00','10:00','12:00','15:00','20:00']};
const provider={id,accountId:account,status:'pending',scheduleAt:at,type:'text',description:'old',topic:'',additionalInfo:{isDraft:false}};
const rendered={accountId:account,targetId:'feed',channel:'threads',id:'threads-04-5',stage:'lead',body:'Ikuti KULWA. https://hajji.digital/kulwa/fixture',topic:'',reviewRequired:false};
const args={plan,provider,rendered,now:Date.parse('2026-12-08T10:00:00Z')};
test('uses original WIB schedule, not proposed calendar times',()=>assert.equal(calendarSlot(plan),'threads-04-5'));
test('read-only candidate preserves account, time and target',()=>{const r=planKulwaMigration(args);assert.equal(r.status,'candidate');assert.equal(r.before.scheduleAt,r.after.scheduleAt);assert.equal(r.accountId,account);assert.equal(r.before.description,'old');assert.equal(provider.description,'old');});
test('blocks drift, published posts, media, too-close and wrong destination',()=>{
 for(const p of [{status:'success'},{description:'changed'},{type:'image'},{accountId:'x'},{additionalInfo:{channel:{id:'wrong'}}}])assert.equal(planKulwaMigration({...args,provider:{...provider,...p}}).status,'blocked');
 assert.equal(planKulwaMigration({...args,now:Date.parse(at)-1000}).status,'blocked');
 assert.equal(planKulwaMigration({...args,rendered:{...rendered,stage:'growth'}}).status,'blocked');
 assert.equal(planKulwaMigration({...args,rendered:{...rendered,reviewRequired:true}}).status,'blocked');
});
