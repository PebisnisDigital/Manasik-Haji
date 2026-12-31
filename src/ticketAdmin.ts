import {memberProductNav} from './adminNavigation.ts';
import {memberAccessUrl} from '../server/autojualanDomain.js';
import {adminFollowUpMessage,adminFollowUpUrl,canAdminFollowUp,followUpPhone,crmOutcomeLabels,crmStopContact,crmAllowsSchedule,crmQueueAge,isDue,wibDate,type CrmMeta,type CrmOutcome} from './adminFollowUp.ts';
import './adminCrm.css';
import {rest} from './commercialApi.ts';
type Status='pending'|'reported'|'approved';
type Row={kind?:'game';checkout_expired?:boolean;checkout_expires_at?:string;crm?:CrmMeta;kulwa_registered?:boolean;manual_registration?:boolean;delete_block_reason?:'paid'|'real_qris'|'referrals'|null;access_suspended:boolean;updated_at:string;referrer_name?:string;id:string;name:string;phone:string;email?:string;discount?:number;referrer_id?:string;referral_commission?:number;payment_method?:string;transfer_destination?:BankOption|null;program:string;avatar:string;status:Status;amount:number;reference:string|null;bank_reference:string|null;created:string;approved:string|null};
type BankOption={id:string;bank:string;account:string;holder:string};
type Settings={enabled:boolean;bank:string;account:string;holder:string;extra_banks?:BankOption[]};
type LeadRow={kind:'kulwa';crm?:CrmMeta;id:string;name:string;phone:string;email:string;created:string;referrer_id:string|null;referrer_name:string|null;source_code:string;status:'lead'};
type CrmCounts={pending_new:number;pending_stale:number;due:number;reported:number;kulwa:number};
type ContactEntry={id:string;created_at:string;outcome:CrmOutcome;note:string;next_follow_up_on:string|null;contact_basis:string};
type Snapshot={crm_counts?:CrmCounts;member_total?:number;kulwa_only?:number;summary:{total:number;pending:number;reported:number;approved:number;revenue:number};settings:Settings;total:number;rows:(Row|LeadRow)[]};
const rpc=<T>(op:string,data:object={})=>rest<T>('rpc/hajji_ticket_admin',{method:'POST',auth:true,body:{op,data:{...data,single_link:true}}});
const crmRpc=<T>(op:string,data:object={})=>rest<T>('rpc/hajji_admin_crm',{method:'POST',auth:true,body:{op,data}});
const $=<T extends HTMLElement=HTMLElement>(id:string)=>document.getElementById(id) as T;
const money=(n:number)=>new Intl.NumberFormat('id-ID',{style:'currency',currency:'IDR',maximumFractionDigits:0}).format(n);
const label:Record<Status,string>={pending:'Belum bayar',reported:'Perlu verifikasi',approved:'Member aktif'};
const button=(text:string,fn:()=>void,primary=false)=>{const b=document.createElement('button');b.type='button';b.className=primary?'primary':'secondary';b.textContent=text;b.onclick=fn;return b;};
export function mountTicketAdmin(onDashboard?:(loaded:boolean)=>void){
 let active=false,epoch=0,seq=0,page=0,total=0,busy=false,settingsLoaded=false,crmAvailable=false,pendingRouteModal='';
 const form=$<HTMLFormElement>('ticketSettings'),notice=$('ticketNotice'),payment=$('paymentNotice'),rows=$('ticketRows');const dialog=document.createElement('dialog');dialog.className='ticketDialog';document.body.append(dialog);
 const set=(id:string,value:string|number)=>$(id).textContent=String(value);
 const error=(e:unknown)=>e instanceof Error?e.message:'Permintaan gagal.';
 function renderActiveRatio(summary?:Snapshot['summary']){
  const ring=$('ticketActiveRing'),percent=$('ticketActivePercent'),detail=$('ticketActiveDetail');
  if(!ring||!percent||!detail)return;
  const valid=!!summary&&Number.isFinite(summary.total)&&Number.isFinite(summary.approved)&&summary.total>0;
  const value=valid&&summary?Math.min(100,Math.max(0,Math.round(summary.approved/summary.total*100))):0;
  ring.style.setProperty('--progress',value+'%');
  percent.textContent=valid?value+'%':'—';
  detail.textContent=valid&&summary?summary.approved.toLocaleString('id-ID')+' dari '+summary.total.toLocaleString('id-ID')+' pendaftar AUTOJUALAN sudah lunas.':summary?'Belum ada pendaftar AUTOJUALAN.':'Menunggu data member.';
 }

 function close(){if(dialog.open)dialog.close();dialog.classList.remove('memberEditDialog','adminFollowUpDialog','memberManageDialog');dialog.removeAttribute('aria-label');dialog.replaceChildren();}
 function popup(title:string){close();const h=document.createElement('h2');h.textContent=title;dialog.append(h);dialog.showModal();}
 function openFollowUp(r:Row|LeadRow,readOnly=false){
  if(!active)return;
  const lead=r.kind==='kulwa',kind=lead?'kulwa':'game',mayRecord=lead||canAdminFollowUp(r);
  readOnly=readOnly||!mayRecord;
  popup(lead?'Riwayat interaksi KULWA lama':readOnly?'Riwayat follow up':'Follow Up Pembayaran');dialog.classList.add('adminFollowUpDialog');
  const recipient=document.createElement('div');recipient.className='adminFollowUpRecipient';const name=document.createElement('strong');name.textContent=r.name;
  recipient.append(name,paragraph(r.phone+' · '+(lead?'Peserta KULWA lama':r.status==='pending'?'Belum bayar':label[r.status])));
  if(!lead)recipient.append(paragraph('Tagihan: '+money(r.amount)));
  dialog.append(recipient);
  const feedback=paragraph('Memuat riwayat…');feedback.setAttribute('role','status');dialog.append(feedback);
  let known=false,stopped=false,saving=false;
  const history=document.createElement('section');history.className='crmHistory';const historyTitle=document.createElement('h3');historyTitle.textContent='Riwayat interaksi';const historyRows=document.createElement('div');history.append(historyTitle,historyRows);
  const dateTime=(v:string)=>new Intl.DateTimeFormat('id-ID',{dateStyle:'medium',timeStyle:'short',timeZone:'Asia/Jakarta'}).format(new Date(v))+' WIB';
  const valid=()=>active&&dialog.open&&history.isConnected&&e===epoch;
  const e=epoch;
  let wa:HTMLAnchorElement|undefined,copy:HTMLButtonElement|undefined,value:HTMLTextAreaElement|undefined;
  let record:HTMLFormElement|undefined,submit:HTMLButtonElement|undefined;
  const sync=()=>{
   if(wa&&copy&&value){const url=known&&!stopped?adminFollowUpUrl(r.phone,value.value):'';copy.disabled=!known||stopped||!value.value.trim();wa.setAttribute('aria-disabled',String(!url));if(url)wa.href=url;else wa.removeAttribute('href');}
   if(submit)submit.disabled=!known||stopped||saving;
  };
  if(!lead&&!readOnly){
   const label=document.createElement('label');label.textContent='Isi chat bantuan pembayaran';value=document.createElement('textarea');value.rows=8;value.maxLength=2000;value.value=adminFollowUpMessage(r);value.setAttribute('aria-label','Isi chat follow-up');label.append(value);dialog.append(label);
   const note=paragraph('Pesan transaksional untuk tagihan ini saja. Buka WhatsApp untuk memeriksa dan mengirim sendiri.');note.className='muted';dialog.append(note);
   const actions=actionArea();copy=button('Salin Chat',async()=>{if(!value||!known||stopped)return;const message=value.value.trim();if(!message)return;try{if(!navigator.clipboard)throw Error();await navigator.clipboard.writeText(message);feedback.textContent='Chat berhasil disalin; belum dicatat sebagai terkirim.';}catch{value.focus();value.select();try{if(document.execCommand('copy')){feedback.textContent='Chat berhasil disalin; belum dicatat sebagai terkirim.';return;}}catch{}feedback.textContent='Teks sudah dipilih. Gunakan menu Salin atau Ctrl+C.';}});
   wa=document.createElement('a');wa.className='primary adminFollowUpSend';wa.target='_blank';wa.rel='noopener noreferrer';wa.textContent='Buka WhatsApp';wa.onclick=ev=>{if(!active||!known||stopped||!value||!adminFollowUpUrl(r.phone,value.value)){ev.preventDefault();feedback.textContent='Periksa nomor, izin kontak, dan isi chat.';}else feedback.textContent='WhatsApp dibuka. Catat hanya setelah interaksi benar-benar terjadi.';};value.oninput=sync;actions.append(copy,wa);dialog.append(actions);
   if(!followUpPhone(r.phone))feedback.textContent='Nomor WhatsApp belum valid. Periksa data sebelum menghubungi.';
  }else if(lead){
   const caution=paragraph('Pendaftaran KULWA lama tidak otomatis mengizinkan promosi pribadi. Catat hanya interaksi masuk atau yang telah diizinkan secara terpisah. Tidak ada tombol kirim otomatis.');caution.className='muted';dialog.append(caution);
  }
  if(!readOnly){
   record=document.createElement('form');record.className='crmRecord';
   const title=document.createElement('h3');title.textContent='Catat hasil interaksi';record.append(title);
   const wrap=(labelText:string,input:HTMLElement)=>{const l=document.createElement('label');l.textContent=labelText;l.append(input);return l;};
   const outcome=document.createElement('select');outcome.required=true;outcome.add(new Option('Pilih hasil',''));for(const [k,v] of Object.entries(crmOutcomeLabels)){if(lead&&(k==='payment_issue'||k==='payment_claimed'))continue;outcome.add(new Option(v,k));}
   const note=document.createElement('textarea');note.maxLength=500;note.rows=3;note.placeholder='Opsional, misalnya kendala atau kesepakatan berikutnya';
   const next=document.createElement('input');next.type='date';next.min=wibDate(new Date());next.max=wibDate(new Date(Date.now()+365*86400000));next.disabled=true;
   const ack=document.createElement('input');ack.type='checkbox';ack.required=true;
   const check=document.createElement('label');check.className='check';check.append(ack,document.createTextNode(lead?'Saya mengonfirmasi peserta menghubungi kami atau secara terpisah memberikan izin interaksi ini.':'Saya mengonfirmasi kontak sudah benar-benar dilakukan atau member telah menyampaikan hasil ini.'));
   submit=document.createElement('button');submit.type='submit';submit.className='primary';submit.textContent='Simpan Riwayat';submit.disabled=true;
   const recordStatus=paragraph('');recordStatus.setAttribute('role','status');
   record.append(wrap('Hasil',outcome),wrap('Catatan (opsional)',note),wrap('Follow up berikutnya (WIB, opsional)',next),check,submit,recordStatus);
   outcome.onchange=()=>{next.disabled=!outcome.value||!crmAllowsSchedule(outcome.value as CrmOutcome);if(next.disabled)next.value='';};
   let requestId=crypto.randomUUID();let lastPayload='';
   record.onsubmit=async ev=>{
    ev.preventDefault();if(!valid()||!known||stopped||saving||!outcome.value||!ack.checked)return;
    const payload={kind,id:r.id,outcome:outcome.value,note:note.value.trim(),next_on:next.disabled?'':next.value,contact_confirmed:true,contact_basis:lead?'inbound_or_explicit_permission':'payment_support'};
    const serialized=JSON.stringify(payload);if(lastPayload&&serialized!==lastPayload)requestId=crypto.randomUUID();lastPayload=serialized;
    saving=true;sync();recordStatus.textContent='Menyimpan…';
    try{const result=await crmRpc<{history:ContactEntry[]}>('record',{...payload,request_id:requestId});if(!valid())return;renderHistory(result.history);recordStatus.textContent='Riwayat tersimpan. Status pembayaran tidak diubah.';record!.reset();next.disabled=true;requestId=crypto.randomUUID();lastPayload='';void refresh();}
    catch(err){if(valid())recordStatus.textContent=error(err);}
    finally{saving=false;if(valid())sync();}
   };
   dialog.append(record);
  }
  dialog.append(history,button('Tutup',close));sync();
  function renderHistory(entries:ContactEntry[]){
   if(!Array.isArray(entries))throw Error('Riwayat tidak valid.');
   historyRows.replaceChildren();
   stopped=crmStopContact(entries[0]?.outcome)||(!entries.length&&crmStopContact(r.crm?.outcome));
   if(entries[0]?.outcome==='payment_claimed')stopped=true;
   if(!entries.length)historyRows.append(paragraph('Belum ada catatan interaksi.'));
   for(const entry of entries){const row=document.createElement('article');const head=document.createElement('strong');head.textContent=crmOutcomeLabels[entry.outcome]??'Interaksi';const date=document.createElement('small');date.textContent=dateTime(entry.created_at);row.append(head,paragraph(date.textContent));if(entry.note)row.append(paragraph(entry.note));if(entry.next_follow_up_on)row.append(paragraph('Follow up: '+entry.next_follow_up_on+' (WIB)'));historyRows.append(row);}
   known=true;sync();
   if(stopped){feedback.textContent=entries[0]?.outcome==='payment_claimed'?'Member menyampaikan sudah bayar. Periksa mutasi sebelum ACC, jangan kirim pengingat lagi.':'Kontak ditandai tidak perlu dihubungi lagi.';if(record)record.hidden=true;}else feedback.textContent='';
  }
  if(!crmAvailable){feedback.textContent='CRM belum tersedia. Muat ulang sebelum membuka chat.';sync();return;}
  void crmRpc<{history:ContactEntry[]}>('history',{kind,id:r.id}).then(result=>{if(valid())renderHistory(result.history);}).catch(err=>{if(valid()){known=false;sync();feedback.textContent=error(err);}});
 }
 function paragraph(t:string){const p=document.createElement('p');p.textContent=t;return p;}
 function actionArea(){const a=document.createElement('div');a.className='ticketActions';return a;}
 type Promo={code:string;kind:'fixed'|'percent';value:number;enabled:boolean};
 type PriceSchedule={enabled:boolean;step_amount:number;cadence:'day'|'week'|'month'|'year';first_at:string|null;ceiling:number;next_at:string|null;next_price:number|null};
 type Pricing={checkout_minutes?:number;price:number;coupons:Promo[];schedule?:PriceSchedule};
 const pricingLink=document.createElement('button');pricingLink.type='button';pricingLink.className='secondary';pricingLink.style.cssText='width:100%;margin:12px 0;text-align:left;padding:16px';pricingLink.textContent='Harga & Kode Kupon AUTOJUALAN  ›';$('settings').querySelector('.payment')?.before(pricingLink);
 const supportLink=document.createElement('button');supportLink.type='button';supportLink.className='secondary';supportLink.style.cssText=pricingLink.style.cssText;supportLink.textContent='Grup WhatsApp Member  ›';pricingLink.after(supportLink);
 let supportGeneration=0;
 supportLink.onclick=async()=>{
  if(!active)return;const gen=++supportGeneration,e=epoch;popup('Grup WhatsApp Member');
  const f=document.createElement('form');const info=paragraph('Atur link undangan grup resmi yang dibuka melalui menu bantuan member aktif.');
  const label=document.createElement('label');label.textContent='Link undangan grup WhatsApp';
  const input=document.createElement('input');input.type='url';input.required=true;input.placeholder='https://chat.whatsapp.com/...';input.maxLength=100;label.append(input);
  const save=document.createElement('button');save.type='submit';save.className='primary';save.textContent='Simpan Link Grup';save.disabled=true;
  const status=paragraph('Memuat pengaturan…');status.setAttribute('role','status');const valid=()=>active&&epoch===e&&supportGeneration===gen&&dialog.open&&f.isConnected;
  f.append(info,label,save,status,button('Tutup',close));dialog.append(f);
  try{const config=await rpc<{url:string}>('support-group-get');if(!valid())return;input.value=config.url;save.disabled=false;status.textContent='Link aktif saat ini.';}catch(err){if(valid())status.textContent=error(err);}
  f.onsubmit=async ev=>{ev.preventDefault();if(!valid()||save.disabled)return;const url=input.value.trim();if(!/^https:\/\/chat\.whatsapp\.com\/[A-Za-z0-9]{16,64}$/.test(url)){status.textContent='Masukkan link undangan grup WhatsApp yang valid.';return;}save.disabled=true;try{const config=await rpc<{url:string}>('support-group-save',{url});if(valid()){input.value=config.url;status.textContent='Link tersimpan. Berlaku saat member membuka menu WhatsApp berikutnya.';}}catch(err){if(valid())status.textContent=error(err);}finally{if(valid())save.disabled=false;}};
 };
 let pricingGeneration=0;
 async function openPricing(){
  if(!active)return;const gen=++pricingGeneration,e=epoch;popup('Harga & Kode Kupon AUTOJUALAN');dialog.append(paragraph('Memuat pengaturan…'));
  const valid=()=>active&&e===epoch&&gen===pricingGeneration&&dialog.open;
  const fail=(err:unknown)=>{if(valid()){const p=dialog.querySelector<HTMLElement>('[data-pricing-notice]');if(p)p.textContent=error(err);else dialog.append(paragraph(error(err)));}};
  async function run(op:string,data:object={}){try{const s=await rpc<Pricing>(op,data);if(valid())renderPricing(s);}catch(err){fail(err);}}
  function renderPricing(s:Pricing){
   if(!valid())return;dialog.replaceChildren();const heading=document.createElement('h2');heading.textContent='Harga & Kode Kupon AUTOJUALAN';dialog.append(heading,paragraph('Berlaku untuk pendaftaran baru AUTOJUALAN, termasuk pilihan bonus game. Tagihan lama tetap menggunakan nominal sebelumnya.'));
   const msg=paragraph('Harga aktif: '+money(s.price));msg.dataset.pricingNotice='';msg.setAttribute('role','status');dialog.append(msg);
   if(s.checkout_minutes){
    const duration=document.createElement('form');duration.className='priceScheduleForm';
    duration.innerHTML='<label>Batas pembayaran (menit)<input type="number" name="minutes" min="1" max="1440" step="1" required></label><button type="submit" class="primary">Simpan durasi</button>';
    const input=duration.querySelector('input')!,save=duration.querySelector('button')!;
    input.value=String(s.checkout_minutes);
    duration.onsubmit=async e=>{
     e.preventDefault();if(!valid()||save.disabled)return;
     save.disabled=true;await run('checkout-time-save',{minutes:input.valueAsNumber});save.disabled=false;
    };
    dialog.append(duration,paragraph('Berlaku setiap hari untuk pendaftaran online baru. Setelah '+s.checkout_minutes+' menit, tagihan otomatis batal jika pembayaran belum diterima dan belum dilaporkan. Durasi tagihan lama tetap.'));
   }
   const priceForm=document.createElement('form');priceForm.innerHTML='<label>Harga pendaftaran (Rp)<input name="price" type="number" min="10000" max="999999" step="1" required></label><button class="primary">Simpan harga</button>';const price=priceForm.elements.namedItem('price') as HTMLInputElement;price.value=String(s.price);
   priceForm.onsubmit=async ev=>{ev.preventDefault();const b=priceForm.querySelector('button')!;if(s.schedule?.enabled&&!confirm('Simpan harga manual dan hentikan jadwal kenaikan otomatis?'))return;b.disabled=true;await run('pricing-save',{price:Number(price.value)});b.disabled=false;};dialog.append(priceForm);
   const schedule=s.schedule;
   if(schedule){
    const box=document.createElement('details');box.className='priceScheduleAdmin';box.open=!!schedule.enabled;
    const title=document.createElement('summary');title.textContent='Kenaikan harga otomatis';box.append(title);
    const when=(v:string)=>new Intl.DateTimeFormat('id-ID',{dateStyle:'medium',timeStyle:'short',timeZone:'Asia/Jakarta'}).format(new Date(v))+' WIB';
    const summary=paragraph(schedule.enabled?(schedule.next_at&&schedule.next_price!==null?'Aktif · '+money(schedule.next_price)+' pada '+when(schedule.next_at):'Batas harga tercapai.'):'Nonaktif');summary.className='priceScheduleSummary';box.append(summary);
    const schedForm=document.createElement('form');schedForm.className='priceScheduleForm';
    schedForm.innerHTML='<label>Kenaikan tiap periode (Rp)<input name="step_amount" type="number" min="1" max="989999" step="1" required></label><label>Periode<select name="cadence"><option value="day">Setiap hari</option><option value="week">Setiap minggu</option><option value="month">Setiap bulan</option><option value="year">Setiap tahun</option></select></label><label>Kenaikan pertama (WIB)<input name="first_at" type="datetime-local" required></label><label>Batas harga normal (Rp)<input name="ceiling" type="number" max="999999" step="1" required></label><p class="muted" data-schedule-preview></p><button class="primary" type="submit">Simpan &amp; aktifkan jadwal</button>';
    const step=schedForm.elements.namedItem('step_amount') as HTMLInputElement;
    const cadence=schedForm.elements.namedItem('cadence') as HTMLSelectElement;
    const start=schedForm.elements.namedItem('first_at') as HTMLInputElement;
    const cap=schedForm.elements.namedItem('ceiling') as HTMLInputElement;
    const submit=schedForm.querySelector('button')!;
    const wib=(d:Date)=>new Date(d.getTime()+7*3600000).toISOString().slice(0,16);
    start.min=wib(new Date(Date.now()+60000));start.value=schedule.next_at?wib(new Date(schedule.next_at)):wib(new Date(Date.now()+86400000));
    step.value=String(schedule.step_amount);cadence.value=schedule.cadence;
    cap.min=String(s.price+1);cap.value=String(Math.max(s.price+1,schedule.ceiling));
    const preview=()=>{const next=Math.min(Number(cap.value),s.price+Number(step.value));schedForm.querySelector('[data-schedule-preview]')!.textContent=next>s.price?'Harga normal berikutnya: '+money(next)+'. Kupon dan komisi tetap mengikuti aturan yang berlaku.':'Batas harga harus lebih tinggi dari harga saat ini.';};
    schedForm.oninput=preview;preview();
    if(s.price>=999999){submit.disabled=true;box.append(paragraph('Harga sudah mencapai batas sistem.'));}
    schedForm.onsubmit=async ev=>{ev.preventDefault();if(!valid()||submit.disabled)return;submit.disabled=true;await run('price-schedule-save',{step_amount:Number(step.value),cadence:cadence.value,first_at:start.value,ceiling:Number(cap.value)});submit.disabled=false;};
    box.append(schedForm);
    if(schedule.enabled)box.append(button('Hentikan jadwal',()=>void run('price-schedule-stop')));
    dialog.append(box);
   }
   const subtitle=document.createElement('h3');subtitle.textContent='Kupon pusat (non-afiliasi)';dialog.append(subtitle,paragraph('Kupon pusat tidak menghasilkan komisi sendiri. Kode affiliate, termasuk kode lama HJ-, dikelola di menu Affiliate.'));
   const f=document.createElement('form');f.innerHTML='<label>Kode kupon<input name="code" required minlength="2" maxlength="30" pattern="[A-Za-z0-9_\\-]{2,30}" autocomplete="off" placeholder="PROMOHEMAT"></label><label>Jenis potongan<select name="kind"><option value="fixed">Nominal (Rp)</option><option value="percent">Persentase (%)</option></select></label><label>Nilai potongan<input name="value" type="number" min="1" step="1" required></label><label class="check"><input name="enabled" type="checkbox" checked> Kupon aktif</label><p class="muted" data-preview></p><button class="primary">Simpan kupon</button>';
   const code=f.elements.namedItem('code') as HTMLInputElement,kind=f.elements.namedItem('kind') as HTMLSelectElement,value=f.elements.namedItem('value') as HTMLInputElement,enabled=f.elements.namedItem('enabled') as HTMLInputElement;
   const calc=()=>{value.max=kind.value==='percent'?'90':'998999';const d=kind.value==='percent'?Math.floor(s.price*Number(value.value)/100):Number(value.value);f.querySelector('[data-preview]')!.textContent='Total setelah diskon: '+money(s.price-d)+(s.price-d<1000?' · minimal Rp1.000':'');};f.oninput=calc;calc();
   f.onsubmit=async ev=>{ev.preventDefault();const b=f.querySelector('button')!;b.disabled=true;await run('coupon-save',{code:code.value.trim().toUpperCase(),kind:kind.value,value:Number(value.value),enabled:enabled.checked});b.disabled=false;};
   const list=document.createElement('div');list.className='settingsGrid';for(const p of s.coupons){const item=document.createElement('article');const info=document.createElement('div'),name=document.createElement('strong');name.textContent=p.code;const d=p.kind==='percent'?Math.floor(s.price*p.value/100):p.value;info.append(name,paragraph((p.kind==='percent'?p.value+'%':money(p.value))+' · '+(p.enabled?'Aktif':'Nonaktif')+' · Total '+money(s.price-d)));const actions=actionArea();actions.append(button('Edit',()=>{code.value=p.code;code.readOnly=true;kind.value=p.kind;value.value=String(p.value);enabled.checked=p.enabled;calc();code.scrollIntoView({block:'center'});}),button(p.enabled?'Nonaktifkan':'Aktifkan',()=>void run('coupon-save',{...p,enabled:!p.enabled})));if(p.code!=='MAUCUAN')actions.append(button('Hapus',()=>{if(confirm('Hapus kupon '+p.code+'? Tagihan lama tetap utuh.'))void run('coupon-remove',{code:p.code});}));item.append(info,actions);list.append(item);}
   dialog.append(list,f,button('Kupon baru',()=>{f.reset();code.readOnly=false;calc();code.focus();}),button('Tutup',close));
  }
  await run('pricing-get');
 }
 pricingLink.onclick=()=>void openPricing();


 const products=memberProductNav('autojualan');
 $('ticketFilter').before(products);
 function updateHeading(){
  const chosen=statusFilter.value;
  products.hidden=chosen==='kulwa'||chosen==='due';
  $('memberPageHeading').textContent=chosen==='kulwa'?'Arsip peserta KULWA':chosen==='due'?'Follow up jatuh tempo (termasuk arsip)':'Member';
 }
 const manualButton=button('+ Tambah Member',()=>void manualCheckout(),true);
 $('ticketReload').before(manualButton);
 async function manualCheckout(){
  if(!active||busy)return;const e=epoch;popup('Daftar Member AUTOJUALAN');dialog.append(paragraph('Pendaftaran program AUTOJUALAN. Pembayaran dan akses diaktifkan melalui Edit Member setelah lunas.'));
  const loading=paragraph('Memuat harga aktif…');dialog.append(loading);
  let pricing:Pricing;try{pricing=await rpc<Pricing>('pricing-get');}catch(err){loading.textContent=error(err);return;}
  if(!active||e!==epoch||!dialog.open||!loading.isConnected)return;
  loading.textContent='Harga aktif: '+money(pricing.price);
  const f=document.createElement('form');f.innerHTML='<label>Nama lengkap<input name="name" required minlength="2" maxlength="60"></label><label>Email<input name="email" type="email" required maxlength="150"></label><label>WhatsApp<input name="phone" type="tel" required maxlength="20" placeholder="08xxxxxxxxxx"></label><label>Paket AUTOJUALAN<select name="program"><option value="hajj" selected>AUTOJUALAN + Bonus Manasik Haji 3D</option><option value="umrah">AUTOJUALAN + Bonus Manasik Umroh (paket lama)</option></select></label><p class="muted">Pilihan ini menentukan bonus game, bukan program afiliasinya.</p><label>Karakter bonus game<select name="avatar"><option value="male">Laki-laki</option><option value="female">Perempuan</option></select></label><label>Metode pembayaran<select name="payment_method"><option value="transfer">Transfer bank</option><option value="qris">QRIS</option></select></label><label>Kode kupon / affiliate (opsional)<input name="coupon" maxlength="30" autocomplete="off" placeholder="Masukkan kode kupon"></label><button type="button" class="secondary" data-apply-coupon>Pakai kupon</button><p data-coupon-status class="muted" role="status"></p><div class="memberEditAccess"><p data-original></p><p data-discount></p><h3 data-total></h3><p data-attribution></p></div><button type="submit" class="primary">Daftarkan Member</button><p role="status" class="muted" data-submit-status></p>';
  type Quote={code:string;amount:number;discount:number;commission:number;referrer_id:string|null;referrer_name:string|null};
  const submit=f.querySelector<HTMLButtonElement>('button[type=submit]')!,msg=f.querySelector<HTMLElement>('[data-submit-status]')!,apply=f.querySelector<HTMLButtonElement>('[data-apply-coupon]')!,couponField=f.elements.namedItem('coupon') as HTMLInputElement,couponStatus=f.querySelector<HTMLElement>('[data-coupon-status]')!;
  const plain:Quote={code:'',amount:pricing.price,discount:0,commission:0,referrer_id:null,referrer_name:null};let quote:Quote|null=plain,quoteSeq=0,checking=false;
  const normalized=()=>couponField.value.trim().toUpperCase();
  function renderQuote(){const q=quote;f.querySelector('[data-original]')!.textContent='Harga awal: '+money(q?q.amount+q.discount:pricing.price);f.querySelector('[data-discount]')!.textContent='Potongan: '+(q?money(q.discount):'—');f.querySelector('[data-total]')!.textContent='Total bayar: '+(q?money(q.amount):'—');f.querySelector('[data-attribution]')!.textContent=q?.referrer_id?'Affiliate: '+(q.referrer_name??q.referrer_id)+' · Estimasi komisi setelah lunas '+money(q.commission):q?.code?'Kupon pusat · Tanpa komisi affiliate':'';submit.disabled=busy||checking||!q||q.code!==normalized();}
  couponField.oninput=()=>{quoteSeq++;checking=false;apply.disabled=false;quote=normalized()?null:plain;couponStatus.textContent=normalized()?'Klik Pakai kupon untuk menghitung potongan.':'';renderQuote();};
  async function applyCoupon(){if(busy||!active||e!==epoch)return;const code=normalized(),seq=++quoteSeq;couponField.value=code;if(!code){quote=plain;checking=false;couponStatus.textContent='Kupon dikosongkan.';renderQuote();return;}checking=true;quote=null;apply.disabled=true;couponStatus.textContent='Memeriksa kupon…';renderQuote();try{const q=await rpc<Quote>('manual-coupon',{code});if(seq!==quoteSeq||!active||e!==epoch||!f.isConnected)return;quote=q;couponStatus.textContent='Kupon berhasil dipakai.';}catch(err){if(seq===quoteSeq){quote=null;couponStatus.textContent=error(err);}}finally{if(seq===quoteSeq){checking=false;apply.disabled=false;renderQuote();}}}
  apply.onclick=()=>void applyCoupon();couponField.addEventListener('keydown',ev=>{if(ev.key==='Enter'){ev.preventDefault();void applyCoupon();}});renderQuote();
  f.onsubmit=async ev=>{ev.preventDefault();if(busy||!active||e!==epoch||checking||!quote||quote.code!==normalized())return;const applied=quote;const d=new FormData(f),name=String(d.get('name')).trim(),phone=String(d.get('phone')).replace(/[\s()-]/g,'');if(!/^([+]?62|0)8[0-9]{7,12}$/.test(phone)){msg.textContent='Nomor WhatsApp belum valid.';return;}
   busy=true;submit.disabled=true;msg.textContent='Menyimpan pendaftaran…';
   try{const result=await rpc<{id:string;status:string;amount:number}>('manual-checkout',{name,phone,email:String(d.get('email')).trim(),program:d.get('program'),avatar:d.get('avatar'),payment_method:d.get('payment_method'),coupon:applied.code,amount:applied.amount,registration_only:true});
    if(!active||e!==epoch)return;
    if(result.status!=='pending'||!result.id)throw Error('Status pendaftaran belum terkonfirmasi. Muat ulang daftar member.');
    popup('Pendaftaran berhasil');dialog.append(paragraph(name+' · '+result.id),paragraph('Status: BELUM BAYAR · '+money(result.amount)),paragraph('Magic Link belum diterbitkan. Setelah pembayaran diterima, buka EDIT → AKTIF / ACC → UPDATE MEMBER.'),button('Tutup',close,true));page=0;$<HTMLInputElement>('ticketSearch').value='';$<HTMLSelectElement>('ticketStatus').value='';await refresh();
   }catch(err){if(active&&e===epoch)msg.textContent=error(err);}finally{busy=false;renderQuote();}
  };dialog.append(f,button('Batal',close));
 }
 async function mutate(op:string,data:object){if(!active||busy)return false;busy=true;const e=epoch;try{await rpc(op,data);if(active&&e===epoch){await refresh();return true;}return false;}catch(err){if(active&&e===epoch)notice.textContent=error(err);return false;}finally{busy=false;}}
 type IssuedLinks={href:string};
 function showIssuedLinks(r:Pick<Row,'name'|'phone'>,result:IssuedLinks,resume=false,reset=false){
  const url=memberAccessUrl(result.href,resume);
  popup(resume?'Tautan pemulihan tagihan':reset?'Magic Link baru':'Member aktif · Magic Link Autojualan');
  dialog.append(paragraph((reset?'Tautan lama telah dicabut. ':'')+'Kirim hanya kepada '+r.name+'.'));
  const resumeMessage='Assalamualaikum '+r.name+',\n\nIni tautan pribadi untuk melanjutkan pembayaran AUTOJUALAN (berlaku 24 jam):\n'+url.href+'\n\nJangan bagikan tautan ini.';
  const paidMessage=(group='')=>['Assalamualaikum, '+r.name+'.','Alhamdulillah, *pembayaran Anda berhasil!* 🎉','Selamat bergabung di *AUTOJUALAN.*',group?'Berikut 2 akses khusus Anda:':'Ini akses pribadi Anda:',group?'*1. MAGIC LINK AREA MEMBER AUTOJUALAN*':'*MAGIC LINK AREA MEMBER AUTOJUALAN*',url.href,'Simpan link ini untuk masuk ke Autojualan. Game Manasik tersedia di loket Produk.',...(group?['*2. GRUP WHATSAPP MEMBER*',group,'Wajib bergabung untuk mendapatkan:\n• Bantuan & support\n• Informasi terbaru\n• Bonus member\n• Layanan ekstra']:[]),'Selamat bergabung!','Salam hangat,\n*Tim AUTOJUALAN*'].join('\n\n');
  const direct=document.createElement('input');direct.type='text';direct.readOnly=true;direct.value=url.href;direct.setAttribute('aria-label',resume?'Tautan pemulihan':'Magic Link Autojualan');direct.style.cssText='width:100%;box-sizing:border-box';direct.onclick=()=>direct.select();dialog.append(direct);
  let message='';
  const value=document.createElement('textarea');value.readOnly=true;value.rows=18;value.style.cssText='width:100%;box-sizing:border-box;line-height:1.65;font:400 14px/1.65 system-ui,sans-serif;padding:12px;white-space:pre-wrap;overflow-wrap:anywhere;resize:vertical;min-height:180px;max-height:48dvh';value.setAttribute('aria-label','Isi chat WhatsApp');dialog.append(paragraph(resume?'Chat pemulihan tagihan (24 jam)':'Chat konfirmasi pembayaran'),value);
  const actions=actionArea(),copyStatus=paragraph('');copyStatus.setAttribute('role','status');copyStatus.hidden=true;
  const copy=button('Salin Chat WA',async()=>{if(!message)return;try{if(!navigator.clipboard)throw Error('Clipboard tidak tersedia.');await navigator.clipboard.writeText(message);copyStatus.textContent='Chat WA berhasil disalin. Siap ditempel ke WhatsApp.';}catch{value.focus();value.select();copyStatus.textContent='Teks chat dipilih. Tekan Ctrl+C atau pilih Salin.';}copyStatus.hidden=false;},true);
  const wa=document.createElement('a');wa.className='primary';wa.target='_blank';wa.rel='noopener noreferrer';wa.textContent='Kirim via WhatsApp';wa.onclick=ev=>{if(!message)ev.preventDefault();};
  const retry=button('Muat ulang link grup',()=>{void loadGroup();});retry.hidden=true;
  const fallback=button('Salin Magic Link saja',async()=>{try{if(!navigator.clipboard)throw Error();await navigator.clipboard.writeText(url.href);copyStatus.textContent='Magic Link pribadi berhasil disalin. Simpan atau kirim pribadi ke member.';}catch{direct.focus();direct.select();copyStatus.textContent='Magic Link dipilih. Tekan Ctrl+C atau pilih Salin.';}copyStatus.hidden=false;});fallback.hidden=resume;
  actions.append(copy,wa,retry,fallback,button('Tutup',close));dialog.append(actions,copyStatus);
  function setMessage(next:string){message=next;value.value=next;copy.disabled=!next;wa.setAttribute('aria-disabled',String(!next));if(next)wa.href='https://wa.me/'+r.phone.replace(/[^0-9]/g,'').replace(/^0/,'62')+'?text='+encodeURIComponent(next);else wa.removeAttribute('href');}
  const e=epoch;const valid=()=>active&&epoch===e&&dialog.open&&value.isConnected;
  async function loadGroup(){if(!valid())return;setMessage(paidMessage());retry.hidden=true;copyStatus.hidden=false;copyStatus.textContent='Memuat link grup WhatsApp dari pengaturan…';try{const config=await rpc<{url:string}>('support-group-get');if(!valid())return;const group=config.url?.trim();if(!group||!/^https:\/\/chat\.whatsapp\.com\/[A-Za-z0-9]{16,64}$/.test(group))throw Error('Link grup belum valid.');setMessage(paidMessage(group));copyStatus.hidden=true;}catch{if(!valid())return;copyStatus.textContent='Link grup WA belum tersedia. Chat dan Magic Link Autojualan tetap bisa dikirim.';retry.hidden=false;fallback.hidden=false;}}
  if(resume)setMessage(resumeMessage);else void loadGroup();
 }
 async function issue(r:Row,reset=false,resume=false){if(!active||busy)return;const e=epoch;busy=true;try{const result=await rpc<IssuedLinks>(resume?'resume-link':reset?'reset-link':'issue',{id:r.id,confirmed:resume});if(!active||e!==epoch)return;showIssuedLinks(r,result,resume,reset);if(reset)void refresh();}catch(err){notice.textContent=error(err);}finally{busy=false;}}
 function edit(r:Row,no:number,selectActive=false){
  if(!active||busy)return;popup('Edit Member');dialog.classList.add('memberEditDialog');
  const x=button('×',close);x.className='secondary memberEditClose';x.setAttribute('aria-label','Tutup');dialog.append(x,paragraph('Edit data, bonus game, status/ACC dan akses member AUTOJUALAN.'));
  const date=(s:string|null)=>s?new Date(s).toLocaleDateString('id-ID',{day:'2-digit',month:'short',year:'numeric',timeZone:'Asia/Jakarta'}):'—';
  const meta=document.createElement('div');meta.className='memberEditMeta';
  function fact(title:string,value:string){const item=document.createElement('div'),l=document.createElement('small'),v=document.createElement('strong');l.textContent=title;v.textContent=value;item.append(l,v);return item;}
  meta.append(fact('NO',String(no)),fact('TANGGAL DAFTAR',date(r.created)));
  const access=document.createElement('section');access.className='memberEditAccess';const head=document.createElement('small');head.textContent='AKSES KEANGGOTAAN';const state=document.createElement('h3');state.textContent=r.access_suspended?'NONAKTIF':r.status==='approved'?'MEMBER AKTIF':'MENUNGGU PEMBAYARAN';access.append(head,state);
  const details=document.createElement('div');details.className='memberEditMeta';details.append(fact('AKTIF SEJAK',date(r.approved)),fact('NOMINAL PEMBAYARAN',money(r.amount)));access.append(details,paragraph('ID: '+r.id));
  if(r.status==='approved'&&!r.access_suspended){const actions=actionArea();actions.append(button('Terbitkan Magic Link Autojualan',()=>{void issue(r);},true));access.append(actions);}else if(r.status!=='approved'&&!r.access_suspended){const actions=actionArea();actions.append(button('Pulihkan tagihan',()=>{if(confirm('Kirim tautan pemulihan hanya ke kontak member yang telah diverifikasi?'))void issue(r,false,true);}));access.append(actions);}
  dialog.append(meta,access);
  const f=document.createElement('form');f.className='memberEditForm';f.innerHTML='<label>NAMA MEMBER<input name="name" minlength="2" maxlength="60" required autocomplete="off"></label><label>EMAIL<input name="email" type="email" maxlength="150" autocomplete="off"></label><label>WHATSAPP<input name="phone" type="tel" maxlength="20" required autocomplete="off"></label><label>PAKET AUTOJUALAN<select name="program"><option value="hajj">AUTOJUALAN + Bonus Manasik Haji 3D</option><option value="umrah">AUTOJUALAN + Bonus Manasik Umroh (paket lama)</option></select></label><p class="muted">Pilihan bonus game member. Program afiliasi tetap AUTOJUALAN.</p><label>STATUS MEMBER<select name="target_status"></select></label><p class="muted" data-status-note></p><label class="check memberEditReset"><input name="reset_access" type="checkbox"><span><strong>Reset Akses</strong><small>Cabut Magic Link lama dan buat satu Magic Link baru.</small></span></label><div class="memberEditFooter"><button class="primary" type="submit">UPDATE MEMBER</button><button class="secondary" type="button" data-close>TUTUP</button></div><p role="status" class="muted"></p>';
  const field=(n:string)=>f.elements.namedItem(n) as HTMLInputElement;field('name').value=r.name;field('email').value=r.email??'';field('phone').value=r.phone;field('program').value=r.program;
  const status=f.elements.namedItem('target_status') as HTMLSelectElement;const reset=field('reset_access');const note=f.querySelector('[data-status-note]')!;
  if(r.status==='approved'){status.add(new Option('AKTIF / ACC','active'));status.add(new Option('NONAKTIF / BLOKIR','suspended'));status.value=r.access_suspended?'suspended':'active';}else{status.add(new Option(r.status==='reported'?'MENUNGGU ACC':'BELUM BAYAR','unchanged'));if(r.payment_method==='transfer'||r.manual_registration)status.add(new Option('AKTIF / ACC','active'));status.value='unchanged';}
  if(selectActive&&[...status.options].some(o=>o.value==='active'))status.value='active';
  function sync(){reset.disabled=status.value!=='active';if(reset.disabled)reset.checked=false;note.textContent=status.value==='active'?(r.status==='approved'?'Akses aktif. Reset opsional.':'ACC mencatat pembayaran lunas dan langsung menyiapkan Magic Link Autojualan.'):(status.value==='suspended'?'Akses ditutup; Magic Link lama dicabut. Pembayaran tetap tercatat.':r.payment_method==='qris'&&!r.manual_registration?'QRIS mengikuti verifikasi pembayaran otomatis.':'Status pembayaran dipertahankan.');}
  status.onchange=sync;sync();f.querySelector<HTMLButtonElement>('[data-close]')!.onclick=close;
  f.onsubmit=async ev=>{ev.preventDefault();if(!active||busy)return;const target=status.value,activating=target==='active'&&r.status!=='approved',suspending=target==='suspended'&&!r.access_suspended,resetting=reset.checked;
   if(activating&&!confirm('ACC pembayaran '+money(r.amount)+' dan aktifkan member?'))return;
   if((suspending||resetting)&&!confirm('Cabut akses Magic Link lama?'))return;
   if(field('program').value!==r.program&&!confirm('Ubah pilihan bonus game? Nominal pembayaran lama tetap dipertahankan.'))return;
   const b=f.querySelector<HTMLButtonElement>('button[type=submit]')!,msg=f.querySelector('p[role=status]')!,e=epoch;busy=true;b.disabled=true;
   try{const updated={...r,name:field('name').value.trim(),email:field('email').value.trim(),phone:field('phone').value.replace(/[\s()-]/g,''),program:field('program').value};const result=await rpc<IssuedLinks>('edit-member',{id:r.id,updated_at:r.updated_at,name:updated.name,email:updated.email,phone:updated.phone,program:updated.program,target_status:target,reset_access:resetting,confirmed:activating});if(!active||e!==epoch)return;if(result.href){showIssuedLinks(updated,result,false,resetting);}else close();await refresh();notice.textContent='Member berhasil diperbarui.';}catch(err){if(active&&e===epoch)msg.textContent=error(err);}finally{busy=false;b.disabled=false;}
  };dialog.append(f);
 }
 function remove(r:Row){if(!active||busy)return;popup('Hapus member permanen');dialog.append(paragraph(r.name+' · '+r.id));
 dialog.append(paragraph('Member termasuk pendaftaran lunas dapat dihapus. Data pendaftaran, pembayaran lokal, Magic Link, sesi akses dan token pemulihan akan dibersihkan dari Supabase. Member lain tidak dihapus. Penghapusan bukan pengembalian dana atau pembatalan transaksi di bank / BuatQRIS.'));
 const f=document.createElement('form');
 f.innerHTML='<label class="check"><input name="verified_payment_cleanup" type="checkbox"> Saya memastikan data ini adalah data tes / tidak ada dana masuk, atau transaksi nyata telah direkonsiliasi dan kewajiban pembayaran diselesaikan.</label><label class="check"><input name="confirmed_referral_cleanup" type="checkbox"> Jika ada member yang memakai kode referral ini, saya menyetujui pelepasan afiliasi dan komisi terkait tanpa menghapus member tersebut.</label><label>Ketik ID member untuk konfirmasi<input name="confirm_id" required autocomplete="off" spellcheck="false"></label><label class="check"><input name="confirmed" type="checkbox" required> Saya yakin ingin menghapus data ini secara permanen.</label><button class="danger">Hapus permanen</button><p role="status" class="muted"></p>';
 const id=f.elements.namedItem('confirm_id') as HTMLInputElement;id.placeholder=r.id;id.oninput=()=>id.setCustomValidity('');
 const payment=f.elements.namedItem('verified_payment_cleanup') as HTMLInputElement;payment.required=r.status==='approved'||r.status==='reported'||!!r.approved||!!r.bank_reference||r.delete_block_reason==='paid'||r.delete_block_reason==='real_qris';
 const referral=f.elements.namedItem('confirmed_referral_cleanup') as HTMLInputElement;referral.required=r.delete_block_reason==='referrals';
 f.onsubmit=async ev=>{ev.preventDefault();if(id.value.trim()!==r.id){id.setCustomValidity('ID member tidak cocok.');id.reportValidity();return;}const b=f.querySelector('button')!;b.disabled=true;const data=new FormData(f);const ok=await mutate('delete',{id:r.id,updated_at:r.updated_at,confirmed:data.get('confirmed')==='on',confirm_id:id.value.trim(),verified_payment_cleanup:payment.checked,confirmed_referral_cleanup:referral.checked});if(ok){close();if(page>0&&page*25>=total){page--;await refresh();}notice.textContent='Member dan data terkait berhasil dihapus permanen dari Supabase.';}else{b.disabled=false;f.querySelector('p[role=status]')!.textContent=notice.textContent||'Penghapusan belum berhasil. Muat ulang data.';}};dialog.append(f,button('Batal',close));}
 function approveExpiredTransfer(r:Row){
  if(!active||busy||!r.checkout_expired||r.status!=='pending'||r.payment_method!=='transfer'||r.access_suspended||r.amount<1000)return;
  popup('ACC Pembayaran Kedaluwarsa');
  dialog.append(paragraph(r.name+' · '+money(r.amount)));
  const f=document.createElement('form');
  f.innerHTML='<label>Referensi transaksi di mutasi bank<input name="bank_reference" minlength="4" maxlength="120" required autocomplete="off"></label><label class="check"><input name="confirmed" type="checkbox" required> Saya sudah mencocokkan transfer masuk dengan nominal tagihan ini.</label><button type="submit" class="primary">ACC PEMBAYARAN</button><p role="status" class="muted"></p>';
  const ref=f.elements.namedItem('bank_reference') as HTMLInputElement,confirmed=f.elements.namedItem('confirmed') as HTMLInputElement,b=f.querySelector('button')!,msg=f.querySelector('p[role=status]')!;
  f.onsubmit=async ev=>{
   ev.preventDefault();if(!active||busy||!confirmed.checked||ref.value.trim().length<4)return;
   b.disabled=true;
   const ok=await mutate('approve',{id:r.id,amount:r.amount,bank_reference:ref.value.trim(),confirmed:true,late_payment_confirmed:true,updated_at:r.updated_at});
   if(ok){close();notice.textContent='Pembayaran lunas. Menyiapkan Magic Link Autojualan.';void issue({...r,status:'approved',checkout_expired:false});}
   else if(f.isConnected){b.disabled=false;msg.textContent=notice.textContent||'ACC belum berhasil. Muat ulang data.';}
  };
  dialog.append(f,button('Batal',close));
 }
 function manage(r:Row|LeadRow,no:number){
  if(!active||busy)return;
  popup('Kelola Member');dialog.classList.add('memberManageDialog');dialog.setAttribute('aria-label','Kelola Member');
  const identity=document.createElement('div');identity.className='memberManageIdentity';
  const name=document.createElement('strong');name.textContent=r.name;identity.append(name,paragraph(r.email||'Email belum diisi'),paragraph(r.phone));
  dialog.append(identity);
  const actions=document.createElement('div');actions.className='memberManageActions';
  if(r.kind==='kulwa'){
   identity.append(paragraph('Peserta KULWA lama · Belum daftar AUTOJUALAN'),paragraph('Kode sumber: '+r.source_code));
   const record=button(crmStopContact(r.crm?.outcome)?'Lihat Riwayat':'Catat Interaksi',()=>openFollowUp(r),true);record.disabled=!crmAvailable;actions.append(record);
  }else{
   identity.append(paragraph('ID: '+r.id),paragraph('Afiliasi: '+(r.referrer_name||r.referrer_id||'Langsung')));if(r.kulwa_registered)identity.append(paragraph('Pernah daftar KULWA lama'));
   if(r.checkout_expired){
    dialog.append(paragraph('Batas bayar sudah habis · '+money(r.amount)+'. Jika transfer sudah masuk, periksa mutasi dan ACC tagihan ini. Jangan minta transfer ulang.'));
    if(r.status==='pending'&&r.payment_method==='transfer'&&!r.access_suspended&&r.amount>=1000){
     actions.append(button('Lunas / ACC pembayaran',()=>approveExpiredTransfer(r),true));
    }else if(r.payment_method==='qris')dialog.append(paragraph('QRIS mengikuti verifikasi otomatis.'));
    dialog.append(actions,button('Tutup',close));return;
   }
   const current=paragraph((r.status==='approved'?'Lunas':r.status==='pending'?'Pending':'Perlu verifikasi')+(r.access_suspended?' · Akses nonaktif':'')+' · '+money(r.amount));current.className='memberManageState';dialog.append(current);
   const manualACC=r.payment_method==='transfer'||!!r.manual_registration;
   const paid=button(r.status==='approved'?'Lunas · Kelola akses':'Lunas / ACC pembayaran',()=>edit(r,no,r.status!=='approved'),r.status!=='approved');paid.disabled=r.status!=='approved'&&!manualACC;
   if(paid.disabled)paid.title='QRIS mengikuti verifikasi pembayaran otomatis.';
   const pending=button(r.status==='pending'?'Pending · Edit data':'Pending',()=>edit(r,no));pending.disabled=r.status!=='pending';
   if(pending.disabled)pending.title=r.status==='approved'?'Pembayaran lunas tidak dapat dikembalikan ke pending.':'Pembayaran perlu diperiksa sebelum ACC.';
   actions.append(paid,pending);
   if(r.status==='reported'||r.crm?.outcome==='payment_claimed')actions.append(button('Periksa Pembayaran',()=>edit(r,no)));
   const follow=button('Follow Up',()=>openFollowUp(r));follow.disabled=!crmAvailable||!canAdminFollowUp(r)||crmStopContact(r.crm?.outcome)||r.status==='reported'||r.crm?.outcome==='payment_claimed';follow.setAttribute('aria-label','Follow up WhatsApp '+r.name);actions.append(follow);
   const note=paragraph(r.status==='approved'?'Pembayaran lunas tetap tercatat. Akses dapat dikelola terpisah.':r.status==='reported'?'Periksa mutasi sebelum ACC.':'Pending belum berarti lunas.');note.className='memberManageNote';dialog.append(note);
   actions.append(button('Edit Member',()=>edit(r,no)));
   const history=button('Lihat Riwayat',()=>openFollowUp(r,true));history.disabled=!crmAvailable;actions.append(history);
   const del=button('Hapus',()=>remove(r));del.classList.add('danger');del.setAttribute('aria-label','Hapus pendaftaran '+r.name);actions.append(del);
  }
  dialog.append(actions,button('Tutup',close));
 }
 function render(data:Snapshot){const s=data.summary;renderActiveRatio(s);set('ticketTotal',s.total);set('ticketReported',s.reported);set('ticketApproved',s.approved);set('ticketPending',s.pending);set('ticketRevenue',money(s.revenue));set('memberRevenue',money(s.revenue));set('memberPending',s.pending+s.reported);set('memberTotal',s.total);total=data.total;rows.replaceChildren();updateHeading();
  if(!settingsLoaded){for(const key of ['bank','account','holder'] as const)(form.elements.namedItem(key) as HTMLInputElement).value=data.settings[key];(form.elements.namedItem('enabled') as HTMLInputElement).checked=data.settings.enabled;for(let i=1;i<=3;i++){const bank=data.settings.extra_banks?.find(b=>b.id==='extra-'+i);for(const key of ['bank','account','holder'] as const)(form.elements.namedItem(key+'_'+i) as HTMLInputElement).value=bank?.[key]??'';}settingsLoaded=true;}
  payment.textContent=data.settings.enabled?'Pendaftaran terbuka · transfer manual.':'Pendaftaran ditutup. Konfirmasi rekening untuk membukanya.';
  function appendCrmMeta(status:HTMLElement,r:Row|LeadRow){
   if(!r.crm?.outcome)return;
   const line=document.createElement('small');line.className='crmMeta';line.textContent=crmOutcomeLabels[r.crm.outcome]??'';status.append(line);
   if(r.crm.next_on){const next=document.createElement('small');next.className='crmMeta'+(isDue(r.crm)?' crmMetaDue':'');next.textContent=(isDue(r.crm)?'Jatuh tempo: ':'Follow up: ')+r.crm.next_on;status.append(next);}
  }
  for(const [i,r] of data.rows.entries()){
   const card=document.createElement('article');card.className='ticketCard ticketTableRow';
   const cell=(title:string,main:string,sub?:string)=>{const box=document.createElement('div');box.className='ticketCell';const lab=document.createElement('small');lab.className='ticketMobileLabel';lab.textContent=title;const value=document.createElement('strong');value.textContent=main;box.append(lab);if(main)box.append(value);if(sub){const detail=document.createElement('small');detail.textContent=sub;box.append(detail);}return box;};
   const actions=actionArea();actions.classList.add('crmControls');
   const kelola=button('KELOLA',()=>manage(r,page*25+i+1),true);kelola.classList.add('crmPrimary','memberManageButton');kelola.setAttribute('aria-label','Kelola '+r.name);kelola.setAttribute('aria-haspopup','dialog');actions.append(kelola);
   const displayDate=(date:string)=>new Date(date).toLocaleDateString('id-ID',{timeZone:'Asia/Jakarta'});
   if(r.kind==='kulwa'){
    const index=cell('No',String(page*25+i+1)),identity=cell('Member',r.name,r.email);const phone=document.createElement('small');phone.textContent=r.phone;identity.append(phone);
    const pkg=cell('Paket','KULWA lama','Belum daftar AUTOJUALAN'),affiliation=cell('Afiliasi',r.referrer_name??(r.referrer_id?'Affiliate':'Langsung'),r.source_code==='DIRECT'?'Tanpa afiliasi':r.source_code);
    const state=cell('Status','');const badge=document.createElement('span');badge.className='ticketState';badge.textContent='PESERTA KULWA LAMA';state.append(badge);const date=document.createElement('small');date.textContent=displayDate(r.created);state.append(date);appendCrmMeta(state,r);
    card.append(index,identity,pkg,affiliation,state,actions);rows.append(card);continue;
   }
   const index=cell('No',String(page*25+i+1)),identity=cell('Member',r.name,r.email??'Email belum diisi');const phone=document.createElement('small');phone.textContent=r.phone;identity.append(phone);
   const pkg=cell('Paket',r.program==='hajj'?'AUTOJUALAN · Bonus Haji':'AUTOJUALAN · Bonus Umroh',money(r.amount));const method=document.createElement('small');method.textContent=r.transfer_destination?.bank??r.payment_method?.toUpperCase()??'—';pkg.append(method);const affiliation=cell('Afiliasi',r.referrer_name??(r.referrer_id?'Affiliate':'Langsung')),status=cell('Status','');
   const badge=document.createElement('span');badge.className='ticketState '+(r.access_suspended?'suspended':r.status);badge.textContent=r.checkout_expired?'KEDALUWARSA':r.access_suspended?'NONAKTIF':r.status==='approved'?'LUNAS':r.status==='pending'?'PENDING':label[r.status];status.append(badge);const sub=document.createElement('small');sub.className='crmAge';sub.textContent=r.checkout_expired?'Periksa pembayaran':r.status==='approved'?'Pembayaran lunas':crmQueueAge(r.created)+' · '+displayDate(r.created);status.append(sub);appendCrmMeta(status,r);
   card.append(index,identity,pkg,affiliation,status,actions);rows.append(card);
  }
  if(!data.rows.length)rows.append(paragraph('Belum ada pendaftaran yang sesuai.'));
  set('ticketPage','Halaman '+(page+1)+' / '+Math.max(1,Math.ceil(total/25)));$<HTMLButtonElement>('ticketPrev').disabled=page===0;$<HTMLButtonElement>('ticketNext').disabled=(page+1)*25>=total;notice.textContent=total+($<HTMLSelectElement>('ticketStatus').value==='kulwa'?' peserta arsip ditemukan.':' hasil ditemukan.');
 }
 async function refresh(){if(!active)return;const e=epoch,t=++seq;const status=statusFilter.value;
  const args={search:$<HTMLInputElement>('ticketSearch').value,status,offset:page*25,
   ...(['kulwa','due'].includes(status)?{}:{product:'autojualan'})};
  try{let data:Snapshot;let available=true;try{data=await crmRpc<Snapshot>('queue',args);if(!data.crm_counts||!Array.isArray(data.rows))throw Error('Data CRM belum lengkap.');}catch{available=false;
    const status=['pending_new','pending_stale','due'].includes(args.status)?'pending':args.status;
    data=await rpc<Snapshot>('member-list',{...args,status});}
   if(active&&e===epoch&&t===seq){crmAvailable=available;if(!available&&['pending_new','pending_stale','due'].includes(args.status))statusFilter.value='pending';
    render(data);onDashboard?.([data.summary.total,data.summary.pending,data.summary.reported,data.summary.approved,data.summary.revenue].every(v=>Number.isFinite(v)&&v>=0));}
  }catch(err){if(active&&e===epoch&&t===seq){crmAvailable=false;updateHeading();rows.replaceChildren();notice.textContent='Data member belum tersedia: '+error(err);onDashboard?.(false);}}
 }
 const statusFilter=$<HTMLSelectElement>('ticketStatus');const archiveOption=new Option('Arsip peserta KULWA','kulwa');archiveOption.hidden=true;statusFilter.add(archiveOption);statusFilter.add(new Option('Kedaluwarsa','expired'));statusFilter.add(new Option('Pendaftaran baru <24 jam','pending_new'));statusFilter.add(new Option('Belum bayar ≥24 jam','pending_stale'));const dueOption=new Option('Follow up jatuh tempo (termasuk arsip)','due');dueOption.hidden=true;statusFilter.add(dueOption);
 function setRouteStatus(status:string){if(![...statusFilter.options].some(o=>o.value===status))status='';
  statusFilter.value=status;$<HTMLInputElement>('ticketSearch').value='';page=0;updateHeading();if(active)return refresh();
 }
 function openRouteModal(modal:string){if(!['support','pricing'].includes(modal))return;if(!active){pendingRouteModal=modal;return;}pendingRouteModal='';if(modal==='support')supportLink.click();else pricingLink.click();}

 $<HTMLFormElement>('ticketFilter').onsubmit=e=>{e.preventDefault();page=0;void refresh();};statusFilter.onchange=()=>{page=0;updateHeading();void refresh();};$('ticketReload').onclick=()=>void refresh();$('ticketPrev').onclick=()=>{if(page>0){page--;void refresh();}};$('ticketNext').onclick=()=>{if((page+1)*25<total){page++;void refresh();}};
 form.onsubmit=async e=>{e.preventDefault();if(!active)return;const d=new FormData(form);const extras:BankOption[]=[];for(let i=1;i<=3;i++){const bank=String(d.get('bank_'+i)??'').trim(),account=String(d.get('account_'+i)??'').trim(),holder=String(d.get('holder_'+i)??'').trim();if(bank||account||holder){if(!bank||!/^\d{6,24}$/.test(account)||!holder){payment.textContent='Lengkapi rekening tambahan '+i+' atau kosongkan semua kolomnya.';return;}extras.push({id:'extra-'+i,bank,account,holder});}}if(await mutate('settings',{extra_banks:extras,bank:d.get('bank'),account:d.get('account'),holder:d.get('holder'),enabled:d.get('enabled')==='on',confirmed:d.get('confirmed')==='on'})){(form.elements.namedItem('confirmed') as HTMLInputElement).checked=false;payment.textContent='Pengaturan tersimpan.';}else payment.textContent=notice.textContent;};
 return {refresh,setRouteStatus,openRouteModal,setRouteModal:openRouteModal,start(){active=true;epoch++;settingsLoaded=false;page=0;const modal=pendingRouteModal;if(modal)openRouteModal(modal);return refresh();},stop(){active=false;epoch++;crmAvailable=false;pendingRouteModal='';onDashboard?.(false);close();rows.replaceChildren();form.reset();settingsLoaded=false;statusFilter.value='';$<HTMLInputElement>('ticketSearch').value='';renderActiveRatio();updateHeading();for(const id of ['ticketTotal','ticketReported','ticketApproved','ticketPending','ticketRevenue','memberRevenue','memberPending','memberTotal'])set(id,'—');}};
}
