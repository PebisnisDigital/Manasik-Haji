import { createHash } from 'node:crypto';
const hash=value=>createHash('sha256').update(JSON.stringify(value)).digest('hex');
const dateValue=value=>Date.parse(value);
const fail=reason=>({status:'blocked',reason});
/** Read-only migration candidate. The caller must provide fresh, server-verified data. */
export function planKulwaMigration({plan,provider,rendered,now=Date.now()}) {
 if(!plan||!provider||!rendered)return fail('missing-data');
 if(plan.delivery_state!=='scheduled'||provider.status!=='pending')return fail('not-pending');
 if(!/^[a-f0-9]{24}$/.test(plan.repliz_id??'')||plan.repliz_id!==(provider.id??provider._id))return fail('schedule-mismatch');
 const account=provider.accountId??provider.account?.id??provider.account?._id;
 if(account!==plan.account_id||rendered.accountId!==account||rendered.targetId!==plan.target_id)return fail('account-or-target-mismatch');
 const at=dateValue(plan.schedule_at);
 if(!Number.isFinite(at)||at<=now+30*60*1000||at!==dateValue(provider.scheduleAt))return fail('time-mismatch-or-too-close');
 const destination=provider.additionalInfo?.channel?.id;
 if(plan.target_id==='feed'||plan.target_id==='status'){if(destination)return fail('unexpected-channel');}
 else if(destination!==plan.target_id||provider.additionalInfo?.channel?.type!=='group')return fail('group-mismatch');
 if(plan.media_url||provider.type!=='text'||provider.medias?.length||provider.replies?.length||provider.additionalInfo?.textAttachment?.text||provider.additionalInfo?.firstComment)return fail('manual-media-review');
 if(provider.description!==plan.body)return fail('body-drift');
 if(rendered.channel!==plan.destination||typeof rendered.body!=='string'||!rendered.body.trim()||rendered.body.includes('{{')||rendered.reviewRequired!==false||rendered.topic!=='')return fail('unapproved-render');
 const links=rendered.body.match(/https?:\/\/[^\s]+/g)??[];
 if(rendered.stage==='lead'?(links.length!==1||!/^https:\/\/hajji\.digital\/kulwa\/[a-z0-9][a-z0-9-]{2,29}$/.test(links[0])):links.length!==0||/hajji\.digital/i.test(rendered.body))return fail('link-policy');
 if(plan.platform==='threads'&&rendered.body.length>500)return fail('threads-limit');
 if(plan.body===rendered.body)return {status:'unchanged'};
 const before={description:provider.description,topic:provider.topic??'',scheduleAt:new Date(at).toISOString(),additionalInfo:provider.additionalInfo??{}};
 return {status:'candidate',planId:plan.id,scheduleId:plan.repliz_id,accountId:account,targetId:plan.target_id,before,after:{...before,description:rendered.body,topic:plan.platform==='threads'?'':before.topic},fingerprint:hash({account,target:plan.target_id,planId:plan.id,scheduleId:plan.repliz_id,before}),contentId:rendered.id,stage:rendered.stage};
}
export function calendarSlot(plan){
 const ms=dateValue(plan.schedule_at);
 if(!Number.isFinite(ms)||!Array.isArray(plan.daily_times)||!/^\d{4}-\d{2}-\d{2}$/.test(plan.start_date??''))throw Error('Invalid calendar metadata');
 const wib=new Date(ms+7*3600000).toISOString();
 const day=Math.round((Date.parse(wib.slice(0,10)+'T00:00:00Z')-Date.parse(plan.start_date+'T00:00:00Z'))/86400000)+1;
 const slot=plan.daily_times.indexOf(wib.slice(11,16))+1;
 const expected={threads:5,wa_status:4,wa_group:1}[plan.destination];
 if(!expected||plan.daily_times.length!==expected||new Set(plan.daily_times).size!==expected||day<1||day>30||day>plan.duration||slot<1)throw Error('Unsupported original calendar');
 return plan.destination+'-'+String(day).padStart(2,'0')+'-'+slot;
}
