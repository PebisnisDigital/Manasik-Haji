import {randomBytes} from 'node:crypto';
const visitors=new Map(), events=new Map(), orders=new Map(), tokens=new Map();
const hex=()=>randomBytes(16).toString('hex');
const stages=['landing_viewed','cta_clicked','form_opened','form_started','registration_completed','checkout_created','payment_completed','magic_link_issued'];
const allowed=new Set([...stages.slice(0,4),'member_login_clicked','form_validation_failed','coupon_applied','coupon_failed','payment_method_selected']);
const sources=new Set(['threads','whatsapp_status','whatsapp_group','telegram','facebook','instagram','google','direct_unknown']);
const validId=x=>typeof x==='string'&&/^[a-f0-9]{32}$/.test(x);
const validRef=x=>typeof x==='string'&&/^[A-Z0-9][A-Z0-9-]{2,29}$/.test(x);
const sanitize=d=>({visitor_id:d.visitor_id,session_id:d.session_id,source:sources.has(d.source)?d.source:'direct_unknown',ref:validRef(d.ref)?d.ref:''});
export function record(d,server=false){
 if(!validId(d.visitor_id)||!validId(d.session_id)||!validId(d.event_id)||!(server?stages.includes(d.event):allowed.has(d.event)))return false;
 if(events.has(d.event_id))return true;
 if(events.size>=50000)return false;
 const v=sanitize(d),old=visitors.get(v.visitor_id);
 if(!old){if(!server&&d.event!=='landing_viewed')return false;visitors.set(v.visitor_id,v);}
 events.set(d.event_id,{...v,event:d.event,at:Date.now(),mock:server});return true;
}
function serverEvent(o,event){if(o.context)record({...o.context,event,event_id:hex()},true);}
export const ticket={amount:200000,enabled:true,manual_enabled:true,qris_enabled:true,qris_test:false,preview_mock:true,bank_options:[{id:'demo',bank:'Bank Simulasi — JANGAN TRANSFER'}],bank:'Bank Simulasi — JANGAN TRANSFER',account:'BUKAN REKENING',holder:'MOCK SAJA'};
function quote(code,ref){if(ref){if(ref==='MITRA-DEMO')return {code:'MITRA-DEMO',amount:150000,discount:50000,notice:'Simulasi affiliate. Tidak ada pembayaran nyata.'};throw Error('Link affiliate tidak valid atau tidak aktif.');}if(code==='MAUHAJJI'||code==='DEMO'||code==='MITRA-DEMO')return {code,amount:150000,discount:50000};if(code==='DEMO10')return {code,amount:180000,discount:20000};if(!code)return {code:'',amount:200000,discount:0};throw Error('Kupon tidak valid. Gunakan MAUHAJJI atau DEMO10.');}
const publicOrder=o=>({ticket,registration:{id:o.id,name:'Peserta Uji',status:o.status,amount:o.amount,payment_method:o.method,access_suspended:false,email:'test@example.invalid',phone:'081200000000'},...(o.qris?{qris:o.qris}:{})});
export function mockRegistration(op,d,session,origin){
 const o=orders.get(session);const reply=(status,data)=>({status,data});
 try{
 if(op==='get')return reply(200,o?publicOrder(o):{ticket});
 if(op==='coupon'){const q=Object.hasOwn(d,'reward_ref')?d.reward_ref?quote('',d.reward_ref):quote('MAUHAJJI',''):quote(String(d.code||'').toUpperCase(),'');return reply(200,{ticket,coupon:q});}
 if(op==='lookup'){if(!String(d.email||'').endsWith('@example.invalid')||!/^08[0-9]{10}$/.test(String(d.phone||'')))return reply(400,{error:'Testing saja: gunakan test@example.invalid dan 081200000000.'});return reply(200,o?{lookup:'verified',...publicOrder(o)}:{lookup:'new'});}
 if(op==='create'){
  if(o)return reply(200,publicOrder(o));
  if(!String(d.email||'').endsWith('@example.invalid')||d.phone!=='081200000000'||!d.consent||!['qris','transfer'].includes(d.method))return reply(400,{error:'Gunakan data fiktif test@example.invalid dan 081200000000.'});
  const q=quote(String(d.coupon||'').toUpperCase(),'');if(d.reward_ref&&quote('',d.reward_ref).code!==q.code)return reply(400,{error:'Kupon affiliate tidak cocok.'});
  if(d.expected_amount!==q.amount)return reply(400,{error:'Harga berubah.'});
  if(orders.size>=2000)return reply(503,{error:'Kapasitas preview penuh.'});
  const ctx=validId(d.visitor_id)&&validId(d.session_id)&&visitors.has(d.visitor_id)?{...visitors.get(d.visitor_id),session_id:d.session_id}:null;
  const n={id:'MOCK-'+hex().slice(0,12),status:'pending',amount:q.amount,method:d.method,context:ctx};orders.set(session,n);serverEvent(n,'registration_completed');if(n.method==='transfer')serverEvent(n,'checkout_created');return reply(200,publicOrder(n));
 }
 if(!o)return reply(403,{error:'Tidak ada sesi mock.'});
 if(op==='report'&&o.method==='transfer'){o.status='reported';return reply(200,publicOrder(o));}
 if(op==='mock-approve'&&o.method==='transfer'&&o.status==='reported'){o.status='approved';serverEvent(o,'payment_completed');return reply(200,publicOrder(o));}
 if(op==='qris-create'&&o.method==='qris'){if(!o.qris){o.qris={status:'pending',is_test:false,amount:o.amount,total_amount:o.amount};serverEvent(o,'checkout_created');}return reply(200,publicOrder(o));}
 if(op==='qris-check'&&o.qris){return reply(200,publicOrder(o));}
 if(op==='mock-pay-qris'&&o.qris&&o.status!=='approved'){o.qris.status='success';o.status='approved';serverEvent(o,'payment_completed');return reply(200,publicOrder(o));}
 if(op==='magic-link'&&o.status==='approved'){const token=hex()+hex();tokens.set(token,session);serverEvent(o,'magic_link_issued');return reply(200,{...publicOrder(o),href:origin+'/index.html?access=1#token='+token});}
 if(op==='redeem'&&tokens.has(d.token)){return reply(200,{ok:true});}
 return reply(403,{error:'Operasi tidak diizinkan pada simulasi.'});
 }catch(e){return reply(400,{error:e.message});}
}
export function summary(){
 const list=[...events.values()],count=e=>new Set(list.filter(x=>x.event===e).map(x=>x.visitor_id)).size;
 const sourceCounts={},refCounts={};for(const v of visitors.values()){sourceCounts[v.source]=(sourceCounts[v.source]||0)+1;if(v.ref)refCounts[v.ref]=(refCounts[v.ref]||0)+1;}
 return {scope:'staging_only',persistence:'memory_reset_on_restart',visitors:visitors.size,cta_clicks:list.filter(x=>x.event==='cta_clicked').length,unique_cta:count('cta_clicked'),form_started:count('form_started'),funnel:stages.map(event=>({event,unique_visitors:count(event),mock:['registration_completed','checkout_created','payment_completed','magic_link_issued'].includes(event)})),sources:sourceCounts,affiliate_visits:refCounts,mock_registrations:orders.size,mock_paid:[...orders.values()].filter(o=>o.status==='approved').length,production_metrics:null};
}
export {hex};
