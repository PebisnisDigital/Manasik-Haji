import {randomBytes,createHash} from 'node:crypto';
import igTemplateDefault from './instagramReelsConfig.json' with {type:'json'};
import {migrateLead} from './leadFactoryMigration.js';
import {appOrigin} from './autojualanDomain.js';
export function instagramTemplateConfig(keyword,text){
 if(typeof keyword!=='string'||!/^[A-Z0-9 ]{1,50}$/.test(keyword)||typeof text!=='string'||!/^https:\/\/autojualan\.biz\.id\/50juta\/[A-Z0-9-]{3,30}$/m.test(text.split('Daftar gratis Kontes 50 Juta: ')[1]??'')||text.length>1000)throw Error('Invalid Instagram DM');
 const config=structuredClone(igTemplateDefault);config.message.keyword.values=[{keyword,type:'text',text}];config.message.condition.keywords=[keyword];return config;
}
function exactIgConfig(config,p){const m=config?.message,k=m?.keyword,c=m?.condition,l=m?.limit;return m?.isActive===true&&m.type==='keyword'&&k?.isExactMatch===true&&k.values?.length===1&&k.values[0].keyword===p.ig_keyword&&k.values[0].type==='text'&&k.values[0].text===p.ig_dm&&c?.isActive===true&&c.isExactMatch===true&&c.keywords?.length===1&&c.keywords[0]===p.ig_keyword&&l?.isActive===true&&l.count===1&&l.value===2592000&&['delete','reply','like','story','chat','storyMention'].every(x=>config[x]?.isActive!==true);}
// Exact deterministic name is scoped to a single plan row. Never overwrite or reuse
// a template with a different keyword/DM. A create timeout can still save a template.
async function resolveIgTemplate(provider,p,config){
 const name='AJ IG '+p.id;
 const lookup=async()=>{
  const list=await provider('/template?'+new URLSearchParams({page:'1',limit:'100',search:name}));
  if(!Array.isArray(list.docs)||list.hasNextPage||Number(list.totalPages??1)>1)throw Error('Template search incomplete');
  const matches=list.docs.filter(x=>x.name===name);
  if(matches.length>1)throw Error('Duplicate template');
  if(!matches.length)return null;
  const id=matches[0]._id??matches[0].id;
  if(!/^[a-f0-9]{24}$/.test(id??''))throw Error('Invalid template ID');
  return id;
 };
 let id=await lookup();
 if(!id){
  let created;
  try{created=await provider('/template','POST',{name,config});}catch{/* Read back once; do not create again. */}
  const candidate=created?._id??created?.id;
  id=/^[a-f0-9]{24}$/.test(candidate??'')?candidate:await lookup();
  if(!id)throw Error('Template not confirmed');
 }
 const template=await provider('/template/'+id);
 if((template._id??template.id)!==id||template.name!==name||!exactIgConfig(template.config,p))throw Error('Template mismatch');
 return id;
}
const states={pending:'scheduled',process:'publishing',success:'published',error:'failed'};
export async function autoWorker(req,res){
 const reply=(s,d)=>res.status(s).json(d);let ticket;
 if(req.method!=='POST'||!appOrigin(req.headers.host))return reply(403,{error:'Forbidden'});
 try{ticket=(typeof req.body==='string'?JSON.parse(req.body):req.body)?.ticket;if(!/^[a-f0-9]{64}$/.test(ticket??''))throw Error();}catch{return reply(403,{error:'Forbidden'});}
 const url=process.env.VITE_SUPABASE_URL,key=process.env.VITE_SUPABASE_PUBLISHABLE_KEY,k=process.env.HAJJI_TICKET_GATEWAY,access=process.env.REPLIZ_ACCESS_KEY,secret=process.env.REPLIZ_SECRET_KEY;
 if(!url||!key||!k||!access||!secret)return reply(503,{error:'Not configured'});
 const db=async(op,data={})=>{const r=await fetch(url+'/rest/v1/rpc/hajji_autojualan_worker',{method:'POST',headers:{apikey:key,'Content-Type':'application/json'},body:JSON.stringify({k,op,data:{ticket,...data}}),signal:AbortSignal.timeout(5000)});if(!r.ok)throw Error('Database operation failed');return r.json();};
 const provider=async(path,method='GET',body)=>{const r=await fetch('https://api.repliz.com/public'+path,{method,headers:{Authorization:'Basic '+Buffer.from(access+':'+secret).toString('base64'),'Content-Type':'application/json'},...(body?{body:JSON.stringify(body)}:{}),signal:AbortSignal.timeout(7000),redirect:'error'});if(!r.ok)throw Object.assign(Error('Provider HTTP '+r.status),{status:r.status});return r.status===204||method==='DELETE'?{}:r.json();};
 try{await db('open');}catch{return reply(403,{error:'Lease invalid'});}
 let count=0,leadCount=0;const started=Date.now(),accounts=new Map();
 const lead=async()=>{if(leadCount>=4||Date.now()-started>=18000)return false;const nonce=randomBytes(32).toString('hex');let p;try{p=await db('lead-next',{nonce});}catch{return false;}if(p.empty)return false;leadCount++;try{await migrateLead({db,provider,nonce,p});}catch{console.warn('Lead Factory migration interrupted; existing claim will expire');}return true;};
 try{while(Date.now()-started<18000&&count<12){
  if(count===1&&leadCount===0)await lead();
  const nonce=randomBytes(32).toString('hex'),p=await db('next',{nonce});if(p.empty){if(await lead()){count++;continue;}break;}
  if(p.kind==='disconnect'){
   const report=(removed,note)=>db('disconnect-result',{registration_id:p.registration_id,account_id:p.account_id,nonce,removed,note});
   try{
    if(!/^[a-f0-9]{24}$/.test(p.account_id)||!['threads','whatsapp','instagram'].includes(p.platform))throw Error('Invalid account');
    const path='/account/'+p.account_id;
    let a;try{a=await provider(path);}catch(e){if(e.status!==404)throw e;}
    if(a){if((a.id??a._id)!==p.account_id||a.type!==p.platform)throw Error('Account mismatch');
     try{await provider(path,'DELETE');}catch(e){if(e.status!==404)throw e;}
     try{await provider(path);throw Error('Account still exists');}catch(e){if(e.status!==404)throw e;}
    }
    await report(true,'Akun tidak lagi terdaftar di Repliz.');
   }catch(e){try{await report(false,'Repliz belum mengonfirmasi pencabutan'+(Number.isInteger(e.status)?' (HTTP '+e.status+')':'')+'. Sistem mencoba kembali.');}catch{}}
   count++;continue;
  }
  const finish=(state,note,schedule_id)=>db('finish',{id:p.id,nonce,state,note,schedule_id});let attempted=false,knownId,stage='akun/materi';
  try{
   if(p.kind==='submit'){
    if(!['threads','whatsapp','instagram'].includes(p.platform)){await finish('cancelled','Platform belum mendukung publikasi otomatis.');count++;continue;}
    if(p.platform==='whatsapp'&&p.target_id!=='status'){await finish('cancelled','Tujuan Grup WA tidak lagi didukung AUTOJUALAN.');count++;continue;}
    const ig=p.platform==='instagram';
    if(ig&&(p.target_id!=='reels'||p.media_type!=='video'||!p.media_url||!p.ig_keyword||!p.ig_dm||!/^instagram:[a-f0-9]{64}$/.test(p.ig_identity_snapshot??''))){await finish('cancelled','Izin atau materi Instagram belum lengkap.');count++;continue;}
    let a=accounts.get(p.account_id);if(!a){a=await provider('/account/'+p.account_id);accounts.set(p.account_id,a);}
    if(a.isConnected!==true||a.type!==p.platform||(a.id??a._id)!==p.account_id)throw Error('Akun tidak aktif atau tidak cocok');
    if(ig&&(typeof a.generatedId!=='string'||'instagram:'+createHash('sha256').update(a.generatedId).digest('hex')!==p.ig_identity_snapshot))throw Error('Identitas Instagram berbeda');
    const at=new Date(p.schedule_at),type=p.media_url?p.media_type:'text';
    if(!Number.isFinite(at.getTime())||at.getTime()<Date.now()+600000||typeof p.body!=='string'||!p.body.trim()||p.platform==='threads'&&p.body.length>500||!['text','image','video'].includes(type)||p.media_url&&!/^https:\/\/[^\s]+$/.test(p.media_url))throw Error('Materi atau waktu tidak valid');
    const verify=await db('verify',{id:p.id,nonce});if(!verify.ok){await finish('cancelled','Izin berubah sebelum pengiriman.');continue;}
    let templateId;
    if(ig){
     const ymd=new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Jakarta',year:'numeric',month:'2-digit',day:'2-digit'}).format(at);
     const from=new Date(ymd+'T00:00:00+07:00'),to=new Date(from.getTime()+86400000-1);
     stage='cek jadwal ganda';const existing=await provider('/schedule?'+new URLSearchParams({page:'1',limit:'100','accountIds[]':p.account_id,fromDate:from.toISOString(),toDate:to.toISOString()}));
     if(!Array.isArray(existing.docs)||existing.hasNextPage||existing.docs.some(x=>x.description===p.body||x.medias?.some(m=>m.url===p.media_url)))throw Error('Ada jadwal sama atau tidak dapat diperiksa');
     stage='validasi CTA';const config=instagramTemplateConfig(p.ig_keyword,p.ig_dm);if(!p.body.includes(p.ig_keyword))throw Error('CTA tidak sesuai');
     stage='template DM';templateId=await resolveIgTemplate(provider,p,config);
     stage='verifikasi izin akhir';
     if(!(await db('verify',{id:p.id,nonce})).ok){await finish('cancelled','Izin berubah sebelum pengiriman.');continue;}
    }
    attempted=true;const r=await provider('/schedule','POST',{title:'',...(p.platform==='threads'||ig?{topic:''}:{topic:'HAJJI AUTO '+p.id}),...(ig?{templateId}:{}),accountId:p.account_id,description:p.body,type,medias:p.media_url?[{type,url:p.media_url}]:[],scheduleAt:at.toISOString(),additionalInfo:{isDraft:false}});
    if(typeof r.scheduleId!=='string'||!/^[a-f0-9]{24}$/.test(r.scheduleId))throw Error('ID jadwal tidak terverifikasi');
    knownId=r.scheduleId;
    if(p.first_for_target||ig){const saved=await provider('/schedule/'+knownId);const dest=saved.additionalInfo?.channel;const savedAccount=saved.accountId??saved.account?._id??saved.account?.id;if((saved.id??saved._id??saved.scheduleId)!==knownId||savedAccount!==p.account_id||new Date(saved.scheduleAt).getTime()!==at.getTime()||saved.status!=='pending'||saved.description!==p.body||(p.platform==='threads'&&!!saved.topic)||!!dest?.id||ig&&(saved.type!=='video'||saved.medias?.length!==1||saved.medias[0].url!==p.media_url||!exactIgConfig(saved.automation,p)))throw Error('Jadwal atau DM tidak cocok');}
    await finish('scheduled','Jadwal diterima Repliz.',knownId);
   }else{
    const r=await provider('/schedule/'+p.schedule_id);
    if((r.id??r._id??r.scheduleId)!==p.schedule_id||(r.accountId??r.account?._id??r.account?.id)!==p.account_id||!states[r.status])throw Error('Status Repliz tidak terverifikasi');
    if(p.kind==='cancel'&&r.status==='pending'){attempted=true;await provider('/schedule/'+p.schedule_id,'DELETE');await finish('cancelled','Dibatalkan di Repliz.');}
    else await finish(states[r.status],'Status Repliz: '+r.status);
   }
  }catch(e){try{await finish(p.kind==='submit'&&!attempted?'failed':'uncertain',p.kind==='submit'&&!attempted?'Pemeriksaan '+stage+' gagal; belum dikirim.':'Respons Repliz belum pasti; periksa manual, jangan kirim ulang.',knownId);}catch{}}
  count++;await new Promise(r=>setTimeout(r,250));
 }
 }catch{console.warn('AUTOJUALAN worker interrupted');}
 finally{try{await db('release');}catch{}}
 return reply(200,{processed:count});
}
