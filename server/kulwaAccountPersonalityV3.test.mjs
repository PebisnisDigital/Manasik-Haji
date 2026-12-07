import test from 'node:test';
import assert from 'node:assert/strict';
import {editorialProfiles,previewAccountContent,renderApprovedAccountContent} from './kulwaAccountPersonalityV3.mjs';
test('20 profiles, matching channel and original calendar stage totals',()=>{
 assert.equal(editorialProfiles.length,20);
 assert.equal(editorialProfiles.filter(p=>p.platform==='threads').length,18);
 for(const p of editorialProfiles){
  for(const channel of p.platform==='threads'?['threads']:['wa_status','wa_group']){
   const rows=previewAccountContent(p.accountId,channel);
   assert.equal(rows.length,channel==='threads'?150:channel==='wa_status'?120:30);
   assert.equal(rows.filter(r=>r.personalized).length,9);
   assert.equal(rows.filter(r=>r.stage==='lead').length,channel==='threads'?15:channel==='wa_status'?24:6);
   assert.ok(rows.every(r=>r.body.includes('{{link_kulwa}}')===(r.stage==='lead')&&r.topic===''&&r.reviewRequired));
   const ctx={accountId:p.accountId,channel,editorialApproved:true,accountConsent:true,affiliateCode:'fixture-affiliate',verifiedAccountMapping:true,groupPermission:true};
   for(const r of rows){
    const rendered=renderApprovedAccountContent(r.id,ctx);
    assert.equal(rendered.body.includes('https://hajji.digital/kulwa/fixture-affiliate'),r.stage==='lead');
   }
  }
 }
});
test('unknown profile, mismatched channel, unapproved content and unverified affiliate fail closed',()=>{
 const p=editorialProfiles.find(p=>p.platform==='threads');
 assert.throws(()=>previewAccountContent('unknown','threads'));
 assert.throws(()=>previewAccountContent(p.accountId,'wa_status'));
 const lead=previewAccountContent(p.accountId,'threads').find(r=>r.personalized&&r.stage==='lead');
 const ctx={accountId:p.accountId,channel:'threads',affiliateCode:'fixture-affiliate',verifiedAccountMapping:true,editorialApproved:true,accountConsent:true};
 assert.throws(()=>renderApprovedAccountContent(lead.id,{...ctx,editorialApproved:false}));
 assert.throws(()=>renderApprovedAccountContent(lead.id,{...ctx,accountConsent:false}));
 assert.throws(()=>renderApprovedAccountContent(lead.id,{...ctx,verifiedAccountMapping:false}));
});
