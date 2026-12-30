import {logoutButton} from './memberLogout.ts';
import {checkCityAccess} from './cityMemberAccess.ts';
import {loadMemberMission,type MissionSnapshot} from './memberMissionState.ts';
import {guide,steps,salesLinks,type SalesAccount} from './memberGuidance.ts';
import {memberHelp,tutorial,type Lesson} from './memberHelp.ts';
import {promoTexts} from './affiliatePromotions.ts';
import {threadsContent} from './memberThreads.ts';
import {timeoutSignal} from './requestTimeout.ts';
import './memberHome.css';

const $=<T extends HTMLElement=HTMLElement>(id:string)=>document.getElementById(id) as T;
const btn=(id:string)=>$<HTMLButtonElement>(id);
const money=(n:number)=>'Rp'+n.toLocaleString('id-ID');
const initial:MissionSnapshot={stage:'checking',codesReady:false,connected:false,campaignApproved:false,published:0,total:0};
export function mountHome(owner:string){
 document.title='Beranda member · Autojualan';
 const home=document.createElement('main');home.id='mh';
 home.innerHTML=`
 <header><div><img src="/brand/autojualan.webp" width="105" height="36" alt="Autojualan"><button id="mhHelp">? &nbsp; Bantuan</button></div></header>
 <div class="mhWrap">
 <div class="mhWelcome"><div><small>MEMBER AREA</small><h1 id="mhName">Selamat datang!</h1></div><a href="/member-area?mode=3d">Kota 3D</a></div>
 <div class="mhLayout">
 <section class="mhMission">
  <div class="mhLine"><strong>Posting otomatis</strong><span id="mhCount"></span></div>
  <progress max="5" value="0" aria-label="Progres posting otomatis"></progress>
  <div aria-live="polite"><h2 id="mhTitle"></h2><p id="mhText"></p></div>
  <button id="mhGo" class="mhYellow"></button>
  <button id="mhDisconnectWa" type="button" hidden>Putuskan koneksi WhatsApp</button>
  <details id="mhSteps"><summary>Lihat 5 langkah</summary><ol></ol></details>
  <div id="mhVideo"></div>
  <button id="mhPhone">Saya hanya punya satu HP →</button>
 </section>
 <section id="mhSales">
  <small>PROMOSI MANUAL</small><h2>Link jualan saya</h2>
  <p id="mhInfo" role="status">Memuat link…</p>
  <div id="mhReady" hidden><p id="mhLink" class="mhUrl"></p>
   <button class="mhYellow" id="mhCopy">Salin link jualan</button>
   <details id="mhSample"><summary>Contoh status siap pakai</summary><p id="mhPromo"></p><button id="mhCopyPromo">Salin teks dan link</button>
   <p>Buka WhatsApp → Pembaruan → Status saya. Pilih ikon pensil, tempel teks dan kirim setelah dicek.</p></details></div>
  <button id="mhRetry" hidden>Muat ulang link</button>
  <a href="/affiliate.html?view=affiliate" id="mhEdit">Atur link dan kupon →</a>
  <div id="mhContest" hidden><h3>Kontes 50 Juta</h3><p>Untuk mengundang peserta gratis.</p><p id="mhInvite" class="mhUrl"></p><button id="mhCopyInvite">Salin undangan kontes</button></div>
 </section>
 </div>
 <section class="mhResults"><h2>Hasil promosi</h2><div>
 <a href="/affiliate.html?view=jaringan">Pendaftar <strong id="mhRefs">—</strong></a>
 <a href="/affiliate.html?view=jaringan">Lunas <strong id="mhPaid">—</strong></a>
 <a href="/affiliate.html?view=commission">Saldo tersedia <strong id="mhSaldo">—</strong></a>
 </div><p>Komisi penjualan tercatat setelah pembayaran yang memenuhi syarat terverifikasi.</p>
 <a href="/affiliate.html?view=commission">Cek komisi dan pencairan →</a></section>
 <nav aria-label="Menu member"><a href="/affiliate.html?view=promosi">Bahan promosi</a><a href="/bankkonten">Bank konten</a><a href="/affiliate.html?view=jaringan">Jaringan saya</a><a href="/member-lite">Materi & bonus</a><button id="mhGroup">Grup WhatsApp</button><button id="mhAccess">Ganti HP</button></nav>
 <button id="mhSupport">Saya butuh bantuan</button>
 <footer></footer></div><output hidden id="mhToast" role="status"></output></main>
 `;
 document.body.append(home);document.getElementById('city-access-screen')!.hidden=true;
 home.querySelector('footer')!.append(logoutButton());
 $('mhSample').append(tutorial('manual'));
 const panel=document.createElement('dialog');panel.id='mhPanel';panel.setAttribute('aria-labelledby','mhPanelTitle');
 panel.innerHTML='<header><strong id="mhPanelTitle">Posting otomatis</strong><button id="mhClose" aria-label="Tutup">×</button></header><div id="mhBody"></div><button id="mhStuck">Saya butuh bantuan</button>';
 document.body.append(panel);
 const activation=threadsContent();
 let cleanup=()=>{},state=initial,epoch=0,saleEpoch=0,noticeTimer=0,checking=false,last=0;
 function showPanel(title:string,content:HTMLElement,clear:()=>void){
  $('mhPanelTitle').textContent=title;$('mhBody').replaceChildren(content);cleanup=clear;
  panel.showModal();panel.scrollTop=0;
 }
 function openAuto(){
  if(panel.open)return;
  showPanel('Posting otomatis',activation.body,activation.clear);
  void activation.refresh();
  if(state.stage==='codes')activation.openCodes();
 }
 panel.onclose=()=>{cleanup();void update();void sales();};
 btn('mhClose').onclick=()=>panel.close();
 btn('mhGroup').onclick=async()=>{
  try{
   const {supportContent}=await import('./memberSupport.ts');
   if(panel.open)return;
   const group=supportContent();showPanel('Grup WhatsApp',group.body,group.clear);void group.refresh();
  }catch{toast('Grup belum dapat dimuat. Coba lagi.');}
 };
 const help=memberHelp(true,topic=>{
  if(panel.open){
   if(['auto','connect','status'].includes(topic)){
    if(activation.body.isConnected)return;
    panel.addEventListener('close',openAuto,{once:true});
    panel.close();return;
   }
   panel.close();
  }
  if(topic==='commission')location.assign('/affiliate.html?view=commission');
  else if(topic==='manual'||topic==='link'){
   $<HTMLDetailsElement>('mhSample').open=topic==='manual';
   $('mhSales').scrollIntoView({block:'start'});
  }else openAuto();
 });
 btn('mhHelp').onclick=btn('mhSupport').onclick=()=>help();
 btn('mhPhone').onclick=()=>help('manual');btn('mhAccess').onclick=()=>help('access');
 btn('mhStuck').onclick=()=>help(state.stage==='active'?'status':state.stage==='codes'?'auto':'connect');
 function toast(text:string){
  const out=$('mhToast');out.textContent=text;out.hidden=false;clearTimeout(noticeTimer);
  noticeTimer=window.setTimeout(()=>out.hidden=true,3500);
 }
 function bindCopy(id:string,from:string,success:string){
  btn(id).onclick=async()=>{
   const node=$(from),text=node.textContent;if(!text)return;
   try{await navigator.clipboard.writeText(text);toast(success);}
   catch{const range=document.createRange();range.selectNodeContents(node);const sel=getSelection();sel?.removeAllRanges();sel?.addRange(range);toast('Pilih Salin pada teks yang ditandai.');}
  };
 }
 bindCopy('mhCopy','mhLink','Link jualan disalin. Tempel di pesan atau status.');
 bindCopy('mhCopyPromo','mhPromo','Teks disalin. Tempel di Status WhatsApp.');
 bindCopy('mhCopyInvite','mhInvite','Link undangan kontes disalin.');
 async function sales(){
  const seq=++saleEpoch;
  try{
   const response=await fetch('/api/registration/affiliate',{method:'POST',credentials:'same-origin',cache:'no-store',headers:{'Content-Type':'application/json'},body:'{}',signal:timeoutSignal(12000)});
   const a:SalesAccount=(await response.json()).affiliate;
   if(seq!==saleEpoch)return;
   if(!response.ok||!a||a.member_id&&a.member_id!==owner)throw Error();
   const {sale,contest,coupon}=salesLinks(a);
   const name=a.member_name?.trim().split(/\s+/)[0];
   $('mhName').textContent=name?'Halo, '+name+'!':'Selamat datang!';
   $('mhInfo').textContent=sale?'Siap dibagikan · Kupon '+coupon+'.':a.eligible&&a.enabled?'Pilih kupon induk aktif di Atur link dan kupon sebelum membagikan link.':'Link belum aktif. Cek kembali status afiliasi.';
   $('mhReady').hidden=!sale;$('mhContest').hidden=!contest;
   $('mhLink').textContent=sale;$('mhInvite').textContent=contest;
   $('mhPromo').textContent=promoTexts('sales','Status WA',sale,coupon)[0]??'';
   $('mhRetry').hidden=true;
   $('mhRefs').textContent=String(a.referrals??'—');$('mhPaid').textContent=String(a.paid_referrals??'—');
   $('mhSaldo').textContent=typeof a.wallet?.available==='number'?money(a.wallet.available):'—';
  }catch{
   if(seq!==saleEpoch)return;
   $('mhInfo').textContent='Link belum bisa diperiksa. Coba muat ulang.';$('mhRetry').hidden=false;
   $('mhReady').hidden=$('mhContest').hidden=true;
   for(const id of ['mhRefs','mhPaid','mhSaldo'])$(id).textContent='—';
  }
 }
 btn('mhRetry').onclick=()=>void sales();
 function draw(s:MissionSnapshot){
  const previous=state.stage;state=s;
  const g=guide(s),unknown=s.stage==='checking'||s.stage==='unavailable';
  const meter=home.querySelector('progress')!;meter.value=g.count;meter.hidden=unknown;
  $('mhCount').textContent=unknown?'':g.count+' / 5 selesai';
  $('mhTitle').textContent=g.title;$('mhText').textContent=g.text;
  btn('mhGo').hidden=!g.action;btn('mhGo').textContent=g.action;
  btn('mhDisconnectWa').hidden=!(s.platform==='whatsapp'&&s.connected);
  $('mhSteps').hidden=unknown;
  $('mhSteps').querySelector('ol')!.replaceChildren(...steps.map((text,i)=>{
   const li=document.createElement('li');li.textContent=(g.done[i]?'✓  ':String(i+1)+'.  ')+text;
   if(g.done[i])li.className='mhDone';return li;
  }));
  const key:Lesson=s.stage==='codes'?'codes':s.stage==='activate'?'activate':s.stage==='active'||s.stage==='complete'?'monitor':'connect';
  if(previous!==s.stage)$('mhVideo').replaceChildren(...(unknown?[]:[tutorial(key)]));
 }
 async function update(){
  const id=++epoch;const snapshot=await loadMemberMission();
  if(id===epoch)draw(snapshot);
 }
 btn('mhDisconnectWa').onclick=async()=>{
  if(panel.open||state.platform!=='whatsapp'||!state.connected)return;
  showPanel('Posting otomatis',activation.body,activation.clear);
  await activation.refresh(false);
  if(panel.open)await activation.disconnectWhatsApp();
 };
 btn('mhGo').onclick=()=>{if(state.stage==='unavailable'){last=0;void verify();}else openAuto();};
 async function verify(){
  if(checking||document.hidden)return;
  checking=true;
  const access=await checkCityAccess();checking=false;
  if(access.status!=='approved'||access.member.id!==owner){
   document.body.hidden=true;
   if(access.status==='unavailable')location.reload();
   else location.replace(access.status==='affiliate_only'?'/affiliasi':'/member-area');
   return;
  }
  if(!panel.open&&Date.now()-last>15000){last=Date.now();void update();void sales();}
 }
 document.addEventListener('visibilitychange',()=>{if(!document.hidden)void verify();});
 window.addEventListener('focus',()=>{if(Date.now()-last>15000)void verify();});
 window.setInterval(()=>void verify(),30000);
 window.addEventListener('pagehide',()=>{document.body.hidden=true;cleanup();});
 draw(initial);last=Date.now();void sales();void update();
 const url=new URL(location.href);
 if(['1','instagram'].includes(url.searchParams.get('aktivasi')??'')){
  url.searchParams.delete('aktivasi');history.replaceState(null,'',url.pathname+url.search+url.hash);openAuto();
 }
}
