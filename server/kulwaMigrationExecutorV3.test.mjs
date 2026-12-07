import test from 'node:test';
import assert from 'node:assert/strict';
import {executeKulwaMigration} from './kulwaMigrationExecutorV3.mjs';
import {planKulwaMigration} from './kulwaMigrationV3.mjs';
const account='a'.repeat(24),id='b'.repeat(24),at='2026-12-08T13:00:00Z',now=Date.parse('2026-12-08T10:00:00Z');
const plan={id:'fixture',account_id:account,repliz_id:id,platform:'threads',target_id:'feed',destination:'threads',schedule_at:at,delivery_state:'scheduled',body:'old',start_date:'2026-12-05',duration:30,daily_times:['06:00','10:00','12:00','15:00','20:00']};
const before={id,accountId:account,status:'pending',scheduleAt:at,type:'text',description:'old',topic:'',additionalInfo:{isDraft:false}};
const rendered={accountId:account,targetId:'feed',channel:'threads',id:'threads-04-5',stage:'lead',body:'Ikuti KULWA. https://hajji.digital/kulwa/fixture',topic:'',reviewRequired:false};
const candidate=planKulwaMigration({plan,provider:before,rendered,now});
const input={planId:plan.id,approvedFingerprint:candidate.fingerprint,approvedBody:rendered.body};
function setup({failUpdate=false,failCommit=false,drift=false,noJournal=false}={}){
 let provider={...before},writes=0,commits=0,reads=0;const journal=[];
 const deps={claim:async()=>({id:'lease'}),loadPlan:async()=>plan,getSchedule:async()=>{reads++;return drift&&reads===2?{...provider,description:'external edit'}:provider;},renderVerified:async()=>rendered,updateSchedule:async(_,payload)=>{writes++;provider={...provider,...payload};if(failUpdate)throw Error('timeout');},commitBody:async()=>{commits++;return !failCommit;},recordOutcome:async(_,x)=>{journal.push(x.state);return !noJournal;},release:async()=>{},clock:()=>now};
 return {deps,journal,counts:()=>({writes,commits})};
}
test('only approved unchanged pending schedule is edited and committed after readback',async()=>{const s=setup();assert.equal((await executeKulwaMigration(input,s.deps)).status,'migrated');assert.deepEqual(s.counts(),{writes:1,commits:1});assert.deepEqual(s.journal,['prepared']);});
test('no writes without durable journal or if preview changes',async()=>{for(const opts of [{noJournal:true},{drift:true}]){const s=setup(opts);assert.equal((await executeKulwaMigration(input,s.deps)).status,'blocked');assert.equal(s.counts().writes,0);}const s=setup();assert.equal((await executeKulwaMigration({...input,approvedBody:'different'},s.deps)).status,'blocked');assert.equal(s.counts().writes,0);});
test('provider timeout or DB failure is uncertain, never retried',async()=>{for(const opts of [{failUpdate:true},{failCommit:true}]){const s=setup(opts);assert.equal((await executeKulwaMigration(input,s.deps)).status,'uncertain');assert.equal(s.counts().writes,1);assert.equal(s.journal.at(-1),'uncertain');}});
