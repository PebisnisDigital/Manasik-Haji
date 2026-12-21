import {test} from 'node:test'
import assert from 'node:assert/strict'
import {collectViews} from '../api/autojualan-views.js'
const s='a'.repeat(24),a='b'.repeat(24),p='18082157540400777'
const row={schedule_id:s,account_id:a}
test('fetches stats only after verifying a successful schedule belongs to the account',async()=>{
 const calls=[]
 const out=await collectViews([row],async path=>{
  calls.push(path)
  return calls.length===1?{_id:s,accountId:a,status:'success',postId:p}:{views:31}
 })
 assert.deepEqual(calls,['/schedule/'+s,'/content/'+p+'/statistic?accountId='+a])
 assert.deepEqual(out,[{scheduleId:s,postId:p,views:31}])
})
test('keeps missing measurements distinct from true zero and uses cached post ids',async()=>{
 assert.deepEqual(await collectViews([{...row,post_id:p}],async()=>({})),[{scheduleId:s,postId:p}])
 assert.deepEqual(await collectViews([{...row,post_id:p}],async()=>({views:0})),[{scheduleId:s,postId:p,views:0}])
 assert.deepEqual(await collectViews([row],async()=>({_id:s,accountId:'c'.repeat(24),status:'success',postId:p})),[{scheduleId:s}])
})
test('stops future batches on throttling and does not record fake impressions',async()=>{
 const r=await collectViews(Array(12).fill({...row,post_id:p}),async()=>{throw Object.assign(Error(),{status:429})})
 assert.equal(r.length,3)
 assert(r.every(x=>x.limited&&!Object.hasOwn(x,'views')))
})
