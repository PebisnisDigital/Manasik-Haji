import {rest} from './commercialApi.ts';
import './salesDashboard.css';

type Period=1|7|30;
type Finance={revenue_total:number;revenue_today:number;revenue_yesterday:number;commission_unpaid:number;commission_paid:number};
const financeFields=[['revenue_total','Omzet total'],['revenue_today','Omzet hari ini'],['revenue_yesterday','Omzet kemarin'],['commission_unpaid','Total komisi affiliate belum dibayar'],['commission_paid','Total komisi affiliate sudah dibayar']] as const;
type Data={
 days:Period;as_of:string;start_at:string;finance?:Finance;
 sales:{registrations:number;cohort_paid:number;approvals:number;gross:number;affiliate_approvals:number;selling_affiliates:number;pending_recent:number;pending_older:number;pending_amount:number;reported:number};
 kulwa:{leads:number;linked:number;linked_paid:number;unlinked_affiliate_consent:number};
 traffic:{visits:number;registration_visits:number;kulwa_visits:number;affiliate_links:number};
 publication:{published:number;failed:number;uncertain:number;cancelled:number;threads_published:number;threads_failed:number;whatsapp_published:number;whatsapp_failed:number};
 affiliate:{active_affiliates:number};
};
const money=(n:number)=>new Intl.NumberFormat('id-ID',{style:'currency',currency:'IDR',maximumFractionDigits:0}).format(n);
const num=(n:number)=>n.toLocaleString('id-ID');
const nvalid=(v:unknown):v is number=>typeof v==='number'&&Number.isFinite(v)&&v>=0;
export function isFinanceData(d:unknown):d is Finance{
 if(!d||typeof d!=='object')return false;
 const f=d as Finance;return financeFields.every(([k])=>nvalid(f[k]))&&f.revenue_today+f.revenue_yesterday<=f.revenue_total;
}
export function isSalesDashboardData(d:unknown,days:Period):d is Data{
 if(!d||typeof d!=='object')return false;
 const a=d as Data;
 if(a.days!==days||!Number.isFinite(Date.parse(a.as_of))||!Number.isFinite(Date.parse(a.start_at)))return false;
 const allValuesValid=[[a.sales,['registrations','cohort_paid','approvals','gross','affiliate_approvals','selling_affiliates','pending_recent','pending_older','pending_amount','reported']],[a.kulwa,['leads','linked','linked_paid','unlinked_affiliate_consent']],[a.traffic,['visits','registration_visits','kulwa_visits','affiliate_links']],[a.publication,['published','failed','uncertain','cancelled','threads_published','threads_failed','whatsapp_published','whatsapp_failed']],[a.affiliate,['active_affiliates']]].every(([g,ks])=>!!g&&Array.isArray(ks)&&ks.every(k=>nvalid((g as Record<string,unknown>)[k])));
 return allValuesValid&&a.sales.cohort_paid<=a.sales.registrations&&a.kulwa.linked_paid<=a.kulwa.linked&&a.kulwa.linked<=a.kulwa.leads&&a.sales.affiliate_approvals<=a.sales.approvals&&a.traffic.kulwa_visits+a.traffic.registration_visits<=a.traffic.visits;
}
export function salesConversionText(registrations:number,paid:number){return registrations>0?((paid/registrations)*100).toLocaleString('id-ID',{maximumFractionDigits:1})+'%':'—';}
const el=<K extends keyof HTMLElementTagNameMap>(tag:K,txt?:string,cls?:string)=>{const p=document.createElement(tag);if(txt!==undefined)p.textContent=txt;if(cls)p.className=cls;return p;};
const fmtDate=(stamp:string)=>new Intl.DateTimeFormat('id-ID',{dateStyle:'medium',timeStyle:'short',timeZone:'Asia/Jakarta'}).format(new Date(stamp))+' WIB';

