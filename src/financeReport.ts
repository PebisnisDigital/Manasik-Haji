import {rest} from './commercialApi.ts';
import './financeReport.css';

type ManualKind='income'|'expense'|'capital_in'|'capital_out';
type Kind='transfer'|'qris'|'other'|'payout'|ManualKind;
const manualLabels={income:'Pemasukan usaha',expense:'Pengeluaran usaha',capital_in:'Setoran modal',capital_out:'Penarikan modal'};
const manual=(kind:Kind)=>Object.hasOwn(manualLabels,kind);
type Entry={stamp:string;kind:Kind;amount:number;referral:number;own:number;id?:string;description?:string;category?:string};
type Ledger={as_of:string;entries:Entry[]};
type Report='profit'|'balance'|'cash';
const money=new Intl.NumberFormat('id-ID',{style:'currency',currency:'IDR',maximumFractionDigits:0});
const rupiah=(n:number)=>money.format(n);
const wib={timeZone:'Asia/Jakarta'};
const monthKey=new Intl.DateTimeFormat('sv-SE',{...wib,month:'2-digit',year:'numeric'});
const monthText=new Intl.DateTimeFormat('id-ID',{...wib,month:'long',year:'numeric'});
const dateText=new Intl.DateTimeFormat('id-ID',{...wib,day:'numeric',month:'short',year:'numeric',hour:'2-digit',minute:'2-digit'});
const labels={...manualLabels,transfer:'Transfer bank',qris:'QRIS',other:'Penjualan lainnya',payout:'Pencairan komisi'};
const validAmount=(v:unknown)=>typeof v==='number'&&Number.isSafeInteger(v)&&v>=0;
const validDate=(v:unknown)=>typeof v==='string'&&Number.isFinite(Date.parse(v));
export function validLedger(d:unknown):d is Ledger{
 if(!d||typeof d!=='object')return false;
 const {as_of,entries}=d as Ledger;
 return validDate(as_of)&&Array.isArray(entries)&&entries.every(e=>e&&validDate(e.stamp)&&
  Date.parse(e.stamp)<=Date.parse(as_of)&&Object.hasOwn(labels,e.kind)&&validAmount(e.amount)&&
  validAmount(e.referral)&&validAmount(e.own)&&
  (manual(e.kind)?typeof e.id==='string'&&!!e.id&&typeof e.description==='string'&&typeof e.category==='string'&&e.amount>0&&!e.referral&&!e.own:
   e.kind!=='payout'||(!e.referral&&!e.own)));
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
 const amounts={transfer:0,qris:0,other:0,payout:0,income:0,expense:0,capital_in:0,capital_out:0};
 for(const e of items){
  amounts[e.kind]+=e.amount;
  referral+=e.referral;
  own+=e.own;
  if(e.kind!=='payout'&&!manual(e.kind))sales++;
 }
 const gross=amounts.transfer+amounts.qris+amounts.other;
 const paid=amounts.payout,earned=referral+own;
 const revenue=gross+amounts.income,expenses=earned+amounts.expense;
 const inflow=revenue+amounts.capital_in,outflow=paid+amounts.expense+amounts.capital_out;
 const result=revenue-expenses,cash=inflow-outflow,unpaid=earned-paid;
 return {items,amounts,sales,gross,referral,own,paid,earned,unpaid,cash,result,revenue,expenses,inflow,outflow,equity:cash-unpaid};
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
 const tools=document.getElementById('cashTools')!;
 const add=document.getElementById('financeAdd') as HTMLButtonElement;
 let dialog:HTMLDialogElement|undefined,saving=false;
 const manualDate=new Intl.DateTimeFormat('id-ID',{...wib,day:'numeric',month:'short',year:'numeric'});
 const dayKey=new Intl.DateTimeFormat('sv-SE',{...wib,year:'numeric',month:'2-digit',day:'2-digit'});
 function closeDialog(){
  dialog?.close();dialog?.remove();dialog=undefined;
 }
 async function save(op:'add'|'void',data:{id:string;confirmed?:boolean},feedback:HTMLElement,month?:string){
  if(!active||saving||report!=='cash')return;
  saving=true;const request=generation;
  root.inert=true;
  feedback.textContent='Menyimpan…';
  let ok=false;
  try{
   const ack=await rest<{ok:boolean;id:string}>('rpc/autojualan_finance_manual_admin',{method:'POST',auth:true,body:{op,data}});
   ok=ack.ok===true&&ack.id===data.id;
  }catch{ /* A lost response can be retried with the same request ID. */ }
  if(!active||request!==generation)return;
  saving=false;
  root.inert=false;
  if(!ok){
   feedback.textContent='Belum terkonfirmasi. Coba lagi atau muat ulang untuk memeriksa.';return;
  }
  closeDialog();
  const note=op==='add'?'Transaksi tersimpan.':'Transaksi dibatalkan.';
  await refresh(month,note);
 }
 add.onclick=()=>{
  if(!active||!ledger||report!=='cash'||saving||dialog)return;
  const d=tag('dialog','','ticketDialog frDialog');dialog=d;
  d.setAttribute('aria-labelledby','frDialogTitle');
  const title=tag('h2','Transaksi manual');title.id='frDialogTitle';
  const form=tag('form');
  form.innerHTML=`
   <label>Jenis<select required name="kind">
    <option value="expense">Pengeluaran usaha</option><option value="income">Pemasukan usaha</option>
    <option value="capital_in">Setoran modal</option><option value="capital_out">Penarikan modal</option>
   </select></label>
   <label>Tanggal (WIB)<input required type="date" name="day"></label>
   <label>Nominal (Rp)<input required name="amount" inputmode="numeric" autocomplete="off" maxlength="15" placeholder="Contoh 150.000"></label>
   <label>Kategori<input required name="category" maxlength="50" list="frCategory" placeholder="Pilih atau ketik kategori"></label>
   <datalist id="frCategory"></datalist>
   <label>Keterangan<input required name="description" maxlength="160" placeholder="Contoh biaya iklan Desember"></label>
   <small>Penjualan member dan komisi sudah tercatat otomatis.</small>
   <p role="status"></p>
   <div><button type="button" class="secondary">Batal</button><button type="submit" class="primary">Simpan transaksi</button></div>`;
  const input=(name:string)=>form.elements.namedItem(name) as HTMLInputElement;
  const kind=form.elements.namedItem('kind') as HTMLSelectElement;
  const feedback=form.querySelector('p')!,date=input('day'),amount=input('amount');
  const today=dayKey.format(new Date(ledger.as_of));
  date.max=today;date.value=period.value&&period.value!==today.slice(0,7)?period.value+'-01':today;
  const categories:Record<ManualKind,string[]>={
   expense:['Iklan','Hosting','Langganan','Gaji','Biaya layanan','Pajak','Lainnya'],
   income:['Jasa','Pendapatan lain'],capital_in:['Setoran modal'],capital_out:['Penarikan modal']
  };
  const syncKind=()=>{
   const choices=categories[kind.value as ManualKind];
   form.querySelector('datalist')!.replaceChildren(...choices.map(v=>new Option(v,v)));
   input('category').value=choices.length===1?choices[0]:'';
   input('description').placeholder=kind.value==='expense'?'Contoh biaya iklan Desember':'Keterangan transaksi';
  };
  kind.onchange=syncKind;syncKind();
  amount.oninput=()=>{
   const raw=amount.value;
   if(/^[0-9.]*$/.test(raw)){
    const digits=raw.replaceAll('.','');amount.value=digits?Number(digits).toLocaleString('id-ID'):'';
   }
  };
  d.oncancel=e=>{if(saving)e.preventDefault();};
  d.onclose=()=>{if(dialog===d)dialog=undefined;d.remove();};
  form.querySelector('button')!.onclick=()=>{if(!saving)closeDialog();};
  const id=crypto.randomUUID();
  form.onsubmit=async event=>{
   event.preventDefault();
   if(saving||!ledger||dialog!==d)return;
   const value=Number(amount.value.replaceAll('.',''));
   const category=input('category').value.trim(),description=input('description').value.trim();
   if(!/^[0-9.]+$/.test(amount.value)||!validAmount(value)||value<1||value>999999999999||!category||!description){
    feedback.textContent='Isi nominal rupiah bulat, kategori, dan keterangan.';return;
   }
   const day=date.value;
   const duplicate=ledger.entries.some(e=>e.kind===kind.value&&e.amount===value&&e.category===category&&e.description===description&&dayKey.format(new Date(e.stamp))===day);
   if(duplicate&&!confirm('Transaksi yang sama sudah tercatat. Tetap tambahkan satu lagi?'))return;
   const data={id,day,kind:kind.value,amount:value,category,description};
   const fields=[...form.querySelectorAll<HTMLInputElement|HTMLSelectElement|HTMLButtonElement>('input,select,button')];
   fields.forEach(el=>{el.disabled=true;});
   await save('add',data,feedback,period.value?day.slice(0,7):'');
   fields.forEach(el=>{el.disabled=false;});
  };
  d.append(title,form);document.body.append(d);d.showModal();
 };
 function history(items:Entry[]){
  const panel=tag('section','','frHistory'),rows=tag('div'),nav=tag('div','','frPager');
  const previous=tag('button','Sebelumnya','secondary'),next=tag('button','Berikutnya','secondary'),count=tag('span');
  previous.type=next.type='button';count.setAttribute('aria-live','polite');
  const size=10;let page=0,visible=items;
  const header=tag('div','','frHistoryHead');
  header.append(tag('h2','Riwayat transaksi'));
  if(items.some(e=>manual(e.kind))&&items.some(e=>!manual(e.kind))){
   const filter=tag('button','Manual saja','secondary');filter.type='button';
   filter.setAttribute('aria-pressed','false');
   filter.onclick=()=>{
    const onlyManual=visible===items;
    filter.setAttribute('aria-pressed',String(onlyManual));
    visible=onlyManual?items.filter(e=>manual(e.kind)):items;
    page=0;draw();
   };
   header.append(filter);
  }
  function draw(){
   rows.replaceChildren();
   for(const item of visible.slice(page*size,(page+1)*size)){
    const out=item.kind==='payout'||item.kind==='expense'||item.kind==='capital_out';
    const row=tag('div','','frRow'),who=tag('div');
    if(manual(item.kind)&&item.id){
     const id=item.id;
     const cancel=tag('button','Batalkan','frVoid');cancel.type='button';
     const feedback=tag('small');feedback.setAttribute('role','status');
     cancel.onclick=()=>{
      if(saving||!confirm('Batalkan '+item.description+' sebesar '+rupiah(item.amount)+'? Laporan akan dihitung ulang.'))return;
      void save('void',{id,confirmed:true},feedback);
     };
     who.append(tag('span',item.description),tag('small',(item.category===labels[item.kind]?item.category:labels[item.kind]+' · '+item.category)+' · '+manualDate.format(new Date(item.stamp))),cancel,feedback);
    }else who.append(tag('span',labels[item.kind]),tag('small',dateText.format(new Date(item.stamp))+' WIB'));
    row.append(who,tag('strong',(out?'−':'+')+rupiah(item.amount),out?'frOut':'frIn'));
    rows.append(row);
   }
   count.textContent=(page+1)+' / '+Math.ceil(visible.length/size);
   previous.disabled=page===0;next.disabled=(page+1)*size>=visible.length;nav.hidden=visible.length<=size;
  }
  previous.onclick=()=>{page--;draw();panel.scrollIntoView({block:'start'});};
  next.onclick=()=>{page++;draw();panel.scrollIntoView({block:'start'});};
  nav.append(previous,count,next);
  panel.append(header,rows,nav);draw();return panel;
 }
 function render(){
  for(const b of tabs)b.setAttribute('aria-pressed',String(report===b.dataset.report));
  tools.hidden=report!=='cash'||!ledger;
  output.replaceChildren();
  if(!ledger)return;
  const month=period.value;
  const s=summarize(ledger.entries,month,report);
  const when=month?period.selectedOptions[0].text:'Semua waktu';
  const title=report==='profit'?(s.result<0?'Rugi tercatat':'Laba tercatat'):report==='cash'?'Arus kas bersih':'Aset bersih tercatat';
  const total=report==='cash'?s.cash:report==='balance'?s.equity:s.result;
  const hero=tag('div','','frHero');
  const caption=report==='balance'?(month?'Kumulatif s.d. '+when:'Kumulatif hingga hari ini'):report==='cash'?s.items.length.toLocaleString('id-ID')+' transaksi':s.sales.toLocaleString('id-ID')+' penjualan lunas';
  hero.append(tag('span',title),tag('strong',rupiah(total),total<0?'frOut':''),tag('small',caption));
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

  }else{
   section(report==='cash'?'Kas masuk':'Pendapatan');
   row('Transfer bank',s.amounts.transfer);row('QRIS',s.amounts.qris);
   if(s.amounts.other)row(labels.other,s.amounts.other);
   if(s.amounts.income)row('Pemasukan manual',s.amounts.income);
   if(report==='cash'&&s.amounts.capital_in)row('Setoran modal',s.amounts.capital_in);
   row(report==='cash'?'Total masuk':'Total pendapatan',report==='cash'?s.inflow:s.revenue,true);
   if(report==='profit'){
    section('Beban');
    row('Komisi referral',s.referral);row('Komisi pembelian sendiri',s.own);
    row('Pengeluaran manual',s.amounts.expense);row('Total beban',s.expenses,true);
   }else{
    section('Kas keluar');row('Komisi dibayarkan',s.paid);
    row('Pengeluaran manual',s.amounts.expense);
    if(s.amounts.capital_out)row('Penarikan modal',s.amounts.capital_out);
    row('Total keluar',s.outflow,true);
   }
  }
  output.append(hero,sheet);
  if(!s.items.length)output.append(tag('p','Belum ada transaksi pada periode ini.','frNote'));
  if(report==='cash'&&s.items.length)output.append(history(s.items));
 }
 async function refresh(month?:string,note=''){
  if(!active)return;
  const request=++generation;
  const prior=month??period.value;
  period.disabled=reload.disabled=true;
  ledger=undefined;render();status.textContent='Memuat laporan…';
  try{
   const data=await rest<unknown>('rpc/autojualan_finance_book_admin',{method:'POST',auth:true,body:{}});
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
   status.textContent=note||'Diperbarui '+dateText.format(new Date(data.as_of))+' WIB';
  }catch{
   if(!active||request!==generation)return;
   ledger=undefined;render();status.textContent=(note?note+' ':'')+'Laporan belum tersedia. Coba muat ulang.';
  }finally{if(active&&request===generation)reload.disabled=false;}
 }
 for(const b of tabs)b.onclick=()=>{report=b.dataset.report as Report;render();};
 period.onchange=render;reload.onclick=()=>void refresh();
 return {
  start(){active=true;if(!saving)void refresh();},
  stop(){active=false;generation++;root.inert=false;closeDialog();saving=false;ledger=undefined;output.replaceChildren();status.textContent='';},
  reset(){report='profit';period.replaceChildren(new Option('Semua waktu',''));}
 };
}
