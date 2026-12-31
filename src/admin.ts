import {mountAdminSettings} from './adminSettings.ts';
import {mountFinanceReport} from './financeReport.ts';
import {timeoutSignal} from './requestTimeout.ts';
import {adminPages, resolveAdminRoute} from './adminNavigation.ts';
import {mountSalesDashboard} from './salesDashboard.ts';
import {mountKulwaAdmin} from './kulwaAdmin.ts';
import {mountSocialProofAdmin} from './socialProofAdmin.ts';
import {mountAutojualanAdmin} from './autojualanAdmin.ts';
import {mountReferralAdmin} from './referralAdmin.ts';
import {mountQrisAdmin} from './qrisAdmin.ts';
import {mountTicketAdmin} from './ticketAdmin.ts';
import {useAdminConnection,rest,configured,session,me,signIn,logout,token} from './commercialApi.ts';import {getSummary,getRuns,getProgramSettings,setProgramOpen} from './adminApi.ts';import {complete,rate,pages,type Summary,type AdminRun,type ProgramSetting} from './adminModel.ts';import {levelNumber} from './coreProgress.ts';import {programName} from './certificateModel.ts';import type {Program} from './coreProgress.ts';
const $=<T extends HTMLElement=HTMLElement>(id:string)=>document.getElementById(id) as T;const btn=(id:string)=>$<HTMLButtonElement>(id);const say=(s:string)=>{const notice=$('notice');notice.textContent=s;notice.hidden=!s;};const num=(v:number)=>v.toLocaleString('id-ID');
useAdminConnection();
const financeReport=mountFinanceReport();
const settingsHub=mountAdminSettings(()=>rest('rpc/autojualan_settings_summary_admin',{method:'POST',auth:true,body:{}}));
let referralStarted=false,qrisStarted=false,ticketsLoaded=false;
const proofAdmin=mountSocialProofAdmin(),kulwaAdmin=mountKulwaAdmin(),salesDashboard=mountSalesDashboard();

// Dashboard consumes the same authenticated snapshots already used by Member and Affiliate.
type DashboardAffiliateSnapshot={active:number|null;earned:number|null;paid:number|null;reserved:number|null;available:number|null};
let dashboardTicketReady=false,dashboardAffiliateReady=false,dashboardRefresh=0;
function syncDashboardStatus(){
 const sync=$('lastSync');
 if(dashboardTicketReady&&dashboardAffiliateReady)sync.textContent='Data diperbarui '+new Date().toLocaleString('id-ID',{timeZone:'Asia/Jakarta'})+' WIB';
 else sync.textContent='Data lengkap belum tersedia.';
}
function renderDashboardTickets(loaded:boolean){
 dashboardTicketReady=loaded;
 if(!loaded&&!allowed){btn('reload').disabled=false;}
 syncDashboardStatus();
}
function renderDashboardAffiliate(snapshot?:DashboardAffiliateSnapshot){
 dashboardAffiliateReady=!!snapshot&&Object.values(snapshot).every(v=>typeof v==='number'&&Number.isFinite(v)&&v>=0);
 syncDashboardStatus();
}
const ticketAdmin=mountTicketAdmin(renderDashboardTickets,settingsHub.refresh),qrisAdmin=mountQrisAdmin(),referralAdmin=mountReferralAdmin(renderDashboardAffiliate),autoAdmin=mountAutojualanAdmin();
async function reloadBusiness(){
 if(!allowed)return;
 const request=++dashboardRefresh,e=epoch;
 btn('reload').disabled=true;
 $('lastSync').textContent='Memuat data bisnis…';
 try{await Promise.allSettled([ticketAdmin.refresh(),referralAdmin.refresh(),salesDashboard.refresh()]);}
 finally{if(allowed&&request===dashboardRefresh&&e===epoch){btn('reload').disabled=false;syncDashboardStatus();}}
}
let allowed=false,epoch=0,tableTicket=0,overviewTicket=0,page=0,total=0,filter={search:'',program:'',status:''},settings:ProgramSetting[]=[];

