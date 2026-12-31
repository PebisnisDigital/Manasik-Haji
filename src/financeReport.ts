import {rest} from './commercialApi.ts';
import './financeReport.css';

type Kind='transfer'|'qris'|'other'|'payout';
type Entry={stamp:string;kind:Kind;amount:number;referral:number;own:number};
type Ledger={as_of:string;entries:Entry[]};
type Report='profit'|'balance'|'cash';
const money=new Intl.NumberFormat('id-ID',{style:'currency',currency:'IDR',maximumFractionDigits:0});
const rupiah=(n:number)=>money.format(n);
const wib={timeZone:'Asia/Jakarta'};
const monthKey=new Intl.DateTimeFormat('sv-SE',{...wib,month:'2-digit',year:'numeric'});
const monthText=new Intl.DateTimeFormat('id-ID',{...wib,month:'long',year:'numeric'});
const dateText=new Intl.DateTimeFormat('id-ID',{...wib,day:'numeric',month:'short',year:'numeric',hour:'2-digit',minute:'2-digit'});
const labels={transfer:'Transfer bank',qris:'QRIS',other:'Penjualan lainnya',payout:'Pencairan komisi'};
const validAmount=(v:unknown)=>typeof v==='number'&&Number.isSafeInteger(v)&&v>=0;
const validDate=(v:unknown)=>typeof v==='string'&&Number.isFinite(Date.parse(v));
export function validLedger(d:unknown):d is Ledger{
 if(!d||typeof d!=='object')return false;
 const {as_of,entries}=d as Ledger;
 return validDate(as_of)&&Array.isArray(entries)&&entries.every(e=>e&&validDate(e.stamp)&&
  Date.parse(e.stamp)<=Date.parse(as_of)&&Object.hasOwn(labels,e.kind)&&validAmount(e.amount)&&
  validAmount(e.referral)&&validAmount(e.own)&&(e.kind!=='payout'||(!e.referral&&!e.own)));
}

// The balance sheet accumulates through month end. The other two views show
// movement within the month. A commission is expensed only once, on approval.
export function summarize(entries:Entry[],month:string,report:Report){
 const items=entries.filter(e=>{
  if(!month)return true;
  const key=monthKey.format(new Date(e.stamp));
  return report==='balance'?key<=month:key===month;
 });
 let referral=0,own=0,sales=0;
 const amounts={transfer:0,qris:0,other:0,payout:0};
 for(const e of items){
  amounts[e.kind]+=e.amount;
  referral+=e.referral;
  own+=e.own;
  if(e.kind!=='payout')sales++;
 }
 const gross=amounts.transfer+amounts.qris+amounts.other;
 const paid=amounts.payout,earned=referral+own;
 return {items,amounts,sales,gross,referral,own,paid,earned,unpaid:earned-paid,cash:gross-paid,result:gross-earned};
}

