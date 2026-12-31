import { timeoutSignal } from './requestTimeout.ts';
import {rest,token} from './commercialApi.ts';
type Target={id:string;name:string;type:string};
type Member={id:string;name:string;platform:string|null;status:string;username:string|null;consent_at:string|null;targets:Target[];coupon_code:string;parent_coupon_code:string|null;coupon_active:boolean;connected:boolean;sales:number};
type Content={id:string;title:string;category:string;platform:string;destination:string|null;body:string;media_url:string|null;media_type:string|null};
type Campaign={automatic?:boolean;accepted?:number;published?:number;issues?:number;cancelled?:number;id:string;name:string;platform:string;destination?:string;daily_times?:string[];start_date:string;duration:number;status:string;drafts:number;dispatch_state:'unapproved'|'approved'|'paused';approved_at?:string};
type Settings={pilot_registration_id?:string|null;auto_enabled:boolean;planner_enabled:boolean;duration:number;threads_daily:number;whatsapp_daily:number;threads_times:string[];group_times:string[];status_times:string[]};
type Snapshot={members:Member[];contents:Content[];campaigns:Campaign[];settings:Settings};
type Capacity={used:number;limit:number;remaining:number;percent:number;level:'normal'|'warning'|'critical'|'full';platforms:Record<string,number>;checkedAt:string};
type Waiting={count:number;entries:{name:string;platform:string;requested_at:string}[]};
type Queue={state:string;total:number;draft:number;scheduled:number;failed:number;uncertain:number;cancelled:number;ids:string[]};
type Plan={total:number;rows:{id:string;member_name:string;platform:string;target_id:string;target_name:string;content_title:string;body:string;schedule_at:string;media_url:string|null;media_type:string|null;delivery_state:string;delivery_note:string|null;repliz_id:string|null;can_submit:boolean}[]};
const rpc=<T>(op:string,data:object={})=>rest<T>('rpc/hajji_autojualan_admin',{auth:true,method:'POST',body:{op,data}});
const el=<K extends keyof HTMLElementTagNameMap>(tag:K,text='')=>{const n=document.createElement(tag);n.textContent=text;return n;};
const platformName=(p:string|null)=>p==='threads'?'Threads':p==='whatsapp'?'WhatsApp':p==='instagram'?'Instagram':p==='both'?'Threads + WhatsApp':'Belum memilih';
const statusName:Record<string,string>={connected:'Terhubung (tercatat)',pending:'Menunggu koneksi',processing:'Sedang diperiksa',disconnecting:'Sedang dihentikan',disconnected:'Perlu hubungkan ulang',none:'Belum terhubung'};
const dateLabel=(d:string)=>new Date(d).toLocaleString('id-ID',{timeZone:'Asia/Jakarta'});
const tomorrow=()=>{const d=new Date(Date.now()+86400000);return new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Jakarta',year:'numeric',month:'2-digit',day:'2-digit'}).format(d);};
function field(label:string,input:HTMLElement){const l=el('label',label);l.append(input);return l;}
function input(value='',type='text'){const i=el('input');i.type=type;i.value=value;return i;}
function select(options:[string,string][],value=''){const s=el('select');for(const [v,t] of options)s.add(new Option(t,v));s.value=value||options[0][0];return s;}
function button(text:string,fn:()=>void,primary=false){const b=el('button',text);b.type='button';b.className=primary?'primary':'secondary';b.onclick=fn;return b;}
function warning(text:string){const p=el('p',text);p.className='autoWarn';return p;}
function row(){const a=el('article');a.className='autoRow';return a;}
function rows(){const a=el('div');a.className='autoRows';return a;}
const destinations:[string,string][]=[['threads','Threads'],['wa_status','Status WhatsApp']];
// Grup WA is a manually shared member-library destination, never an automated campaign destination.
const libraryDestinations:[string,string][]=[...destinations,['wa_group','Grup WA · materi manual']];
const destLabel=(d:string|undefined,p:string)=>d==='wa_group'?'Grup WA (arsip)':destinations.find(x=>x[0]===d)?.[1]??platformName(p);
const maxTimes=(d:string)=>d==='threads'?5:4;
const savedTimes=(s:Settings,d:string)=>d==='threads'?s.threads_times:s.status_times;
function timeFields(d:string,values:string[],onChange:()=>void){const host=el('div');host.className='autoForm';const count=select(Array.from({length:maxTimes(d)},(_,i)=>[String(i+1),String(i+1)+' kali / hari'] as [string,string]),String(values.length));const grid=el('div');grid.className='autoForm';let fields:HTMLInputElement[]=[];const defaults=['06:00','10:00','12:00','16:00','20:00'];function render(v:string[]){grid.replaceChildren();fields=[];for(let i=0;i<Number(count.value);i++){const t=input(v[i]??defaults[i],'time');t.required=true;t.oninput=onChange;fields.push(t);grid.append(field('Jam posting '+(i+1)+' (WIB)',t));}}render(values);count.onchange=()=>{render(fields.map(i=>i.value));onChange();};host.append(field('Frekuensi harian',count),grid);return {host,values:()=>fields.map(i=>i.value)};}
const bankLabels:Record<string,string>={threads:'Threads',wa_group:'Grup WA',wa_status:'Status WA'};
export function mountAutojualanAdmin(){
 const $=(id:string)=>document.getElementById(id)!;
 const root=$('autoWorkspace'),stats=$('autoStats'),tabs=$('autoTabs'),note=$('autoNotice'),capacityHost=$('autoCapacity');
 // Sales/dispatch actions precede capacity detail; keep the production capacity monitor and its live refresh.
 const capDetails=el('details'),capSummary=el('summary','Kapasitas & daftar tunggu');capDetails.className='autoCapacityDisclosure';capacityHost.before(capDetails);capDetails.append(capSummary,capacityHost);
 capDetails.before(stats,tabs);stats.classList.remove('stats');stats.classList.add('autoPerformance');
 const style=el('style');style.textContent=`
 #autojualan .autoPerformance{margin:8px 0;padding:10px;display:grid;gap:7px;border:1px solid var(--admin-border);border-radius:12px;background:var(--admin-field);min-width:0}
 #autojualan .autoPerformance:empty{display:none}
 #autojualan .autoPerformance p{margin:0;color:var(--admin-muted);font-size:12px}
 @media(min-width:768px){
  #autojualan .autoPerformance{grid-template-columns:minmax(0,1fr) auto;align-items:center}
  #autojualan .autoPerformance .autoActions{grid-area:1/2}
  #autojualan .autoPerformance p{grid-column:1/-1}
  #autojualan .autoPerformance .autoPerformanceMetrics>div{display:flex;align-items:center;gap:8px}
 }
 #autojualan .autoPerformanceMetrics{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:8px}
 #autojualan .autoPerformanceMetrics>div{min-width:0;display:grid;gap:3px;padding:9px;border:1px solid var(--admin-border);border-radius:9px}
 #autojualan .autoPerformanceMetrics strong{font-size:clamp(17px,2vw,20px);line-height:1.1;font-variant-numeric:tabular-nums;overflow-wrap:anywhere}
 #autojualan .autoPerformanceMetrics small{font-size:12px;line-height:1.35;color:var(--admin-muted)}
 #autojualan .autoPerformanceMetrics .needsReview{border-color:#756d14;background:#292609}#autojualan .needsReview strong{color:var(--admin-gold)}
 #autojualan .autoPerformance .autoActions{margin:0}#autojualan .autoPerformance .autoActions button{min-height:42px}
 #autojualan .autoCapacityDisclosure{border:1px solid var(--admin-border);border-radius:10px;padding:9px 12px;margin:9px 0 14px;min-width:0}
 #autojualan .autoCapacityDisclosure>summary{font-weight:700;color:var(--admin-text);cursor:pointer;overflow-wrap:anywhere;min-height:28px}
 #autojualan .autoCapacityDisclosure[data-level=warning]>summary{color:var(--admin-gold)}
 #autojualan .autoCapacityDisclosure:is([data-level=critical],[data-level=full])>summary{color:#ffb4ad}
 #autojualan .autoCapacityDisclosure .autoCapacity{border:0;margin-bottom:0;padding:8px 0 0}
 #autojualan #autoWorkspace{scroll-margin-top:76px}
 #autojualan .autoIssuesOnly{margin:10px 0 12px;min-height:42px}
 @media(max-width:420px){#autojualan .autoPerformanceMetrics{grid-template-columns:repeat(3,minmax(0,1fr));gap:5px}#autojualan .autoPerformanceMetrics>div{padding:7px}#autojualan .autoPerformanceMetrics small{font-size:11px}#autojualan .autoPerformance .autoActions button{flex:1 1 130px}}
 `;document.head.append(style);
 let capacityTimer:number|undefined,capacityRequest=0;
 let active=false,epoch=0,view='members',snapshot:Snapshot|null=null,busy=false,search='',filter='both',stopBatch=false,runningCampaign:string|null=null,bankTab='threads',bankQuery='',bankCategory='all',calendarIssuesOnly=false;
 const menu=[['members','Akun Member'],['content','Bank Konten'],['calendar','Jadwal Posting']];
 function setRouteTab(key:string,issues=false){if(key!=='settings'&&key!=='campaign'&&!menu.some(([id])=>id===key))return;
  view=key;calendarIssuesOnly=issues;
  const editing=key==='settings';
  $('automationBack').hidden=!editing;
  $('autoHeading').textContent=editing?'Jadwal & otomatisasi':'Autojualan';
  stats.hidden=tabs.hidden=capDetails.hidden=editing;
  root.replaceChildren();
  if(active&&snapshot)render();}
 const say=(t:string)=>{note.textContent=t;};
 const capacityLabels={normal:'NORMAL',warning:'SIAPKAN TAMBAHAN SLOT',critical:'SEGERA TAMBAH KAPASITAS',full:'KAPASITAS PENUH'};
 const capacityHint={normal:'Slot tersedia. Affiliate yang sudah aktif tetap berjalan.',warning:'Penggunaan mencapai 80%. Siapkan tambahan slot.',critical:'Penggunaan mencapai 90%. Tambah kapasitas sebelum habis.',full:'Koneksi baru ditahan. Affiliate yang sudah aktif tetap berjalan.'};
 const fmt=(n:number)=>n.toLocaleString('id-ID');
 async function refreshCapacity(e=epoch){
  if(!active)return;
  const request=++capacityRequest;
  try{
   const auth=await token();
   const response=await fetch('/api/threads?action=admin-capacity',{method:'POST',credentials:'same-origin',cache:'no-store',headers:{Authorization:'Bearer '+auth,'Content-Type':'application/json'},body:'{}',signal:timeoutSignal(16000)});
   if(!response.ok)throw Error('Kuota belum bisa diperiksa.');
   const d=await response.json() as Capacity;
   if(!Number.isSafeInteger(d.used)||d.used<0||!Number.isSafeInteger(d.limit)||d.limit<0||!Number.isSafeInteger(d.remaining)||d.remaining<0||!Number.isFinite(d.percent)||!(d.level in capacityLabels))throw Error('Data kuota tidak valid.');
   if(!active||epoch!==e||request!==capacityRequest)return;
   const panel=el('article');panel.className='autoCapacity autoCapacity--'+d.level;
   const head=el('div');head.className='sectionHead';const intro=el('div');intro.append(el('h3','Kapasitas AUTOJUALAN'));head.append(intro,button('Perbarui Kuota',()=>void refreshCapacity()));panel.append(head);
   capDetails.dataset.level=d.level;capSummary.textContent='Kapasitas & daftar tunggu · '+capacityLabels[d.level]+' · '+fmt(d.remaining)+' slot';
   const status=el('p',capacityLabels[d.level]);status.className='autoCapacityState';status.setAttribute('role','status');panel.append(status);
   const metrics=el('div');metrics.className='stats autoCapacityMetrics';
   for(const [label,value] of [['Akun terpakai',fmt(d.used)],['Kapasitas maksimal',fmt(d.limit)],['Slot tersedia',fmt(d.remaining)],['Penggunaan',fmt(d.percent)+'%']]){const a=el('article');a.append(el('span',label),el('strong',value));metrics.append(a);}panel.append(metrics);
   const progress=el('progress');progress.max=Math.max(1,d.limit);progress.value=Math.min(progress.max,d.used);progress.setAttribute('aria-label','Penggunaan kapasitas');panel.append(progress,el('p',capacityHint[d.level]));
   const platforms=Object.entries(d.platforms??{}).filter(([,n])=>n>0).map(([p,n])=>p==='threads'?'Threads: '+fmt(n):p==='whatsapp'?'WhatsApp: '+fmt(n):p==='instagram'?'Instagram: '+fmt(n):p+': '+fmt(n)).join(' · ');
   const meta=el('p',(platforms||'Belum ada akun terhubung')+' • Diperbarui '+dateLabel(d.checkedAt));meta.className='muted';panel.append(meta);
   const link=el('a','Kelola kapasitas Repliz ↗');link.href='https://repliz.com';link.target='_blank';link.rel='noopener noreferrer';panel.append(link);
   const queue=el('div');queue.className='autoCapacityQueue';queue.append(el('p','Memuat daftar tunggu…'));panel.append(queue);capacityHost.replaceChildren(panel);
   try{const w=await rpc<Waiting>('capacity-waitlist');if(!active||epoch!==e||request!==capacityRequest)return;
    queue.replaceChildren(el('h4','Daftar tunggu: '+fmt(w.count)+' member'));
    if(!w.count)queue.append(el('p','Tidak ada member menunggu kapasitas.'));
    else{queue.append(el('p','Member dapat mencoba koneksi kembali setelah slot tersedia. Otorisasi tetap dilakukan oleh member.'));
     for(const a of w.entries??[]){const p=el('p',a.name+' · '+platformName(a.platform)+' · '+dateLabel(a.requested_at));queue.append(p);}
     if(w.count>w.entries.length)queue.append(el('p','Menampilkan '+w.entries.length+' permintaan terlama.'));
    }
   }catch{if(active&&epoch===e&&request===capacityRequest)queue.replaceChildren(el('p','Daftar tunggu belum dapat dimuat.'));}
  }catch{if(active&&epoch===e&&request===capacityRequest){const panel=el('article');panel.className='autoCapacity';panel.append(el('h3','Kapasitas AUTOJUALAN'),warning('Kuota belum dapat diperiksa. Jangan anggap slot tersedia.'),button('Coba lagi',()=>void refreshCapacity()));delete capDetails.dataset.level;capSummary.textContent='Kapasitas & daftar tunggu · belum dapat diperiksa';capacityHost.replaceChildren(panel);}}
 }
 function render(){if(!active||!snapshot)return;const s=snapshot;stats.replaceChildren();
  if(view==='settings'){tabs.replaceChildren();root.replaceChildren();settings(s);return;}
  // The existing admin snapshot contains the latest 100 campaigns, each with lifetime plan counts.
  // Never report a missing aggregate as zero, and never equate issues with failed publications only.
  const sum=(field:'issues'|'published'|'accepted')=>s.campaigns.every(c=>Number.isSafeInteger(c[field])&&c[field]!>=0)?fmt(s.campaigns.reduce((total,c)=>total+(c[field]??0),0)):'—';
  stats.hidden=false;
  const metrics=el('div');metrics.className='autoPerformanceMetrics';
  for(const [label,value] of [['Perlu diperiksa',sum('issues')],['Sudah terbit',sum('published')],['Diterima Repliz / terbit',sum('accepted')]]){const a=el('div');if(label==='Perlu diperiksa'&&value!=='0'&&value!=='—')a.className='needsReview';a.append(el('strong',value),el('small',label));metrics.append(a);}
  stats.append(metrics,el('p',fmt(s.campaigns.length)+' campaign terbaru · termasuk jadwal yang masih diproses.'));
  const actions=el('div');actions.className='autoActions';actions.append(button('Periksa kendala',()=>{view='calendar';calendarIssuesOnly=true;render();root.scrollIntoView({block:'start'});},true));
  if(sum('issues')!=='0')stats.append(actions);
  if(view==='members')stats.append(el('p','Member lunas: '+fmt(s.members.length)+' · Threads '+fmt(s.members.filter(m=>m.connected&&m.platform==='threads').length)+' · WA '+fmt(s.members.filter(m=>m.connected&&m.platform==='whatsapp').length)+' · Instagram '+fmt(s.members.filter(m=>m.connected&&m.platform==='instagram').length)+' terhubung.'));
  const draftCount=s.campaigns.filter(c=>c.status==='draft'&&!c.automatic&&c.dispatch_state==='unapproved').length;if(draftCount)stats.append(el('p',fmt(draftCount)+' campaign manual belum disetujui.'));
  tabs.replaceChildren();for(const [key,title] of menu){const b=button(title,()=>setRouteTab(key));b.setAttribute('aria-pressed',String(view===key||(key==='calendar'&&view==='campaign')));tabs.append(b);}root.replaceChildren();
  if(view==='members')members(s);else if(view==='content')contents(s);else if(view==='campaign')campaign(s);else if(view==='calendar')calendar(s);
 }
 async function load(){stopBatch=true;runningCampaign=null;const e=++epoch;active=true;busy=false;if(capacityTimer!==undefined)window.clearInterval(capacityTimer);if(view!=='settings'){void refreshCapacity(e);capacityTimer=window.setInterval(()=>{if(active&&!document.hidden&&!$('autojualan').hidden)void refreshCapacity();},60000);}say('Memuat data…');try{const s=await rpc<Snapshot>('get');if(active&&epoch===e){snapshot=s;render();say('');}}catch(err){if(active&&epoch===e)say(err instanceof Error?err.message:'Data belum tersedia.');}}
 async function save(op:string,data:object,onSuccess?:()=>void){if(!active||busy)return;busy=true;const e=epoch;say('Menyimpan…');try{const r=await rpc<Snapshot&{created?:number;skipped?:number}>(op,data);if(!active||e!==epoch)return;if(r.created!==undefined){view='calendar';await load();if(active)say(r.created+' draft dibuat. '+(r.skipped??0)+' member dilewati karena materi/tujuan belum tersedia. Belum dikirim ke Repliz.');}else{snapshot=r;onSuccess?.();render();say('Tersimpan.');}}catch(err){if(active&&e===epoch)say(err instanceof Error?err.message:'Gagal menyimpan.');}finally{if(active&&e===epoch)busy=false;}}
 function members(s:Snapshot){root.append(warning('Koneksi sesuai data tersimpan. Penjualan mencakup semua referral lunas.'));

  const q=input(search);q.placeholder='Cari nama, akun atau kupon';q.setAttribute('aria-label','Cari akun member');const p=select([['both','Semua platform'],['threads','Threads'],['whatsapp','WhatsApp'],['instagram','Instagram (koneksi saja)'],['none','Belum memilih']],filter);p.setAttribute('aria-label','Filter platform');const l=rows();root.append(q,p,l);
  function update(){l.replaceChildren();for(const m of s.members.filter(x=>(filter==='both'||(x.platform??'none')===filter)&&(x.name+' '+(x.username??'')+' '+x.coupon_code).toLowerCase().includes(search.toLowerCase()))){const a=row();a.append(el('h3',m.name),el('p',platformName(m.platform)+' · '+(statusName[m.status]??m.status)+(m.username?' · '+m.username:'')),el('p','Kupon '+m.coupon_code+' · Induk '+(m.parent_coupon_code??'—')+' · '+(m.coupon_active?'Aktif':'Belum aktif')),el('p','Referral lunas: '+m.sales));if(m.consent_at)a.append(el('p','Persetujuan: '+dateLabel(m.consent_at)+' WIB'));if(m.platform==='whatsapp')a.append(el('p','Tujuan disetujui: '+(m.targets.map(t=>t.name).join(', ')||'Belum dipilih')));if(m.platform==='instagram')a.append(el('p','Koneksi dikelola member melalui Member Area. Publikasi Instagram memerlukan aktivasi 30 Reels dari member.'));if(m.id===s.settings.pilot_registration_id)a.append(el('strong','Member Uji'));l.append(a);}if(!l.children.length)l.append(el('p','Tidak ada member yang cocok.'));}
  q.oninput=()=>{search=q.value;update();};p.onchange=()=>{filter=p.value;update();};update();
 }
 function contents(s:Snapshot){
  const header=el('div');header.className='autoBankHeader';header.append(el('h3','Bank Konten'),el('p','Koleksi materi terpisah untuk setiap tujuan publikasi.'));root.append(header);
  const bankTabs=el('div');bankTabs.className='autoBankTabs';bankTabs.setAttribute('aria-label','Pilih bank konten');
  for(const [id,label] of libraryDestinations){const b=button('',()=>{bankTab=id;bankQuery='';bankCategory='all';render();});b.setAttribute('aria-pressed',String(bankTab===id));b.append(el('strong',id==='wa_group'?label:bankLabels[id]??label),el('small',s.contents.filter(c=>c.destination===id).length+' konten'));bankTabs.append(b);}root.append(bankTabs);
  const intro:Record<string,string>={threads:'Teks ringkas, storytelling, edukasi dan ajakan diskusi. Maksimal 500 karakter setelah personalisasi.',wa_group:'Materi broadcast untuk dibagikan manual oleh member. Tidak tersedia untuk campaign otomatis.',wa_status:'Materi singkat untuk Status WhatsApp; teks, gambar atau video.'};
  const preview=el('a','Buka Bank Konten Member ↗');preview.href='/bankkonten?admin=1';preview.target='_blank';preview.rel='noopener';root.append(preview);
  root.append(el('p',intro[bankTab]),warning('Gunakan {{NAMA_MEMBER}}, {{KODE_KUPON}}, {{LINK_AFFILIATE}}. Media berupa link HTTPS publik. Menyimpan materi tidak memublikasikan konten.'));
  const editor=el('div'),toolbar=el('div');toolbar.className='autoBankToolbar';const q=input(bankQuery);q.placeholder='Cari judul atau isi konten';q.setAttribute('aria-label','Cari konten');const cat=select([['all','Semua kategori'],['TOFU','TOFU · Edukasi'],['MOFU','MOFU · Pengenalan'],['BOFU','BOFU · Penawaran']],bankCategory);cat.setAttribute('aria-label','Filter kategori');toolbar.append(q,cat,button('+ Tambah Konten',()=>editContent(editor,bankTab),true));root.append(toolbar,editor);
  const count=el('p');count.className='muted';const l=rows();l.classList.add('autoBankRows');root.append(count,l);
  function update(){l.replaceChildren();const all=s.contents.filter(c=>c.destination===bankTab),filtered=all.filter(c=>(bankCategory==='all'||c.category===bankCategory)&&(c.title+' '+c.body).toLowerCase().includes(bankQuery.toLowerCase()));count.textContent=filtered.length+' dari '+all.length+' konten '+bankLabels[bankTab];
   for(const c of filtered){const a=row();const meta=el('div');meta.className='autoBankMeta';meta.append(el('span',c.category),el('span',c.media_type==='image'?'Gambar + teks':c.media_type==='video'?'Video + teks':'Teks'));const pre=el('p',c.body);pre.className='autoPreview';a.append(meta,el('h3',c.title),pre);if(c.media_url){const link=el('a','Buka media '+(c.media_type==='video'?'video':'gambar'));try{const url=new URL(c.media_url);if(url.protocol==='https:'){link.href=url.href;link.target='_blank';link.rel='noopener noreferrer';a.append(link);}}catch{}}const actions=el('div');actions.className='autoActions';actions.append(button('Edit',()=>editContent(editor,bankTab,c)),button('Arsipkan',()=>{if(confirm('Arsipkan materi ini? Draft campaign lama tidak berubah.'))void save('archive-content',{id:c.id});}));a.append(actions);l.append(a);}
   if(!filtered.length){const empty=row();empty.className='autoRow autoBankEmpty';empty.append(el('h3',all.length?'Tidak ada hasil pencarian':'Belum ada konten '+bankLabels[bankTab]),el('p',all.length?'Ubah kata kunci atau kategori.':'Tambahkan materi pertama untuk tujuan ini.'));if(!all.length)empty.append(button('+ Tambah Konten',()=>editContent(editor,bankTab),true));l.append(empty);}
  }
  q.oninput=()=>{bankQuery=q.value;update();};cat.onchange=()=>{bankCategory=cat.value;update();};update();
  const legacy=s.contents.filter(c=>!c.destination);if(legacy.length){const box=row();box.append(el('h3','Materi lama belum dikategorikan'),el('p','Pilih tab yang sesuai, lalu pindahkan materi lama. Materi ini tidak masuk campaign sampai ditetapkan tujuannya.'));for(const c of legacy){const x=el('div');x.className='autoActions';x.append(el('span',c.title),button('Pindahkan ke '+bankLabels[bankTab],()=>editContent(editor,bankTab,c)));box.append(x);}root.append(box);}
 }
 function editContent(host:HTMLElement,destination:string,c?:Content){host.replaceChildren();const f=el('form');f.className='autoForm autoBankEditor';const title=input(c?.title??'');title.required=true;title.maxLength=120;const cat=select([['TOFU','TOFU · Edukasi'],['MOFU','MOFU · Pengenalan'],['BOFU','BOFU · Penawaran']],c?.category??'TOFU');const body=el('textarea');body.required=true;body.maxLength=destination==='threads'?500:4000;body.value=c?.body??'';const counter=el('small');const update=()=>{counter.textContent=body.value.length+' / '+body.maxLength+' karakter'+(destination==='threads'?' · sisakan ruang untuk link dan kupon':'');};body.oninput=update;update();const media=input(c?.media_url??'','url'),kind=select([['image','Gambar'],['video','Video']],c?.media_type??'image');media.placeholder='https://...';const submit=el('button','Simpan Materi');submit.className='primary';submit.type='submit';f.append(el('h3',(c?'Edit':'Tambah')+' Konten · '+bankLabels[destination]),field('Judul',title),field('Kategori',cat),field('Copywriting',body),counter,field('Link media (opsional)',media),field('Jenis media',kind),submit,button('Batal',()=>host.replaceChildren()));f.onsubmit=e=>{e.preventDefault();void save('save-content',{id:c?.id,title:title.value,category:cat.value,destination,platform:destination==='threads'?'threads':'whatsapp',body:body.value,media_url:media.value,media_type:kind.value},()=>{bankTab=destination;bankQuery='';bankCategory='all';});};host.append(f);title.focus();host.scrollIntoView({block:'nearest',behavior:'smooth'});}
 function campaign(s:Snapshot){root.append(button('‹ Kembali ke jadwal',()=>setRouteTab('calendar')));root.append(el('h3','Buat Campaign'),warning('Pilih Threads atau Status WhatsApp. Instagram hanya mendukung pengelolaan koneksi saat ini. Grup WA tidak lagi tersedia untuk campaign baru. Draft tidak langsung dikirim ke Repliz.'));
  const f=el('form');f.className='autoForm';const name=input('');name.required=true;name.maxLength=120;name.placeholder='Nama campaign';const destination=select(destinations),start=input(tomorrow(),'date');start.min=tomorrow();start.required=true;
  const dur=input(String(s.settings.duration),'number');dur.min='1';dur.max='30';dur.required=true;dur.step='1';const timeBox=el('div');const memberBox=el('div');memberBox.className='autoChecks';const contentBox=el('div');contentBox.className='autoChecks';const estimate=el('p');let ms:{id:string;i:HTMLInputElement;m:Member}[]=[],cs:{id:string;i:HTMLInputElement;c:Content}[]=[];let tf:ReturnType<typeof timeFields>;
  const countTargets=(m:Member)=>destination.value==='threads'?(m.platform==='threads'?1:0):m.platform!=='whatsapp'?0:m.targets.some(t=>t.type==='status'&&t.id==='status')?1:0;
  const update=()=>{const count=ms.filter(x=>x.i.checked).reduce((n,x)=>n+Number(dur.value)*tf.values().length*countTargets(x.m),0);estimate.textContent=count.toLocaleString('id-ID')+' perkiraan draft · '+cs.filter(x=>x.i.checked).length+' materi dipilih. Maksimal 3.000 draft per campaign.';};
  const fill=()=>{const d=destination.value;tf=timeFields(d,savedTimes(s.settings,d),update);timeBox.replaceChildren(tf.host);memberBox.replaceChildren();contentBox.replaceChildren();ms=[];cs=[];for(const m of s.members.filter(m=>m.connected&&m.coupon_active&&countTargets(m)>0)){const i=input('','checkbox');i.onchange=update;ms.push({id:m.id,i,m});const l=el('label');l.append(i,document.createTextNode(m.name+' · '+countTargets(m)+' tujuan'));memberBox.append(l);}for(const c of s.contents.filter(c=>c.destination===d)){const i=input('','checkbox');i.onchange=update;cs.push({id:c.id,i,c});const l=el('label');l.append(i,document.createTextNode(c.title+' · '+bankLabels[d]));contentBox.append(l);}if(!ms.length)memberBox.textContent='Belum ada member yang memenuhi syarat.';if(!cs.length)contentBox.textContent='Tambahkan konten di Bank Konten '+bankLabels[d]+' terlebih dahulu.';update();};
  destination.onchange=fill;dur.oninput=update;fill();const submit=el('button','Simpan Draft Campaign');submit.type='submit';submit.className='primary';submit.disabled=!s.settings.planner_enabled;
  f.append(field('Nama campaign',name),field('Tujuan publikasi',destination),field('Mulai (WIB)',start),field('Durasi (hari)',dur),timeBox,el('h3','Pilih member'),memberBox,el('h3','Pilih materi'),contentBox,estimate,submit);
  f.onsubmit=e=>{e.preventDefault();const member_ids=ms.filter(x=>x.i.checked).map(x=>x.id),content_ids=cs.filter(x=>x.i.checked).map(x=>x.id),daily_times=tf.values();if(!member_ids.length||!content_ids.length){say('Pilih member dan materi terlebih dahulu.');return;}if(new Set(daily_times).size!==daily_times.length){say('Jam posting tidak boleh sama.');return;}if(!confirm('Buat draft campaign '+destLabel(destination.value,'')+'? Tidak ada pesan yang dikirim.'))return;void save('create-campaign',{name:name.value,destination:destination.value,platform:destination.value==='threads'?'threads':'whatsapp',start_date:start.value,duration:Number(dur.value),threads_daily:1,whatsapp_daily:1,daily_times,member_ids,content_ids});};root.append(f);
 }
 function calendar(s:Snapshot){const header=el('div');header.className='sectionHead';header.append(el('h3','Jadwal Posting'),button('+ Buat campaign',()=>setRouteTab('campaign'),true));root.append(header,warning('Konfirmasi sekali untuk seluruh campaign. Antrean mengirim bertahap selama halaman admin terbuka; jadwal yang sudah diterima Repliz berjalan sendiri. Jika ada respons tidak pasti, antrean berhenti. Jeda menghentikan pengiriman baru, bukan posting yang telah dijadwalkan.'));
  const filter=button(calendarIssuesOnly?'Tampilkan semua campaign':'Hanya kendala publikasi',()=>{calendarIssuesOnly=!calendarIssuesOnly;render();});filter.classList.add('autoIssuesOnly');filter.setAttribute('aria-pressed',String(calendarIssuesOnly));root.append(filter);
  const l=rows();const shown=[...s.campaigns].filter(c=>!calendarIssuesOnly||c.issues===undefined||c.issues>0).sort((a,b)=>(b.issues??0)-(a.issues??0));for(const c of shown){const a=row();a.append(el('h3',c.name),el('p',destLabel(c.destination,c.platform)+' · '+c.start_date+' · '+c.duration+' hari'),el('p',c.daily_times?.join(' · ')||'Jadwal lama'),el('p',c.drafts+' total jadwal · '+(c.status==='archived'?'Diarsipkan':c.dispatch_state==='approved'?'Disetujui':c.dispatch_state==='paused'?'Dijeda':'Belum disetujui')),el('p',(c.published??'—')+' terbit · '+(c.issues??'—')+' perlu diperiksa · '+(c.cancelled??'—')+' batal'));const detail=el('div'),progress=el('p');progress.setAttribute('role','status');const actions=el('div');actions.className='autoActions';actions.append(button('Lihat Kalender',()=>void plan(c,detail,0)));if(c.status==='draft'&&c.automatic){a.append(el('p','Paket otomatis · dikelola worker'),el('p',(c.accepted??'—')+'/'+c.drafts+' diterima Repliz / terbit'));actions.append(button('Hentikan Paket',()=>{if(confirm('Hentikan paket otomatis dan batalkan jadwal tertunda?'))void pauseCampaign(c,progress);}));}else if(c.status==='draft'){
   if(c.dispatch_state==='unapproved')actions.append(button('Jadwalkan Semua',()=>{if(confirm('Setujui seluruh '+c.drafts+' jadwal campaign '+c.name+'? Pastikan seluruh materi, kupon dan izin setiap tujuan telah diperiksa. Repliz akan memublikasikan sesuai jadwal.'))void runBatch(c,progress,'approve');},true));
   if(c.dispatch_state==='approved')actions.append(button('Lanjutkan Antrean',()=>void runBatch(c,progress,'submit'),true));
   if(c.dispatch_state==='paused')actions.append(button('Lanjutkan Campaign',()=>void runBatch(c,progress,'resume'),true));
   actions.append(button('Jeda Campaign',()=>void pauseCampaign(c,progress)));
   if(c.dispatch_state!=='unapproved')actions.append(button('Batalkan Jadwal Tertunda',()=>{if(confirm('Jeda campaign dan batalkan jadwal Repliz yang masih tertunda? Postingan terbit tidak dihapus.'))void runBatch(c,progress,'cancel');}));
   actions.append(button('Arsipkan',()=>{if(confirm('Arsipkan campaign ini? Jadwal aktif harus dibatalkan dahulu.'))void save('archive-campaign',{id:c.id});}));
  }a.append(actions,progress,detail);l.append(a);}if(!shown.length)l.append(el('p',calendarIssuesOnly?'Tidak ada kendala tercatat dalam campaign terbaru.':'Belum ada campaign.'));root.append(l);
 }
 async function requestBridge(action:string,id:string,batch=false){const auth=await token();const r=await fetch('/api/threads?action=admin-bridge',{method:'POST',credentials:'same-origin',cache:'no-store',headers:{Authorization:'Bearer '+auth,'Content-Type':'application/json'},body:JSON.stringify({action,id,confirm:true,batch}),signal:timeoutSignal(40000)});const d=await r.json();if(!r.ok)throw Error(d.error||'Permintaan gagal.');return d;}
 const showQueue=(q:Queue)=>q.scheduled+' / '+q.total+' diterima/terbit · '+q.draft+' draft · '+q.failed+' gagal · '+q.uncertain+' perlu diperiksa · '+q.cancelled+' dibatalkan';
 async function pauseCampaign(c:Campaign,progress:HTMLElement){if(runningCampaign===c.id)stopBatch=true;try{await rpc<Snapshot>('pause-campaign',{id:c.id});progress.textContent=c.automatic?'Penghentian diminta. Worker akan mencoba membatalkan jadwal tertunda.':'Campaign dijeda. Jadwal yang sudah diterima Repliz tetap aktif sampai dibatalkan.';if(!busy&&active)await load();}catch(e){say(e instanceof Error?e.message:'Jeda belum terkonfirmasi.');}}
 async function runBatch(c:Campaign,progress:HTMLElement,mode:'approve'|'submit'|'resume'|'cancel'){if(!active||busy)return;busy=true;stopBatch=false;runningCampaign=c.id;const e=epoch;let message='';const valid=()=>active&&epoch===e&&!stopBatch;try{
  if(mode==='approve')await rpc<Snapshot>('approve-campaign',{id:c.id,confirm:true});
  if(mode==='resume')await rpc<Snapshot>('resume-campaign',{id:c.id});
  if(mode==='cancel')await rpc<Snapshot>('pause-campaign',{id:c.id});
  const cancel=mode==='cancel';
  while(valid()){
   const q=await rpc<Queue>('queue',{id:c.id,mode:cancel?'cancel':'submit'});if(!valid())break;progress.textContent=showQueue(q);say(showQueue(q));
   if(q.state!==(cancel?'paused':'approved')){message='Campaign dijeda atau belum disetujui.';break;}
   if(q.uncertain){message='Ada jadwal belum pasti. Periksa dashboard Repliz sebelum melanjutkan.';break;}
   if(!q.ids.length){message=showQueue(q)+'. '+(q.draft&&!cancel?'Draft di luar rentang 15 menit–31 hari belum dikirim.':'Antrean saat ini selesai.');break;}
   let done=0;for(const id of q.ids){if(!valid())break;await requestBridge(cancel?'cancel':'submit',id,true);done++;progress.textContent=cancel?'Dibatalkan '+(q.cancelled+done)+' jadwal.':'Diterima Repliz '+(q.scheduled+done)+' / '+q.total+' jadwal.';say(progress.textContent);await new Promise<void>(resolve=>setTimeout(resolve,400));}
  }
 }catch(err){message=err instanceof Error?err.message:'Antrean terhenti. Periksa status Repliz.';if(active&&epoch===e){try{await rpc<Snapshot>('pause-campaign',{id:c.id});}catch{}}}
 finally{if(active&&epoch===e){busy=false;runningCampaign=null;const finalMessage=message||'Antrean dihentikan. Jadwal yang sudah diterima Repliz tetap aktif.';await load();if(active)say(finalMessage);}}
 }
 async function plan(c:Campaign,host:HTMLElement,offset:number){const e=epoch;host.replaceChildren(el('p','Memuat kalender…'));try{const p=await rpc<Plan>('plan',{id:c.id,offset});if(!active||epoch!==e||!host.isConnected)return;host.replaceChildren();for(const x of p.rows){const a=row();a.append(el('strong',dateLabel(x.schedule_at)+' WIB · '+(x.platform==='threads'?'Threads':x.platform==='instagram'?'Instagram':x.target_id==='status'?'Status WhatsApp':x.target_id.endsWith('@g.us')?'Grup WhatsApp':'Channel WhatsApp')),el('p',x.member_name+' → '+x.target_name),el('p',x.content_title));const pre=el('p',x.body);pre.className='autoPreview';a.append(pre);if(x.media_url)a.append(el('p',x.media_url));a.append(button('Salin materi',()=>{void navigator.clipboard.writeText(x.body).then(()=>say('Materi disalin.')).catch(()=>say('Clipboard tidak tersedia. Salin teks secara manual.'));}));const labels:Record<string,string>={draft:'Draft',sending:'Mengirim — jangan ulangi',uncertain:'Perlu periksa Repliz',scheduled:'Terjadwal di Repliz',publishing:'Sedang publikasi',published:'Terpublikasi',failed:'Gagal pemeriksaan/publikasi',cancelling:'Membatalkan',cancelled:'Dibatalkan'};a.append(el('p','Status: '+(labels[x.delivery_state]??x.delivery_state)));if(x.repliz_id)a.append(el('p','ID Repliz: '+x.repliz_id));if(x.delivery_note)a.append(el('p',x.delivery_note));const actions=el('div');actions.className='autoActions';const run=(action:string)=>{void bridgeAction(action,x.id,c,host,offset);};if(x.delivery_state==='draft'&&!x.can_submit)a.append(el('p','Draft lama perlu dibuat ulang.'));if(x.repliz_id&&!['cancelled','published','cancelling'].includes(x.delivery_state))actions.append(button('Cek status Repliz',()=>run('sync')));if(x.delivery_state==='scheduled')actions.append(button('Batalkan jadwal',()=>{if(confirm('Batalkan jadwal ini di Repliz?'))run('cancel');}));a.append(actions);host.append(a);}const n=el('div');n.className='autoActions';const prev=button('Sebelumnya',()=>void plan(c,host,Math.max(0,offset-30))),next=button('Berikutnya',()=>void plan(c,host,offset+30));prev.disabled=offset===0;next.disabled=offset+30>=p.total;n.append(prev,el('span',Math.min(offset+1,p.total)+'–'+Math.min(offset+30,p.total)+' / '+p.total),next);host.append(n);}catch(err){if(active&&epoch===e)host.replaceChildren(el('p',err instanceof Error?err.message:'Gagal memuat kalender.'));}}
 async function bridgeAction(action:string,id:string,c:Campaign,host:HTMLElement,offset:number){if(busy||!active)return;busy=true;const e=epoch;say('Memproses Repliz…');try{const auth=await token();const r=await fetch('/api/threads?action=admin-bridge',{method:'POST',credentials:'same-origin',cache:'no-store',headers:{Authorization:'Bearer '+auth,'Content-Type':'application/json'},body:JSON.stringify({action,id,confirm:true}),signal:timeoutSignal(40000)});const d=await r.json();if(!r.ok)throw Error(d.error||'Permintaan gagal.');if(active&&epoch===e)say('Repliz: '+d.status+'.');}catch(err){if(active&&epoch===e)say(err instanceof Error?err.message:'Status tidak pasti. Periksa Repliz.');}finally{if(active&&epoch===e){busy=false;await plan(c,host,offset);}}}
 function settings(s:Snapshot){root.append(el('p','Jam posting dalam WIB. Jadwal lama di Repliz tetap.'));
 const f=el('form');f.className='autoForm automationForm';const enabled=input('','checkbox');enabled.checked=s.settings.planner_enabled;const auto=input('','checkbox');auto.checked=s.settings.auto_enabled;const dur=input(String(s.settings.duration),'number');dur.min='1';dur.max='30';dur.required=true;const t=timeFields('threads',s.settings.threads_times,()=>{}),w=timeFields('wa_status',s.settings.status_times,()=>{});
 const b=el('button','Simpan Pengaturan');b.className='primary';b.type='submit';f.append(field('Aktifkan paket otomatis 30 hari',auto),warning('Uji Repliz sebelum mengaktifkan. Hanya untuk member yang setuju. Menonaktifkan paket membatalkan jadwal tertunda.'),field('Aktifkan pembuatan draft',enabled),field('Durasi default (hari)',dur),el('h3','Threads'),t.host,el('h3','Status WhatsApp'),w.host,el('p','Maksimum 1 akun aktif per member. Instagram: 1 Reels per hari selama 30 hari setelah member menyetujui.'),b);f.onsubmit=e=>{e.preventDefault();if(auto.checked&&!s.settings.auto_enabled&&!confirm('Aktifkan paket otomatis untuk member yang memberikan izin? Pastikan integrasi Repliz sudah diuji.'))return;void save('save-settings',{auto_enabled:auto.checked,planner_enabled:enabled.checked,duration:Number(dur.value),threads_daily:t.values().length,whatsapp_daily:s.settings.whatsapp_daily,threads_times:t.values(),group_times:s.settings.group_times,status_times:w.values()});};root.append(f);
 const advanced=el('details');advanced.className='adminAdvanced';advanced.append(el('summary','Mode uji'));
 const pilot=row();pilot.append(el('p',s.settings.auto_enabled?'Mode global aktif.':'Mode global OFF · pengujian tetap memerlukan persetujuan member.'),el('p','Member uji: '+(s.members.find(m=>m.id===s.settings.pilot_registration_id)?.name??'Belum dipilih')));
 if(!s.settings.auto_enabled){const eligible=s.members.filter(m=>m.platform!=='instagram');const choice=select([['','Pilih member'],...eligible.map(m=>[m.id,m.name] as [string,string])],s.settings.pilot_registration_id??'');pilot.append(field('Member uji',choice),button('Jadikan Member Uji',()=>{const m=eligible.find(x=>x.id===choice.value);if(!m||m.id===s.settings.pilot_registration_id)return;if(confirm('Izinkan '+m.name+' mencoba AUTOJUALAN 30 hari? Member tetap harus menyetujui. Mengganti member uji akan menghentikan paket uji sebelumnya.'))void save('set-pilot',{registration_id:m.id,confirm:true});}));if(s.settings.pilot_registration_id)pilot.append(button('Hentikan Mode Uji',()=>{if(confirm('Cabut akses uji? Paket otomatis member ini akan dihentikan dan jadwal tertunda dibatalkan.'))void save('set-pilot',{registration_id:'',confirm:true});}));}
 advanced.append(pilot);root.append(advanced);}
 $('autoReload').onclick=()=>{if(active)void load();};
 return {start:load,setRouteTab,stop(){stopBatch=true;active=false;epoch++;capacityRequest++;if(capacityTimer!==undefined)window.clearInterval(capacityTimer);capacityTimer=undefined;capacityHost.replaceChildren();capDetails.open=false;delete capDetails.dataset.level;capSummary.textContent='Kapasitas & daftar tunggu';snapshot=null;busy=false;view='members';calendarIssuesOnly=false;root.replaceChildren();tabs.replaceChildren();stats.replaceChildren();say('');}};
}
