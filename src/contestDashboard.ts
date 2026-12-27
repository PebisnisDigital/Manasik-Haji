import {logoutButton} from './memberLogout.ts';
import {promoChannels,promoTexts,type PromoChannel,type PromoGoal} from './affiliatePromotions.ts';
import {mountContestGroupAccess} from './contestPrivateAccess.ts';
import './contestDashboard.css';

type Summary={
 member_name?:string;referrals:number;paid_referrals:number;contest_invited?:number;
 code:string;coupon:string;link:string;contestLink:string;active:boolean;ready:boolean;
};
const $=(id:string)=>document.getElementById(id)!;
const btn=(id:string)=>$(id) as HTMLButtonElement;
const number=(n?:number)=>typeof n==='number'&&Number.isSafeInteger(n)&&n>=0?n.toLocaleString('id-ID'):'—';
const svg=(d:string)=>'<svg aria-hidden="true" viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="'+d+'"/></svg>';
const clipboard=svg('M9 7h10a2 2 0 0 1 2 2v11H9z M15 4V2H3v13h3');
const chain=svg('M10 13a5 5 0 0 0 7 .2l4-4a5 5 0 0 0-7-7l-2 2 M14 11a5 5 0 0 0-7-.2l-4 4a5 5 0 0 0 7 7l2-2');
const megaphone=svg('M3 9h5l13-6v16L8 14H3z M8 9v5l2 7H6l-2-7');
export function mountContestDashboard(refresh:()=>Promise<void>){
 const body=document.body;
 body.classList.add('contestAffiliateDashboard');
 document.documentElement.removeAttribute('data-hajji-office');
 document.title='Afiliasi Saya — AUTOJUALAN';
 const header=document.querySelector('header')!;
 header.innerHTML='<a class="ajWord" href="/affiliasi">AUTO<span>JUALAN</span></a><nav><a href="/50juta">Kontes 50 Juta</a><div id="ajGroup"></div></nav>';
 mountContestGroupAccess($('ajGroup'));
 $('ajGroup').querySelector('a')!.textContent='Gabung Grup WA';
 header.querySelector('nav')!.append(logoutButton());
 const heading=$('affiliateHeading');
 heading.textContent='Afiliasi Saya';
 $('affiliateOverline').hidden=true;
 const top=document.createElement('div');
 top.className='ajTop';
 heading.before(top);
 top.innerHTML='<div id="ajIntro"><p id="ajName"></p></div><button id="ajRefresh" type="button">'+svg('M21 10a9 9 0 1 0-2 8 M21 4v6h-6')+'Perbarui</button>';
 $('ajIntro').append(heading);
 const data=$('affiliateData'),promotion=$('affiliatePromotion'),buyers=$('affiliateBuyers').parentElement!,wallet=$('affiliateCommission');
 const form=$('editAffiliate'),couponForm=$('editCoupon');
 const group=document.createElement('div');
 group.className='ajBoard';
 // Keep the same authenticated forms, wallet controls and buyer list as Member Area.
 group.innerHTML=`
 <section class="ajStats" aria-label="Hasil promosi">
  <div><span>Pendaftar kontes</span><strong id="ajInvited">—</strong></div>
  <div><span>Daftar AUTOJUALAN</span><strong id="ajCount">—</strong></div>
  <div><span>Sudah bayar</span><strong id="ajPaid">—</strong></div>
 </section>
 <div class="ajSplit">
  <section class="ajCard ajShare">
   <h2>${chain}Link &amp; kode</h2>
   <div class="ajLink"><h3>Link Kontes 50 Juta</h3><div id="ajContest"></div></div>
   <div class="ajLink"><h3>Link afiliasi AUTOJUALAN</h3><div id="ajLink"></div></div>
   <div id="ajCodes">
    <div class="ajCode"><h3>Kode afiliasi</h3><div id="ajAffiliateRow"></div><button id="ajEdit" type="button" aria-expanded="false" aria-controls="editAffiliate">Ubah kode</button></div>
    <div class="ajCode"><h3>Kode kupon</h3><div id="ajCouponRow"></div><button id="ajEditCoupon" type="button" aria-expanded="false" aria-controls="editCoupon">Atur kupon</button></div>
   </div>
   <div id="ajEditors"></div><div id="ajInfo"></div>
  </section>
  <section class="ajCard ajMaterials">
   <h2>${megaphone}Bahan Promosi</h2>
   <div id="ajGoals" role="group" aria-label="Tujuan promosi"><button type="button" id="ajInvite">Ajak ikut kontes</button><button type="button" id="ajSell">Jual AUTOJUALAN</button></div>
   <div id="ajChannels" role="group" aria-label="Media promosi"></div>
   <p id="ajText" aria-live="polite"></p>
   <a id="ajPoster" href="/kontes-media/50-juta.png" download="Kontes-50-Juta.png">Unduh poster kontes</a>
   <div class="ajActions"><button id="ajNext" type="button">Teks lain</button><button type="button" id="ajCopy">${clipboard}Salin promosi</button></div>
  </section>
 </div>
 <details id="ajList" class="ajCard"><summary>Data pendaftar AUTOJUALAN</summary></details>
 <details id="ajWallet" class="ajCard"><summary>Komisi &amp; pencairan</summary></details>`;
 data.prepend(group);
 const feedback=document.createElement('div');feedback.id='ajToast';feedback.setAttribute('role','status');body.append(feedback);
 $('affiliateCount').hidden=true;
 buyers.querySelector('h3')!.hidden=true;
 $('ajList').append(buyers);
 $('ajWallet').append(wallet);
 $('ajInfo').append($('affiliateTerms'),$('affiliateEligibility'));
 $('ajEditors').append(form,couponForm);
 const setupRow=(host:string,value:string,button:HTMLButtonElement,label:string)=>{
  button.type='button';button.innerHTML=clipboard+'<span>Salin</span>';button.setAttribute('aria-label','Salin '+label);button.title='Salin '+label;
  $(host).append($(value),button);
 };
 setupRow('ajContest','kulwaLink',btn('copyKulwa'),'link kontes');
 setupRow('ajLink','affiliateLink',btn('copyLink'),'link afiliasi');
 const copyAffiliate=document.createElement('button');
 setupRow('ajAffiliateRow','affiliateCode',copyAffiliate,'kode afiliasi');
 setupRow('ajCouponRow','couponCode',btn('copyCode'),'kode kupon');
 promotion.hidden=true;
 if(body.classList.contains('affiliateEmbedded')){
  $('ajInfo').append($('ajGroup'));
 }
 form.querySelector('input')!.placeholder='Kode afiliasi baru';
 couponForm.querySelector('input')!.placeholder='Kode kupon baru';
 const toggle=(target:HTMLElement,b:HTMLButtonElement,open:boolean)=>{
  target.hidden=!open;b.setAttribute('aria-expanded',String(open));
  b.textContent=open?'Tutup':target===form?'Ubah kode':'Atur kupon';
 };
 const editors=[ [form,btn('ajEdit')],[couponForm,btn('ajEditCoupon')] ] as const;
 for(const [target,b] of editors)b.onclick=()=>{
  const open=target.hidden;
  for(const [other,button] of editors)toggle(other,button,other===target&&open);
  if(open)target.querySelector('input')!.focus();
 };
 let timer:number|undefined;
 async function copy(value:string,node:HTMLElement){
  if(!value)return;
  try{await navigator.clipboard.writeText(value);feedback.textContent='Berhasil disalin';}
  catch{
   const selection=window.getSelection(),range=document.createRange();
   range.selectNodeContents(node);selection?.removeAllRanges();selection?.addRange(range);
   feedback.textContent='Pilih Salin untuk menyalin teks yang ditandai.';
  }
  clearTimeout(timer);timer=window.setTimeout(()=>{feedback.textContent='';},2600);
 }
 let state:Summary,goal:PromoGoal='contest',channel:PromoChannel='Status WA',index=0;
 const tabs=promoChannels.map(name=>{
  const b=document.createElement('button');b.type='button';b.textContent=name;
  b.onclick=()=>{channel=name;index=0;draw();};$('ajChannels').append(b);return b;
 });
 function draw(){
  const sales=goal==='sales';
  $('ajPoster').hidden=sales;
  btn('ajInvite').setAttribute('aria-pressed',String(!sales));btn('ajSell').setAttribute('aria-pressed',String(sales));
  tabs.forEach((b,i)=>b.setAttribute('aria-pressed',String(promoChannels[i]===channel)));
  const texts=promoTexts(goal,channel,sales?(state.ready?state.link:''):state.contestLink,state.coupon);
  const t=texts[index]??'';
  $('ajText').textContent=t||(!sales?'Link kontes belum aktif. Hubungi admin.':state.active?'Atur kupon dan pilih kupon induk aktif untuk memakai promosi AUTOJUALAN.':'Link afiliasi belum aktif. Hubungi admin.');
  btn('ajNext').textContent=t?'Teks lain · '+(index+1)+'/'+texts.length:'Teks lain';
  btn('ajNext').disabled=texts.length<2;btn('ajCopy').disabled=!t;
  btn('ajCopy').onclick=()=>void copy(t,$('ajText'));
  btn('ajNext').onclick=()=>{index=(index+1)%texts.length;draw();};
 }
 btn('ajInvite').onclick=()=>{goal='contest';index=0;draw();};
 btn('ajSell').onclick=()=>{goal='sales';index=0;draw();};
 btn('ajRefresh').onclick=async()=>{
  const b=btn('ajRefresh');b.disabled=true;b.setAttribute('aria-busy','true');
  try{await refresh();}finally{b.disabled=false;b.removeAttribute('aria-busy');}
 };
 return (a:Summary)=>{
  if(!state&&!a.contestLink&&a.ready)goal='sales';
  state=a;
  $('ajName').textContent=a.member_name||'';
  $('ajInvited').textContent=number(a.contest_invited);$('ajCount').textContent=number(a.referrals);$('ajPaid').textContent=number(a.paid_referrals);
  $('affiliateLink').textContent=a.active?a.link:'Belum aktif';
  copyAffiliate.disabled=!a.active;btn('copyKulwa').disabled=!a.contestLink;
  copyAffiliate.onclick=()=>void copy(a.code,$('affiliateCode'));
  btn('copyCode').onclick=()=>void copy(a.coupon,$('couponCode'));
  btn('copyLink').onclick=()=>void copy(a.link,$('affiliateLink'));
  btn('copyKulwa').onclick=()=>void copy(a.contestLink,$('kulwaLink'));
  for(const [target,b] of editors){b.hidden=!a.active;toggle(target,b,false);}
  if(a.active)$('affiliateNotice').textContent='';
  $('ajWallet').querySelector('summary')!.textContent='Komisi & pencairan · '+$('affiliateEarned').textContent;
  draw();
 };
}
