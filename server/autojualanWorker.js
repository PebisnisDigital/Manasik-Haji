import {randomBytes} from 'node:crypto';
import {migrateLead} from './leadFactoryMigration.js';
import {appOrigin} from './autojualanDomain.js';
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
  const finish=(state,note,schedule_id)=>db('finish',{id:p.id,nonce,state,note,schedule_id});let attempted=false,knownId;
  try{
   if(p.kind==='submit'){
    if(!['threads','whatsapp'].includes(p.platform)){await finish('cancelled','Platform belum mendukung publikasi otomatis.');count++;continue;}
    if(p.platform==='whatsapp'&&p.target_id!=='status'){await finish('cancelled','Tujuan Grup WA tidak lagi didukung AUTOJUALAN.');count++;continue;}
    let a=accounts.get(p.account_id);if(!a){a=await provider('/account/'+p.account_id);accounts.set(p.account_id,a);}
    if(a.isConnected!==true||a.type!==p.platform||(a.id??a._id)!==p.account_id)throw Error('Akun tidak aktif atau tidak cocok');
    const at=new Date(p.schedule_at),type=p.media_url?p.media_type:'text';
    if(!Number.isFinite(at.getTime())||at.getTime()<Date.now()+600000||typeof p.body!=='string'||!p.body.trim()||p.platform==='threads'&&p.body.length>500||!['text','image','video'].includes(type)||p.media_url&&!/^https:\/\/[^\s]+$/.test(p.media_url))throw Error('Materi atau waktu tidak valid');
    const verify=await db('verify',{id:p.id,nonce});if(!verify.ok){await finish('cancelled','Izin berubah sebelum pengiriman.');continue;}
    attempted=true;const r=await provider('/schedule','POST',{title:'',...(p.platform==='threads'?{topic:''}:{topic:'HAJJI AUTO '+p.id}),accountId:p.account_id,description:p.body,type,medias:p.media_url?[{type,url:p.media_url}]:[],scheduleAt:at.toISOString(),additionalInfo:{isDraft:false}});
    if(typeof r.scheduleId!=='string'||!/^[a-f0-9]{24}$/.test(r.scheduleId))throw Error('ID jadwal tidak terverifikasi');
    knownId=r.scheduleId;
    if(p.first_for_target){const saved=await provider('/schedule/'+knownId);const dest=saved.additionalInfo?.channel;const savedAccount=saved.accountId??saved.account?._id??saved.account?.id;if((saved.id??saved._id??saved.scheduleId)!==knownId||savedAccount!==p.account_id||new Date(saved.scheduleAt).getTime()!==at.getTime()||saved.status!=='pending'||saved.description!==p.body||(p.platform==='threads'&&!!saved.topic)||!!dest?.id)throw Error('Jadwal pertama tidak cocok');}
    await finish('scheduled','Jadwal diterima Repliz.',knownId);
   }else{
    const r=await provider('/schedule/'+p.schedule_id);
    if((r.id??r._id??r.scheduleId)!==p.schedule_id||(r.accountId??r.account?._id??r.account?.id)!==p.account_id||!states[r.status])throw Error('Status Repliz tidak terverifikasi');
    if(p.kind==='cancel'&&r.status==='pending'){attempted=true;await provider('/schedule/'+p.schedule_id,'DELETE');await finish('cancelled','Dibatalkan di Repliz.');}
    else await finish(states[r.status],'Status Repliz: '+r.status);
   }
  }catch(e){try{await finish(p.kind==='submit'&&!attempted?'failed':'uncertain',p.kind==='submit'&&!attempted?'Pemeriksaan akun/materi gagal; belum dikirim.':'Respons Repliz belum pasti; periksa manual, jangan kirim ulang.',knownId);}catch{}}
  count++;await new Promise(r=>setTimeout(r,250));
 }
 }catch{console.warn('AUTOJUALAN worker interrupted');}
 finally{try{await db('release');}catch{}}
 return reply(200,{processed:count});
}
