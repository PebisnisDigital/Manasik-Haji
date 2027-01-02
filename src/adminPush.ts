import {rest} from './commercialApi.ts';
import {acceptsPushDestination,isPushAudience,isVisitorPushAudience,pushAudienceLabels,pushDestinations,pushSegmentKeys,pushSegmentMetric,type PushSegments} from './adminPushAudiences.ts';
import './adminPush.css';
type Job={id:string;kind:string;title:string;audience:string;schedule_at:string;created_at:string;expanded_at:string|null;cancelled_at:string|null;accepted:number;failed:number;pending:number;skipped:number};
type Summary={automatic:boolean;devices:number;members:number;free:number;paid:number;jobs:Job[];segments?:PushSegments};
type Member={id:string;name:string;devices:number};
const rpc=<T>(op:string,data:object={})=>rest<T>('rpc/autojualan_push_admin',{method:'POST',auth:true,body:{op,data}});
const date=new Intl.DateTimeFormat('id-ID',{dateStyle:'medium',timeStyle:'short',timeZone:'Asia/Jakarta'});
function node<K extends keyof HTMLElementTagNameMap>(tag:K,text?:string){const n=document.createElement(tag);if(text!==undefined)n.textContent=text;return n;}
export function mountPushAdmin(){
 const host=document.getElementById('pushAdmin')!;
 host.innerHTML=`<h2>Perangkat terdeteksi</h2>
 <p class="pushAdminHint">Jumlah perangkat, bukan orang unik. Pengunjung yang belum daftar tetap anonim, tanpa data nama, email atau WhatsApp.</p>
 <div class="pushAppStats" aria-label="Perangkat terdeteksi berdasarkan status">${pushSegmentKeys.map(key=>`<div class="pushAppStat" data-segment="${key}"><strong>${pushAudienceLabels[key]}</strong><div class="pushAppNumbers"><div><b data-metric="installed">—</b><small>Terinstal</small></div><div><b data-metric="opted_in">—</b><small>Izin aktif</small></div></div></div>`).join('')}</div>
 <p class="pushAdminHint">Data perangkat 180 hari terakhir. Terinstal adalah perangkat yang membuka aplikasi. Izin aktif juga mencakup pengunjung browser yang memilih notifikasi; instalasi bukan persetujuan promosi.</p>
 <h2>Notifikasi member</h2>
 <div class="pushAdminStats" aria-label="Perangkat dan akun member dengan izin notifikasi"><div>Perangkat member berizin<strong id="pushDevices">—</strong></div><div>Member berizin<strong id="pushMembers">—</strong></div><div>Affiliate gratis berizin<strong id="pushFree">—</strong></div><div>Member berbayar berizin<strong id="pushPaid">—</strong></div></div>
 <div class="pushAdminAuto"><div><strong>Notifikasi otomatis</strong><small>Khusus member: pendaftar baru dan komisi yang sudah terverifikasi.</small></div><button class="secondary" type="button" id="pushAuto" disabled>Memeriksa…</button></div>
 <h2>Kirim notifikasi</h2><form class="pushAdminForm">
 <label>Penerima<select name="audience">
 <optgroup label="Member"><option value="all">Semua member (bukan pengunjung)</option><option value="free">Affiliate 30%</option><option value="paid">Affiliate 50%</option><option value="member">Member tertentu</option></optgroup>
 <optgroup label="Pengunjung website belum daftar"><option value="visitor_lp" disabled>Pengunjung landing page</option><option value="visitor_contest" disabled>Pengunjung Kontes (belum daftar)</option></optgroup></select></label>
 <small id="pushAudienceStatus" role="status">Pilih penerima.</small>
 <div class="pushMemberSelect" hidden><label>Cari member yang mengizinkan notifikasi<input name="search" maxlength="60" placeholder="Nama atau ID member"></label><button type="button" class="secondary pushSearch">Cari</button><label>Member<select name="target_id"><option value="">Pilih member</option></select></label></div>
 <label>Judul<input name="title" maxlength="80" required placeholder="Judul notifikasi"></label><label>Isi pesan<textarea name="body" maxlength="180" rows="3" required placeholder="Isi notifikasi"></textarea></label>
 <label>Halaman saat diklik<select name="destination">${pushDestinations('all').map(d=>`<option value="${d.value}">${d.label}</option>`).join('')}</select></label>
 <label>Waktu kirim (WIB, kosongkan untuk sekarang)<input type="datetime-local" name="schedule_at"></label>
 <small>Hanya perangkat dengan izin aktif. Pengunjung anonim hanya menerima promosi jika sudah mengizinkannya. Hindari memasukkan rekening, nomor WA, atau data pribadi.</small>
 <button type="submit" class="primary" disabled>Kirim notifikasi</button></form>
 <p id="pushAdminStatus" role="status"></p><div class="sectionHead"><h2>Riwayat notifikasi</h2><button class="secondary" id="pushReload" type="button">Muat ulang</button></div>
 <p class="pushAdminHint">Status diterima layanan push bukan bukti pesan dibaca atau sampai ke layar perangkat.</p><div id="pushJobs"></div>`;
 const find=<T extends HTMLElement>(sel:string)=>host.querySelector<T>(sel)!;
 const form=find<HTMLFormElement>('form'),audience=form.elements.namedItem('audience') as HTMLSelectElement,target=form.elements.namedItem('target_id') as HTMLSelectElement,search=form.elements.namedItem('search') as HTMLInputElement,schedule=form.elements.namedItem('schedule_at') as HTMLInputElement,destination=form.elements.namedItem('destination') as HTMLSelectElement;
 const submit=find<HTMLButtonElement>('button[type=submit]'),auto=find<HTMLButtonElement>('#pushAuto'),notice=find<HTMLElement>('#pushAdminStatus'),list=find<HTMLElement>('#pushJobs'),audienceStatus=find<HTMLElement>('#pushAudienceStatus');
 let summary:Summary|null=null,generation=0,memberGeneration=0,active=false,sending=false,draftId='',draftSignature='';
 function message(s:string){notice.textContent=s;}
 function fmt(n:number){return Number.isFinite(n)?n.toLocaleString('id-ID'):'—';}
 function visitorMetric(a:string){return isVisitorPushAudience(a)?pushSegmentMetric(summary?.segments,a):null;}
 function updateAudienceAvailability(){
  for(const a of ['visitor_lp','visitor_contest'] as const){
   const option=Array.from(audience.options).find(o=>o.value===a)!;
   option.disabled=!visitorMetric(a);
  }
  const selected=audience.value;
  const m=visitorMetric(selected);
  if(!summary)audienceStatus.textContent='Data penerima belum dimuat.';
  else if(isVisitorPushAudience(selected))audienceStatus.textContent=m?fmt(m.opted_in)+' perangkat berizin untuk promosi saat ini. Jumlah diperiksa kembali saat dikirim.':'Data pengunjung belum tersedia. Muat ulang sebelum mengirim.';
  else if(selected==='all')audienceStatus.textContent=fmt(summary.devices)+' perangkat member berizin (tidak termasuk pengunjung).';
  else if(selected==='free'||selected==='paid')audienceStatus.textContent=fmt(summary[selected])+' akun member berizin; satu akun bisa memiliki beberapa perangkat.';
  else audienceStatus.textContent='Pilih satu member yang mengizinkan notifikasi.';
  submit.disabled=!active||sending||!summary||!isPushAudience(selected)||(isVisitorPushAudience(selected)&&!m);
 }
 function updateAudience(resetDestination=false){
  const selected=audience.value;
  if(!isPushAudience(selected))return;
  const old=resetDestination?'':destination.value;
  const options=pushDestinations(selected);
  destination.replaceChildren(...options.map(d=>new Option(d.label,d.value)));
  if(options.some(d=>d.value===old))destination.value=old;
  find<HTMLElement>('.pushMemberSelect').hidden=selected!=='member';
  if(selected!=='member')memberGeneration++;
  updateAudienceAvailability();
 }
 function rendered(s:Summary){
  summary=s;
  for(const key of pushSegmentKeys){
   const metric=pushSegmentMetric(s.segments,key);
   find<HTMLElement>('[data-segment="'+key+'"] [data-metric="installed"]').textContent=metric?fmt(metric.installed):'—';
   find<HTMLElement>('[data-segment="'+key+'"] [data-metric="opted_in"]').textContent=metric?fmt(metric.opted_in):'—';
  }
  for(const [id,value] of [['pushDevices',s.devices],['pushMembers',s.members],['pushFree',s.free],['pushPaid',s.paid]] as const)find<HTMLElement>('#'+id).textContent=fmt(value);
  auto.textContent=s.automatic?'Aktif · Nonaktifkan':'Nonaktif · Aktifkan';auto.disabled=false;updateAudienceAvailability();
  list.replaceChildren();
  if(!s.jobs.length)list.append(node('p','Belum ada notifikasi.'));
  for(const j of s.jobs){
   const card=node('article');card.className='pushJob';
   const head=node('strong',j.title);const state=j.cancelled_at?'Dibatalkan':!j.expanded_at?'Terjadwal':j.pending>0?'Mengirim':'Selesai';
   card.append(head,node('small',date.format(new Date(j.schedule_at))+' WIB · '+state+' · '+({manual:'Manual',lead:'Pendaftaran',commission:'Komisi'}[j.kind]??'Otomatis')));
   if(isPushAudience(j.audience))card.append(node('small','Penerima: '+pushAudienceLabels[j.audience]));
   if(j.expanded_at)card.append(node('small','Diterima layanan push '+fmt(j.accepted)+' · Gagal '+fmt(j.failed)+' · Menunggu '+fmt(j.pending)+' · Dilewati '+fmt(j.skipped)));
   if(j.kind==='manual'&&!j.expanded_at&&!j.cancelled_at){
    const cancel=node('button','Batalkan');cancel.type='button';cancel.className='secondary';
    cancel.onclick=async()=>{if(!active||!confirm('Batalkan notifikasi terjadwal ini?'))return;cancel.disabled=true;try{const d=await rpc<{ok:boolean}>('cancel',{id:j.id});message(d.ok?'Jadwal dibatalkan.':'Jadwal sudah diproses.');await refresh();}catch{message('Pembatalan belum berhasil.');}finally{cancel.disabled=false;}};
    card.append(cancel);
   }
   list.append(card);
  }
 }
 async function refresh(){
  const g=++generation;try{const s=await rpc<Summary>('list');if(active&&g===generation)rendered(s);}catch{if(active&&g===generation){summary=null;message('Data notifikasi belum bisa dimuat.');auto.disabled=true;updateAudienceAvailability();}}
 }
 async function getMembers(){
  if(!active||audience.value!=='member')return;const g=++memberGeneration,old=target.value;target.replaceChildren(new Option('Memuat…',''));
  try{const d=await rpc<{members:Member[]}>('members',{search:search.value.trim()});if(!active||g!==memberGeneration||audience.value!=='member')return;target.replaceChildren(new Option('Pilih member',''));for(const m of d.members)target.add(new Option(m.name+' · '+m.id+' ('+m.devices+' perangkat)',m.id));if(d.members.some(m=>m.id===old))target.value=old;}
  catch{if(active&&g===memberGeneration&&audience.value==='member')target.replaceChildren(new Option('Coba cari ulang',''));}
 }
 audience.onchange=()=>{updateAudience();if(audience.value==='member')void getMembers();};
 find<HTMLButtonElement>('.pushSearch').onclick=()=>void getMembers();
 schedule.oninput=()=>submit.textContent=schedule.value?'Jadwalkan notifikasi':'Kirim notifikasi';
 auto.onclick=async()=>{if(!active||!summary)return;const enabled=!summary.automatic;if(!confirm((enabled?'Aktifkan':'Nonaktifkan')+' notifikasi otomatis pendaftaran dan komisi?'))return;auto.disabled=true;try{await rpc('automatic',{enabled});await refresh();message('Pengaturan disimpan.');}catch{message('Pengaturan belum tersimpan.');auto.disabled=false;}};
 form.onsubmit=async e=>{
  e.preventDefault();if(!active||sending||!summary)return;
  const f=new FormData(form),raw={audience:audience.value,target_id:audience.value==='member'?target.value:null,title:String(f.get('title')).trim(),body:String(f.get('body')).trim(),destination:String(f.get('destination')),schedule_at:schedule.value?schedule.value+':00+07:00':null};
  if(!raw.title||!raw.body||(raw.audience==='member'&&!raw.target_id)||!acceptsPushDestination(raw.audience,raw.destination)){message('Lengkapi judul, isi pesan, penerima dan halaman tujuan.');return;}
  const m=visitorMetric(raw.audience);
  if(isVisitorPushAudience(raw.audience)&&!m){message('Data pengunjung belum tersedia. Muat ulang sebelum mengirim.');return;}
  if(m&&m.opted_in===0&&!raw.schedule_at){message('Belum ada perangkat pengunjung dengan izin promosi aktif.');return;}
  const label=audience.selectedOptions[0].textContent+(raw.target_id?' · '+target.selectedOptions[0].textContent:'');
  const count=m?fmt(m.opted_in)+' perangkat pengunjung berizin saat ini':raw.audience==='all'?fmt(summary.devices)+' perangkat member berizin saat ini':raw.audience==='free'||raw.audience==='paid'?fmt(summary[raw.audience])+' akun member berizin saat ini':'Hanya perangkat member terpilih yang berizin';
  if(!confirm((raw.schedule_at?'Jadwalkan':'Kirim')+' notifikasi ke '+label+'?\n'+count+'. Jumlah diperiksa kembali saat dikirim.\nHalaman: '+destination.selectedOptions[0].textContent+'\n\n'+raw.title+'\n'+raw.body))return;
  const signature=JSON.stringify(raw);if(signature!==draftSignature){draftSignature=signature;draftId=crypto.randomUUID();}
  sending=true;submit.disabled=true;message('Menyimpan antrian…');
  try{await rpc('create',{...raw,id:draftId,confirmed:true});draftId=draftSignature='';form.reset();target.replaceChildren(new Option('Pilih member',''));updateAudience(true);submit.textContent='Kirim notifikasi';await refresh();message('Notifikasi masuk antrian. Status pengiriman dapat dilihat di riwayat.');}
  catch(e){message((e instanceof Error?e.message:'Antrian belum dikonfirmasi.')+' Muat ulang riwayat sebelum mengulangi.');}
  finally{sending=false;if(active)updateAudienceAvailability();}
 };
 find<HTMLButtonElement>('#pushReload').onclick=()=>void refresh();
 return {start(){if(active)return;active=true;updateAudienceAvailability();void refresh();},stop(){active=false;generation++;memberGeneration++;summary=null;submit.disabled=true;auto.disabled=true;notice.textContent='';list.replaceChildren();form.reset();target.replaceChildren(new Option('Pilih member',''));updateAudience(true);for(const id of ['pushDevices','pushMembers','pushFree','pushPaid'])find<HTMLElement>('#'+id).textContent='—';for(const el of host.querySelectorAll('[data-metric]'))el.textContent='—';}};
}
