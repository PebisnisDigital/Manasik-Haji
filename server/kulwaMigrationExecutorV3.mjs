import { planKulwaMigration, calendarSlot } from './kulwaMigrationV3.mjs';
// Internal migration executor. All adapters must be trusted server adapters.
// A durable journal and exclusive per-plan claim MUST exist before any provider write.
// No automatic retry on uncertain delivery. No create/delete operations.
export async function executeKulwaMigration({planId,approvedFingerprint,approvedBody}, deps){
 const {claim,loadPlan,getSchedule,renderVerified,updateSchedule,commitBody,recordOutcome,release,clock=Date.now}=deps;
 if(!/^[a-f0-9]{64}$/.test(approvedFingerprint??'')||typeof approvedBody!=='string'||!approvedBody.trim())throw Error('Approved exact preview required');
 const lease=await claim(planId);
 if(!lease)return {status:'blocked',reason:'busy-or-not-authorized'};
 let attempted=false,committed=false,candidate;
 try{
  const plan=await loadPlan(planId,lease);
  if(!plan||plan.id!==planId)return {status:'blocked',reason:'missing-plan'};
  const provider=await getSchedule(plan.repliz_id);
  const rendered=await renderVerified({accountId:plan.account_id,targetId:plan.target_id,contentId:calendarSlot(plan)});
  candidate=planKulwaMigration({plan,provider,rendered,now:clock()});
  if(candidate.status!=='candidate')return candidate;
  if(candidate.fingerprint!==approvedFingerprint||candidate.after.description!==approvedBody)return {status:'blocked',reason:'preview-changed'};
  // Must persist full before/after snapshot under the exclusive claim.
  if(await recordOutcome(lease,{state:'prepared',candidate})!==true)return {status:'blocked',reason:'journal-not-durable'};
  // Revalidate current state and permissions immediately before the provider write.
  const freshPlan=await loadPlan(planId,lease);
  const freshProvider=await getSchedule(candidate.scheduleId);
  const freshRendered=await renderVerified({accountId:plan.account_id,targetId:plan.target_id,contentId:calendarSlot(plan)});
  const fresh=planKulwaMigration({plan:freshPlan,provider:freshProvider,rendered:freshRendered,now:clock()});
  if(fresh.status!=='candidate'||fresh.fingerprint!==candidate.fingerprint||fresh.after.description!==candidate.after.description){
   await recordOutcome(lease,{state:'blocked',reason:'state-changed'});
   return {status:'blocked',reason:'state-changed'};
  }
  attempted=true;
  await updateSchedule(candidate.scheduleId,{type:'text',description:candidate.after.description,scheduleAt:candidate.after.scheduleAt,topic:candidate.after.topic,additionalInfo:candidate.after.additionalInfo});
  const saved=await getSchedule(candidate.scheduleId);
  const target=saved?.additionalInfo?.channel?.id??'';
  const expectedTarget=candidate.targetId==='feed'||candidate.targetId==='status'?'':candidate.targetId;
  if(!saved||(saved.id??saved._id)!==candidate.scheduleId||(saved.accountId??saved.account?.id??saved.account?._id)!==candidate.accountId||saved.status!=='pending'||Date.parse(saved.scheduleAt)!==Date.parse(candidate.after.scheduleAt)||saved.description!==candidate.after.description||(saved.topic??'')!==candidate.after.topic||target!==expectedTarget)throw Error('Provider readback mismatch');
  // Adapter must compare-and-swap DB body and preserve schedule ID, account, consent and snapshots.
  // Commit journal success in the same database transaction.
  if(await commitBody(lease,candidate)!==true)throw Error('DB compare-and-swap failed');
  committed=true;
  return {status:'migrated',scheduleId:candidate.scheduleId};
 }catch(e){
  const state=attempted?'uncertain':'blocked';
  try{await recordOutcome(lease,{state,reason:String(e.message??e),candidate});}catch{}
  return {status:state,reason:attempted?'manual-reconciliation-required':'preflight-failed'};
 }finally{await release(lease,{keepBlocked:attempted&&!committed});}
}
