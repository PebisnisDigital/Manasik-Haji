import {timeoutSignal} from './requestTimeout.ts';
type Progress={started_at:string|null;day?:number;completed_days?:number[];baseline_xp?:number;activity_xp?:number;opted_out:boolean};
const tasks=[
 ['Siapkan identitas','Lengkapi kode affiliate pribadi, kupon pribadi, dan kupon induk.'],
 ['Kenali produk','Pelajari manfaat game manasik, harga saat ini, dan cara pembelian.'],
 ['Mulai berbagi','Buat atau gunakan satu konten yang relevan. Pastikan link milikmu benar.'],
 ['Cek Autojualan','Periksa akun terhubung dan status publikasi. Jika gagal, periksa kendala sebelum menjadwalkan ulang.'],
 ['Kelola prospek','Buka CRM. Hubungi prospek yang bersedia, atau siapkan jawaban pertanyaan jika belum punya prospek.'],
 ['Perbaiki pendekatan','Tinjau kunjungan dan percakapan. Perbaiki satu konten atau cara follow-up.'],
 ['Evaluasi pekan','Lihat misi, XP, dan hasil jualan. Tentukan satu target realistis untuk pekan berikutnya.']
];
function el<K extends keyof HTMLElementTagNameMap>(tag:K,value=''){const n=document.createElement(tag);n.textContent=value;return n;}
export function mountAffiliateActivation(anchor:HTMLElement){
 const host=el('section');host.className='affiliateSetting affiliateActivation';anchor.after(host);host.hidden=true;
 const style=el('style');style.textContent='.affiliateActivation[hidden]{display:none!important}.affiliateActivation .activationTask{border:1px solid #b99a5455;padding:9px;border-radius:9px;margin:7px 0;display:grid;gap:5px}.affiliateActivation .activationTask p{margin:0;font-size:12px}.affiliateActivation button{min-height:38px}.affiliateActivation progress{width:100%;accent-color:#b99a54}.affiliateActivation .activationBody{display:grid;gap:7px}';document.head.append(style);
 const heading=el('h3','Program Aktivasi 7 Hari'),status=el('p'),body=el('div');body.className='activationBody';status.setAttribute('role','status');host.append(heading,status,body);
 let active=false,gen=0,busy=false;
 async function run(op='get',data:object={}){
  if(!active||busy)return;busy=true;const g=++gen;status.textContent='Memuat program…';for(const b of body.querySelectorAll('button'))b.disabled=true;
  try{const r=await fetch('/api/kulwa',{method:'POST',credentials:'same-origin',cache:'no-store',headers:{'Content-Type':'application/json'},body:JSON.stringify({op:'activation-'+op,...data}),signal:timeoutSignal(12000)});const d=await r.json();if(g!==gen)return;if(!r.ok||typeof d.opted_out!=='boolean')throw Error(d.error||'Program belum tersedia.');render(d as Progress);status.textContent='';}
  catch(e){if(g===gen){status.textContent=e instanceof Error?e.message:'Program belum tersedia.';body.replaceChildren(button('Coba lagi',()=>void run()));}}finally{if(g===gen)busy=false;}
 }
 function button(label:string,fn:()=>void){const b=el('button',label);b.type='button';b.className='secondary';b.onclick=fn;return b;}
 function render(d:Progress){
  body.replaceChildren();
  if(!d.started_at){body.append(el('p','Mulai dari langkah kecil. Pak Haji menyiapkan 7 tugas untuk membangun kebiasaan jualan.'),button('Mulai program',()=>void run('start')));}
  else{const done=d.completed_days??[],day=d.day??1;const bar=el('progress');bar.max=7;bar.value=done.length;bar.setAttribute('aria-label','Progres pembinaan');body.append(el('strong',done.length===7?'Program selesai':('Hari '+day+' · '+done.length+'/7 tugas')),bar);
   for(let i=0;i<tasks.length;i++){const n=i+1,complete=done.includes(n);const card=el('div');card.className='activationTask';card.append(el('strong','Hari '+n+' · '+tasks[i][0]),el('p',tasks[i][1]));if(complete)card.append(el('small','✓ Ditandai selesai'));else if(n<=day)card.append(button('Tandai selesai',()=>void run('complete',{day:n})));else card.append(el('small','Terbuka pada hari ke-'+n));body.append(card);}
   body.append(el('small','Checklist diisi sendiri, terpisah dari XP. Aktivitas terukur pada 7 hari penuh setelah mulai: '+(d.activity_xp??0)+' XP. Baseline 7 hari sebelumnya: '+(d.baseline_xp??0)+' XP.'));
  }
  body.append(button(d.opted_out?'Izinkan pengingat pembinaan':'Hentikan pengingat pembinaan',()=>void run('optout',{opted_out:!d.opted_out})),el('small',d.opted_out?'Pengingat pembinaan dinonaktifkan.':'Pengingat hanya dikirim manual jika sesuai izin komunikasi.'));
 }
 return {refresh(enabled:boolean){active=enabled;gen++;busy=false;host.hidden=!enabled;if(!enabled){body.replaceChildren();return;}void run();}};
}
