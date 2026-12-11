import {rest} from './commercialApi.ts';
type Member={id:string;name:string;code:string|null;active:boolean;ready:boolean;xp:number;week_xp:number;posts:number;crm:number;visits:number;sales:number;days:number;last_activity:string|null;open_count:number;due_count:number;failed:number;uncertain:number;scheduled:number};
type Report={day:string;members:Member[]};
type Activation={id:string;progress:{day:number;completed_days:number[];baseline_xp:number;activity_xp:number}|null;last_contact_at:string|null;opted_out:boolean};
function supportMessage(m:Member){
 const intro='Assalamualaikum Kak '+m.name+', saya dari tim Haji Digital. ';
 const end=' Kalau berkenan, balas chat ini. Jika tidak ingin mendapat pengingat pembinaan, beri tahu kami ya.';
 if(m.failed||m.uncertain)return intro+'Ada status publikasi Autojualan yang perlu diperiksa. Boleh kita cek kendalanya bersama?'+end;
 if(!m.ready)return intro+'Kode atau kupon affiliate Kakak belum lengkap. Mau dibantu menyiapkannya?'+end;
 if(!m.week_xp)return intro+'Kami punya program pembinaan 7 hari di Distrik. Mau mulai lagi dari langkah kecil?'+end;
 if(m.due_count||m.open_count)return intro+'Ada prospek yang bisa ditinjau di CRM. Mau dibantu menentukan langkah berikutnya?'+end;
 return intro+'Bagaimana perkembangan jualannya? Ada bagian yang ingin dibantu?'+end;
}
function el<K extends keyof HTMLElementTagNameMap>(tag:K,value=''){const n=document.createElement(tag);n.textContent=value;return n;}
const num=(n:number)=>Number(n).toLocaleString('id-ID');
const levels=[{min:0,name:'Pemula'},{min:100,name:'Pejuang'},{min:300,name:'Aktif'},{min:750,name:'Profesional'},{min:1500,name:'Champion'}];
function level(m:Member){return levels.reduce((a,l)=>m.xp>=l.min?l:a,levels[0]).name;}
function coach(m:Member){if(!m.active)return 'Akses affiliate nonaktif';if(m.failed||m.uncertain)return 'Periksa kendala Autojualan';if(!m.ready)return 'Bantu lengkapi kode dan kupon';if(m.due_count)return 'Ingatkan follow-up jatuh tempo';if(!m.week_xp)return 'Ajak mulai beraktivitas';if(m.open_count&&!m.crm)return 'Bantu kelola prospek';if(!m.posts)return 'Bantu mulai publikasi konten';if(!m.visits)return 'Periksa distribusi link dan tracking';if(!m.sales)return 'Bantu evaluasi proses closing';return 'Pertahankan ritme';}
export function mountAffiliateCommand(anchor:HTMLElement,onMember:(id:string)=>void){
 const host=el('section');host.className='panel affiliateCommand';anchor.before(host);host.hidden=true;
 const style=el('style');style.textContent='.affiliateCommand[hidden]{display:none!important}.affiliateCommand{min-width:0}.affiliateCommand .commandGrid{display:grid;grid-template-columns:repeat(auto-fit,minmax(145px,1fr));gap:10px;margin:12px 0}.affiliateCommand .commandTile{padding:12px;border:1px solid #b99a5455;border-radius:12px;min-width:0}.affiliateCommand .commandTile strong{display:block;font-size:1.35rem;margin-top:5px}.affiliateCommand .commandControls{display:grid;grid-template-columns:repeat(auto-fit,minmax(160px,1fr));gap:8px;margin:12px 0}.affiliateCommand .commandControls>*{min-width:0;width:100%;box-sizing:border-box}.affiliateCommand .commandRow{padding:12px 0;border-bottom:1px solid #b99a5433;display:grid;gap:5px}.affiliateCommand .commandRow p{margin:0}.affiliateCommand .commandLevel{display:grid;grid-template-columns:110px 1fr 40px;gap:8px;align-items:center;margin:7px 0}.affiliateCommand progress{width:100%;accent-color:#b99a54}.affiliateCommand .commandHint{border:1px solid #b99a5455;border-radius:10px;padding:10px;margin:10px 0}.affiliateCommand .commandRow button{justify-self:start}.affiliateCommand .commandBody[hidden]{display:none!important}';document.head.append(style);
 const heading=el('h2','Affiliate Command Center'),status=el('p'),body=el('div'),refresh=el('button','Muat ulang Command Center');refresh.type='button';status.setAttribute('role','status');body.className='commandBody';host.append(heading,status,refresh,body);
 let gen=0,active=false,report:Report|null=null,filter='all',search='',sort='week_xp',page=0;
 let activation:Map<string,Activation>|null=null;const pageSize=20;
 function draw(){
  if(!report)return;body.replaceChildren();const all=report.members,live=all.filter(m=>m.active),sum=(key:'posts'|'crm'|'visits'|'sales'|'due_count'|'open_count'|'failed'|'uncertain'|'scheduled')=>live.reduce((s,m)=>s+Number(m[key]),0);
  const productive=live.filter(m=>m.week_xp>0).length,ready=live.filter(m=>m.ready).length;
  body.append(el('p','Periode aktivitas: 7 hari termasuk '+report.day+' (WIB). Level dan XP total menggunakan seluruh riwayat tercatat.'));
  const grid=el('div');grid.className='commandGrid';
  for(const [label,value] of [['Affiliate aktif',live.length],['Siap jualan',ready],['Aktif beraktivitas',productive],['Belum ada aktivitas 7 hari',live.length-productive],['Konten terbit',sum('posts')],['Catatan prospek',sum('crm')],['Kunjungan estimasi',sum('visits')],['Pembayaran lunas',sum('sales')],['Prospek terbuka',sum('open_count')],['Follow-up jatuh tempo',sum('due_count')],['Publikasi gagal',sum('failed')],['Publikasi belum pasti',sum('uncertain')],['Terjadwal periode ini',sum('scheduled')]] as [string,number][]){const tile=el('div');tile.className='commandTile';tile.append(el('small',label),el('strong',num(value)));grid.append(tile);}body.append(grid);
  if(activation){const enrolled=live.filter(m=>activation?.get(m.id)?.progress),complete=enrolled.filter(m=>activation?.get(m.id)?.progress?.completed_days.length===7),reactivated=enrolled.filter(m=>{const p=activation?.get(m.id)?.progress;return p&&p.baseline_xp===0&&p.activity_xp>0;});const panel=el('div');panel.className='commandHint';panel.append(el('h3','Aktivasi 7 hari'),el('p',enrolled.length+' mulai · '+complete.length+' menyelesaikan checklist · '+reactivated.length+' kembali beraktivitas'),el('small','Reaktivasi: baseline 7 hari sebelumnya 0 XP, lalu ada XP aktivitas pada 7 hari penuh setelah mulai. Checklist bukan bukti aktivitas.'));body.append(panel);}else body.append(el('p','Data pembinaan belum tersedia.'));
  const hint=el('div');hint.className='commandHint';hint.append(el('h3','Arahan Pak Haji untuk admin'),el('p',(live.length-ready)+' affiliate aktif perlu melengkapi identitas. '+(live.length-productive)+' belum memiliki aktivitas tercatat minggu ini.'),el('p',sum('failed')+' publikasi gagal dan '+sum('uncertain')+' belum pasti perlu diperiksa. '+sum('due_count')+' pengingat prospek jatuh tempo.'),el('small','Arahan berbasis aturan, bukan penilaian kemampuan individu. Tidak mengirim pesan otomatis.'));body.append(hint);
  body.append(el('h3','Distribusi level affiliate aktif'));
  for(const l of levels){const n=live.filter(m=>level(m)===l.name).length,bar=el('progress'),row=el('div');row.className='commandLevel';bar.max=Math.max(1,live.length);bar.value=n;bar.setAttribute('aria-label',l.name);row.append(el('span',l.name),bar,el('strong',num(n)));body.append(row);}
  body.append(el('h3','Ranking & pembinaan affiliate'));
  const controls=el('div');controls.className='commandControls';
  const q=el('input');q.type='search';q.value=search;q.placeholder='Cari nama atau kode';q.setAttribute('aria-label','Cari affiliate Command Center');
  const sel=el('select');sel.setAttribute('aria-label','Filter aktivitas');for(const [v,l] of [['all','Semua affiliate'],['productive','Aktif 7 hari'],['quiet','Belum ada aktivitas 7 hari'],['setup','Identitas belum lengkap'],['delivery','Kendala Autojualan'],['due','Follow-up jatuh tempo'],['prospects','Prospek terbuka'],['inactive','Akses nonaktif'],['not_started','Belum mulai pembinaan'],['enrolled','Sedang pembinaan'],['completed','Pembinaan selesai'],['reactivated','Kembali beraktivitas']])sel.add(new Option(l,v));sel.value=filter;
  const order=el('select');order.setAttribute('aria-label','Urutkan ranking');for(const [v,l] of [['week_xp','XP 7 hari'],['xp','XP total'],['posts','Konten terbit'],['crm','Catatan prospek'],['sales','Pembayaran lunas'],['visits','Kunjungan'],['failed','Publikasi gagal'],['due_count','Follow-up jatuh tempo']])order.add(new Option(l,v));order.value=sort;
  controls.append(q,sel,order);body.append(controls);
  const rows=el('div'),count=el('p'),nav=el('div');body.append(count,rows,nav);
  function drawRows(){
   const found=all.filter(m=>[m.name,m.code,m.id].some(x=>String(x??'').toLowerCase().includes(search.toLowerCase().trim()))&&(filter==='all'||filter==='inactive'&&!m.active||m.active&&(filter==='productive'&&m.week_xp>0||filter==='quiet'&&m.week_xp===0||filter==='setup'&&!m.ready||filter==='delivery'&&(m.failed>0||m.uncertain>0)||filter==='due'&&m.due_count>0||filter==='prospects'&&m.open_count>0||filter==='not_started'&&activation!==null&&!activation.get(m.id)?.progress||filter==='enrolled'&&!!activation?.get(m.id)?.progress&&activation.get(m.id)!.progress!.completed_days.length<7||filter==='completed'&&activation?.get(m.id)?.progress?.completed_days.length===7||filter==='reactivated'&&activation?.get(m.id)?.progress?.baseline_xp===0&&(activation.get(m.id)?.progress?.activity_xp??0)>0))).sort((a,b)=>Number(b[sort as keyof Member])-Number(a[sort as keyof Member])||a.name.localeCompare(b.name,'id'));
   page=Math.min(page,Math.max(0,Math.ceil(found.length/pageSize)-1));count.textContent=found.length+' affiliate · Halaman '+(page+1)+' / '+Math.max(1,Math.ceil(found.length/pageSize));rows.replaceChildren();nav.replaceChildren();
   for(const m of found.slice(page*pageSize,(page+1)*pageSize)){
    const rank=m.active&&m.week_xp>0?1+live.filter(x=>x.week_xp>m.week_xp).length:null;const r=el('article');r.className='commandRow';
    r.append(el('strong',(rank===null?'—':'#'+rank)+' · '+m.name+' · '+(m.code??'Kode default')),el('p',(m.active?'Akses aktif':'Akses nonaktif')+' · '+level(m)+' · '+num(m.xp)+' XP total · '+num(m.week_xp)+' XP/7 hari'),el('p',m.days+'/7 hari · '+m.posts+' konten · '+m.crm+' catatan CRM · '+m.visits+' kunjungan · '+m.sales+' lunas'),el('p',m.open_count+' prospek terbuka · '+m.due_count+' jatuh tempo · '+m.failed+' gagal · '+m.uncertain+' belum pasti'),el('small','Aktivitas terakhir: '+(m.last_activity??'Belum tercatat')),el('strong','Arahan: '+coach(m)));
    const detail=el('button','Buka data affiliate');detail.type='button';detail.onclick=()=>onMember(m.id);r.append(detail);
    const a=activation?.get(m.id);
    if(a){r.append(el('small',a.progress?'Pembinaan hari '+a.progress.day+' · '+a.progress.completed_days.length+'/7 tugas':'Belum mulai pembinaan'),el('small',a.last_contact_at?'Pengingat terakhir dicatat: '+new Date(a.last_contact_at).toLocaleString('id-ID',{timeZone:'Asia/Jakarta'})+' WIB':'Belum ada pengingat tercatat'));
     if(a.opted_out)r.append(el('strong','Jangan kirim pengingat pembinaan'));
     else if(m.active){
      const message=el('textarea');message.readOnly=true;message.value=supportMessage(m);message.setAttribute('aria-label','Template pembinaan');message.hidden=true;
      const template=el('button','Siapkan template WA');template.type='button';template.onclick=()=>{message.hidden=false;message.focus();message.select();};
      const record=el('button','Catat sudah dihubungi');record.type='button';record.onclick=async()=>{if(!confirm('Pastikan pesan pembinaan benar-benar dikirim dengan izin member. Catat sekarang?'))return;record.disabled=true;try{await rest('rpc/hajji_affiliate_activation_admin',{auth:true,method:'POST',body:{op:'contacted',data:{id:m.id}}});await load();}catch(e){status.textContent=e instanceof Error?e.message:'Gagal mencatat.';record.disabled=false;}};
      r.append(template,message,record,el('small','Salin template dan kirim manual hanya bila member bersedia.'));
     }
    }rows.append(r);
   }
   if(!found.length)rows.append(el('p','Tidak ada affiliate sesuai filter.'));
   const prev=el('button','Sebelumnya'),next=el('button','Berikutnya');prev.type=next.type='button';prev.disabled=page===0;next.disabled=(page+1)*pageSize>=found.length;prev.onclick=()=>{page--;drawRows();};next.onclick=()=>{page++;drawRows();};nav.append(prev,next);
  }
  q.oninput=()=>{search=q.value;page=0;drawRows();};sel.onchange=()=>{filter=sel.value;page=0;drawRows();};order.onchange=()=>{sort=order.value;page=0;drawRows();};drawRows();
  body.append(el('small','Catatan: CRM dihitung dari perubahan catatan manual, bukan pesan WA terverifikasi. Kunjungan adalah estimasi. Gagal/terjadwal menggunakan tanggal rencana publikasi; terbit menggunakan waktu konfirmasi status.'));
 }
 async function load(){if(!active)return;const g=++gen;host.hidden=false;refresh.disabled=true;status.textContent='Memuat data aktual…';try{const d=await rest<Report>('rpc/hajji_affiliate_command_admin',{auth:true,method:'POST',body:{}});if(g!==gen)return;if(!Array.isArray(d.members))throw Error('Data tidak valid.');report=d;activation=null;try{const a=await rest<{members:Activation[]}>('rpc/hajji_affiliate_activation_admin',{auth:true,method:'POST',body:{op:'get',data:{}}});if(g!==gen)return;activation=new Map(a.members.map(m=>[m.id,m]));}catch{/* Command Center stays available. */}if(g!==gen)return;body.hidden=false;status.textContent='';draw();}catch(e){if(g!==gen)return;report=null;body.replaceChildren();status.textContent=e instanceof Error?e.message:'Command Center belum tersedia.';}finally{if(g===gen)refresh.disabled=false;}}
 refresh.onclick=()=>void load();
 return {start(){active=true;void load();},stop(){active=false;gen++;host.hidden=true;report=null;activation=null;body.replaceChildren();status.textContent='';}};
}
