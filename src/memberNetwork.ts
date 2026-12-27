import {mountDirectReferrals} from './directReferrals.ts';
import {timeoutSignal} from './requestTimeout.ts';
import './memberNetwork.css';

type Row={name:string;state:'pending'|'reported'|'approved'|'suspended';registered_on:string;onward:number;onward_active:number};
type Network={direct_total:number;direct_paid:number;direct_waiting:number;onward_total:number;onward_active:number;depth_limited:boolean;rows:Row[]};
const pageSize=20;
const label:Record<Row['state'],string>={pending:'Belum bayar',reported:'Perlu verifikasi',approved:'Member aktif',suspended:'Nonaktif'};
const num=(n:number)=>n.toLocaleString('id-ID');
const count=(v:unknown):v is number=>typeof v==='number'&&Number.isSafeInteger(v)&&v>=0;
export function validMemberNetwork(value:unknown):value is Network{
 if(!value||typeof value!=='object')return false;
 const n=value as Network;
 return [n.direct_total,n.direct_paid,n.direct_waiting,n.onward_total,n.onward_active].every(count)&&
 n.direct_paid+n.direct_waiting<=n.direct_total&&n.onward_active<=n.onward_total&&typeof n.depth_limited==='boolean'&&Array.isArray(n.rows)&&n.rows.length<=pageSize&&n.rows.length<=n.direct_total&&
 n.rows.every(r=>typeof r.name==='string'&&r.name.length<=60&&Object.hasOwn(label,r.state)&&/^\d{4}-\d{2}-\d{2}$/.test(r.registered_on)&&count(r.onward)&&count(r.onward_active)&&r.onward_active<=r.onward);
}
const el=<K extends keyof HTMLElementTagNameMap>(tag:K,text?:string,cls?:string)=>{const x=document.createElement(tag);if(text!==undefined)x.textContent=text;if(cls)x.className=cls;return x;};
const button=(text:string,run:()=>void)=>{const b=el('button',text);b.type='button';b.className='network-btn';b.onclick=run;return b;};
const date=(s:string)=>new Intl.DateTimeFormat('id-ID',{dateStyle:'medium',timeZone:'Asia/Jakarta'}).format(new Date(s+'T00:00:00+07:00'));

export function mountMemberNetwork(host:HTMLElement,notice:HTMLElement){
 notice.textContent='';host.hidden=false;host.className='member-network';
 const heading=el('div',undefined,'network-heading');
 heading.append(el('h2','Pendaftar dari link saya'),el('p','Lihat rujukan yang tercatat dari link atau kupon affiliate terakhir yang digunakan saat pendaftaran.'));
 const totals=el('p'),direct=el('div'),more=el('details',undefined,'drOnward');
 const loadDirect=mountDirectReferrals(direct,(contest,sales,paid)=>{
  totals.textContent=num(contest)+' ikut kontes · '+num(sales)+' daftar Autojualan · '+num(paid)+' lunas';
 });
 const reload=button('Muat ulang',()=>void refresh(0));
 const update=button('Muat ulang',()=>{totals.textContent='';void loadDirect(true);});
 heading.append(totals,update);
 const output=el('div',undefined,'network-output');
 more.append(el('summary','Rujukan lanjutan Autojualan'),reload,output);
 host.replaceChildren(heading,direct,more);
 let seq=0,offset=0,busy=false;
 function render(n:Network){
  const summary=el('section',undefined,'network-stat');
  for(const [title,v] of [['Daftar langsung',n.direct_total],['Member aktif',n.direct_paid],['Menunggu bayar / verifikasi',n.direct_waiting],['Rujukan lanjutan',n.onward_total]] as [string,number][]){const tile=el('div');tile.append(el('span',title),el('strong',num(v)));summary.append(tile);}
  output.replaceChildren(summary,el('p','Jaringan lanjutan ditampilkan sebagai jumlah per cabang, bukan data pribadi. Tidak ada komisi dari rujukan bertingkat.','network-note'));
  if(n.depth_limited)output.append(el('p','Ringkasan lanjutan mencakup sampai 20 hubungan rujukan.','network-note'));
  if(!n.rows.length)output.append(el('p',n.direct_total===0?'Belum ada pendaftar yang tercatat dari link atau kupon affiliate kamu.':'Halaman ini kosong. Kembali ke awal untuk melihat data.','network-empty'));
  else{
   const list=el('ul',undefined,'network-tree');
   for(const r of n.rows){
    const item=el('li',undefined,'network-branch'),main=el('article',undefined,'network-member'),top=el('div',undefined,'network-member-header');
    const name=el('strong',r.name||'Pendaftar');const pill=el('span',label[r.state],'network-state');pill.dataset.state=r.state;top.append(name,pill);
    main.append(top,el('small','Daftar '+date(r.registered_on)));
    if(r.onward>0){const children=el('div',undefined,'network-children');children.append(el('span','Rujukan lanjutan'),el('strong',num(r.onward)+' orang · '+num(r.onward_active)+' aktif'));main.append(children);}
    else main.append(el('small','Belum ada rujukan lanjutan'));
    item.append(main);list.append(item);
   }
   output.append(list);
  }
  const nav=el('nav',undefined,'network-pagination');nav.setAttribute('aria-label','Halaman jaringan');
  const prev=button('Sebelumnya',()=>void refresh(Math.max(0,offset-pageSize))),next=button('Berikutnya',()=>void refresh(offset+pageSize));
  prev.disabled=offset===0;next.disabled=offset+pageSize>=n.direct_total;
  nav.append(prev,el('span',n.direct_total?num(offset+1)+'–'+num(Math.min(offset+pageSize,n.direct_total))+' / '+num(n.direct_total):'0 pendaftar'),next);
  if(n.direct_total>pageSize||offset>0)output.append(nav);
 }
 async function refresh(requested:number){
  if(busy)return;busy=true;const id=++seq;reload.disabled=true;
  output.replaceChildren();notice.textContent='Memuat jaringan…';
  try{
   const r=await fetch('/api/registration/affiliate-network',{method:'POST',credentials:'same-origin',cache:'no-store',headers:{'Content-Type':'application/json'},body:JSON.stringify({offset:requested}),signal:timeoutSignal(10000)});
   const d=await r.json();if(id!==seq)return;
   if(!r.ok||!validMemberNetwork(d.network))throw Error(d.error||'Data jaringan belum tersedia.');
   offset=requested;render(d.network);notice.textContent='';
  }catch(e){if(id===seq)notice.textContent=e instanceof Error?e.message:'Jaringan belum tersedia. Coba lagi.';}
  finally{if(id===seq){busy=false;reload.disabled=false;}}
 }
 let started=false;
 more.ontoggle=()=>{if(more.open&&!started){started=true;void refresh(0);}};
 void loadDirect();
}