let hostKitGeneration=0,hostKitLoaded=false,hostKitLoading=false;
function stopHostKit(){hostKitGeneration++;hostKitLoaded=false;hostKitLoading=false;const frame=$<HTMLIFrameElement>('hostKitFrame');frame.hidden=true;frame.removeAttribute('srcdoc');frame.src='about:blank';btn('hostKitReload').hidden=true;$('hostKitStatus').textContent='';}
async function startHostKit(force=false){
 if(!allowed||location.hash!=='#materikulwa'||(!force&&(hostKitLoaded||hostKitLoading)))return;
 if(force)stopHostKit();
 const g=++hostKitGeneration;hostKitLoading=true;btn('hostKitReload').hidden=true;const frame=$<HTMLIFrameElement>('hostKitFrame');$('hostKitStatus').textContent='Memuat materi…';
 try{
  const r=await fetch('/api/kulwa?op=host-kit',{headers:{Authorization:'Bearer '+await token()},cache:'no-store'});
  if(!r.ok)throw Error('Materi belum dapat dimuat. Pastikan sesi superadmin aktif.');
  const d=await r.json();if(!allowed||g!==hostKitGeneration||location.hash!=='#materikulwa')return;
  if(typeof d.html!=='string')throw Error('Materi tidak valid.');
  frame.removeAttribute('src');frame.srcdoc=d.html;frame.hidden=false;hostKitLoaded=true;$('hostKitStatus').textContent='';
 }catch(e){if(g===hostKitGeneration){$('hostKitStatus').textContent=e instanceof Error?e.message:'Materi gagal dimuat.';btn('hostKitReload').hidden=false;}}finally{if(g===hostKitGeneration)hostKitLoading=false;}
}
btn('hostKitReload').onclick=()=>void startHostKit(true);
function bonusPageVisible(){return !$('hajji-bonus').hidden||!$('participants').hidden;}
function showAdminPage(){
 const {page,params,nav}=resolveAdminRoute(location.hash);
 for(const p of adminPages)$(p).hidden=p!==page;
 for(const link of document.querySelectorAll<HTMLAnchorElement>('[data-admin-nav]')){
  const active=link.dataset.adminNav===nav;
  if(active)link.setAttribute('aria-current','page');else link.removeAttribute('aria-current');
 }
 for(const link of document.querySelectorAll<HTMLAnchorElement>('[data-member-nav]')){
  if(link.dataset.memberNav===page)link.setAttribute('aria-current','page');else link.removeAttribute('aria-current');
 }
 const section=params.get('section');
 const bankSettings=page==='settings'&&section==='payments';
 const qrisSettings=page==='settings'&&section==='qris';
 const inHub=page==='settings'&&!bankSettings&&!qrisSettings;
 $('settingsMenu').hidden=!inHub;
 $('paymentSettings').hidden=!bankSettings&&!qrisSettings;
 $('paymentHeading').textContent=qrisSettings?'QRIS':'Rekening transfer';
 $('transferPanel').hidden=!bankSettings;
 const qris=$('paymentSettings').querySelector<HTMLDetailsElement>('.payQris')!;
 qris.hidden=!qrisSettings;qris.open=qrisSettings;
 if(allowed&&inHub)settingsHub.show();else settingsHub.hide();
 if(allowed&&qrisSettings&&!qrisStarted){qrisStarted=true;void qrisAdmin.start();}
 if(allowed&&(bankSettings||page==='overview')&&!ticketsLoaded){ticketsLoaded=true;void ticketAdmin.refresh();}
 if(allowed&&(page==='overview'||page==='referrals')&&!referralStarted){referralStarted=true;void referralAdmin.start();}
 if(allowed&&page==='payments')financeReport.start();else financeReport.stop();
 if(allowed&&page==='overview'){salesDashboard.start();}
 if(allowed&&page==='tickets'){ticketsLoaded=true;ticketAdmin.setRouteStatus(params.get('status')??'');}
 if(allowed&&page==='settings'){const modal=params.get('modal');if(modal==='support'||modal==='pricing')ticketAdmin.openRouteModal(modal);}
 if(allowed&&page==='referrals'){const tab=params.get('tab')??'members';if(['command','members','payout','settings'].includes(tab))referralAdmin.setRouteTab(tab,params.get('type')??'',params.get('section')??'',nav==='tickets');}
 if(allowed&&page==='autojualan'){const tab=params.get('tab')??'members';if(['members','content','campaign','calendar','settings'].includes(tab))autoAdmin.setRouteTab(tab,params.get('issues')==='1');void autoAdmin.start();}
 if(allowed&&(page==='hajji-bonus'||page==='participants'))void reload();else if(allowed){overviewTicket++;say('');}
 if(allowed&&page==='social-proof')void proofAdmin.start();
 for(const link of document.querySelectorAll<HTMLAnchorElement>('[data-kulwa-nav]')){
  if(link.dataset.kulwaNav===page)link.setAttribute('aria-current','page');else link.removeAttribute('aria-current');
 }
 if(allowed&&(page==='kulwa-archive'||page==='kulwa-peserta'))void kulwaAdmin.start();
 if(allowed&&page==='materikulwa')void startHostKit();else stopHostKit();
 if(allowed)window.scrollTo({top:0,behavior:'instant'});
}
window.addEventListener('hashchange',showAdminPage);
showAdminPage();
function text(id:string,value:string|number){$(id).textContent=typeof value==='number'?num(value):value;}
function renderSummary(s:Summary){text('participantsCount',s.participants);text('runCount',s.runs);text('activeCount',s.active_7d);text('certCount',s.cert_active);text('certRevoked',num(s.cert_revoked)+' dicabut');text('partnerCount',num(s.partners_active)+' aktif dari '+num(s.partners)+' mitra');for(const p of ['umrah','hajj'] as const){const n=p==='umrah'?s.umrah_runs:s.hajj_runs,d=p==='umrah'?s.umrah_done:s.hajj_done;text(p+'Done',num(d)+' selesai');text(p+'Ratio',num(d)+' / '+num(n)+' sesi · '+rate(d,n)+'%');$<HTMLProgressElement>(p+'Bar').value=rate(d,n);}text('bonusLastSync','Data diperbarui '+new Date().toLocaleString('id-ID',{timeZone:'Asia/Jakarta'})+' WIB');}
function renderRows(rows:AdminRun[]){$('rows').replaceChildren();for(const r of rows){const tr=document.createElement('tr'),name=document.createElement('td'),sub=document.createElement('small');name.textContent=r.name;sub.textContent=r.run_id;name.append(sub);tr.append(name);const done=complete(r),max=r.program==='hajj'?11:4,level=done?max:levelNumber(r.step);for(const v of [programName(r.program),done?'Selesai '+max+'/'+max:'Level '+level+'/'+max+(r.checkpoint?' · '+r.checkpoint+' hitungan':''),r.scope==='direct'?'Langsung':r.scope,new Date(r.updated_at).toLocaleString('id-ID',{timeZone:'Asia/Jakarta'})]){const td=document.createElement('td');td.textContent=v;tr.append(td);}const cert=document.createElement('td');if(r.certificate_active){cert.textContent='Aktif';cert.className='done';}else if(done){const b=document.createElement('button');b.className='secondary';b.textContent='Tinjau & terbitkan';b.onclick=()=>{if(!allowed)return;try{sessionStorage.setItem('umroh-admin-cert-draft',JSON.stringify({name:r.name,program:r.program,source:r.run_id}));}catch{}location.assign('./certificate-admin.html');};cert.append(b);}else cert.textContent='Belum selesai';tr.append(cert);$('rows').append(tr);}if(!rows.length){const tr=document.createElement('tr'),td=document.createElement('td');td.colSpan=6;td.textContent='Tidak ada sesi yang cocok.';tr.append(td);$('rows').append(tr);}}
async function refreshTable(){if(!allowed)return;const key=++tableTicket,sessionEpoch=epoch;btn('prev').disabled=btn('next').disabled=true;text('tableStatus','Memuat…');try{const result=await getRuns(filter.search,filter.program,filter.status,page*25);if(!allowed||key!==tableTicket||sessionEpoch!==epoch)return;total=result.total;if(page>=pages(total)){page=pages(total)-1;return void refreshTable();}renderRows(result.rows);text('tableStatus',num(total)+' sesi ditemukan');text('pageInfo','Halaman '+(page+1)+' / '+pages(total));btn('prev').disabled=page===0;btn('next').disabled=page+1>=pages(total);}catch{if(key===tableTicket&&sessionEpoch===epoch){$('rows').replaceChildren();text('tableStatus','Gagal memuat data. Coba lagi.');text('pageInfo','—');}}}
function renderSettings(){for(const p of ['umrah','hajj'] as const){const suffix=p==='umrah'?'Umrah':'Hajj',row=settings.find(v=>v.program===p),b=btn('toggle'+suffix);text('setting'+suffix,row?(row.new_sessions_open?'Sesi baru dibuka':'Sesi baru dijeda'):'Belum tersedia');b.textContent=row?(row.new_sessions_open?'Jeda sesi baru':'Buka sesi baru'):'—';b.disabled=!row;b.onclick=()=>void change(p);}}
async function change(program:Program){const s=settings.find(v=>v.program===program);if(!allowed||!s)return;const open=!s.new_sessions_open;if(!confirm((open?'Buka':'Jeda')+' sesi baru '+programName(program)+'? Latihan lama tidak berubah.'))return;for(const id of ['toggleUmrah','toggleHajj'])btn(id).disabled=true;const e=epoch;try{const rows=await setProgramOpen(program,open);if(!allowed||e!==epoch)return;if(!rows.length)throw Error('Tidak ada perubahan.');settings=settings.map(v=>v.program===program?rows[0]:v);say('Pengaturan tersimpan.');}catch(err){if(e===epoch)say(err instanceof Error?err.message:'Gagal menyimpan.');}finally{if(allowed&&e===epoch)renderSettings();}}
async function reload(){if(!allowed)return;const t=++overviewTicket,e=epoch;btn('bonusReload').disabled=true;try{const [s,c]=await Promise.all([getSummary(),getProgramSettings()]);if(!allowed||t!==overviewTicket||e!==epoch)return;renderSummary(s);settings=c;renderSettings();say('');}catch{if(e===epoch&&t===overviewTicket&&bonusPageVisible())say('Data bonus game belum dapat dimuat. Coba muat ulang.');}finally{if(e===epoch&&t===overviewTicket)btn('bonusReload').disabled=false;}if(allowed&&e===epoch&&t===overviewTicket&&bonusPageVisible())void refreshTable();}
const memberEntry=btn('enterMemberArea');
async function memberAccess(action:'entry'|'exit'){
 const res=await fetch('/api/registration/admin-'+action,{
  method:'POST',credentials:'same-origin',cache:'no-store',headers:{'Content-Type':'application/json',Authorization:'Bearer '+await token()},body:'{}',signal:timeoutSignal(10000)
 });
 const data=await res.json();
 if(!res.ok||(action==='entry'?data.ok!==true:data.closed!==true))throw Error(data.error||'Akses belum tersedia.');
}
memberEntry.onclick=async()=>{
 if(!allowed||memberEntry.disabled)return;
 const current=epoch;
 memberEntry.disabled=true;memberEntry.textContent='Membuka…';btn('logout').disabled=true;
 try{
  await memberAccess('entry');
  if(allowed&&current===epoch)location.assign('/member-area');
 }catch(e){
  if(current===epoch)say(e instanceof Error?e.message:'Gagal membuka Member Area. Coba lagi.');
 }finally{
  memberEntry.disabled=false;memberEntry.textContent='Area Member';btn('logout').disabled=false;
 }
};
async function load(){settingsHub.hide();referralStarted=qrisStarted=ticketsLoaded=false;memberEntry.hidden=true;financeReport.stop();financeReport.reset();salesDashboard.stop();ticketAdmin.stop();qrisAdmin.stop();referralAdmin.stop();autoAdmin.stop();proofAdmin.stop();kulwaAdmin.stop();stopHostKit();allowed=false;epoch++;$('console').hidden=true;$('loginPanel').hidden=false;btn('logout').hidden=!session();if(!configured){say('Database belum dikonfigurasi.');return;}if(!session()){say('Masuk dengan akun superadmin.');return;}let u;
 try{u=await me();}catch(err){say(err instanceof Error?err.message:'Sesi tidak dapat diverifikasi. Masuk kembali.');return;}
 if(u?.app_metadata?.manasik_superadmin!==true){say('Akses ditolak. Hanya superadmin.');return;}
 allowed=true;memberEntry.hidden=false;$('loginPanel').hidden=true;$('console').hidden=false;btn('logout').hidden=false;
 void ticketAdmin.start(false);showAdminPage();
}
const loginSubmit=btn('loginSubmit');
$<HTMLFormElement>('login').onsubmit=async e=>{
 e.preventDefault();
 if(loginSubmit.disabled)return;
 const f=e.currentTarget as HTMLFormElement,d=new FormData(f);
 loginSubmit.disabled=true;loginSubmit.textContent='Memeriksa…';say('Memeriksa akses…');
 try{
  await signIn(String(d.get('email')).trim(),String(d.get('password')));
  f.reset();await load();
 }catch(err){say(err instanceof Error?err.message:'Login gagal.');}
 finally{loginSubmit.disabled=false;loginSubmit.textContent='Masuk';}
};
btn('logout').onclick=async()=>{const wasAdmin=allowed;settingsHub.hide();memberEntry.hidden=true;financeReport.stop();financeReport.reset();salesDashboard.stop();ticketAdmin.stop();qrisAdmin.stop();referralAdmin.stop();autoAdmin.stop();proofAdmin.stop();kulwaAdmin.stop();stopHostKit();allowed=false;epoch++;$('console').hidden=true;$('rows').replaceChildren();sessionStorage.removeItem('umroh-admin-cert-draft');if(wasAdmin)await memberAccess('exit').catch(()=>{});await logout();await load();};btn('reload').onclick=()=>void reloadBusiness();btn('bonusReload').onclick=()=>void reload();$<HTMLFormElement>('filter').onsubmit=e=>{e.preventDefault();filter={search:$<HTMLInputElement>('search').value,program:$<HTMLSelectElement>('program').value,status:$<HTMLSelectElement>('filterStatus').value};page=0;void refreshTable();};btn('prev').onclick=()=>{if(page>0){page--;void refreshTable();}};btn('next').onclick=()=>{if(page+1<pages(total)){page++;void refreshTable();}};void load().finally(()=>{loginSubmit.disabled=false;});
