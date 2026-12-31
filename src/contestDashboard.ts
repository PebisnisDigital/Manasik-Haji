import {memberHelp} from './memberHelp.ts';
import {mountContestTransfer} from './contestTransfer.ts';
import {mountDirectReferrals} from './directReferrals.ts';
import {logoutButton} from './memberLogout.ts';
import {promoChannels,promoTexts,type PromoChannel} from './affiliatePromotions.ts';
import './contestDashboard.css';

type Summary={
 member_name?:string;referrals:number;paid_referrals:number;contest_invited?:number;
 code:string;coupon:string;link:string;contestLink:string;active:boolean;ready:boolean;commission_percent:number|null;
};
const $=(id:string)=>document.getElementById(id)!;
const btn=(id:string)=>$(id) as HTMLButtonElement;
const number=(n?:number)=>typeof n==='number'&&Number.isSafeInteger(n)&&n>=0?n.toLocaleString('id-ID'):'—';
const svg=(d:string)=>'<svg aria-hidden="true" viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="'+d+'"/></svg>';
const clipboard=svg('M10 8h9a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2h-9a2 2 0 0 1-2-2v-9a2 2 0 0 1 2-2zM15 5V4a2 2 0 0 0-2-2H4a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h1');
const pages=[
 {id:'link',label:'Link',title:'Link saya',icon:'M9 15l6-6M7 10l-3 3a5 5 0 0 0 7 7l3-3M10 7l3-3a5 5 0 0 1 7 7l-3 3'},
 {id:'jaringan',label:'Jaringan',title:'Jaringan saya',icon:'M15.5 7a3.5 3.5 0 1 1-7 0 3.5 3.5 0 1 1 7 0M5 21v-1a7 6 0 0 1 14 0v1M18 5a3 3 0 0 1 0 6M6 5a3 3 0 0 0 0 6M2 18a5 5 0 0 1 3-4M22 18a5 5 0 0 0-3-4'},
 {id:'komisi',label:'Komisi',title:'Komisi saya',icon:'M19 7V4a1 1 0 0 0-1-1L5 5a2 2 0 0 0-2 2v11a3 3 0 0 0 3 3h13a2 2 0 0 0 2-2V9a2 2 0 0 0-2-2H3M21 12h-5a2 2 0 0 0 0 4h5'},
 {id:'promosi',label:'Cara Kerja',title:'Cara Kerja',icon:'M9 6h11M9 12h11M9 18h11M4 5v2M4 11v2M4 17v2'}
] as const;
export function isContestSection(hash:string){
 return pages.some(page=>hash==='#'+page.id);
}
export function mountContestDashboard(refresh:()=>Promise<void>){
 const body=document.body;
 body.classList.add('contestAffiliateDashboard');
 document.documentElement.removeAttribute('data-hajji-office');
 document.title='Afiliasi Saya — AUTOJUALAN';
 const header=document.querySelector('header')!;
 header.innerHTML='<a class="ajWord" href="/50juta" aria-label="Buka Kontes 50 Juta"><span>KONTES</span><strong>50 JUTA</strong></a><div id="ajUpgrade"><a href="https://autojualan.biz.id/" target="_top">UPGRADE</a></div>';
 const logout=logoutButton();logout.textContent='Keluar';logout.setAttribute('aria-label','Keluar akun');header.append(logout);
 const heading=$('affiliateHeading');
 $('affiliateOverline').hidden=true;
 const top=document.createElement('div');
 top.className='ajTop';
 heading.before(top);
 top.innerHTML='<div id="ajIntro"><p id="ajName"></p></div><button id="ajRefresh" type="button" aria-label="Perbarui data" title="Perbarui data">'+svg('M21 10a9 9 0 1 0-2 8 M21 4v6h-6')+'</button>';
 $('ajIntro').append(heading);
 const data=$('affiliateData'),promotion=$('affiliatePromotion'),wallet=$('affiliateCommission');
 const form=$('editAffiliate'),couponForm=$('editCoupon');
 const group=document.createElement('div');
 group.className='ajBoard';
 // Keep the same authenticated forms and wallet controls as Member Area.
 group.innerHTML=`
 <section id="aj-link" class="ajScreen" aria-label="Link dan kode">
  <div class="ajLinks">
   <div class="ajLink"><h2>Link jualan Autojualan</h2><div id="ajLink"></div><a href="#promosi" id="ajSalesText">Lihat contoh status jualan →</a></div>
  </div>
  <div class="ajCard" id="ajCodes">
   <div class="ajCode">
    <div><h3>Kode afiliasi</h3><div id="ajAffiliateRow"></div></div>
    <button id="ajEdit" type="button" aria-expanded="false" aria-controls="editAffiliate">Ubah kode</button>
   </div>
   <div id="ajCodeEditor" class="ajEditor"></div>
   <div class="ajCode">
    <div><h3>Kode kupon</h3><div id="ajCouponRow"></div></div>
    <button id="ajEditCoupon" type="button" aria-expanded="false" aria-controls="editCoupon">Atur kupon</button>
   </div>
   <div id="ajCouponEditor" class="ajEditor"></div>
   <div id="ajInfo"></div>
  </div>
 </section>
 <section id="aj-jaringan" class="ajScreen" aria-label="Jaringan" hidden>
  <div class="ajStats">
   <div><strong id="ajInvited">—</strong><span>Daftar kontes</span></div>
   <div><strong id="ajCount">—</strong><span>Daftar Autojualan</span></div>
   <div><strong id="ajPaid">—</strong><span>Sudah lunas</span></div>
  </div>
  <div id="ajList" class="ajCard"><h2>Pendaftar dari link saya</h2></div>
 </section>
 <section id="aj-komisi" class="ajScreen" aria-label="Komisi dan pencairan" hidden>
  <div id="ajWallet" class="ajCard"></div>
 </section>
 <section id="aj-promosi" class="ajScreen" aria-label="Cara Kerja" hidden>
  <div class="ajCard ajWorkIntro"><h2>Jual AUTOJUALAN</h2><p>Produk yang kamu promosikan adalah AUTOJUALAN. Ikuti langkah ini untuk mendapatkan komisi dari penjualan.</p></div>
  <div class="ajCard ajWorkStep">
   <h2><span class="ajStepNum">1</span>Salin link jualan</h2>
   <p>Buka menu Link, lalu salin link afiliasi AUTOJUALAN milikmu.</p>
   <a class="ajStepLink" href="#link">Buka Link saya →</a>
  </div>
  <div class="ajCard ajMaterials ajWorkStep">
   <h2><span class="ajStepNum">2</span>Salin contoh konten jualan</h2>
   <div id="ajChannels" role="group" aria-label="Media promosi"></div>
   <p id="ajText" aria-live="polite"></p>
   <div class="ajActions"><button id="ajNext" type="button">Teks lain</button><button type="button" id="ajCopy">${clipboard}Salin teks</button></div>
  </div>
  <div class="ajCard ajWorkStep" id="ajPublishStep">
   <h2><span class="ajStepNum">3</span>Posting ke sosmed</h2>
   <p>Bagikan konten beserta link afiliasi kamu.</p>
  </div>
  <div class="ajCard ajWorkStep">
   <h2><span class="ajStepNum">4</span>Ada orang beli AUTOJUALAN</h2>
   <p>Orang klik link kamu, membaca penawaran, daftar, lalu membayar. Cek status pembeli di menu Jaringan.</p>
   <a class="ajStepLink" href="#jaringan">Cek Jaringan →</a>
  </div>
  <div class="ajCard ajWorkStep ajWorkReward">
   <h2><span class="ajStepNum">5</span><span id="ajRewardTitle">Terima komisi</span></h2>
   <p id="ajRewardDetail">Komisi tercatat setelah pembayaran pembeli terverifikasi.</p>
   <p id="ajRewardExample" hidden></p>
   <a class="ajStepLink" href="#komisi">Cek Komisi →</a>
  </div>
 </section>`;
 data.prepend(group);
 const help=memberHelp(false,topic=>{
  location.hash=topic==='commission'?'komisi':topic==='manual'?'promosi':'link';
  if(topic==='access'){
   const box=document.querySelector<HTMLDetailsElement>('.contestTransfer');
   if(box){box.open=true;window.setTimeout(()=>box.scrollIntoView({block:'center'}),120);}
  }
 });
 const assistance=document.createElement('button');assistance.type='button';assistance.textContent='Bantuan';assistance.id='ajHelp';assistance.onclick=()=>help();$('ajRefresh').before(assistance);
 const how=document.createElement('p');how.className='ajHow';$('ajPublishStep').append(how);

 if(location.pathname==='/affiliasi'&&!body.classList.contains('affiliateEmbedded'))mountContestTransfer($('aj-link'));
 const footer=document.createElement('footer');footer.id='ajFooter';
 const nav=document.createElement('nav');nav.setAttribute('aria-label','Menu afiliasi');
 const links=pages.map(page=>{
  const link=document.createElement('a');link.href='#'+page.id;
  link.setAttribute('aria-controls','aj-'+page.id);
  link.innerHTML='<span>'+svg(page.icon)+'</span>'+page.label;
  nav.append(link);return link;
 });
 footer.append(nav);data.append(footer);
 const network=mountDirectReferrals($('ajList'),(contest,sales,paid)=>{
  $('ajInvited').textContent=number(contest);$('ajCount').textContent=number(sales);$('ajPaid').textContent=number(paid);
 });
 let ready=false,dirty=true;
 const showPage=(scroll:boolean)=>{
  if(location.hash!=='#promosi')$('aj-promosi').querySelector('video')?.pause();
  const current=pages.find(page=>location.hash==='#'+page.id)??pages[0];
  pages.forEach((page,i)=>{
   const selected=page===current;
   $('aj-'+page.id).hidden=!selected;
   if(selected)links[i].setAttribute('aria-current','page');
   else links[i].removeAttribute('aria-current');
  });
  $('ajRefresh').hidden=current.id==='komisi';
  if(ready&&current.id==='jaringan'){void network(dirty);dirty=false;}
  heading.textContent=current.title;
  document.title=current.title+' — AUTOJUALAN';
  if(scroll)window.scrollTo({top:0,behavior:'instant'});
 };
 window.addEventListener('hashchange',()=>showPage(true));
 showPage(false);
 const feedback=document.createElement('div');feedback.id='ajToast';feedback.setAttribute('role','status');body.append(feedback);
 $('affiliateCount').hidden=true;

 $('ajWallet').append(wallet);
 $('ajInfo').append($('affiliateTerms'),$('affiliateEligibility'));
 $('ajCodeEditor').append(form);$('ajCouponEditor').append(couponForm);
 const setupRow=(host:string,value:string,button:HTMLButtonElement,label:string)=>{
  button.type='button';button.innerHTML=clipboard+'<span>Salin</span>';button.setAttribute('aria-label','Salin '+label);button.title='Salin '+label;
  $(host).append($(value),button);
 };
 setupRow('ajLink','affiliateLink',btn('copyLink'),'link afiliasi');
 btn('copyLink').querySelector('span')!.textContent='Salin link jualan';
 const copyAffiliate=document.createElement('button');
 setupRow('ajAffiliateRow','affiliateCode',copyAffiliate,'kode afiliasi');
 setupRow('ajCouponRow','couponCode',btn('copyCode'),'kode kupon');
 promotion.hidden=true;
 if(body.classList.contains('affiliateEmbedded')){
  $('aj-link').append($('ajUpgrade'));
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
 let state:Summary,channel:PromoChannel='Status WA',index=0;
 const tabs=promoChannels.map(name=>{
  const b=document.createElement('button');b.type='button';b.textContent=name;
  b.onclick=()=>{channel=name;index=0;draw();};$('ajChannels').append(b);return b;
 });
 function draw(){
  how.textContent=channel==='Status WA'?'Setelah disalin, buka WhatsApp → Pembaruan → Status saya → ikon pensil. Tempel teks, periksa link lalu kirim.':channel==='Threads'?'Buka Threads, buat postingan baru, tempel teks dan periksa sebelum membagikan.':'Tempel teks di grup yang mengizinkan promosi. Cek tujuan sebelum mengirim.';
  tabs.forEach((b,i)=>b.setAttribute('aria-pressed',String(promoChannels[i]===channel)));
  const texts=promoTexts('sales',channel,state.ready?state.link:'',state.coupon);
  const t=texts[index]??'';
  $('ajText').textContent=t||(state.active?'Atur kupon dan pilih kupon induk aktif untuk memakai promosi AUTOJUALAN.':'Link afiliasi belum aktif. Hubungi admin.');
  btn('ajNext').textContent=t?'Teks lain · '+(index+1)+'/'+texts.length:'Teks lain';
  btn('ajNext').disabled=texts.length<2;btn('ajCopy').disabled=!t;
  btn('ajCopy').onclick=()=>void copy(t,$('ajText'));
  btn('ajNext').onclick=()=>{if(texts.length){index=(index+1)%texts.length;draw();}};
 }
 $('ajSalesText').onclick=()=>{index=0;draw();};
 btn('ajRefresh').onclick=async()=>{
  const b=btn('ajRefresh');b.disabled=true;b.setAttribute('aria-busy','true');
  try{if(!$('aj-jaringan').hidden)await network(true);else await refresh();}finally{b.disabled=false;b.removeAttribute('aria-busy');}
 };
 return (a:Summary)=>{
  state=a;ready=true;
  dirty=$('aj-jaringan').hidden;
  if(!dirty)void network(true);
  $('ajName').textContent=a.member_name||'';
  const rate=a.commission_percent;
  const configured=typeof rate==='number'&&Number.isFinite(rate)&&rate>=0&&rate<=100;
  $('ajRewardTitle').textContent=configured?'Terima komisi '+rate.toLocaleString('id-ID')+'%':'Terima komisi';
  $('ajRewardDetail').textContent=configured?'Komisi dihitung dari harga setelah diskon, setelah pembayaran pembeli terverifikasi.':'Komisi mengikuti pengaturan admin setelah pembayaran pembeli terverifikasi.';
  $('ajRewardExample').hidden=!configured||rate===0;
  if(configured&&rate>0){
   const rupiah=(value:number)=>'Rp'+value.toLocaleString('id-ID',{maximumFractionDigits:0});
   $('ajRewardExample').textContent='Contoh: pembelian '+rupiah(100000)+' × '+rate.toLocaleString('id-ID')+'% = '+rupiah(100000*rate/100)+' komisi.';
  }
  $('ajInvited').textContent=number(a.contest_invited);$('ajCount').textContent=number(a.referrals);$('ajPaid').textContent=number(a.paid_referrals);
  $('affiliateLink').textContent=a.active?a.link:'Belum aktif';
  copyAffiliate.disabled=!a.active;
  copyAffiliate.onclick=()=>void copy(a.code,$('affiliateCode'));
  btn('copyCode').onclick=()=>void copy(a.coupon,$('couponCode'));
  btn('copyLink').disabled=!a.ready;
  $('affiliateLink').textContent=a.ready?a.link:a.active?'Buka Atur kupon dan pilih kupon induk aktif.':'Link jualan belum aktif.';
  $('ajSalesText').hidden=!a.ready;
  btn('copyLink').onclick=()=>{index=0;draw();void copy(a.link,$('affiliateLink'));};
  for(const [target,b] of editors){b.hidden=!a.active;toggle(target,b,false);}
  if(a.active)$('affiliateNotice').textContent='';
  $('affiliateEligibility').hidden=!a.active;
  $('affiliateTerms').hidden=!a.active;
  draw();
 };
}
