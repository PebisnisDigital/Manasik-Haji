import {rest} from './commercialApi.ts';
import './adminPush.css';
type Job={id:string;kind:string;title:string;audience:string;schedule_at:string;created_at:string;expanded_at:string|null;cancelled_at:string|null;accepted:number;failed:number;pending:number;skipped:number};
type Summary={automatic:boolean;devices:number;members:number;free:number;paid:number;jobs:Job[]};
type Member={id:string;name:string;devices:number};
const rpc=<T>(op:string,data:object={})=>rest<T>('rpc/autojualan_push_admin',{method:'POST',auth:true,body:{op,data}});
const date=new Intl.DateTimeFormat('id-ID',{dateStyle:'medium',timeStyle:'short',timeZone:'Asia/Jakarta'});
function node<K extends keyof HTMLElementTagNameMap>(tag:K,text?:string){const n=document.createElement(tag);if(text!==undefined)n.textContent=text;return n;}
export function mountPushAdmin(){
 const host=document.getElementById('pushAdmin')!;
 host.innerHTML='<div class="pushAdminStats" aria-label="Perangkat dan member aktif"><div>Perangkat aktif<strong id="pushDevices">—</strong></div><div>Member aktif<strong id="pushMembers">—</strong></div><div>Affiliate gratis<strong id="pushFree">—</strong></div><div>Member berbayar<strong id="pushPaid">—</strong></div></div><div class="pushAdminAuto"><div><strong>Notifikasi otomatis</strong><small>Pendaftar baru dan komisi yang sudah terverifikasi.</small></div><button class="secondary" type="button" id="pushAuto" disabled>Memeriksa…</button></div><h2>Kirim notifikasi</h2><form class="pushAdminForm"><label>Tujuan<select name="audience"><option value="all">Semua member</option><option value="free">Affiliate 30%</option><option value="paid">Affiliate 50%</option><option value="member">Member tertentu</option></select></label><div class="pushMemberSelect" hidden><label>Cari member yang mengizinkan notifikasi<input name="search" maxlength="60" placeholder="Nama atau ID member"></label><button type="button" class="secondary pushSearch">Cari</button><label>Member<select name="target_id"><option value="">Pilih member</option></select></label></div><label>Judul<input name="title" maxlength="80" required placeholder="Judul notifikasi"></label><label>Isi pesan<textarea name="body" maxlength="180" rows="3" required placeholder="Isi notifikasi"></textarea></label><label>Halaman saat diklik<select name="destination"><option value="home">Home</option><option value="jaringan">Jaringan</option><option value="komisi">Komisi</option><option value="kelas">Kelas AI</option><option value="ebook">Ebook Bisnis</option><option value="profile">Profile</option></select></label><label>Waktu kirim (WIB, kosongkan untuk sekarang)<input type="datetime-local" name="schedule_at"></label><small>Hanya perangkat yang mengizinkan notifikasi. Hindari memasukkan rekening, nomor WA, atau data pribadi.</small><button type="submit" class="primary">Kirim notifikasi</button></form><p id="pushAdminStatus" role="status"></p><div class="sectionHead"><h2>Riwayat notifikasi</h2><button class="secondary" id="pushReload" type="button">Muat ulang</button></div><div id="pushJobs"></div>';
 const find=<T extends HTMLElement>(sel:string)=>host.querySelector<T>(sel)!;
 const form=find<HTMLFormElement>('form'),audience=form.elements.namedItem('audience') as HTMLSelectElement,target=form.elements.namedItem('target_id') as HTMLSelectElement,search=form.elements.namedItem('search') as HTMLInputElement,schedule=form.elements.namedItem('schedule_at') as HTMLInputElement;
 const submit=find<HTMLButtonElement>('button[type=submit]'),auto=find<HTMLButtonElement>('#pushAuto'),notice=find<HTMLElement>('#pushAdminStatus'),list=find<HTMLElement>('#pushJobs');
 let summary:Summary|null=null,generation=0,active=false,sending=false,draftId='',draftSignature='';
 function message(s:string){notice.textContent=s;}
 function fmt(n:number){return Number.isFinite(n)?n.toLocaleString('id-ID'):'—';}
 function rendered(s:Summary){
  summary=s;
  for(const [id,value] of [['pushDevices',s.devices],['pushMembers',s.members],['pushFree',s.free],['pushPaid',s.paid]] as const)find<HTMLElement>('#'+id).textContent=fmt(value);
  auto.textContent=s.automatic?'Aktif · Nonaktifkan':'Nonaktif · Aktifkan';auto.disabled=false;submit.disabled=false;
  list.replaceChildren();
  if(!s.jobs.length)list.append(node('p','Belum ada notifikasi.'));
  for(const j of s.jobs){
   const card=node('article');card.className='pushJob';
   const head=node('strong',j.title);const state=j.cancelled_at?'Dibatalkan':!j.expanded_at?'Terjadwal':j.pending>0?'Mengirim':'Selesai';
   card.append(head,node('small',date.format(new Date(j.schedule_at))+' WIB · '+state+' · '+({manual:'Manual',lead:'Pendaftaran',commission:'Komisi'}[j.kind]??'Otomatis')));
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
  const g=++generation;try{const s=await rpc<Summary>('list');if(active&&g===generation)rendered(s);}catch{if(active&&g===generation){message('Data notifikasi belum bisa dimuat.');submit.disabled=true;}}
 }
 async function getMembers(){
  if(!active)return;const old=target.value;target.replaceChildren(new Option('Memuat…',''));
  try{const d=await rpc<{members:Member[]}>('members',{search:search.value.trim()});if(!active)return;target.replaceChildren(new Option('Pilih member',''));for(const m of d.members)target.add(new Option(m.name+' · '+m.id+' ('+m.devices+' perangkat)',m.id));if(d.members.some(m=>m.id===old))target.value=old;}
  catch{target.replaceChildren(new Option('Coba cari ulang',''));}
 }
 audience.onchange=()=>{find<HTMLElement>('.pushMemberSelect').hidden=audience.value!=='member';if(audience.value==='member')void getMembers();};
 find<HTMLButtonElement>('.pushSearch').onclick=()=>void getMembers();
 schedule.oninput=()=>submit.textContent=schedule.value?'Jadwalkan notifikasi':'Kirim notifikasi';
 auto.onclick=async()=>{if(!active||!summary)return;const enabled=!summary.automatic;if(!confirm((enabled?'Aktifkan':'Nonaktifkan')+' notifikasi otomatis pendaftaran dan komisi?'))return;auto.disabled=true;try{await rpc('automatic',{enabled});await refresh();message('Pengaturan disimpan.');}catch{message('Pengaturan belum tersimpan.');auto.disabled=false;}};
 form.onsubmit=async e=>{
  e.preventDefault();if(!active||sending||!summary)return;
  const f=new FormData(form),raw={audience:audience.value,target_id:audience.value==='member'?target.value:null,title:String(f.get('title')).trim(),body:String(f.get('body')).trim(),destination:String(f.get('destination')),schedule_at:schedule.value?schedule.value+':00+07:00':null};
  if(!raw.title||!raw.body||(raw.audience==='member'&&!raw.target_id)){message('Lengkapi judul, isi pesan dan penerima.');return;}
  const label=audience.selectedOptions[0].textContent+(raw.target_id?' · '+target.selectedOptions[0].textContent:'');
  if(!confirm((raw.schedule_at?'Jadwalkan':'Kirim')+' notifikasi ke '+label+'?\n\n'+raw.title+'\n'+raw.body))return;
  const signature=JSON.stringify(raw);if(signature!==draftSignature){draftSignature=signature;draftId=crypto.randomUUID();}
  sending=true;submit.disabled=true;message('Menyimpan antrian…');
  try{await rpc('create',{...raw,id:draftId,confirmed:true});draftId=draftSignature='';form.reset();find<HTMLElement>('.pushMemberSelect').hidden=true;submit.textContent='Kirim notifikasi';await refresh();message('Notifikasi masuk antrian. Status pengiriman dapat dilihat di riwayat.');}
  catch(e){message((e instanceof Error?e.message:'Antrian belum dikonfirmasi.')+' Muat ulang riwayat sebelum mengulangi.');}
  finally{sending=false;if(active)submit.disabled=false;}
 };
 find<HTMLButtonElement>('#pushReload').onclick=()=>void refresh();
 return {start(){if(active)return;active=true;submit.disabled=true;void refresh();},stop(){active=false;generation++;summary=null;submit.disabled=true;auto.disabled=true;notice.textContent='';list.replaceChildren();form.reset();target.replaceChildren(new Option('Pilih member',''));find<HTMLElement>('.pushMemberSelect').hidden=true;for(const id of ['pushDevices','pushMembers','pushFree','pushPaid'])find<HTMLElement>('#'+id).textContent='—';}};
}
