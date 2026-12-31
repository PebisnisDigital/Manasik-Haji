type Summary = {
 price:number; minutes:number; coupons:number; transfer:boolean; qris:'live'|'off'|'test';
 affiliate:boolean; paid_rate:number; free_rate:number|null; payout:boolean; minimum:number;
 member_group:boolean; contest_group:boolean; automatic:boolean; planner:boolean; proofs:number;
};
type Tone='on'|'off'|'check'|'plain';
type Item={text:string;tone:Tone};
const amount=new Intl.NumberFormat('id-ID',{style:'currency',currency:'IDR',maximumFractionDigits:0});
const money=(n:number)=>amount.format(n);
const item=(text:string,tone:Tone='plain'):Item=>({text,tone});
const group=(ready:boolean)=>ready?item('Link tersimpan','on'):item('Belum diatur','check');

export function settingsIndicators(s:Summary){
 const valid=[s.price,s.minutes,s.coupons,s.paid_rate,s.minimum,s.proofs];
 if(!valid.every(x=>Number.isFinite(x)&&x>=0)||!(s.free_rate===null||Number.isFinite(s.free_rate))||
   ![s.transfer,s.affiliate,s.payout,s.member_group,s.contest_group,s.automatic,s.planner].every(x=>typeof x==='boolean')||
   !['live','off','test'].includes(s.qris))throw Error('Ringkasan tidak lengkap');
 return {
  pricing:item(money(s.price)+' · '+s.minutes+' menit · '+s.coupons+' kupon aktif'),
  transfer:s.transfer?item('Aktif','on'):item('Nonaktif','off'),
  qris:s.qris==='live'?item('Aktif','on'):s.qris==='test'?item('Mode uji','check'):item('Nonaktif','off'),
  commission:s.affiliate?item('Berbayar '+s.paid_rate+'% · Kontes '+(s.free_rate===null?'nonaktif':s.free_rate+'%')):item('Kupon nonaktif','off'),
  payout:s.payout?item('Buka · min. '+money(s.minimum),'on'):item('Ditutup','off'),
  member:group(s.member_group),
  contest:group(s.contest_group),
  posting:item('Otomatis '+(s.automatic?'aktif':'nonaktif')+' · Draf '+(s.planner?'aktif':'nonaktif'),s.automatic?'on':'off'),
  proofs:item(s.proofs+' tayang')
 };
}

export function mountAdminSettings(load:()=>Promise<Summary>){
 const menu=document.getElementById('settingsMenu')!;
 const status=document.getElementById('settingsSync')!;
 const reload=document.getElementById('settingsReload') as HTMLButtonElement;
 const indicators=Array.from(menu.querySelectorAll<HTMLElement>('[data-setting]'));
 let request=0,visible=false;
 function reset(){
  for(const label of indicators){label.textContent='—';delete label.dataset.tone;}
 }
 async function refresh(){
  if(!visible)return;
  const id=++request;
  reload.disabled=true;status.textContent='Memuat…';
  try{
   const data=await load();
   if(id!==request)return;
   const entries=settingsIndicators(data);
   for(const label of indicators){
    const entry=entries[label.dataset.setting as keyof typeof entries];
    label.textContent=entry.text;
    label.dataset.tone=entry.tone;
   }
   status.textContent='Diperbarui '+new Date().toLocaleTimeString('en-GB',{hour:'2-digit',minute:'2-digit',timeZone:'Asia/Jakarta'})+' WIB';
  }catch{
   if(id!==request)return;
   reset();status.textContent='Status belum tersedia. Coba muat ulang.';
  }finally{if(id===request)reload.disabled=false;}
 }
 reload.onclick=()=>void refresh();
 return {
  show(){visible=true;void refresh();},
  refresh,
  hide(){visible=false;request++;reload.disabled=false;status.textContent='';reset();}
 };
}
