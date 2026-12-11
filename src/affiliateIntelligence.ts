export type IntelligenceProspect={prospect_key:string;name:string;source:string;payment:string;stage:string;priority:string;contact_allowed:boolean;created_at:string;updated_at:string|null;reminder_on:string|null};
export function jakartaDate(now=new Date()){const parts=new Intl.DateTimeFormat('en-GB',{timeZone:'Asia/Jakarta',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(now);const get=(type:string)=>parts.find(p=>p.type===type)?.value??'';return get('year')+'-'+get('month')+'-'+get('day');}
const dayMs=86400000;
export function isOpen(p:IntelligenceProspect){return ['lead','pending'].includes(p.payment)&&!['not_interested','do_not_contact'].includes(p.stage);}
export function planProspects<T extends IntelligenceProspect>(rows:T[],now=new Date()){
 const day=jakartaDate(now);
 const items=rows.filter(p=>isOpen(p)&&p.contact_allowed).map(p=>{
  const age=Math.max(0,Math.floor((now.getTime()-Date.parse(p.updated_at??p.created_at))/dayMs));
  const due=Boolean(p.reminder_on&&p.reminder_on<=day),later=Boolean(p.reminder_on&&p.reminder_on>day);
  const cold=age>=7&&!later, warm=p.stage==='interested'||p.payment==='pending';
  const eligible=!later&&(due||p.stage==='new'||p.priority==='high'||warm||age>=3);
  const score=(due?100:0)+(p.priority==='high'?40:0)+(p.payment==='pending'?30:0)+(p.stage==='interested'?25:0)+(p.stage==='new'?15:0)+Math.min(age||0,10);
  const reason=due?'Pengingat jatuh tempo':p.payment==='pending'?'Checkout belum lunas':p.stage==='interested'?'Sudah menyatakan tertarik':p.priority==='high'?'Prioritas tinggi':p.stage==='new'?'Belum pernah ditandai dihubungi':'Catatan belum diperbarui beberapa hari';
  const advice=p.payment==='pending'?'Tanyakan kendala pembayaran, jangan mendesak.':p.stage==='interested'?'Tawarkan bantuan untuk langkah pendaftaran.':p.stage==='new'?'Sapa dan tanyakan kebutuhan calon pembeli.':'Tanyakan apakah masih ingin dibantu; hormati jika tidak berminat.';
  return {p,age,due,later,cold,warm,eligible,score,reason,advice};
 }).sort((a,b)=>b.score-a.score||a.p.prospect_key.localeCompare(b.p.prospect_key));
 return {items:items.filter(x=>x.eligible),due:items.filter(x=>x.due).length,warm:items.filter(x=>x.warm).length,cold:items.filter(x=>x.cold).length,scheduled:items.filter(x=>x.later).length,open:items.length,paid:rows.filter(p=>p.payment==='approved').length,review:rows.filter(p=>p.payment==='reported').length,contacted:rows.filter(p=>p.stage==='contacted'||p.stage==='interested').length};
}
export function followupMessage(p:{name:string;source:string;payment:string;stage:string}){
 const intro='Assalamualaikum Kak '+p.name+', saya dari Haji Digital. ';
 if(p.payment==='pending')return intro+'Pendaftaran Kakak masih tercatat belum lunas. Apakah ada kendala yang bisa saya bantu?';
 if(p.stage==='interested')return intro+'Mau saya bantu menjawab pertanyaan atau melanjutkan pendaftaran?';
 if(p.stage==='contacted')return intro+'Izin menindaklanjuti percakapan sebelumnya. Apakah masih ada yang ingin ditanyakan?';
 return intro+(p.source==='kulwa'?'Terima kasih sudah mendaftar KULWA. Ada materi yang ingin Kakak tanyakan?':'Ada yang ingin Kakak tanyakan tentang Haji Digital?');
}
