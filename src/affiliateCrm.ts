import {timeoutSignal} from './requestTimeout.ts';
import {jakartaDate,isOpen,planProspects,followupMessage} from './affiliateIntelligence.ts';
type Prospect={prospect_key:string;name:string;source:'kulwa'|'game';payment:string;created_at:string;contact_allowed:boolean;stage:string;priority:string;note:string;reminder_on:string|null;updated_at:string|null};
type Entry={stage:string;priority:string;note:string;reminder_on:string|null;created_at:string};
const stages:Record<string,string>={new:'Baru',contacted:'Sudah dihubungi',interested:'Tertarik',not_interested:'Tidak tertarik',do_not_contact:'Jangan hubungi'};
const payments:Record<string,string>={lead:'Belum checkout',pending:'Belum bayar',reported:'Menunggu verifikasi',approved:'Lunas',inactive:'Akses nonaktif'};
function el<K extends keyof HTMLElementTagNameMap>(tag:K,label=''){const n=document.createElement(tag);n.textContent=label;return n;}
function btn(label:string,fn:()=>void){const b=el('button',label);b.type='button';b.className='secondary';b.onclick=fn;return b;}
function options(values:Record<string,string>,selected:string,label:string){const e=el('select');e.setAttribute('aria-label',label);for(const [k,v] of Object.entries(values))e.add(new Option(v,k));e.value=selected;return e;}
const today=jakartaDate;
const openProspect=isOpen;
async function request<T>(op:string,data:object={}):Promise<T>{const r=await fetch('/api/kulwa',{method:'POST',credentials:'same-origin',cache:'no-store',headers:{'Content-Type':'application/json'},body:JSON.stringify({op:'crm-'+op,...data}),signal:timeoutSignal(12000)});const d=await r.json();if(!r.ok||d.error)throw Error(d.error||'CRM belum tersedia.');return d as T;}
export function mountAffiliateCrm(anchor:HTMLElement){
 const host=el('section');host.className='affiliateSetting affiliateCrm';anchor.before(host);host.hidden=true;
 const style=el('style');style.textContent='.affiliateCrm{min-width:0}.affiliateCrm[hidden]{display:none!important}.affiliateCrm .crmControls,.affiliateCrm .crmEditor{display:grid;gap:8px}.affiliateCrm .crmControls :is(input,select),.affiliateCrm .crmEditor :is(input,select,textarea){box-sizing:border-box;width:100%;min-width:0}.affiliateCrm .crmEditor textarea{min-height:65px;resize:vertical;font:inherit}.affiliateCrm .crmCard{border:1px solid #b99a5470;border-radius:10px;padding:10px;margin:8px 0;display:grid;gap:6px;overflow-wrap:anywhere}.affiliateCrm .crmCard p{font-size:12px;margin:0}.affiliateCrm .crmCard button{min-height:38px}.affiliateCrm .crmEditor label{display:grid;gap:4px}.affiliateCrm .crmHistory{font-size:12px;display:grid;gap:5px}.affiliateCrm .crmStats{font-size:12px;line-height:1.5}.affiliateCrm .crmStatus{font-size:12px;white-space:normal}';document.head.append(style);
 let generation=0,rows:Prospect[]=[],filter='all',search='',total=0,selected='',enabled=false;
 const heading=el('h3','Calon pembeli'),status=el('p'),stats=el('p'),controls=el('div'),list=el('div');
 status.className='crmStatus';status.setAttribute('role','status');stats.className='crmStats';controls.className='crmControls';
 const input=el('input');input.type='search';input.placeholder='Cari calon pembeli';input.setAttribute('aria-label','Cari calon pembeli');
 const select=options({all:'Semua prospek',due:'Pengingat jatuh tempo',high:'Prioritas tinggi',new:'Baru',contacted:'Sudah dihubungi',interested:'Tertarik',lead:'KULWA belum checkout',pending:'Autojualan belum bayar',approved:'Lunas',closed:'Tidak tertarik / jangan hubungi'},filter,'Filter prospek');
 const mentor=el('section');mentor.className='crmMentor';mentor.style.cssText='border:1px solid #b99a5470;border-radius:12px;padding:10px;display:grid;gap:8px;min-width:0';mentor.hidden=true;
 controls.append(input,select,btn('Muat ulang',()=>void load()));const tips=el('details'),caption=el('summary','Saran tindak lanjut');
 tips.hidden=true;tips.append(caption,mentor);host.append(heading,stats,status,controls,list,tips);
 function drawMentor(){
  const plan=planProspects(rows);tips.hidden=!rows.length;mentor.hidden=false;mentor.replaceChildren();
  const summary=el('div');summary.style.cssText='display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:6px';
  for(const [label,value] of [['Jatuh tempo',plan.due],['Tertarik / checkout',plan.warm],['Perlu ditinjau (7+ hari)',plan.cold],['Terjadwal nanti',plan.scheduled]] as [string,number][]){const box=el('div');box.style.cssText='border:1px solid #b99a544d;border-radius:8px;padding:7px;display:grid;gap:2px';box.append(el('strong',String(value)),el('small',label));summary.append(box);}mentor.append(summary);
  mentor.append(el('p',plan.items.length?'Fokus hari ini: '+Math.min(3,plan.items.length)+' prospek teratas.':'Tidak ada tugas follow-up yang disarankan hari ini.'));
  for(const item of plan.items.slice(0,3)){const task=el('div');task.style.cssText='display:grid;gap:4px;padding:8px 0;border-top:1px solid #b99a5440';task.append(el('strong',item.p.name),el('small',item.reason),el('small',item.advice),btn('Kelola prospek',()=>{selected=item.p.prospect_key;filter='all';select.value='all';search='';input.value='';draw();const card=Array.from(list.querySelectorAll<HTMLElement>('.crmCard')).find(c=>c.dataset.prospectKey===item.p.prospect_key);card?.scrollIntoView({block:'start'});}));mentor.append(task);}
  mentor.append(el('small','Ringkasan CRM: '+plan.paid+' lunas · '+plan.review+' menunggu verifikasi · '+plan.contacted+' ditandai dihubungi/tertarik. '+(total>rows.length?'Berdasarkan 300 prospek terbaru.':'Bukan statistik penjualan harian.')));
 }
 input.oninput=()=>{search=input.value;draw();};select.onchange=()=>{filter=select.value;draw();};
 function draw(){
  drawMentor();const date=today();const due=(p:Prospect)=>openProspect(p)&&!!p.reminder_on&&p.reminder_on<=date;
  stats.textContent=total+' prospek · '+rows.filter(due).length+' pengingat jatuh tempo · '+rows.filter(p=>openProspect(p)&&p.priority==='high').length+' prioritas tinggi'+(total>rows.length?' (300 terbaru ditampilkan)':'');
  list.replaceChildren();
  const shown=rows.filter(p=>p.name.toLowerCase().includes(search.trim().toLowerCase())&&(filter==='all'||filter==='due'&&due(p)||filter==='high'&&openProspect(p)&&p.priority==='high'||filter==='closed'&&['not_interested','do_not_contact'].includes(p.stage)||p.payment===filter||p.stage===filter)).sort((a,b)=>Number(due(b))-Number(due(a))||Number(openProspect(b)&&b.priority==='high')-Number(openProspect(a)&&a.priority==='high')||Date.parse(b.created_at)-Date.parse(a.created_at));
  if(!shown.length)list.append(el('p','Tidak ada prospek yang sesuai.'));
  for(const p of shown){
   const card=el('article');card.className='crmCard';card.dataset.prospectKey=p.prospect_key;card.append(el('strong',p.name),el('p',(p.source==='kulwa'?'KULWA':'Autojualan')+' · '+(payments[p.payment]??p.payment)),el('p',(stages[p.stage]??p.stage)+(p.priority==='high'?' · Prioritas tinggi':'')));
   if(p.reminder_on&&openProspect(p))card.append(el('p',(due(p)?'Jatuh tempo: ':'Ingatkan: ')+p.reminder_on));
   if(p.contact_allowed&&openProspect(p))card.append(btn('Follow Up WhatsApp',()=>void contact(p,card)));
   card.append(btn(selected===p.prospect_key?'Tutup detail':'Kelola prospek',()=>{selected=selected===p.prospect_key?'':p.prospect_key;draw();}));
   if(selected===p.prospect_key)editor(p,card);
   list.append(card);
  }
 }
 async function contact(p:Prospect,card:HTMLElement){
  const button=Array.from(card.querySelectorAll('button')).find(b=>b.textContent==='Follow Up WhatsApp');if(button?.disabled)return;
  if(button)button.disabled=true;const tab=window.open('about:blank','_blank');if(tab)tab.opener=null;
  try{
   const d=await request<{name:string;phone:string;source:string;payment:string;stage:string}>('contact',{prospect_key:p.prospect_key});
   const msg=followupMessage(d);
   if(!/^628[0-9]{7,12}$/.test(d.phone))throw Error('Nomor WhatsApp belum valid.');
   const url='https://wa.me/'+d.phone+'?text='+encodeURIComponent(msg);
   if(tab&&!tab.closed)tab.location.replace(url);else{const link=el('a','Buka chat WhatsApp');link.href=url;link.target='_blank';link.rel='noopener noreferrer';card.append(link);}
   status.textContent='Chat disiapkan, belum dikirim. Setelah mengirim, tandai Sudah dihubungi di Kelola prospek.';
  }catch(e){tab?.close();status.textContent=e instanceof Error?e.message:'Follow-up gagal.';}finally{if(button)button.disabled=false;}
 }
 function editor(p:Prospect,card:HTMLElement){
  const form=el('form');form.className='crmEditor';
  const stage=options(stages,p.stage,'Status prospek'),priority=options({normal:'Normal',high:'Tinggi'},p.priority,'Prioritas'),note=el('textarea'),reminder=el('input');
  note.value=p.note;note.maxLength=1000;note.placeholder='Catatan percakapan';reminder.type='date';reminder.value=p.reminder_on??'';
  const add=(label:string,field:HTMLElement)=>{const l=el('label',label);l.append(field);form.append(l);};
  add('Status prospek',stage);add('Prioritas',priority);add('Catatan follow-up',note);add('Tanggal follow-up berikutnya (WIB)',reminder);
  const submit=el('button','Simpan');submit.type='submit';submit.className='primary';form.append(submit);
  form.onsubmit=async e=>{e.preventDefault();submit.disabled=true;try{await request('save',{prospect_key:p.prospect_key,stage:stage.value,priority:priority.value,note:note.value,reminder_on:reminder.value});await load('Catatan tersimpan.');}catch(e){status.textContent=e instanceof Error?e.message:'Gagal menyimpan.';}finally{submit.disabled=false;}};
  card.append(form);
  const history=el('div');history.className='crmHistory';
  const h=btn('Riwayat follow-up',()=>{h.disabled=true;void request<{history:Entry[]}>('history',{prospect_key:p.prospect_key}).then(d=>{history.replaceChildren();for(const item of d.history){const time=new Date(item.created_at).toLocaleString('id-ID',{timeZone:'Asia/Jakarta'});history.append(el('p',time+' WIB · '+(stages[item.stage]??item.stage)+(item.note?' · '+item.note:'')));}if(!d.history.length)history.textContent='Belum ada riwayat.';}).catch(e=>{history.textContent=e instanceof Error?e.message:'Riwayat belum tersedia.';}).finally(()=>{h.disabled=false;});});
  card.append(h,history);
 }
 async function load(message=''){
  if(!enabled)return;const g=++generation;host.hidden=false;status.textContent='Memuat prospek…';
  try{const data=await request<{prospects:Prospect[];total:number}>('list');if(g!==generation)return;rows=data.prospects;total=data.total;anchor.hidden=true;status.textContent=message;draw();}
  catch(e){if(g!==generation)return;anchor.hidden=false;status.textContent=e instanceof Error?e.message:'CRM belum tersedia.';list.replaceChildren();stats.textContent='';mentor.hidden=true;}
 }
 return {refresh(active:boolean){enabled=active;if(!active){generation++;host.hidden=true;anchor.hidden=false;rows=[];list.replaceChildren();mentor.hidden=true;return;}void load();}};
}
