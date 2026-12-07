import test from 'node:test';
import assert from 'node:assert/strict';
import {prepareVerifiedKulwaContent} from './kulwaAffiliateLinkV3.mjs';
import {editorialProfiles,previewAccountContent} from './kulwaAccountPersonalityV3.mjs';
const accountId=editorialProfiles.find(p=>p.platform==='threads').accountId;
const targetId='feed';
const rows=previewAccountContent(accountId,'threads');
const input={accountId,targetId,contentId:rows.find(r=>r.stage==='lead').id};
const mapping={account_id:accountId,target_id:targetId,platform:'threads',status:'connected',consent:true,owner_verified:true,auto_allowed:true,campaign_approved:true,target_allowed:true,kulwa_open:true,referral_enabled:true,affiliate_code:'FIXTURE'};
const deps={resolveMapping:async()=>[mapping],getProviderAccount:async()=>({id:accountId,type:'threads',isConnected:true}),hasEditorialApproval:async()=>true};
test('verified server mapping produces only the correct KULWA link',async()=>{
 const result=await prepareVerifiedKulwaContent(input,deps);
 assert.ok(result.body.includes('https://hajji.digital/kulwa/fixture'));
 assert.equal(result.topic,'');
 const growth=await prepareVerifiedKulwaContent({...input,contentId:rows.find(r=>r.stage==='growth').id},deps);
 assert.ok(!growth.body.includes('https://'));
});
test('blocks stale permissions, mismatches, missing code, disconnected provider and no approval',async()=>{
 for(const change of [{owner_verified:false},{campaign_approved:false},{target_allowed:false},{consent:false},{kulwa_open:false},{affiliate_code:null},{account_id:'0'.repeat(24)}]){
  await assert.rejects(()=>prepareVerifiedKulwaContent(input,{...deps,resolveMapping:async()=>[{...mapping,...change}]}));
 }
 await assert.rejects(()=>prepareVerifiedKulwaContent(input,{...deps,resolveMapping:async()=>[mapping,mapping]}));
 await assert.rejects(()=>prepareVerifiedKulwaContent(input,{...deps,getProviderAccount:async()=>({id:accountId,type:'threads',isConnected:false})}));
 await assert.rejects(()=>prepareVerifiedKulwaContent(input,{...deps,hasEditorialApproval:async()=>false}));
});
