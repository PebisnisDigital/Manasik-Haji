import {rest} from './commercialApi.ts';
import './salesDashboard.css';

type Period=1|7|30;
type Data={
 days:Period;as_of:string;start_at:string;
 sales:{registrations:number;cohort_paid:number;approvals:number;gross:number;affiliate_approvals:number;selling_affiliates:number;pending_recent:number;pending_older:number;pending_amount:number;reported:number};
 kulwa:{leads:number;linked:number;linked_paid:number;unlinked_affiliate_consent:number};
 traffic:{visits:number;registration_visits:number;kulwa_visits:number;affiliate_links:number};
 publication:{published:number;failed:number;uncertain:number;cancelled:number;threads_published:number;threads_failed:number;whatsapp_published:number;whatsapp_failed:number};
 affiliate:{active_affiliates:number};
};
const money=(n:number)=>new Intl.NumberFormat('id-ID',{style:'currency',currency:'IDR',maximumFractionDigits:0}).format(n);
const num=(n:number)=>n.toLocaleString('id-ID');
const nvalid=(v:unknown):v is number=>typeof v==='number'&&Number.isFinite(v)&&v>=0;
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
  const {sales:s,kulwa:k,traffic:t,publication:p,affiliate:a}=d;
  const fragment=document.createDocumentFragment();
  const revenue=el('section',undefined,'salesSummary');
  const headline=el('div',undefined,'salesRevenue');
  headline.append(el('span','Omzet terverifikasi'),el('strong',money(s.gross)),el('small',num(s.approvals)+' pembayaran disetujui dalam periode'));
  const metrics=el('dl',undefined,'salesStats');
  for(const [l,v] of [['Pendaftar baru',num(s.registrations)],['Lunas dari pendaftar baru',num(s.cohort_paid)],['Konversi pendaftar baru',salesConversionText(s.registrations,s.cohort_paid)]]){
   const cell=el('div');cell.append(el('dt',l),el('dd',v));metrics.append(cell);
  }
  revenue.append(headline,metrics,el('p','Omzet berdasarkan tanggal pembayaran disetujui. Konversi mengikuti kelompok tanggal pendaftaran, dengan status lunas saat ini.','salesNote'));fragment.append(revenue);
  const tasks=block('Tindakan prioritas','Antrean pembayaran saat ini (semua tanggal).');
  const list=el('div',undefined,'salesActions');
  list.append(
   action('Verifikasi transfer',num(s.reported),'#tickets?status=reported','Cek bukti sebelum menyetujui',s.reported>0),
   action('Pendaftar belum bayar',num(s.pending_recent+s.pending_older),'#tickets?status=pending',num(s.pending_recent)+' masuk ≤24 jam · '+num(s.pending_older)+' lebih lama',s.pending_recent>0),
   action('Peserta KULWA lama belum terhubung',num(k.leads-k.linked),'#kulwa-peserta','Kelompok peserta periode ini; hanya hubungi yang mengizinkan kontak.'),
   action('Periksa publikasi gagal',num(p.failed),'#autojualan?tab=calendar','Status gagal pada jadwal yang sudah lewat dalam periode',p.failed>0)
  );
  tasks.append(list,el('p','Tagihan belum bayar '+money(s.pending_amount)+' (semua tanggal); bukan omzet atau jaminan pembayaran.','salesNote'));fragment.append(tasks);
  const grid=el('div',undefined,'salesChannels');
  const marketing=block('Marketing & arsip KULWA lama','Kunjungan link affiliate tercatat, bukan total pengunjung unik.');
  marketing.append(row('Kunjungan pendaftaran',num(t.registration_visits)),row('Kunjungan jalur /kulwa',num(t.kulwa_visits)),row('Affiliate dengan kunjungan',num(t.affiliate_links)),row('Peserta KULWA lama',num(k.leads)),row('Terhubung ke pendaftaran',num(k.linked)),row('Terhubung dan lunas',num(k.linked_paid)),el('p','Belum terhubung '+num(k.leads-k.linked)+'; bukan otomatis belum membeli. Data hubungan hanya yang tercatat.','salesNote'),action('Buka arsip KULWA lama',num(k.leads),'#kulwa-peserta'));
  const affiliate=block('Affiliate & Konten','Penjualan berdasarkan waktu pembayaran disetujui.');
  affiliate.append(row('Affiliate aktif saat ini',num(a.active_affiliates)),row('Affiliate menghasilkan',num(s.selling_affiliates)),row('Penjualan lewat affiliate',num(s.affiliate_approvals)),row('Konten berstatus terpublikasi',num(p.published)),row('Publikasi gagal',num(p.failed)),row('Status belum pasti',num(p.uncertain)),row('Dibatalkan',num(p.cancelled)));
  const platform=el('div',undefined,'salesPlatform');platform.append(el('strong','Threads: '+num(p.threads_published)+' terpublikasi · '+num(p.threads_failed)+' gagal'),el('strong','WhatsApp: '+num(p.whatsapp_published)+' terpublikasi · '+num(p.whatsapp_failed)+' gagal'));affiliate.append(platform,el('p','Konten berdasarkan tanggal rencana publikasi yang sudah lewat; bukan atribusi langsung ke penjualan.','salesNote'),action('Kelola affiliate',num(a.active_affiliates),'#referrals?tab=command'),action('Kelola AUTOJUALAN',num(p.published),'#autojualan'));
  grid.append(marketing,affiliate);fragment.append(grid);
  output.replaceChildren(fragment);
 }
 async function refresh(){
  if(!active)return;
  const current=++generation,currentDays=days;
  status.textContent='Memuat kinerja penjualan…';output.replaceChildren();
  for(const b of periodButtons)b.setAttribute('aria-pressed',String(Number(b.dataset.salesPeriod)===days));
  try{
   const data=await rest<unknown>('rpc/hajji_sales_dashboard_admin',{auth:true,method:'POST',body:{p_days:currentDays}});
   if(!active||generation!==current)return;
   if(!isSalesDashboardData(data,currentDays))throw new Error('Data penjualan belum lengkap.');
   render(data);
   status.textContent=fmtDate(data.start_at)+' – '+fmtDate(data.as_of);
  }catch{
   if(!active||generation!==current)return;
   status.textContent='Data penjualan belum tersedia. Gunakan Muat ulang.';
  }
 }
 for(const b of periodButtons)b.onclick=()=>{const next=Number(b.dataset.salesPeriod);if(next===1||next===7||next===30){if(next!==days){days=next;void refresh();}}};
 return {start(){active=true;void refresh();},refresh,stop(){active=false;generation++;days=1;output.replaceChildren();status.textContent='Menunggu data penjualan.';for(const b of periodButtons)b.setAttribute('aria-pressed',String(b.dataset.salesPeriod==='1'));}};
}
