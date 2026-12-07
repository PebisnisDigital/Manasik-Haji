import { renderApprovedAccountContent } from './kulwaAccountPersonalityV3.mjs';
// Dependency injection is for an internal trusted server worker, never a browser endpoint.
// resolveMapping must execute the private DB lookup in the approved migration workflow.
// getProviderAccount must read the current account from Repliz; neither value is client input.
export async function prepareVerifiedKulwaContent({accountId,targetId,contentId}, {resolveMapping,getProviderAccount,hasEditorialApproval}) {
 if(!/^[a-f0-9]{24}$/.test(accountId??''))throw Error('Invalid account');
 if(typeof targetId!=='string'||!(targetId==='feed'||targetId==='status'||/^[0-9-]+@g\.us$/.test(targetId)))throw Error('Invalid target');
 const matches=await resolveMapping(accountId,targetId);
 if(!Array.isArray(matches)||matches.length!==1)throw Error('Account mapping not unique');
 const m=matches[0];
 if(m.account_id!==accountId||m.target_id!==targetId||m.status!=='connected'||m.consent!==true||m.owner_verified!==true||m.auto_allowed!==true||m.campaign_approved!==true||m.target_allowed!==true||m.kulwa_open!==true||m.referral_enabled!==true)throw Error('Account or campaign not eligible');
 if(typeof m.affiliate_code!=='string'||!/^[a-z0-9][a-z0-9-]{2,29}$/i.test(m.affiliate_code))throw Error('Missing verified affiliate code');
 const a=await getProviderAccount(accountId);
 if(!a||a.isConnected!==true||(a.id??a._id)!==accountId||a.type!==m.platform)throw Error('Provider account not connected or mismatched');
 const channel=m.platform==='threads'&&targetId==='feed'?'threads':m.platform==='whatsapp'&&targetId==='status'?'wa_status':m.platform==='whatsapp'&&targetId.endsWith('@g.us')?'wa_group':null;
 if(!channel)throw Error('Target mismatch');
 if(await hasEditorialApproval(accountId,targetId,contentId)!==true)throw Error('Editorial review required');
 const rendered=renderApprovedAccountContent(contentId,{accountId,channel,editorialApproved:true,accountConsent:true,verifiedAccountMapping:true,affiliateCode:m.affiliate_code.toLowerCase(),groupPermission:channel==='wa_group'});
 return {...rendered,accountId,targetId}; // No provider writes, no scheduling.
}
