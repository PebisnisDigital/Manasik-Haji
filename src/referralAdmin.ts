import {rest} from './commercialApi.ts';
import {mountAffiliateCommand} from './affiliateCommand.ts';
type Wallet={earned:number;paid:number;reserved:number;available:number;shortfall:number};
type ParentCoupon={code:string;kind:'fixed'|'percent';value:number;enabled:boolean};
type Member={coupon_code?:string|null;parent_coupon_code?:string|null;id:string;name:string;email:string|null;phone:string|null;code:string|null;active:boolean;requested_at:string;referrals:number;paid_referrals:number;earned:number;wallet:Wallet};
type Withdrawal={id:string;registration_id:string;name:string;amount:number;bank:string;holder:string;account:string;status:string;created_at:string;reference:string|null;note:string|null;mine:boolean};
type Traffic={game_visits:number;kulwa_visits:number};
type Config={traffic?:Record<string,Traffic>|null;parent_coupons?:ParentCoupon[];members?:Member[];withdrawals?:Withdrawal[];enabled:boolean;discount:number;commission_percent:number;paid_referrals:number;earned:number;payout_enabled?:boolean;payout_minimum?:number};
async function rpc(op:string,data:object={}){
 const base=await rest<Config>('rpc/hajji_referral_admin',{auth:true,method:'POST',body:{op,data}});
 let timer:ReturnType<typeof setTimeout>|undefined;
 try{base.traffic=await Promise.race([rest<Record<string,Traffic>>('rpc/hajji_affiliate_traffic_admin',{auth:true,method:'POST',body:{}}),new Promise<null>(resolve=>{timer=setTimeout(()=>resolve(null),4500);})]);}catch{base.traffic=null;}finally{if(timer!==undefined)clearTimeout(timer);}
 return base;
}
const money=(v:number)=>'Rp'+v.toLocaleString('id-ID');
const status:Record<string,string>={pending:'Menunggu',processing:'Diproses',paid:'Dibayar',rejected:'Ditolak'};
function node<K extends keyof HTMLElementTagNameMap>(tag:K,text=''){const el=document.createElement(tag);el.textContent=text;return el;}
export function mountReferralAdmin(){
 const f=document.getElementById('referralSettings') as HTMLFormElement,n=document.getElementById('referralNotice')!,t=document.getElementById('referralTotals')!;
 const settings=document.createElement('fieldset');settings.innerHTML='<legend>Pengaturan pencairan</legend><label><input type="checkbox" name="payout_enabled"> Buka pengajuan pencairan</label><label>Minimum pencairan (Rp)<input type="number" name="payout_minimum" min="1000" max="100000000" step="1" required value="50000"></label><p class="muted">Transfer manual. Saldo pengajuan dicadangkan hingga selesai atau ditolak.</p>';f.insertBefore(settings,f.querySelector('button'));
 const list=node('div'),payout=node('div');list.className=payout.className='panel';f.after(list,payout);
 let active=false,epoch=0;let search='',filter='all',sort='earned';let currentConfig:Config|null=null;const command=mountAffiliateCommand(f,id=>{if(!currentConfig)return;search=id;filter='all';render(currentConfig);list.scrollIntoView({block:'start'});});const field=(name:string)=>f.elements.namedItem(name) as HTMLInputElement;
 function action(label:string,op:string,data:()=>object|null){const b=node('button',label);b.type='button';b.onclick=async()=>{if(!active)return;const value=data();if(!value)return;const ep=epoch;b.disabled=true;try{const next=await rpc(op,value);if(active&&ep===epoch)render(next);}catch(e){if(active&&ep===epoch)n.textContent=e instanceof Error?e.message:'Gagal menyimpan.';b.disabled=false;}};return b;}
 function render(c:Config){
  currentConfig=c;
  list.replaceChildren(node('h3','Data affiliate'));payout.replaceChildren(node('h3','Pencairan komisi'));
  const members=c.members??[],withdrawals=c.withdrawals??[];
  const parents=c.parent_coupons??[];const parentSummary=node('div');parentSummary.append(node('strong','Kupon induk pusat'));for(const p of parents)parentSummary.append(node('p',p.code+' · '+(p.kind==='percent'?p.value+'%':money(p.value))+' · '+(p.enabled?'Aktif':'Nonaktif')));if(!parents.length)parentSummary.append(node('p','Belum ada kupon pusat.'));const pricing=node('a','Atur di Lainnya → Harga & Kode Kupon');pricing.href='#settings';parentSummary.append(pricing);list.append(parentSummary);
  const personal=(code?:string|null)=>Boolean(code&&!code.startsWith('HJ-'));
  const ready=members.filter(m=>m.active&&personal(m.code)&&personal(m.coupon_code)&&parents.some(p=>p.enabled&&p.code===m.parent_coupon_code)).length;
  const activeCount=members.filter(m=>m.active).length, selling=members.filter(m=>m.active&&m.paid_referrals>0).length;
  const leads=members.reduce((sum,m)=>sum+(m.referrals??0),0);
  const visits=(m:Member)=>c.traffic?.[m.id]??{game_visits:0,kulwa_visits:0};const totalTraffic=(m:Member)=>Number(visits(m).game_visits)+Number(visits(m).kulwa_visits);
  const summary=node('div');summary.className='affiliateAdminMetrics';summary.style.cssText='display:grid;grid-template-columns:repeat(auto-fit,minmax(135px,1fr));gap:10px;margin:12px 0';
  for(const [label,value] of [['Affiliate aktif',String(activeCount)+' / '+members.length],['Siap jualan',String(ready)+' / '+activeCount],['Affiliate menghasilkan',String(selling)],['Kunjungan game · 30 hari',c.traffic?String(members.reduce((sum,m)=>sum+Number(visits(m).game_visits),0)):'—'],['Kunjungan KULWA · 30 hari',c.traffic?String(members.reduce((sum,m)=>sum+Number(visits(m).kulwa_visits),0)):'—'],['Referral game',String(leads)],['Referral lunas',String(c.paid_referrals)],['Konversi game',leads?(100*c.paid_referrals/leads).toFixed(1)+'%':'—'],['Komisi tercatat',money(c.earned)],['Saldo tersedia',money(members.reduce((sum,m)=>sum+(m.wallet?.available??0),0))]]){
    const card=node('div');card.style.cssText='padding:12px;border:1px solid #b99a544d;border-radius:12px;min-width:0';const labelEl=node('small',label),valueEl=node('strong',value);valueEl.style.cssText='display:block;font-size:1.2rem;margin-top:5px;overflow-wrap:anywhere;color:inherit';card.append(labelEl,valueEl);summary.append(card);
  }
  const trafficNote=node('p',c.traffic?'Kunjungan: estimasi per 30 menit, data 30 hari terakhir sejak tracking aktif. Referral dan konversi game: seluruh riwayat.':'Statistik kunjungan belum tersedia. Data referral tetap dapat dilihat.');trafficNote.className='muted';list.prepend(summary,trafficNote);
  const controls=node('div');controls.style.cssText='display:grid;grid-template-columns:repeat(auto-fit,minmax(155px,1fr));gap:8px;margin:14px 0';
  const query=node('input');query.type='search';query.placeholder='Cari nama, kode, email, WA';query.setAttribute('aria-label','Cari affiliate');query.value=search;
  const select=node('select');select.setAttribute('aria-label','Filter affiliate');for(const [v,l] of [['all','Semua affiliate'],['active','Aktif'],['inactive','Nonaktif'],['setup','Kode belum lengkap'],['selling','Sudah menghasilkan'],['zero','Belum menghasilkan']])select.add(new Option(l,v));select.value=filter;
  const ordering=node('select');ordering.setAttribute('aria-label','Urutkan affiliate');for(const [v,l] of [['earned','Komisi tertinggi'],['paid','Penjualan terbanyak'],['traffic','Kunjungan terbanyak (30 hari)'],['recent','Terbaru'],['name','Nama A–Z']])ordering.add(new Option(l,v));ordering.value=sort;
  controls.append(query,select,ordering);list.append(controls);
  const result=node('p');result.setAttribute('aria-live','polite');list.append(result);
  const memberRows=node('div');list.append(memberRows);
  function drawMembers(){
   memberRows.replaceChildren();const q=search.trim().toLowerCase();
   const displayed=members.filter(m=>{
    const matches=!q||[m.name,m.code,m.coupon_code,m.email,m.phone,m.id].some(x=>String(x??'').toLowerCase().includes(q));
    const incomplete=!personal(m.code)||!personal(m.coupon_code)||!parents.some(p=>p.enabled&&p.code===m.parent_coupon_code);
    return matches&&(filter==='all'||filter==='active'&&m.active||filter==='inactive'&&!m.active||filter==='setup'&&m.active&&incomplete||filter==='selling'&&m.paid_referrals>0||filter==='zero'&&m.paid_referrals===0);
   }).sort((a,b)=>sort==='name'?a.name.localeCompare(b.name,'id'):sort==='recent'?Date.parse(b.requested_at)-Date.parse(a.requested_at):sort==='paid'?b.paid_referrals-a.paid_referrals:sort==='traffic'&&c.traffic?totalTraffic(b)-totalTraffic(a):(b.wallet?.earned??b.earned)-(a.wallet?.earned??a.earned));
   result.textContent=displayed.length+' dari '+members.length+' affiliate';
   for(const m of displayed){
   const row=node('div');row.style.cssText='padding:12px 0;border-bottom:1px solid #aaa5';
   row.append(node('strong',m.name+' · '+(m.code??m.id)),node('p',[m.email,m.phone].filter(Boolean).join(' · ')),node('p',(m.active?'Aktif':'Belum aktif / menunggu verifikasi')+' · '+(m.referrals??0)+' referral · '+m.paid_referrals+' lunas'));
   row.append(node('p','Kupon: '+(m.coupon_code??m.code??m.id)+' · Induk: '+(m.parent_coupon_code??'Belum dipilih')));if(m.wallet){row.append(node('p','Komisi '+money(m.wallet.earned)+' · Tersedia '+money(m.wallet.available)+' · Ditahan '+money(m.wallet.reserved)+' · Dibayar '+money(m.wallet.paid)));if(m.wallet.shortfall>0)row.append(node('p','Perlu rekonsiliasi '+money(m.wallet.shortfall)));}
   const readiness=node('small',(!personal(m.code)||!personal(m.coupon_code)||!parents.some(p=>p.enabled&&p.code===m.parent_coupon_code)?'Kode belum lengkap':'Kode siap digunakan')+' · Konversi game '+(m.referrals?(100*m.paid_referrals/m.referrals).toFixed(1)+'%':'—'));
   const trafficLine=node('p',c.traffic?'30 hari · '+visits(m).game_visits+' kunjungan game · '+visits(m).kulwa_visits+' kunjungan KULWA':'Kunjungan: belum tersedia');row.append(trafficLine);
   readiness.style.cssText='display:block;margin:8px 0';row.append(readiness);
   row.append(action(m.active?'Nonaktifkan':'Aktifkan',m.active?'disable':'approve',()=>confirm(m.active?'Nonaktifkan affiliate ini?':'Aktifkan kembali affiliate dengan tiket lunas?')?{id:m.id}:null));memberRows.append(row);
   }
   if(!displayed.length)memberRows.append(node('p','Tidak ada affiliate yang sesuai.'));
  }
  query.oninput=()=>{search=query.value;drawMembers();};select.onchange=()=>{filter=select.value;drawMembers();};ordering.onchange=()=>{sort=ordering.value;drawMembers();};drawMembers();
  const reserved=withdrawals.filter(w=>w.status==='pending'||w.status==='processing').reduce((s,w)=>s+w.amount,0),paid=withdrawals.filter(w=>w.status==='paid').reduce((s,w)=>s+w.amount,0);
  payout.append(node('p','Menunggu / diproses: '+money(reserved)+' · Sudah dibayar: '+money(paid)));
  for(const w of withdrawals){
   const row=node('div');row.style.cssText='padding:12px 0;border-bottom:1px solid #aaa5';
   row.append(node('strong',w.name+' · '+money(w.amount)),node('p',(status[w.status]??w.status)+' · '+new Date(w.created_at).toLocaleString('id-ID')),node('p',w.bank+' · '+w.holder+' · '+w.account));
   if(w.reference)row.append(node('p','Referensi: '+w.reference));if(w.note)row.append(node('p','Catatan: '+w.note));
   if(w.status==='pending')row.append(action('Mulai proses','payout-process',()=>confirm('Ambil pengajuan ini untuk diproses? Belum ada transfer otomatis.')?{id:w.id}:null));
   if(w.status==='processing'&&w.mine)row.append(action('Tandai sudah dibayar','payout-paid',()=>{const reference=prompt('Masukkan referensi transfer yang sudah berhasil (bukan rencana transfer).');return reference&&confirm('Konfirmasi: '+money(w.amount)+' benar-benar telah ditransfer ke rekening ini?')?{id:w.id,reference}:null;}));
   if(w.status==='pending'||(w.status==='processing'&&w.mine))row.append(action('Tolak pengajuan','payout-reject',()=>{const note=prompt('Alasan penolakan. Pastikan belum ada transfer uang.');return note&&confirm('Tolak dan kembalikan saldo yang dicadangkan?')?{id:w.id,note}:null;}));
   if(w.status==='processing'&&!w.mine)row.append(node('p','Sedang ditangani admin lain.'));
   payout.append(row);
  }
  if(!withdrawals.length)payout.append(node('p','Belum ada permintaan pencairan.'));
  field('enabled').checked=c.enabled;field('commission_percent').value=String(c.commission_percent);field('payout_enabled').checked=!!c.payout_enabled;field('payout_minimum').value=String(c.payout_minimum??50000);
  n.textContent=c.enabled?'Kupon referral aktif.':'Kupon belum aktif. Atur kupon induk pusat dan komisi, lalu aktifkan.';t.textContent=c.paid_referrals+' referral lunas · '+money(c.earned)+' komisi tercatat.';
 }
 f.onsubmit=async e=>{e.preventDefault();if(!active)return;const ep=epoch,b=f.querySelector('button')!;b.disabled=true;try{const c=await rpc('save',{enabled:field('enabled').checked,commission_percent:Number(field('commission_percent').value),payout_enabled:field('payout_enabled').checked,payout_minimum:Number(field('payout_minimum').value)});if(active&&ep===epoch)render(c);}catch(e){if(active&&ep===epoch)n.textContent=e instanceof Error?e.message:'Gagal menyimpan.';}finally{b.disabled=false;}};
 return {async start(){active=true;command.start();const ep=++epoch;try{const c=await rpc('get');if(active&&ep===epoch)render(c);}catch{if(active&&ep===epoch)n.textContent='Pengaturan referral belum tersedia.';}},stop(){active=false;command.stop();currentConfig=null;epoch++;f.reset();list.replaceChildren();payout.replaceChildren();n.textContent=t.textContent='';}};
}