function tag<K extends keyof HTMLElementTagNameMap>(name:K,value='',css=''){
 const el=document.createElement(name);el.textContent=value;if(css)el.className=css;return el;
}
export function mountFinanceReport(){
 const root=document.getElementById('payments')!;
 const status=document.getElementById('financeStatus')!;
 const period=document.getElementById('financePeriod') as HTMLSelectElement;
 const reload=document.getElementById('financeReload') as HTMLButtonElement;
 const output=document.getElementById('financeOutput')!;
 const tabs=[...root.querySelectorAll<HTMLButtonElement>('[data-report]')];
 let ledger:Ledger|undefined,report:Report='profit',generation=0,active=false;
 function history(items:Entry[]){
  const panel=tag('section','','frHistory'),rows=tag('div'),nav=tag('div','','frPager');
  const previous=tag('button','Sebelumnya','secondary'),next=tag('button','Berikutnya','secondary'),count=tag('span');
  previous.type=next.type='button';count.setAttribute('aria-live','polite');
  const size=10;let page=0;
  function draw(){
   rows.replaceChildren();
   for(const item of items.slice(page*size,(page+1)*size)){
    const out=item.kind==='payout';
    const row=tag('div','','frRow'),who=tag('div');
    who.append(tag('span',labels[item.kind]),tag('small',dateText.format(new Date(item.stamp))+' WIB'));
    row.append(who,tag('strong',(out?'−':'+')+rupiah(item.amount),out?'frOut':'frIn'));
    rows.append(row);
   }
   count.textContent=(page+1)+' / '+Math.ceil(items.length/size);
   previous.disabled=page===0;next.disabled=(page+1)*size>=items.length;
  }
  previous.onclick=()=>{page--;draw();panel.scrollIntoView({block:'start'});};
  next.onclick=()=>{page++;draw();panel.scrollIntoView({block:'start'});};
  nav.append(previous,count,next);nav.hidden=items.length<=size;
  panel.append(tag('h2','Riwayat transaksi'),rows,nav);draw();return panel;
 }
 function render(){
  for(const b of tabs)b.setAttribute('aria-pressed',String(report===b.dataset.report));
  output.replaceChildren();
  if(!ledger)return;
  const month=period.value;
  const s=summarize(ledger.entries,month,report);
  const when=month?period.selectedOptions[0].text:'Semua waktu';
  const title=report==='profit'?'Hasil setelah komisi':report==='cash'?'Arus kas bersih':'Aset bersih tercatat';
  const total=report==='cash'?s.cash:s.result;
  const hero=tag('div','','frHero');
  const caption=report==='balance'?(month?'Kumulatif s.d. '+when:'Kumulatif hingga hari ini'):when;
  hero.append(tag('span',title),tag('strong',rupiah(total),total<0?'frOut':''),tag('small',caption+' · '+s.sales.toLocaleString('id-ID')+' penjualan lunas'));
  const sheet=tag('div','','frSheet');
  const row=(label:string,value:number,emphasis=false)=>{
   const line=tag('div','',emphasis?'frRow frSubtotal':'frRow');
   line.append(tag('span',label),tag('strong',rupiah(value)));sheet.append(line);
  };
  const section=(title:string)=>sheet.append(tag('h2',title));
  if(report==='balance'){
   section('Aset');row('Kas dari transaksi',s.cash);
   if(s.unpaid<0){
    output.append(tag('p','Pencairan melebihi komisi. Periksa riwayat sebelum membaca neraca.','frNote'));return;
   }
   section('Kewajiban');row('Komisi belum dibayar',s.unpaid);
   row('Ekuitas tercatat',s.result,true);
  }else{
   section(report==='cash'?'Kas masuk':'Pendapatan');
   row('Transfer bank',s.amounts.transfer);row('QRIS',s.amounts.qris);
   if(s.amounts.other)row(labels.other,s.amounts.other);
   row('Total penjualan',s.gross,true);
   if(report==='profit'){
    section('Beban komisi');
    row('Referral',s.referral);row('Pembelian sendiri',s.own);row('Total komisi',s.earned,true);
   }else{
    section('Kas keluar');row('Komisi dibayarkan',s.paid);
   }
  }
  output.append(hero,sheet);
  if(!s.items.length)output.append(tag('p','Belum ada transaksi pada periode ini.','frNote'));
  if(report==='cash'&&s.items.length)output.append(history(s.items));
 }
 async function refresh(){
  if(!active)return;
  const request=++generation;
  const prior=period.value;
  period.disabled=reload.disabled=true;
  ledger=undefined;render();status.textContent='Memuat laporan…';
  try{
   const data=await rest<unknown>('rpc/autojualan_finance_report_admin',{method:'POST',auth:true,body:{}});
   if(!active||request!==generation)return;
   if(!validLedger(data))throw Error('Incomplete ledger');
   const months=new Map<string,string>();
   for(const stamp of [data.as_of,...data.entries.map(e=>e.stamp)]){
    const date=new Date(stamp);months.set(monthKey.format(date),monthText.format(date));
   }
   period.replaceChildren(new Option('Semua waktu',''));
   for(const key of [...months.keys()].sort().reverse())period.add(new Option(months.get(key)!,key));
   period.value=months.has(prior)?prior:'';
   ledger=data;period.disabled=false;render();
   status.textContent='Diperbarui '+dateText.format(new Date(data.as_of))+' WIB';
  }catch{
   if(!active||request!==generation)return;
   ledger=undefined;render();status.textContent='Laporan belum tersedia. Coba muat ulang.';
  }finally{if(active&&request===generation)reload.disabled=false;}
 }
 for(const b of tabs)b.onclick=()=>{report=b.dataset.report as Report;render();};
 period.onchange=render;reload.onclick=()=>void refresh();
 return {
  start(){active=true;void refresh();},
  stop(){active=false;generation++;ledger=undefined;output.replaceChildren();status.textContent='';},
  reset(){report='profit';period.replaceChildren(new Option('Semua waktu',''));}
 };
}
