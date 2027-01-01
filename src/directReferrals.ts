import {buyerFollowUpUrl} from './affiliateFollowUp.ts';
import {timeoutSignal} from './requestTimeout.ts';
import './directReferrals.css';

const states={pending:'Belum bayar',reported:'Menunggu verifikasi',approved:'Lunas',suspended:'Nonaktif'};
type Sale={date:string;state:keyof typeof states;amount:number;commission:number;checkout_expired?:boolean};
type Contact={email:string|null;phone:string|null};
type Entry={name:string;contest:string|null;sale:Sale|null;contact?:Contact|null};
const filters={all:'Semua',contest:'Kontes 50 Juta',sale:'Autojualan',waiting:'Belum lunas',expired:'Kadaluarsa',paid:'Lunas'};
const validDate=(s:unknown)=>typeof s==='string'&&/^\d{4}-\d\d-\d\d$/.test(s)&&Number.isFinite(Date.parse(s));
const validAmount=(n:number)=>Number.isSafeInteger(n)&&n>=0;
const validEmail=(value:unknown):value is string=>typeof value==='string'&&value.length<=150&&/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);
const validPhone=(value:unknown):value is string=>typeof value==='string'&&/^628[0-9]{7,12}$/.test(value);
export const isExpiredCheckout=(sale:Sale|null):boolean=>sale?.state==='pending'&&sale.checkout_expired===true;
const validContact=(value:unknown):value is Contact|null|undefined=>value==null||(typeof value==='object'&&
 ((value as Contact).email===null||validEmail((value as Contact).email))&&
 ((value as Contact).phone===null||validPhone((value as Contact).phone)));

export function validReferrals(rows:unknown):rows is Entry[]{
 return Array.isArray(rows)&&rows.every((r:Entry)=>r&&typeof r.name==='string'&&r.name.length<=60&&
  (r.contest!==null||r.sale!==null)&&(r.contest===null||validDate(r.contest))&&validContact(r.contact)&&
  (r.contact==null||r.sale===null||r.sale?.state==='pending')&&
  (r.sale===null||(r.sale&&validDate(r.sale.date)&&Object.hasOwn(states,r.sale.state)&&validAmount(r.sale.amount)&&validAmount(r.sale.commission)&&(r.sale.checkout_expired===undefined||typeof r.sale.checkout_expired==='boolean'))));
}
export function filterReferrals(rows:Entry[],filter:string,search=''){
 const query=search.trim().toLowerCase();
 return rows.filter(r=>r.name.toLowerCase().includes(query)&&(
  filter==='all'||(filter==='contest'&&r.contest)||(filter==='sale'&&r.sale)||
  (filter==='waiting'&&(r.sale?.state==='pending'||r.sale?.state==='reported'))||
  (filter==='expired'&&isExpiredCheckout(r.sale))||
  (filter==='paid'&&r.sale?.state==='approved')));
}
const el=<K extends keyof HTMLElementTagNameMap>(tag:K,cls:string,text?:string)=>{
 const node=document.createElement(tag);node.className=cls;
 if(text!==undefined)node.textContent=text;
 return node;
};
const money=(n:number)=>'Rp'+n.toLocaleString('id-ID');
const dates=new Intl.DateTimeFormat('id-ID',{day:'numeric',month:'short',year:'numeric',timeZone:'Asia/Jakarta'});
function product(label:string,date:string,status:string,style:string){
 const line=el('div','drProduct'),info=el('div','drInfo');
 info.append(el('span','',label),el('small','',dates.format(new Date(date+'T00:00:00+07:00'))));
 line.append(info,el('span','drBadge '+style,status));
 return line;
}
function person(r:Entry){
 const row=el('article','drRow');
 row.append(el('strong','drName',r.name||'Pendaftar'));
 if(r.contact&&(validEmail(r.contact.email)||validPhone(r.contact.phone))){
  const contact=el('div','drContact');
  if(validEmail(r.contact.email)){
   const email=el('a','drContactEmail',r.contact.email);
   email.href='mailto:'+encodeURIComponent(r.contact.email).replace(/%40/g,'@');
   email.setAttribute('aria-label','Email '+r.name);
   const line=el('div','drContactLine');line.append(el('span','drContactLabel','Email'),email);contact.append(line);
  }
  if(validPhone(r.contact.phone)){
   const line=el('div','drContactLine');line.append(el('span','drContactLabel','WA'),el('span','drContactNumber','+'+r.contact.phone));contact.append(line);

  }
  row.append(contact);
 }

 if(r.contest)row.append(product('Kontes 50 Juta',r.contest,'Terdaftar','contest'));
 if(r.sale){
  const s=r.sale;
  row.append(product('Autojualan',s.date,isExpiredCheckout(s)?'Kadaluarsa':states[s.state],isExpiredCheckout(s)?'expired':s.state));
  row.append(el('small','drDetail','Harga '+money(s.amount)+(s.state==='approved'?' · Komisi '+money(s.commission):'')));
 }
 if(r.contact&&validPhone(r.contact.phone)&&(r.sale===null||r.sale.state==='pending')){
  const follow=el('a','drFollowUp','Follow Up WhatsApp');
  follow.href=r.sale?buyerFollowUpUrl({name:r.name,phone:r.contact.phone,expired:isExpiredCheckout(r.sale)}):'https://wa.me/'+r.contact.phone;
  follow.target='_blank';follow.rel='noopener noreferrer';follow.referrerPolicy='no-referrer';follow.setAttribute('aria-label','Follow up WhatsApp '+r.name);
  row.append(follow);
 }
 return row;
}

