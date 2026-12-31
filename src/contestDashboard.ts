import {memberHelp} from './memberHelp.ts';
import {mountContestTransfer} from './contestTransfer.ts';
import {mountDirectReferrals} from './directReferrals.ts';
import {logoutButton} from './memberLogout.ts';
import './contestDashboard.css';
import {mountContestWorkMotion} from './contestWorkMotion.ts';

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
 {id:'link',label:'Link & Komisi',title:'Link & Komisi',icon:'M9 15l6-6M7 10l-3 3a5 5 0 0 0 7 7l3-3M10 7l3-3a5 5 0 0 1 7 7l-3 3'},
 {id:'jaringan',label:'Jaringan',title:'Jaringan saya',icon:'M15.5 7a3.5 3.5 0 1 1-7 0 3.5 3.5 0 1 1 7 0M5 21v-1a7 6 0 0 1 14 0v1M18 5a3 3 0 0 1 0 6M6 5a3 3 0 0 0 0 6M2 18a5 5 0 0 1 3-4M22 18a5 5 0 0 0-3-4'},
 {id:'promosi',label:'Cara Kerja',title:'Cara Kerja',icon:'M9 6h11M9 12h11M9 18h11M4 5v2M4 11v2M4 17v2'},
 {id:'tugas',label:'Tugas',title:'Tugas hari ini',icon:'M9 5H5a2 2 0 0 0-2 2v14h18V7a2 2 0 0 0-2-2h-4M9 3h6v4H9zM7 14l2 2 4-4M14 15h3'}
] as const;
export function isContestSection(hash:string){
 return hash==='#komisi'||pages.some(page=>hash==='#'+page.id);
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
 <section id="aj-link" class="ajScreen" aria-label="Link dan komisi">
  <div class="ajLinks">
   <div class="ajLink"><h2>Link jualan Autojualan</h2><div id="ajLink"></div></div>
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
  <div id="ajWallet" class="ajCard"></div>
 </section>
 <section id="aj-tugas" class="ajScreen" aria-label="Tugas hari ini" hidden>
  <div class="ajCard ajDailyTasks">
   <ol class="ajTaskList">
    <li><span class="ajTaskNum" aria-hidden="true">1</span><div><strong>Buat konten jualan</strong><p>Siapkan konten promosi AUTOJUALAN setiap hari.</p></div></li>
    <li><span class="ajTaskNum" aria-hidden="true">2</span><div><strong>Posting dan bagikan link</strong><p>Promosikan ke Status WA, Threads, atau Instagram.</p></div></li>
    <li><span class="ajTaskNum" aria-hidden="true">3</span><div><strong>Follow up calon pembeli</strong><p>Cek Jaringan dan bantu calon pembeli yang belum bayar.</p></div></li>
   </ol>
  </div>
  <section class="ajCard ajUpgradeOffer" aria-label="Perbandingan Affiliate Gratis dan Autojualan">
   <div class="ajUpgradePitch"><h3>Kalau Sibuk Tapi Pengen Cuan ?</h3><p>Serahkan ke tim AUTOJUALAN saja.<br>biar nanti diurusin semuanya<br>dan tinggal terima komisi saja</p>
    <div class="ajCompare" role="table" aria-label="Perbandingan cara berjualan">
     <div class="ajCompareRow ajCompareHead" role="row"><div role="columnheader">Fitur</div><div role="columnheader">Affiliate<strong id="ajCompareFreeRate">30%</strong></div><div role="columnheader">Affiliate<strong>50%</strong></div></div>
     <div class="ajCompareRow" role="row"><div role="rowheader">Link dan kupon afiliasi</div><div role="cell"><span class="ajCompareMark is-yes" role="img" aria-label="Tersedia">✓</span></div><div role="cell"><span class="ajCompareMark is-yes" role="img" aria-label="Tersedia">✓</span></div></div>
     <div class="ajCompareRow" role="row"><div role="rowheader">Pantau jaringan, komisi &amp; pencairan</div><div role="cell"><span class="ajCompareMark is-yes" role="img" aria-label="Tersedia">✓</span></div><div role="cell"><span class="ajCompareMark is-yes" role="img" aria-label="Tersedia">✓</span></div></div>
     <div class="ajCompareRow" role="row"><div role="rowheader">Konten dibuat oleh tim</div><div role="cell"><span class="ajCompareMark is-no" role="img" aria-label="Tidak tersedia">X</span></div><div role="cell"><span class="ajCompareMark is-yes" role="img" aria-label="Tersedia">✓</span></div></div>
     <div class="ajCompareRow" role="row"><div role="rowheader">Konten terjadwal di Status WA, Threads &amp; Instagram setelah akun diaktifkan</div><div role="cell"><span class="ajCompareMark is-no" role="img" aria-label="Tidak tersedia">X</span></div><div role="cell"><span class="ajCompareMark is-yes" role="img" aria-label="Tersedia">✓</span></div></div>
     <div class="ajCompareRow" role="row"><div role="rowheader">Bank konten promosi</div><div role="cell"><span class="ajCompareMark is-no" role="img" aria-label="Tidak tersedia">X</span></div><div role="cell"><span class="ajCompareMark is-yes" role="img" aria-label="Tersedia">✓</span></div></div>
     <div class="ajCompareRow" role="row"><div role="rowheader">Member Area 3D AUTOJUALAN</div><div role="cell"><span class="ajCompareMark is-no" role="img" aria-label="Tidak tersedia">X</span></div><div role="cell"><span class="ajCompareMark is-yes" role="img" aria-label="Tersedia">✓</span></div></div>
     <div class="ajCompareRow" role="row"><div role="rowheader">Game Manasik Haji 3D</div><div role="cell"><span class="ajCompareMark is-no" role="img" aria-label="Tidak tersedia">X</span></div><div role="cell"><span class="ajCompareMark is-yes" role="img" aria-label="Tersedia">✓</span></div></div>
     <div class="ajCompareRow" role="row"><div role="rowheader">27 e-book bisnis, marketing &amp; AI</div><div role="cell"><span class="ajCompareMark is-no" role="img" aria-label="Tidak tersedia">X</span></div><div role="cell"><span class="ajCompareMark is-yes" role="img" aria-label="Tersedia">✓</span></div></div>
     <div class="ajCompareRow" role="row"><div role="rowheader"><b>8 Bonus Kelas AI</b><ul class="ajCompareClasses"><li>Cek promo resmi ChatGPT Plus</li><li>Bikin karyawan AI dengan ChatGPT</li><li>Bikin web membership &amp; pembayaran otomatis</li><li>AI bantu baca &amp; balas email</li><li>AI bantu ngonten setiap hari</li><li>AI bantu kirim berita harian</li><li>Bikin gambar promosi dengan AI</li><li>Ubah artikel jadi carousel Instagram</li></ul></div><div role="cell"><span class="ajCompareMark is-no" role="img" aria-label="Tidak tersedia">X</span></div><div role="cell"><span class="ajCompareMark is-yes" role="img" aria-label="Tersedia">✓</span></div></div>
     <div class="ajCompareRow" role="row"><div role="rowheader">Komisi penjualan lunas</div><div role="cell"><span class="ajCompareMark is-yes" role="img" aria-label="Tersedia">✓</span></div><div role="cell"><span class="ajCompareMark is-yes" role="img" aria-label="Tersedia">✓</span></div></div>
    </div>
    <a class="ajUpgradeCta" href="https://autojualan.biz.id/" target="_top">UPGRADE KE AUTOJUALAN</a>
   </div>
  </section>
 </section>
 <section id="aj-jaringan" class="ajScreen" aria-label="Jaringan" hidden>
  <div class="ajStats">
   <div><strong id="ajInvited">—</strong><span>Daftar kontes</span></div>
   <div><strong id="ajCount">—</strong><span>Daftar Autojualan</span></div>
   <div><strong id="ajPaid">—</strong><span>Sudah lunas</span></div>
  </div>
  <div id="ajList" class="ajCard"><h2>Pendaftar dari link saya</h2></div>
 </section>
 <section id="aj-promosi" class="ajScreen" aria-label="Cara Kerja" hidden>
  <div id="ajWorkMotion"></div>
  <div class="ajCard" aria-labelledby="ajDailySellingTitle">
   <h2 id="ajDailySellingTitle">Cara Jualan Setiap Hari</h2>
   <ol class="ajTaskList">
    <li><span class="ajTaskNum" aria-hidden="true">1</span><div><strong>Salin link jualan</strong><p>Buka Link &amp; Komisi, lalu salin link AUTOJUALAN milikmu.</p></div></li>
    <li><span class="ajTaskNum" aria-hidden="true">2</span><div><strong>Buat konten promosi</strong><p>Angkat satu manfaat AUTOJUALAN, lalu ajak orang membuka link jualanmu.</p></div></li>
    <li><span class="ajTaskNum" aria-hidden="true">3</span><div><strong>Posting setiap hari</strong><p>Bagikan konten dan link di Status WA, Threads, atau Instagram.</p></div></li>
    <li><span class="ajTaskNum" aria-hidden="true">4</span><div><strong>Follow up calon pembeli</strong><p>Cek Jaringan, jawab pertanyaan, dan bantu yang belum bayar.</p></div></li>
   </ol>
  </div>
 </section>`;
 data.prepend(group);
 const motion=mountContestWorkMotion($('ajWorkMotion'));
 const help=memberHelp(false,topic=>{
  location.hash=topic==='commission'?'komisi':topic==='manual'?'promosi':'link';
  if(topic==='access'){
   const box=document.querySelector<HTMLDetailsElement>('.contestTransfer');
   if(box){box.open=true;window.setTimeout(()=>box.scrollIntoView({block:'center'}),120);}
  }
 });
 const assistance=document.createElement('button');assistance.type='button';assistance.textContent='Bantuan';assistance.id='ajHelp';assistance.onclick=()=>help();$('ajRefresh').before(assistance);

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
  const current=pages.find(page=>location.hash==='#'+page.id)??pages[0]; // #komisi remains a deep link within Link & Komisi
  pages.forEach((page,i)=>{
   const selected=page===current;
   $('aj-'+page.id).hidden=!selected;
   if(selected)links[i].setAttribute('aria-current','page');
   else links[i].removeAttribute('aria-current');
  });
  motion.setVisible(current.id==='promosi');
  $('ajRefresh').hidden=current.id==='tugas';
  if(ready&&current.id==='jaringan'){void network(dirty);dirty=false;}
  heading.textContent=current.title;
  document.title=current.title+' — AUTOJUALAN';
  if(scroll){
   if(location.hash==='#komisi')$('ajWallet').scrollIntoView({block:'start',behavior:'instant'});
   else window.scrollTo({top:0,behavior:'instant'});
  }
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
 btn('ajRefresh').onclick=async()=>{
  const b=btn('ajRefresh');b.disabled=true;b.setAttribute('aria-busy','true');
  try{if(!$('aj-jaringan').hidden)await network(true);else await refresh();}finally{b.disabled=false;b.removeAttribute('aria-busy');}
 };
 return (a:Summary)=>{
  const firstLoad=!ready;
  ready=true;
  if(firstLoad&&location.hash==='#komisi')requestAnimationFrame(()=>{if(location.hash==='#komisi')$('ajWallet').scrollIntoView({block:'start',behavior:'instant'});});
  dirty=$('aj-jaringan').hidden;
  if(!dirty)void network(true);
  $('ajName').textContent=a.member_name||'';
  motion.setRate(a.commission_percent);
  const rate=a.commission_percent;
  $('ajCompareFreeRate').textContent=typeof rate==='number'&&Number.isFinite(rate)?rate.toLocaleString('id-ID')+'%':'—';
  $('ajInvited').textContent=number(a.contest_invited);$('ajCount').textContent=number(a.referrals);$('ajPaid').textContent=number(a.paid_referrals);
  $('affiliateLink').textContent=a.active?a.link:'Belum aktif';
  copyAffiliate.disabled=!a.active;
  copyAffiliate.onclick=()=>void copy(a.code,$('affiliateCode'));
  btn('copyCode').onclick=()=>void copy(a.coupon,$('couponCode'));
  btn('copyLink').disabled=!a.ready;
  $('affiliateLink').textContent=a.ready?a.link:a.active?'Buka Atur kupon dan pilih kupon induk aktif.':'Link jualan belum aktif.';
  btn('copyLink').onclick=()=>void copy(a.link,$('affiliateLink'));
  for(const [target,b] of editors){b.hidden=!a.active;toggle(target,b,false);}
  if(a.active)$('affiliateNotice').textContent='';
  $('affiliateEligibility').hidden=!a.active;
  $('affiliateTerms').hidden=!a.active;
 };
}
