import {rest} from './commercialApi.ts';
import {rupiah,countLabel,transactionStatus} from './affiliateAdminPresentation.ts';
import './affiliateAdminUnified.css';
type Row={id:string;name:string;email:string|null;phone:string|null;program:string;status:string;amount:number|null;discount:number|null;created:string|null;approved:string|null;referrer_id:string|null;referrer_name:string|null;affiliate_code:string|null;affiliate_coupon_code:string|null;coupon_code:string|null;payment_method:string|null;referral_commission:number|null;commission_earned:number|null;commission_pending:number|null};
type Summary={registrations:number;attributed:number;approved_count:number;approved_amount:number;attributed_approved_count:number;earned_commission:number;potential_commission:number};
type Result={rows:Row[];total:number;page:number;page_size:number;summary:Summary};
const el=<K extends keyof HTMLElementTagNameMap>(tag:K,text?:string)=>{const e=document.createElement(tag);if(text!==undefined)e.textContent=text;return e;};
const date=(value:string|null)=>{if(!value)return '—';const d=new Date(value);return Number.isFinite(d.valueOf())?d.toLocaleString('id-ID',{timeZone:'Asia/Jakarta',dateStyle:'medium',timeStyle:'short'})+' WIB':'—';};
const button=(label:string,action:()=>void,primary=false)=>{const b=el('button',label);b.type='button';b.className=primary?'primary':'secondary';b.onclick=action;return b;};
export function mountAffiliateTransactions(root:HTMLElement){
 let visible=false,generation=0,page=0,pageSize=20,search='',selectedStatus='all',selectedAttribution='affiliate',affiliateId='';
 const head=el('div');head.className='affUnifiedHead';const title=el('h3','Transaksi Pendaftaran'),reload=button('Muat ulang',()=>void load());head.append(title,reload);
 const summary=el('div');summary.className='memberSummary affUnifiedSummary';summary.setAttribute('aria-label','Ringkasan transaksi');
 const filters=el('form');filters.className='affUnifiedFilters';
 const qlabel=el('label','Cari transaksi'),query=el('input');query.type='search';query.maxLength=100;query.placeholder='Nama, email, WA, ID, kode affiliate';qlabel.append(query);
 const statusLabel=el('label','Status bayar'),status=el('select');for(const [value,label] of [['all','Semua status'],['pending','Belum bayar'],['reported','Menunggu verifikasi'],['approved','Lunas']])status.add(new Option(label,value));statusLabel.append(status);
 const attributionLabel=el('label','Atribusi'),attribution=el('select');for(const [value,label] of [['affiliate','Melalui affiliate'],['all','Semua pendaftaran'],['organic','Langsung / tanpa affiliate']])attribution.add(new Option(label,value));attribution.value=selectedAttribution;attributionLabel.append(attribution);
 const submit=el('button','Cari');submit.type='submit';submit.className='primary';filters.append(qlabel,statusLabel,attributionLabel,submit);
 const scope=el('div');scope.className='affUnifiedScope';scope.hidden=true;const scopeText=el('span'),clearScope=button('Semua affiliate',()=>{affiliateId='';page=0;scope.hidden=true;location.hash='#referrals?tab=transactions';void load();});scope.append(scopeText,clearScope);
 const info=el('p');info.className='muted';info.setAttribute('role','status');
 const rows=el('div');rows.className='affUnifiedRows';const pager=el('div');pager.className='affiliatePager';
 root.replaceChildren(head,summary,scope,filters,info,rows,pager);
 function drawSummary(data?:Summary){
  summary.replaceChildren();
  for(const [label,value] of [['Pendaftaran',countLabel(data?.registrations)],['Pembayaran lunas',countLabel(data?.approved_count)],['Komisi tercatat',rupiah(data?.earned_commission)]]){
   const card=el('article');card.append(el('span',String(label)),el('strong',String(value)));summary.append(card);
  }
 }
 function drawRows(data:Result){
  rows.replaceChildren();pager.replaceChildren();drawSummary(data.summary);
  const before=el('p','Omzet lunas: '+rupiah(data.summary?.approved_amount)+' · Potensi komisi belum lunas: '+rupiah(data.summary?.potential_commission));before.className='muted';rows.append(before);
  if(!data.rows.length){rows.append(el('p','Tidak ada transaksi sesuai filter.'));}
  else{
   const grid=el('div');grid.className='affUnifiedTableHead affUnifiedTxGrid';grid.setAttribute('aria-hidden','true');for(const label of ['No','Member','Affiliate','Pembayaran','Status','Komisi'])grid.append(el('span',label));rows.append(grid);
   const cell=(label:string,...children:Node[])=>{const c=el('div');c.className='affUnifiedCell';c.dataset.label=label;c.append(...children);return c;};
   data.rows.forEach((r,index)=>{
    const row=el('article');row.className='affUnifiedTableRow affUnifiedTxGrid';
    const member=cell('Member',el('strong',r.name??'—'),el('span',r.email??'—'),el('span',r.phone??'—'),el('small',r.id),el('small','Daftar: '+date(r.created)));
    const affiliate=cell('Affiliate',el('strong',r.referrer_name??(r.referrer_id?'Nama belum tersedia':'Langsung')),el('small','Kode affiliate sekarang: '+(r.affiliate_code??'—')),el('small','Kupon saat daftar: '+(r.coupon_code??'—')));
    if(r.referrer_id){const link=button('Lihat affiliate',()=>{location.hash='#referrals?tab=members&affiliate='+encodeURIComponent(r.referrer_id!);});link.classList.add('affCompactButton');affiliate.append(link);}
    const payment=cell('Pembayaran',el('strong',rupiah(r.amount)),el('span',r.payment_method==='transfer'?'Transfer':r.payment_method==='qris'?'QRIS':r.payment_method??'—'),el('small','Potongan: '+rupiah(r.discount)));
    const st=transactionStatus(r.status),chip=el('span',st.label);chip.className='affUnifiedChip';chip.dataset.state=st.state;const state=cell('Status',chip);if(r.approved)state.append(el('small','Lunas: '+date(r.approved)));
    const value=r.status==='approved'?rupiah(r.commission_earned):r.status==='pending'||r.status==='reported'?rupiah(r.commission_pending):'—';
    const commission=cell('Komisi',el('strong',value),el('small',r.status==='approved'?'Komisi tercatat':'Potensi · belum lunas'));
    row.append(cell('No',el('strong',String(data.page*data.page_size+index+1))),member,affiliate,payment,state,commission);rows.append(row);
   });
  }
  const pages=Math.max(1,Math.ceil(data.total/data.page_size)),prev=button('Sebelumnya',()=>{page--;void load();}),next=button('Berikutnya',()=>{page++;void load();});prev.disabled=page<=0;next.disabled=page+1>=pages;pager.append(prev,el('span','Halaman '+(page+1)+' / '+pages),next);
 }
 async function load(){
  if(!visible)return;const run=++generation;info.textContent='Memuat transaksi…';rows.replaceChildren();pager.replaceChildren();drawSummary();reload.disabled=submit.disabled=true;
  scope.hidden=!affiliateId;scopeText.textContent=affiliateId?'Filter Affiliate: '+affiliateId:'';
  try{
   const data=await rest<Result>('rpc/autojualan_affiliate_admin_read',{auth:true,method:'POST',body:{op:'transactions',data:{search,status:selectedStatus,attribution:selectedAttribution,...(affiliateId?{affiliate_id:affiliateId}:{}),page,page_size:pageSize}}});
   if(!visible||run!==generation)return;
   if(!data||!Array.isArray(data.rows)||!Number.isSafeInteger(data.total)||data.total<0||!Number.isSafeInteger(data.page)||data.page<0||!Number.isSafeInteger(data.page_size)||data.page_size<1)throw Error('Data transaksi belum valid.');
   page=data.page;pageSize=data.page_size;info.textContent=countLabel(data.total)+' transaksi ditemukan.';drawRows(data);
  }catch{if(visible&&run===generation)info.textContent='Transaksi belum dapat dimuat. Tekan Muat ulang untuk mencoba lagi.';}
  finally{if(visible&&run===generation)reload.disabled=submit.disabled=false;}
 }
 filters.onsubmit=e=>{e.preventDefault();search=query.value.trim();selectedStatus=status.value;selectedAttribution=attribution.value;page=0;void load();};
 return {start(id=''){if(visible&&affiliateId===id)return;visible=true;affiliateId=/^HJ-[A-F0-9]{12}$/.test(id)?id:'';page=0;search='';query.value='';selectedStatus='all';status.value='all';selectedAttribution='affiliate';attribution.value='affiliate';void load();},refresh(){void load();},stop(){visible=false;generation++;affiliateId='';rows.replaceChildren();pager.replaceChildren();info.textContent='';drawSummary();reload.disabled=submit.disabled=false;}};
}