export function mountDirectReferrals(host:HTMLElement,summary?:(contest:number,sales:number,paid:number,total:number,waiting:number)=>void){
 const box=el('div','drBox'),tools=el('div','drTools'),info=el('p','drCount'),list=el('div','drList');
 const search=el('input','drSearch'),select=el('select','drFilter');
 search.type='search';search.placeholder='Cari nama';search.setAttribute('aria-label','Cari nama pendaftar');
 select.setAttribute('aria-label','Filter pendaftar');
 for(const [key,label] of Object.entries(filters))select.add(new Option(label,key));
 select.value='all';
 info.setAttribute('role','status');tools.append(search,select);tools.hidden=true;
 box.append(tools,info,list);host.append(box);
 let rows:Entry[]=[],busy=false,loaded=false;
 function draw(){
  const matches=filterReferrals(rows,select.value,search.value);
  info.textContent=!rows.length?'Belum ada yang mendaftar Kontes 50 Juta atau Autojualan lewat rujukanmu.':
    !matches.length?'Tidak ada pendaftar yang cocok.':matches.length.toLocaleString('id-ID')+' orang';
  list.replaceChildren();
  let shown=0;
  function more(){
   for(const row of matches.slice(shown,shown+20)){list.append(person(row));shown++;}
   if(shown<matches.length){
    const next=el('button','drMore','Lihat lainnya');next.type='button';
    next.onclick=()=>{next.remove();more();};list.append(next);
   }
  }
  more();
 }
 search.oninput=select.onchange=draw;
 return async function load(force=false){
  if(busy||(loaded&&!force))return;
  busy=true;loaded=false;tools.hidden=true;list.replaceChildren();info.textContent='Memuat pendaftar…';
  try{
   const res=await fetch('/api/registration/affiliate',{method:'POST',credentials:'same-origin',cache:'no-store',
    headers:{'Content-Type':'application/json'},body:JSON.stringify({view:'direct-network'}),signal:timeoutSignal(10000)});
   const data=await res.json();
   if(!res.ok||!validReferrals(data.network))throw Error('network');
   rows=data.network;
   summary?.(filterReferrals(rows,'contest').length,filterReferrals(rows,'sale').length,filterReferrals(rows,'paid').length,rows.length,filterReferrals(rows,'waiting').length);
   tools.hidden=!rows.length;draw();loaded=true;
  }catch{
   rows=[];tools.hidden=true;list.replaceChildren();
   info.textContent='Pendaftar belum bisa dimuat. Muat ulang atau buka lagi Magic Link dari admin.';
  }finally{busy=false;}
 };
}
