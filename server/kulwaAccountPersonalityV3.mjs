import { readFileSync } from 'node:fs';
import { kulwaContentBank, renderKulwaContent } from './kulwaContentV3.mjs';
const data = JSON.parse(readFileSync(new URL('../content/autojualan-v3-account-profiles.json', import.meta.url), 'utf8'));
export const editorialProfiles = data.profiles;
const profiles = new Map(editorialProfiles.map(p=>[p.accountId,p]));
const TOKEN='{{link_kulwa}}';
const unsafe=/https?:\/\/|www\.|hajji\.digital|\{\{/i;
// Preview-only module. The production caller must independently establish account ownership,
// editorial approval, consent, and affiliate mapping on the server.
export function previewAccountContent(accountId, channel) {
  const p=profiles.get(accountId);
  if (!p) throw new Error('Unknown editorial profile');
  if (p.platform==='threads' ? channel!=='threads' : !['wa_status','wa_group'].includes(channel)) throw new Error('Channel mismatch');
  const rows=kulwaContentBank.rows.filter(r=>r.channel===channel);
  // Spread the original editorial material across the month without repeating an angle.
  const chosen=new Map();
  for (const stage of ['growth','demand','lead']) {
    const eligible=rows.filter(r=>r.stage===stage);
    const angles=p[stage];
    if (angles.some(a=>unsafe.test(a))) throw new Error('Unexpected link in editorial angle');
    angles.forEach((a,i)=>{
      const ix=Math.floor((i+0.5)*eligible.length/angles.length);
      chosen.set(eligible[ix].id,a);
    });
  }
  return rows.map(r=>{
    const angle=chosen.get(r.id);
    if(!angle)return {...r,personalized:false,reviewRequired:true};
    let body=angle;
    if(r.stage==='lead') body=angle+'\n\nIkuti Kuliah WhatsApp: Kolam Uang untuk Umroh dan Haji.\n\nDaftar KULWA:\n'+TOKEN;
    if(channel==='wa_group')body='Assalamualaikum, izin berbagi.\n\n'+body;
    return {...r,body,topic:'',personalized:true,reviewRequired:true};
  });
}
// Only for validated, explicitly approved content. No network or scheduling side effects.
// The existing renderer owns the affiliate-link rules; reuse its rendered URL, never invent a code.
export function renderApprovedAccountContent(id, context={}) {
  const {accountId,channel,editorialApproved,accountConsent}=context;
  if(editorialApproved!==true||accountConsent!==true)throw new Error('Editorial approval and account consent required');
  const row=previewAccountContent(accountId,channel).find(r=>r.id===id);
  if(!row)throw new Error('Unknown content ID for channel');
  const validated=renderKulwaContent(id,context);
  const body=row.stage==='lead' ? row.body.replace(TOKEN, validated.body.match(/https:\/\/hajji\.digital\/kulwa\/[a-z0-9-]+/i)?.[0]??'') : row.body;
  if(row.stage==='lead' && !/https:\/\/hajji\.digital\/kulwa\/[a-z0-9-]+/i.test(body))throw new Error('Missing verified link');
  if(body.includes(TOKEN)||channel==='threads'&&[...body].length>500)throw new Error('Invalid rendered copy');
  return {...row,body,reviewRequired:false,topic:''};
}