export function mountSalesDashboard(){
 const root=document.getElementById('salesDashboard')!;
 const status=document.getElementById('salesStatus')!;
 const output=document.getElementById('salesOutput')!;
 const periodButtons=[...root.querySelectorAll<HTMLButtonElement>('[data-sales-period]')];
 const finance=el('dl',undefined,'salesFinanceMetrics');finance.setAttribute('aria-label','Ringkasan keuangan');root.prepend(finance);
 const financeCards=financeFields.map(([key,label])=>{const card=el('div');const value=el('dd','—');card.append(el('dt',label),value);finance.append(card);return {key,value};});
 function renderFinance(data?:Finance){for(const {key,value} of financeCards)value.textContent=data?money(data[key]):'—';}
 let active=false,generation=0,days:Period=1;
 const row=(label:string,value:string)=>{const d=el('div',undefined,'salesLine');d.append(el('span',label),el('strong',value));return d;};
 const action=(label:string,value:string,href:string,sub?:string,urgency=false)=>{
  const a=el('a',undefined,'salesAction');if(urgency)a.dataset.attention='true';a.href=href;
  const body=el('span',undefined,'salesActionBody');body.append(el('strong',label));if(sub)body.append(el('small',sub));
  const total=el('span',value,'salesActionValue');const arrow=el('span','›','salesActionArrow');arrow.setAttribute('aria-hidden','true');
  a.append(body,total,arrow);return a;
 };
 const block=(title:string,sub?:string)=>{
  const p=el('section',undefined,'salesBlock');const h=el('h2',title);p.append(h);if(sub)p.append(el('p',sub,'salesNote'));return p;
 };
 function render(d:Data){
  const {sales:s,traffic:t,publication:p,affiliate:a}=d;
  const fragment=document.createDocumentFragment();
  const revenue=el('section',undefined,'salesSummary');
  const headline=el('div',undefined,'salesRevenue');
  headline.append(el('span','Omzet periode terverifikasi'),el('strong',money(s.gross)),el('small',num(s.approvals)+' pembayaran disetujui dalam periode'));
  const metrics=el('dl',undefined,'salesStats');
  for(const [l,v] of [['Pendaftar baru',num(s.registrations)],['Lunas dari pendaftar baru',num(s.cohort_paid)],['Konten terpublikasi',num(p.published)]]){
   const cell=el('div');cell.append(el('dt',l),el('dd',v));metrics.append(cell);
  }
  revenue.append(headline,metrics,el('p','Omzet menurut pembayaran disetujui; pendaftar menurut tanggal daftar; konten menurut tanggal rencana publikasi yang sudah lewat.','salesNote'));fragment.append(revenue);
  const tasks=block('Perlu ditangani');
  const list=el('div',undefined,'salesActions');
  list.append(
   action('Verifikasi transfer',num(s.reported),'#tickets?status=reported','Cek bukti sebelum menyetujui',s.reported>0),
   action('Pendaftar belum bayar',num(s.pending_recent+s.pending_older),'#tickets?status=pending',num(s.pending_recent)+' masuk ≤24 jam · '+num(s.pending_older)+' lebih lama',s.pending_recent>0),
   action('Kendala publikasi',num(p.failed+p.uncertain),'#autojualan?tab=calendar&issues=1',num(p.failed)+' gagal · '+num(p.uncertain)+' belum pasti (periode)',p.failed+p.uncertain>0),
   action('Koneksi akun & kapasitas','Lihat','#autojualan?tab=members'),
   action('Pengajuan pencairan','Lihat','#referrals?tab=payout')
  );
  tasks.append(list,el('p','Tagihan belum bayar '+money(s.pending_amount)+' (semua tanggal); bukan omzet atau jaminan pembayaran.','salesNote'));fragment.append(tasks);
  const details=el('details',undefined,'salesDetails');
  details.append(el('summary','Lihat detail performa'));
  const grid=el('div',undefined,'salesChannels');
  const marketing=block('Pendaftaran & traffic','Kunjungan tercatat, bukan pengunjung unik.');
  marketing.append(row('Kunjungan pendaftaran',num(t.registration_visits)),row('Affiliate dengan kunjungan',num(t.affiliate_links)),row('Konversi pendaftar baru',salesConversionText(s.registrations,s.cohort_paid)));
  const affiliate=block('Affiliate & publikasi');
  affiliate.append(row('Affiliate aktif saat ini',num(a.active_affiliates)),row('Affiliate menghasilkan',num(s.selling_affiliates)),row('Penjualan via affiliate',num(s.affiliate_approvals)),row('Konten terpublikasi',num(p.published)),row('Publikasi gagal',num(p.failed)),row('Status belum pasti',num(p.uncertain)),row('Dibatalkan',num(p.cancelled)),el('p','Threads: '+num(p.threads_published)+' terbit · '+num(p.threads_failed)+' gagal','salesNote'),el('p','Status WA: '+num(p.whatsapp_published)+' terbit · '+num(p.whatsapp_failed)+' gagal','salesNote'),el('p','Publikasi bukan atribusi langsung penjualan.','salesNote'));
  grid.append(marketing,affiliate);details.append(grid);fragment.append(details);
  output.replaceChildren(fragment);
 }
 async function refresh(){
  if(!active)return;
  const current=++generation,currentDays=days;
  status.textContent='Memuat kinerja penjualan…';output.replaceChildren();renderFinance();
  for(const b of periodButtons)b.setAttribute('aria-pressed',String(Number(b.dataset.salesPeriod)===days));
  try{
   const data=await rest<unknown>('rpc/hajji_sales_dashboard_admin',{auth:true,method:'POST',body:{p_days:currentDays}});
   if(!active||generation!==current)return;
   if(!isSalesDashboardData(data,currentDays))throw new Error('Data penjualan belum lengkap.');
   renderFinance(isFinanceData(data.finance)?data.finance:undefined);
   render(data);
   status.textContent=fmtDate(data.start_at)+' – '+fmtDate(data.as_of);
  }catch{
   if(!active||generation!==current)return;
   status.textContent='Data penjualan belum tersedia. Gunakan Muat ulang.';
  }
 }
 for(const b of periodButtons)b.onclick=()=>{const next=Number(b.dataset.salesPeriod);if(next===1||next===7||next===30){if(next!==days){days=next;void refresh();}}};
 return {start(){active=true;void refresh();},refresh,stop(){active=false;generation++;days=1;output.replaceChildren();renderFinance();status.textContent='Menunggu data penjualan.';for(const b of periodButtons)b.setAttribute('aria-pressed',String(b.dataset.salesPeriod==='1'));}};
}
