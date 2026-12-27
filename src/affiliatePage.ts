import {APP_ORIGIN} from '../server/autojualanDomain.js';
import {checkCityAccess} from './cityMemberAccess.ts';
import {mountContestGroupAccess} from './contestPrivateAccess.ts';
import { timeoutSignal } from './requestTimeout.ts';
import {createPayoutInbox,type PayoutInbox} from './payoutInbox.ts';
import {showPayoutProof} from './payoutProof.ts';
import {mountAffiliateCrm} from './affiliateCrm.ts';
import {mountAffiliateMissions} from './affiliateMissions.ts';
import {mountAffiliateActivation} from './affiliateActivation.ts';
import {mountAffiliateRecovery} from './affiliateRecovery.ts';
import {mountMemberSupportShortcut} from './memberSupport.ts';
import {buyerFollowUpUrl} from './affiliateFollowUp.ts';
import {ADMIN_WHATSAPP} from './registrationHandoff.ts';
type Withdrawal={has_proof?:boolean;id:string;amount:number;status:string;created_at:string;reference:string|null;note:string|null};
type BankProfile={bank:string;holder:string;masked_account:string;updated_at:string};
type Wallet={earned:number;paid:number;reserved:number;available:number;shortfall:number};
type Buyer={id:string;name:string;program:string;status:string;amount:number;commission:number;created:string};
type ParentCoupon={code:string;kind:'fixed'|'percent';value:number;discount:number};
type Referral={contest_enabled?:boolean;contest_code?:string;contest_invited?:number;contest_identity_verified?:boolean;payout_inbox?:PayoutInbox;bank_profile?:BankProfile|null;parent_coupon_code?:string|null;parent_coupons?:ParentCoupon[];coupon_code?:string;member_id?:string;member_name?:string;buyers?:Buyer[];wallet?:Wallet;payout_enabled?:boolean;payout_minimum?:number;can_withdraw?:boolean;withdrawals?:Withdrawal[];code:string;requested:boolean;eligible:boolean;enabled:boolean;discount:number;commission_percent:number|null;referrals:number;paid_referrals:number;earned:number};
const viewMode=location.pathname==='/affiliasi'?'affiliate-free':new URLSearchParams(location.search).get('view'),affiliateOnly=viewMode==='affiliate',affiliateFree=viewMode==='affiliate-free',commissionOnly=viewMode==='commission',networkOnly=viewMode==='jaringan',fullView=!affiliateOnly&&!affiliateFree&&!commissionOnly&&!networkOnly;
const $=(id:string)=>document.getElementById(id)!;const money=(n:number)=>'Rp'+n.toLocaleString('id-ID');
const notice=$('affiliateNotice'),form=$('editAffiliate') as HTMLFormElement,field=$('customCode') as HTMLInputElement,requestButton=$('requestAffiliate') as HTMLButtonElement,copyCode=$('copyCode') as HTMLButtonElement,copyLink=$('copyLink') as HTMLButtonElement;
const couponForm=$('editCoupon') as HTMLFormElement,couponField=$('customCoupon') as HTMLInputElement,wa=$('withdrawWhatsApp') as HTMLAnchorElement;
const parentField=$('parentCoupon') as HTMLSelectElement,parentPreview=$('parentCouponPreview');let parentCoupons:ParentCoupon[]=[];let commissionPercent:number|null=0;let autoCodeLocked=false,codeLocked=false,couponLocked=false;
function previewParent(){const p=parentCoupons.find(c=>c.code===parentField.value);parentPreview.textContent=p?'Potongan '+money(p.discount)+' · '+(commissionPercent===null?'Komisi belum diatur.':'komisi '+commissionPercent+'% dari harga setelah diskon.'):'Pilih kupon induk yang aktif.';}
parentField.onchange=previewParent;
const withdrawForm=$('withdrawForm') as HTMLFormElement;let requestId:string|null=null;let requestPayload='';let walletState:{available:number;min:number;allowed:boolean}|null=null;let submitting=false;
 const commission=$('affiliateCommission');const summary=commission.querySelector('.commissionSummary')!;
 const walletTitle=document.createElement('h2');walletTitle.textContent='Dompet komisi';commission.prepend(walletTitle);
 const openWithdraw=document.createElement('button');openWithdraw.type='button';openWithdraw.className='primary';openWithdraw.textContent='Cairkan komisi';openWithdraw.hidden=true;wa.before(openWithdraw);
 const refreshWallet=document.createElement('button');refreshWallet.type='button';refreshWallet.className='secondary';refreshWallet.textContent='Muat ulang saldo';wa.before(refreshWallet);
 const oldHelp=wa.nextElementSibling;if(oldHelp?.classList.contains('muted'))oldHelp.textContent='Butuh bantuan? Hubungi admin. Jangan kirim PIN atau OTP.';
 wa.textContent='Hubungi admin';wa.className='secondary';
 const walletMessage=document.createElement('p');walletMessage.setAttribute('role','status');walletMessage.setAttribute('aria-live','polite');wa.before(walletMessage);
 const withdrawHeading=document.createElement('h3');withdrawHeading.textContent='Ajukan pencairan';withdrawForm.prepend(withdrawHeading);
 const amountField=withdrawForm.elements.namedItem('amount') as HTMLInputElement;
 const maxButton=document.createElement('button');maxButton.type='button';maxButton.className='secondary';maxButton.textContent='Tarik semua saldo';amountField.parentElement!.after(maxButton);
 const preview=document.createElement('p');preview.className='walletPreview';preview.setAttribute('aria-live','polite');withdrawForm.append(preview);
 const rules=document.createElement('p');rules.className='muted';rules.textContent='Transfer manual oleh admin. Saldo ditahan saat pengajuan tercatat. Jika ditolak sebelum transfer, saldo dikembalikan.';withdrawForm.append(rules);
 const cancel=document.createElement('button');cancel.type='button';cancel.className='secondary';cancel.textContent='Tutup formulir';withdrawForm.append(cancel);
 const withdrawalHistory=$('withdrawHistory');
 const payoutInbox=createPayoutInbox(false,async id=>(await api('affiliate-notification-read',{through_id:id})).payout_inbox,async()=>(await api()).payout_inbox);
 $('affiliateCommission').prepend(payoutInbox.panel);
 let bankProfile:BankProfile|null=null,bankSaving=false;
 const profilePanel=document.createElement('section');profilePanel.className='walletBankProfile';const profileTitle=document.createElement('h3');profileTitle.textContent='Rekening tujuan';const profileInfo=document.createElement('p');const profileEdit=document.createElement('button');profileEdit.type='button';profileEdit.className='secondary';profileEdit.textContent='Simpan rekening';const profileForm=document.createElement('form');profileForm.hidden=true;
 profileForm.innerHTML='<label>Nama bank<input name="bank" minlength="2" maxlength="40" required autocomplete="off"></label><label>Nama pemilik rekening<input name="holder" minlength="2" maxlength="80" required autocomplete="off"></label><label>Nomor rekening<input name="account" inputmode="numeric" pattern="[0-9]{5,30}" required autocomplete="off"></label><button class="primary">Simpan rekening tujuan</button>';
 const profileCancel=document.createElement('button');profileCancel.type='button';profileCancel.className='secondary';profileCancel.textContent='Batal';profileForm.append(profileCancel);profilePanel.append(profileTitle,profileInfo,profileEdit,profileForm);withdrawForm.before(profilePanel);
 const savedChoice=document.createElement('label');const savedCheck=document.createElement('input');savedCheck.type='checkbox';const savedLabel=document.createElement('span');savedChoice.append(savedCheck,savedLabel);savedChoice.hidden=true;withdrawHeading.after(savedChoice);
 const bankFields=['bank','holder','account'].map(name=>withdrawForm.elements.namedItem(name) as HTMLInputElement);
 function syncBankChoice(){const use=!!bankProfile&&savedCheck.checked;savedChoice.hidden=!bankProfile;for(const f of bankFields){f.disabled=use;f.parentElement!.hidden=use;}savedLabel.textContent=bankProfile?'Gunakan rekening tersimpan: '+bankProfile.bank+' '+bankProfile.masked_account+' · '+bankProfile.holder:'';}
 savedCheck.onchange=syncBankChoice;
 profileEdit.onclick=()=>{if(submitting||requestId)return;profileForm.hidden=false;profileEdit.hidden=true;const fields=profileForm.elements; (fields.namedItem('bank') as HTMLInputElement).value=bankProfile?.bank??'';(fields.namedItem('holder') as HTMLInputElement).value=bankProfile?.holder??'';(fields.namedItem('account') as HTMLInputElement).value='';};
 profileCancel.onclick=()=>{if(bankSaving)return;profileForm.reset();profileForm.hidden=true;profileEdit.hidden=false;};
 profileForm.onsubmit=async e=>{e.preventDefault();if(bankSaving||submitting||requestId)return;const f=new FormData(profileForm);const data={bank:String(f.get('bank')).trim(),holder:String(f.get('holder')).trim(),account:String(f.get('account')).trim()};if(!/^\d{5,30}$/.test(data.account)||data.bank.length<2||data.holder.length<2){walletMessage.textContent='Periksa rekening tujuan.';return;}if(!confirm('Simpan rekening '+data.bank+' • '+data.account+' atas nama '+data.holder+'? Pengajuan sebelumnya tidak berubah.'))return;const btn=profileForm.querySelector('button.primary') as HTMLButtonElement;bankSaving=true;btn.disabled=profileCancel.disabled=true;try{const result=await api('affiliate-bank-save',data);profileForm.reset();profileForm.hidden=true;profileEdit.hidden=false;render(result);walletMessage.textContent='Rekening tujuan tersimpan.';}catch(e){walletMessage.textContent=e instanceof Error?e.message:'Gagal menyimpan rekening.';}finally{bankSaving=false;btn.disabled=profileCancel.disabled=false;}};

 const css=document.createElement('style');css.textContent=`
 #affiliateCommission{min-width:0}#affiliateCommission [hidden]{display:none!important}
 #affiliateCommission .commissionSummary{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px}
 #affiliateCommission .commissionSummary article{min-width:0;border:1px solid #b99a5455;border-radius:12px;padding:14px}
 #affiliateCommission .commissionSummary article:nth-child(2){grid-column:1/-1;grid-row:1;border-color:#d6b66c;background:#b99a5410}
 #affiliateCommission .commissionSummary strong{display:block;font-size:clamp(18px,4vw,27px);overflow-wrap:anywhere;color:#e4c580}
 #affiliateCommission #withdrawForm{display:grid;gap:10px;padding:14px;margin:16px 0;border:1px solid #b99a5455;border-radius:12px}
 #affiliateCommission #withdrawForm input:not([type=checkbox]),#affiliateCommission .walletBankProfile input{width:100%;box-sizing:border-box;min-width:0}#affiliateCommission .walletBankProfile{padding:14px;border:1px solid #b99a5455;border-radius:12px;margin:14px 0}#affiliateCommission .walletBankProfile form{display:grid;gap:10px}#affiliateCommission #withdrawForm label:has(input[type=checkbox]){display:flex;align-items:center;gap:8px}
 #affiliateCommission #withdrawHistory article{padding:12px 0;border-bottom:1px solid #b99a5444}
 #affiliateCommission #withdrawHistory article p{margin:4px 0}#affiliateCommission .walletPreview{border:1px solid #b99a5455;border-radius:8px;padding:10px}
 #affiliateCommission>button,#affiliateCommission>a{margin:5px 0}
 `;document.head.append(css);summary.setAttribute('aria-label','Ringkasan saldo komisi');
 function updatePreview(){const n=Number(amountField.value),w=walletState;preview.textContent=w&&Number.isSafeInteger(n)&&n>=w.min&&n<=w.available?'Nominal: '+money(n)+' · Sisa saldo: '+money(w.available-n):'Masukkan nominal antara minimum dan saldo tersedia.';}
 amountField.oninput=updatePreview;maxButton.onclick=()=>{if(walletState){amountField.value=String(walletState.available);updatePreview();}};
 openWithdraw.onclick=()=>{if(!walletState?.allowed)return;withdrawForm.hidden=false;openWithdraw.hidden=true;updatePreview();amountField.focus();};
 cancel.onclick=()=>{if(submitting)return;withdrawForm.hidden=true;openWithdraw.hidden=!walletState?.allowed;};
 refreshWallet.onclick=async()=>{if(submitting)return;refreshWallet.disabled=true;try{render(await api());walletMessage.textContent='Saldo diperbarui.';}catch(e){walletMessage.textContent=e instanceof Error?e.message:'Saldo belum dapat diperbarui.';}finally{refreshWallet.disabled=false;}};
const statusLabel:Record<string,string>={pending:'Menunggu admin',processing:'Sedang diproses',paid:'Dibayar',rejected:'Ditolak'};
async function api(op='affiliate',data:object={}){const res=await fetch('/api/registration/'+op,{method:'POST',credentials:'same-origin',cache:'no-store',headers:{'Content-Type':'application/json'},body:JSON.stringify(data),signal:timeoutSignal(12000)});const d=await res.json();if(!res.ok||!d.affiliate)throw Error(d.error||'Akses belum aktif. Masuk dari browser saat mendaftar atau hubungi admin.');return d.affiliate as Referral;}
async function copy(s:string){try{await navigator.clipboard.writeText(s);notice.textContent='Disalin.';}catch{notice.textContent='Salin secara manual: '+s;}}
async function followUp(b:Buyer,button:HTMLButtonElement,row:HTMLElement){
 if(button.disabled)return;
 const tab=window.open('about:blank','_blank');if(tab)tab.opener=null;
 button.disabled=true;button.textContent='Memeriksa…';
 try{
  const res=await fetch('/api/registration/affiliate-follow-up',{method:'POST',credentials:'same-origin',cache:'no-store',headers:{'Content-Type':'application/json'},body:JSON.stringify({buyer_id:b.id}),signal:timeoutSignal(9000)});
  const d=await res.json();if(!res.ok||!d.follow_up)throw Error(d.error||'Follow up belum tersedia.');
  const url=buyerFollowUpUrl(d.follow_up);
  if(tab&&!tab.closed){tab.location.replace(url);notice.textContent='Chat WhatsApp disiapkan. Periksa pesan lalu tekan Kirim.';}
  else{row.querySelector('.affiliateFollowUpLink')?.remove();const link=document.createElement('a');link.className='affiliateFollowUp affiliateFollowUpLink';link.href=url;link.target='_blank';link.rel='noopener noreferrer';link.textContent='Buka Chat WhatsApp';row.append(link);notice.textContent='Klik Buka Chat WhatsApp untuk melanjutkan.';}
 }catch(e){tab?.close();notice.textContent=e instanceof Error?e.message:'Follow up belum tersedia.';const msg=document.createElement('p');msg.className='muted affiliateFollowUpError';msg.textContent=notice.textContent;row.querySelector('.affiliateFollowUpError')?.remove();row.append(msg);}
 finally{button.disabled=false;button.textContent='Follow Up WhatsApp';}
}
const personal=(code?:string|null)=>Boolean(code&&!code.startsWith('HJ-'));
const crmAnchor=$('affiliateBuyers').parentElement!;crmAnchor.classList.add('crmLegacyBuyers');const crm=fullView?mountAffiliateCrm(crmAnchor):null;if(!fullView&&!affiliateFree)crmAnchor.hidden=true;const crmCss=document.createElement('style');crmCss.textContent='.crmLegacyBuyers[hidden]{display:none!important}';document.head.append(crmCss);
const overview=document.createElement('section');overview.className='affiliateSetting';overview.id='affiliateOverview';if(fullView)$('affiliatePromotion').prepend(overview);const missions=fullView?mountAffiliateMissions(overview):null;const activation=fullView?mountAffiliateActivation(overview):null;const recovery=fullView?mountAffiliateRecovery(overview):null;
const overviewStyle=document.createElement('style');overviewStyle.textContent='body.affiliateDashboard #affiliateOverview .affMetrics{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:7px}body.affiliateDashboard #affiliateOverview .affMetric{display:grid;gap:4px;padding:9px;border:1px solid #b99a5466;border-radius:9px;min-width:0}body.affiliateDashboard #affiliateOverview .affMetric strong{font-size:17px;overflow-wrap:anywhere}body.affiliateDashboard #affiliateOverview .affMetric small{font-size:11px;line-height:1.3}body.affiliateDashboard .affBuyerControls{display:grid;gap:7px;margin:8px 0}body.affiliateDashboard .affBuyerControls :is(input,select){width:100%;min-width:0;box-sizing:border-box}body.affiliateDashboard #affiliateOverview .affSetup{display:grid;gap:5px;font-size:12px;line-height:1.4}body.affiliateDashboard #affiliateOverview button{min-height:38px;width:100%}';document.head.append(overviewStyle);
type Traffic={game_visits:number;kulwa_visits:number};let personalTraffic:Traffic|null=null,trafficEpoch=0,latestUnconverted:number|null=null;
function renderOverview(a:Referral,unconverted:number|null=null){
 latestUnconverted=unconverted;
 overview.replaceChildren();const heading=document.createElement('h3');heading.textContent='Performa jualan';overview.append(heading);
 const grid=document.createElement('div');grid.className='affMetrics';
 for(const [label,value] of [['Referral game',String(a.referrals)],['Lunas',String(a.paid_referrals)],['KULWA belum checkout',unconverted===null?'—':String(unconverted)],['Kunjungan game · 30 hari',personalTraffic?String(personalTraffic.game_visits):'—'],['Kunjungan KULWA · 30 hari',personalTraffic?String(personalTraffic.kulwa_visits):'—'],['Konversi game',a.referrals?(100*a.paid_referrals/a.referrals).toFixed(1)+'%':'—']]){
  const card=document.createElement('div');card.className='affMetric';const l=document.createElement('small'),v=document.createElement('strong');l.textContent=label;v.textContent=value;card.append(l,v);grid.append(card);
 }overview.append(grid);const note=document.createElement('small');note.textContent=personalTraffic?'Estimasi kunjungan 30 hari sejak tracking aktif; konversi game dihitung dari seluruh riwayat pendaftaran.':'Statistik kunjungan belum tersedia.';overview.append(note);
 if(a.eligible&&a.enabled){const setup=document.createElement('div');setup.className='affSetup';const code=personal(a.code),coupon=personal(a.coupon_code??a.code),parent=Boolean(a.parent_coupon_code&&a.parent_coupons?.some(p=>p.code===a.parent_coupon_code));const h=document.createElement('strong');h.textContent='Persiapan jualan · '+[code,coupon,parent].filter(Boolean).length+'/3';setup.append(h);for(const [ok,label] of [[code,'Kode affiliate pribadi'],[coupon,'Kode kupon pribadi'],[parent,'Kupon induk aktif']] as [boolean,string][]){const line=document.createElement('span');line.textContent=(ok?'✓ ':'○ ')+label;setup.append(line);}
 if(!code||!coupon||!parent){const b=document.createElement('button');b.type='button';b.className='secondary';b.textContent='Lengkapi kode';b.onclick=()=>{const target=!code?field:!coupon?couponField:parentField;target.closest('.affiliateSetting')?.scrollIntoView({block:'start'});if(!target.disabled)target.focus();};setup.append(b);}overview.append(setup);}
}
let buyerFilter='all',buyerSearch='';
type KulwaParticipant={id:string;name:string;created:string;game_id:string|null;status:string;amount:number|null;access_suspended:boolean};
function renderBuyers(a:Referral,participants:KulwaParticipant[]=[],unconverted:number|null=null){
 const active=a.eligible&&a.enabled,buyers=$('affiliateBuyers'),items=a.buyers??[],existing=new Set(items.map(b=>b.id)),kulwaByGame=new Map(participants.filter(p=>p.game_id).map(p=>[p.game_id!,p]));
 buyers.replaceChildren();$('affiliateCount').textContent=a.referrals+' referral game · '+a.paid_referrals+' lunas'+(unconverted===null?'':' · '+unconverted+' KULWA belum checkout');if(!affiliateFree)renderOverview(a,unconverted);
 const entries:[string,HTMLElement,string,string][]=[];
 function make(name:string,detail:string,created:string,category:string){const row=document.createElement('article');row.className='affiliateBuyer';const heading=document.createElement('strong');heading.textContent=name;const p=document.createElement('p');p.textContent=detail;const date=document.createElement('small');date.textContent=new Date(created).toLocaleDateString('id-ID',{timeZone:'Asia/Jakarta'});row.append(heading,p,date);entries.push([created,row,category,name]);return row;}
 for(const b of items){const lead=kulwaByGame.get(b.id),row=make(b.name,(affiliateFree?'AUTOJUALAN · ':lead?'KULWA → Game · ':'Game · ')+(lead?.access_suspended?'Akses nonaktif':b.status==='approved'?'Lunas':b.status==='reported'?'Menunggu verifikasi pembayaran':'Belum bayar')+' · '+money(b.amount),b.created,lead?.access_suspended?'inactive':b.status==='approved'?'paid':'unpaid');if(b.status==='approved'){const commission=document.createElement('small');commission.textContent='Komisi: '+money(b.commission);commission.style.display='block';row.append(commission);}if(!affiliateFree&&active&&b.status==='pending'&&!lead?.access_suspended){const follow=document.createElement('button');follow.type='button';follow.className='affiliateFollowUp';follow.textContent='Follow Up WhatsApp';follow.onclick=()=>void followUp(b,follow,row);row.append(follow);}}
 for(const p of participants){if(p.game_id&&existing.has(p.game_id))continue;make(p.name,!p.game_id?'Peserta KULWA · Belum checkout':'KULWA → Game · '+(p.access_suspended?'Akses nonaktif':p.status==='approved'?'Lunas':p.status==='reported'?'Menunggu verifikasi pembayaran':'Belum bayar')+(p.amount===null?'':' · '+money(p.amount)),p.created,!p.game_id?'kulwa':p.access_suspended?'inactive':p.status==='approved'?'paid':'unpaid');}
 entries.sort((x,y)=>Date.parse(y[0])-Date.parse(x[0]));
 const controls=document.createElement('div');controls.className='affBuyerControls';const search=document.createElement('input');search.type='search';search.placeholder='Cari nama';search.setAttribute('aria-label','Cari pembeli');search.value=buyerSearch;const filter=document.createElement('select');filter.setAttribute('aria-label','Filter pembeli');for(const [v,l] of [['all','Semua peserta'],['kulwa','KULWA belum checkout'],['unpaid','Game belum lunas'],['paid','Lunas'],['inactive','Akses nonaktif']])filter.add(new Option(l,v));filter.value=buyerFilter;controls.append(search,filter);buyers.append(controls);
 const results=document.createElement('div');buyers.append(results);function draw(){results.replaceChildren();for(const [,row,category,name] of entries){if((buyerFilter==='all'||buyerFilter===category)&&name.toLowerCase().includes(buyerSearch.trim().toLowerCase()))results.append(row);}if(!results.children.length)results.textContent='Tidak ada data yang sesuai.';}search.oninput=()=>{buyerSearch=search.value;draw();};filter.onchange=()=>{buyerFilter=filter.value;draw();};draw();
}
function renderContestInvite(a:Referral){
 const button=$('copyKulwa') as HTMLButtonElement;
 const code=typeof a.contest_code==='string'?a.contest_code:'';
 const valid=a.contest_enabled===true&&/^[a-z0-9][a-z0-9-]{2,29}$/i.test(code);
 const url=valid?APP_ORIGIN+'/50juta/'+encodeURIComponent(code.toUpperCase()):'';
 $('kulwaLink').textContent=valid?url:'Belum aktif';button.disabled=!valid;
 button.onclick=()=>{if(valid)void copy(url);};
 const count=$('contestInvited');
 const invited=a.contest_invited;
 count.hidden=!(typeof invited==='number'&&Number.isSafeInteger(invited)&&invited>=0);
 count.textContent=count.hidden?'':'Pendaftar melalui link kontes: '+invited;
}

/** Free contest participants receive only public promotional assets and their own
 * server-issued links, never the paid members' Bank Konten or automation APIs. */
function renderContestPromotion(a:Referral,active:boolean,paidLink:string,paidReady:boolean){
 if(!affiliateFree)return;
 let section=document.getElementById('contestPromoMaterials');
 if(!section){
  section=document.createElement('section');section.id='contestPromoMaterials';section.className='affiliateSetting';
  crmAnchor.before(section);
 }
 section.replaceChildren();
 const make=<K extends keyof HTMLElementTagNameMap>(tag:K,value='')=>{const n=document.createElement(tag);n.textContent=value;return n;};
 const title=make('h2','Bahan Promosi');section.append(title,make('p','Pilih konten, salin, lalu posting ke Status WA, grup atau Threads.'));
 const status=make('p');status.className='contestCopyStatus';status.setAttribute('role','status');status.setAttribute('aria-live','polite');section.append(status);
 const promoCode=typeof a.contest_code==='string'?a.contest_code:'';
 const contestReady=active&&a.contest_enabled===true&&/^[a-z0-9][a-z0-9-]{2,29}$/i.test(promoCode);
 const contestLink=contestReady?APP_ORIGIN+'/50juta/'+encodeURIComponent(promoCode.toUpperCase()):'';
 const groups=[
  {heading:'Ajak ikut Kontes 50 Juta',link:contestLink,ready:contestReady,items:[
   ['Status WA','Pengen mulai belajar bisnis online tapi bingung mau jual apa? Yuk ikut Kontes 50 Juta. Belajar affiliate dari nol, langsung praktek. Daftarnya gratis.'],
   ['Threads','Kalau ada tempat belajar jualan online tanpa harus punya produk sendiri, kamu mau coba nggak? Ada Kontes 50 Juta, belajar promosi bareng. Gratis ikut.'],
   ['Grup WhatsApp','Buat yang lagi cari kesibukan produktif dari HP, yuk belajar affiliate bareng di Kontes 50 Juta. Kita praktek promosi AUTOJUALAN dan belajar cara mendapatkan komisi dari penjualan.']
  ]},
  {heading:'Promosikan AUTOJUALAN',link:paidLink,ready:active&&paidReady,items:[
   ['Status WA','Punya WhatsApp tapi belum tahu cara memanfaatkannya buat bisnis? AUTOJUALAN adalah program affiliate dengan bantuan tim dalam menyiapkan konten dan penjualan. Cek cara kerjanya.'],
   ['Threads','Banyak orang pengen mulai affiliate, tapi mentok di waktu buat konten. Di AUTOJUALAN, tim membantu proses konten dan closing. Penasaran cara kerjanya?'],
   ['Grup WhatsApp','Kalau ingin mulai mengenal bisnis affiliate, ada AUTOJUALAN. Siapkan akun yang didukung, tim bantu konten dan penjualan. Komisi mengikuti penjualan yang terverifikasi. Lihat programnya di sini.']
  ]}
 ];
 for(const g of groups){
  const group=make('div');group.className='contestPromoGroup';group.append(make('h3',g.heading));
  if(!g.ready)group.append(make('p',g===groups[0]?'Link kontes belum aktif. Hubungi admin.':'Aktifkan kupon induk sebelum membagikan promosi AUTOJUALAN.'));
  for(const [channel,body] of g.items){
   const card=make('article');card.className='contestPromoCard';card.append(make('strong',channel));
   const caption=body+(g.ready?'\n\n'+g.link+'\n(Link affiliate saya)':'');
   const preview=make('p',caption);preview.className='contestPromoCaption';
   const button=make('button','Salin bahan promosi');button.type='button';button.className='primary';button.disabled=!g.ready;
   button.onclick=async()=>{
    try{await navigator.clipboard.writeText(caption);status.textContent='Bahan promosi disalin beserta link kamu.';button.textContent='Disalin!';window.setTimeout(()=>{if(button.isConnected)button.textContent='Salin bahan promosi';},1600);}
    catch{const sel=window.getSelection();const range=document.createRange();range.selectNodeContents(preview);sel?.removeAllRanges();sel?.addRange(range);status.textContent='Teks dipilih. Salin secara manual.';}
   };
   card.append(preview,button);group.append(card);
  }
  if(g===groups[0]){
   const poster=make('a','Unduh poster Kontes 50 Juta');poster.href='/kontes-media/50-juta.png';poster.download='Kontes-50-Juta.png';poster.className='contestPosterDownload';group.append(poster);
  }
  section.append(group);
 }
}
function mountContestDashboardStyle(){
 const s=document.createElement('style');s.textContent=`
 body.contestAffiliateDashboard{background:#101010;color:#f7f7f7;min-height:100dvh}
 body.contestAffiliateDashboard header{background:#080808;color:#fff;border-bottom:1px solid #303030}
 body.contestAffiliateDashboard header .brand span,body.contestAffiliateDashboard #affiliateOverline{color:#ffea00}
 body.contestAffiliateDashboard main.panel.login{width:min(760px,calc(100% - 24px));max-width:none;margin:24px auto;background:#181818;color:#fff;border:1px solid #393939;box-shadow:none;border-radius:12px;padding:clamp(14px,3vw,26px)}
 body.contestAffiliateDashboard.affiliateEmbedded header{display:none!important}
 body.contestAffiliateDashboard.affiliateEmbedded main.panel.login{width:100%;margin:0;border:0;border-radius:0;box-shadow:none;padding:clamp(10px,3vw,20px)}
 body.contestAffiliateDashboard #affiliateHeading{font-size:clamp(29px,5vw,40px)}
 body.contestAffiliateDashboard #affiliateNotice,body.contestAffiliateDashboard .muted,body.contestAffiliateDashboard #affiliateTerms{color:#d1d1d1}
 body.contestAffiliateDashboard #affiliatePromotion>.affiliateSetting{border-color:#393939;padding:16px 0}
 body.contestAffiliateDashboard #affiliatePromotion :is(label,h3),body.contestAffiliateDashboard .affiliateCount,body.contestAffiliateDashboard .affiliateCodeValue{color:#fff}
 body.contestAffiliateDashboard #affiliatePromotion .affiliateLinkValue{color:#ffea00;background:#111;border-color:#454545;font-size:14px}
 body.contestAffiliateDashboard #affiliatePromotion :is(input,select){background:#fff;border:1px solid #b5b5b5;color:#111;font-size:16px}
 body.contestAffiliateDashboard #affiliatePromotion button{min-height:44px;font-size:14px;border-color:#ffea00}
 body.contestAffiliateDashboard #affiliatePromotion button.primary{background:#ffea00;color:#111;font-weight:800}
 body.contestAffiliateDashboard #affiliatePromotion button.secondary{color:#fff;background:#252525;border-color:#555}
 body.contestAffiliateDashboard #affiliatePromotion button:disabled{opacity:.55}
 body.contestAffiliateDashboard #contestPromoMaterials{display:grid;gap:12px}
 body.contestAffiliateDashboard #contestPromoMaterials h2{margin:0;font-size:24px}
 body.contestAffiliateDashboard .contestPromoGroup{display:grid;gap:10px;margin-top:8px}
 body.contestAffiliateDashboard .contestPromoGroup>h3{font-size:17px!important}
 body.contestAffiliateDashboard .contestPromoCard{display:grid;gap:10px;border:1px solid #424242;padding:14px;border-radius:8px;background:#202020;min-width:0}
 body.contestAffiliateDashboard .contestPromoCard strong{color:#ffea00;font-size:14px}
 body.contestAffiliateDashboard .contestPromoCaption{white-space:pre-wrap;overflow-wrap:anywhere;font-size:14px;line-height:1.55;user-select:text}
 body.contestAffiliateDashboard .contestPosterDownload{padding:12px;border:1px solid #555;border-radius:7px;color:#ffea00;font-weight:700;text-align:center;text-decoration:none}
 body.contestAffiliateDashboard .contestCopyStatus:empty{display:none}
 body.contestAffiliateDashboard #affiliateCommission .commissionSummary article{background:#202020;border-color:#444}
 body.contestAffiliateDashboard #affiliateCommission .commissionSummary :is(span,small){color:#ccc}
 body.contestAffiliateDashboard #affiliateCommission .commissionSummary strong{color:#ffea00}
 body.contestAffiliateDashboard :is(a,button,input,select):focus-visible{outline:2px solid #ffea00;outline-offset:3px}
 `;document.head.append(s);
}

let kulwaGeneration=0;
// Historical KULWA records stay tied to their original source, not registrations in the new contest.
async function loadLegacyKulwaStats(a:Referral){
 const g=++kulwaGeneration;
 if(!fullView||!a.eligible||!a.enabled)return;
 const stats=$('kulwaStats');
 stats.textContent='Memuat riwayat KULWA lama…';stats.hidden=false;
 try{const r=await fetch('/api/kulwa',{method:'POST',credentials:'same-origin',cache:'no-store',headers:{'Content-Type':'application/json'},body:JSON.stringify({op:'stats'}),signal:timeoutSignal(9000)});const d=await r.json();if(g!==kulwaGeneration)return;if(!r.ok)throw Error(d.error||'Data belum tersedia.');if(Array.isArray(d.participants))renderBuyers(a,d.participants,Number(d.unconverted)||0);stats.textContent='Riwayat KULWA lama: '+d.leads+' peserta · '+d.checkout+' checkout · '+d.paid+' lunas';}catch{
  if(g===kulwaGeneration)stats.textContent='Riwayat KULWA lama belum dapat dimuat.';
 }
}
async function loadPersonalTraffic(a:Referral){
 const g=++trafficEpoch;personalTraffic=null;if(!a.eligible||!a.enabled)return;
 try{const res=await fetch('/api/kulwa',{method:'POST',credentials:'same-origin',cache:'no-store',headers:{'Content-Type':'application/json'},body:JSON.stringify({op:'traffic'}),signal:timeoutSignal(9000)});const d=await res.json();if(!res.ok||typeof d.game_visits!=='number'||typeof d.kulwa_visits!=='number')return;if(g!==trafficEpoch)return;personalTraffic=d;renderOverview(a,latestUnconverted);}catch{/* Leave traffic unknown; never invent zero. */}
}
function render(a:Referral){if(!commissionOnly)renderContestInvite(a);if(fullView){void loadLegacyKulwaStats(a);void loadPersonalTraffic(a);crm?.refresh(a.eligible&&a.enabled);missions?.refresh(a.eligible&&a.enabled);activation?.refresh(a.eligible&&a.enabled);recovery?.refresh(a.eligible&&a.enabled);}
 const freeRateUnset=affiliateFree&&a.commission_percent===null,identityVerified=!affiliateFree||a.contest_identity_verified===true;
 const active=a.eligible&&a.enabled&&!freeRateUnset,custom=!a.code.startsWith('HJ-');$('affiliateData').hidden=false;payoutInbox.render(a.payout_inbox);
 notice.textContent=freeRateUnset?'Komisi affiliate gratis belum diatur oleh admin. Kode dan link belum aktif.':active?(affiliateOnly?'':'Program affiliate aktif.'):a.eligible?'Program referral sedang dinonaktifkan admin.':affiliateFree?'Affiliate belum aktif. Hubungi admin.':'Affiliate belum aktif. Hubungi admin jika tiket sudah lunas.';
 $('affiliateEligibility').textContent=freeRateUnset?'Tunggu pengaturan komisi dari admin.':a.eligible?(affiliateFree?'Affiliate aktif · Komisi '+a.commission_percent+'% dari harga setelah diskon.':'Tiket lunas. Affiliate aktif tanpa syarat level.'):'Akses affiliate belum aktif.';
 const lockNotice=(target:HTMLFormElement)=>{if(target.querySelector('.affiliateCodeLock'))return;const note=document.createElement('p');note.className='muted affiliateCodeLock';note.textContent=affiliateFree?'Kode hanya bisa diubah sekali setiap 30 hari. Pastikan kode sudah benar sebelum menyimpan.':'Kode hanya bisa diubah sekali setiap 30 hari. Kode affiliate, link, kupon dan kupon induk dikunci sampai seluruh konten AUTOJUALAN benar-benar terbit. Pastikan kode sudah benar sebelum menyimpan.';target.append(note);};lockNotice(form);lockNotice(couponForm);
 requestButton.hidden=true;form.hidden=couponForm.hidden=!active;field.value=custom?a.code:'';const coupon=a.coupon_code??a.code;couponField.value=coupon.startsWith('HJ-')?'':coupon;$('couponCode').textContent=a.eligible?coupon:'Belum aktif';
 const url=new URL(custom?'/'+a.code.toLowerCase():'/?ref='+encodeURIComponent(a.code),APP_ORIGIN);
 $('affiliateCode').textContent=a.eligible?a.code:'Belum aktif';$('affiliateLink').textContent=a.eligible?url.href:'';
 copyCode.disabled=copyLink.disabled=!active;copyCode.onclick=()=>void copy(coupon);copyLink.onclick=()=>void copy(url.href);
 parentCoupons=a.parent_coupons??[];commissionPercent=a.commission_percent;parentField.replaceChildren(new Option('Pilih kupon induk',''));for(const p of parentCoupons)parentField.add(new Option(p.code+' · '+(p.kind==='percent'?p.value+'%':money(p.discount)),p.code));parentField.value=a.parent_coupon_code??'';previewParent();$('affiliateTerms').textContent=parentField.value?'Induk aktif: '+parentField.value+' · Potongan '+money(a.discount):'Kupon induk belum aktif. Pilih kupon induk sebelum membagikan kode.';copyCode.disabled=copyLink.disabled=!active||!parentField.value;
 if(affiliateFree)renderContestPromotion(a,active,url.href,Boolean(parentField.value));
 $('affiliateCount').textContent=a.referrals+' pendaftar · '+a.paid_referrals+' lunas';$('affiliateEarned').textContent=money(a.wallet?.earned??a.earned);
 if(affiliateOnly){setEditAvailability(active);return;}
 const w=a.wallet??{earned:a.earned,paid:0,reserved:0,available:0,shortfall:0},min=a.payout_minimum??50000;
 walletState={available:w.available,min,allowed:Boolean(identityVerified&&a.wallet&&a.can_withdraw&&a.payout_enabled&&w.available>=min&&w.shortfall===0)};
 const prior=bankProfile?.updated_at;bankProfile=identityVerified?a.bank_profile??null:null;profilePanel.hidden=!identityVerified||!a.can_withdraw;profileInfo.textContent=bankProfile?bankProfile.bank+' · '+bankProfile.holder+' · '+bankProfile.masked_account:'Belum ada rekening tersimpan.';profileEdit.textContent=bankProfile?'Ubah rekening':'Simpan rekening';if(!bankProfile||prior!==bankProfile.updated_at)savedCheck.checked=!!bankProfile;syncBankChoice();
 $('walletUnpaid').textContent=a.wallet?money(w.available):'—';const availableLabel=$('walletUnpaid').parentElement?.querySelector('span');if(availableLabel)availableLabel.textContent='Saldo tersedia';
 $('walletAvailable').textContent=w.shortfall>0?'Saldo perlu rekonsiliasi: '+money(w.shortfall):'Belum termasuk dana dalam proses';
 $('walletReserved').textContent='Dalam proses: '+(a.wallet?money(w.reserved):'—');
 $('walletPaid').textContent=a.wallet?money(w.paid):'—';
 $('walletPolicy').textContent=!identityVerified?'Verifikasi identitas pencairan oleh admin diperlukan. Komisi dari transaksi sah tetap tercatat.':!a.wallet?'Saldo belum dapat diverifikasi. Muat ulang sebelum mengajukan.':w.shortfall>0?'Saldo perlu diperiksa admin.':!a.payout_enabled?'Pengajuan pencairan sedang ditutup.':!a.can_withdraw?'Akses pencairan belum tersedia.':w.available<min?'Minimum pencairan '+money(min)+' · Kurang '+money(min-w.available):'Minimum pencairan '+money(min)+' · Transfer manual oleh admin.';
 const canContact=Boolean(identityVerified&&a.eligible&&w.available>=min);wa.setAttribute('aria-disabled',String(!canContact));if(canContact){wa.href='https://wa.me/'+ADMIN_WHATSAPP+'?text='+encodeURIComponent('Assalamualaikum Admin AUTOJUALAN, saya ingin mengajukan pencairan komisi.\nNama: '+(a.member_name??'—')+'\nID: '+(a.member_id??'—')+'\nKode affiliate: '+a.code+'\nSaldo tersedia: '+money(w.available)+'\nMohon verifikasi saldo dan panduan pencairan.');}else wa.removeAttribute('href');
 if(fullView||affiliateFree)renderBuyers(a);
 if(!walletState.allowed)withdrawForm.hidden=true;
 openWithdraw.hidden=!walletState.allowed||!withdrawForm.hidden;
 wa.hidden=walletState.allowed||!identityVerified;
 const amount=withdrawForm.elements.namedItem('amount') as HTMLInputElement;amount.min=String(min);amount.max=String(w.available);updatePreview();
 withdrawalHistory.replaceChildren();for(const item of (a.withdrawals??[]).slice().sort((x,y)=>Date.parse(y.created_at)-Date.parse(x.created_at))){const row=document.createElement('article'),amount=document.createElement('strong'),p=document.createElement('p'),date=document.createElement('small');amount.textContent=money(item.amount);p.textContent=statusLabel[item.status]??item.status;date.textContent=new Date(item.created_at).toLocaleString('id-ID',{timeZone:'Asia/Jakarta'})+' WIB';row.append(amount,p,date);for(const line of [item.reference?'Referensi transfer: '+item.reference:'',item.note?'Catatan: '+item.note:''])if(line){const detail=document.createElement('p');detail.textContent=line;row.append(detail);}if(identityVerified&&item.status==='paid'&&item.has_proof){const button=document.createElement('button'),preview=document.createElement('div');button.type='button';button.className='secondary';button.textContent='Lihat bukti transfer';button.onclick=async()=>{button.disabled=true;try{const res=await fetch('/api/registration/affiliate-proof',{method:'POST',credentials:'same-origin',cache:'no-store',headers:{'Content-Type':'application/json'},body:JSON.stringify({id:item.id}),signal:timeoutSignal(12000)});const d=await res.json();if(!res.ok||typeof d.proof!=='string')throw Error(d.error||'Bukti tidak tersedia.');showPayoutProof(preview,d.proof);}catch(e){preview.textContent=e instanceof Error?e.message:'Bukti belum tersedia.';}finally{button.disabled=false;}};row.append(button,preview);}withdrawalHistory.append(row);}if(!a.withdrawals?.length)withdrawalHistory.textContent='Belum ada pencairan.';

}
const editButtons:HTMLButtonElement[]=[];
function setEditAvailability(active:boolean){if(!affiliateOnly)return;for(const b of editButtons)b.hidden=!active;form.hidden=couponForm.hidden=true;for(const b of editButtons)b.setAttribute('aria-expanded','false');}
if(affiliateOnly){
 const pairs:[HTMLFormElement,string,string][]=[[form,'Atur kode','editAffiliate'],[couponForm,'Atur kupon','editCoupon']];
 for(const [target,label,id] of pairs){const b=document.createElement('button');b.type='button';b.className='secondary affiliateEditToggle';b.textContent=label;b.hidden=true;b.setAttribute('aria-controls',id);b.setAttribute('aria-expanded','false');target.before(b);editButtons.push(b);b.onclick=()=>{target.hidden=!target.hidden;b.setAttribute('aria-expanded',String(!target.hidden));if(!target.hidden){const input=target.querySelector('input');if(input&&!input.disabled)input.focus();}};}
 const style=document.createElement('style');style.textContent=`
 body.affiliateDashboard[data-affiliate-view="affiliate"] #affiliatePromotion{display:grid;gap:10px;padding-top:8px}
 body.affiliateDashboard[data-affiliate-view="affiliate"] #affiliatePromotion>.affiliateSetting:not([hidden]){padding:13px;border:1px solid #e3d9c7;border-radius:12px;background:#fff;gap:8px}
 body.affiliateDashboard[data-affiliate-view="affiliate"] #affiliatePromotion [hidden]{display:none!important}
 body.affiliateDashboard[data-affiliate-view="affiliate"] #affiliateNotice:empty{display:none}
 body.affiliateDashboard[data-affiliate-view="affiliate"] #affiliateEligibility{display:none}
 body.affiliateDashboard[data-affiliate-view="affiliate"] #affiliatePromotion .affiliateCodeValue{font-size:18px;font-weight:750}
 body.affiliateDashboard[data-affiliate-view="affiliate"] #affiliatePromotion .affiliateLinkValue{font-size:13px;line-height:1.5;background:#faf7ef}
 body.affiliateDashboard[data-affiliate-view="affiliate"] #affiliatePromotion button{min-height:40px}
 body.affiliateDashboard[data-affiliate-view="affiliate"] #affiliatePromotion form{margin-top:4px}
 body.affiliateDashboard[data-affiliate-view="affiliate"] #affiliatePromotion .affiliateCodeLock{grid-column:1/-1;font-size:11px;line-height:1.45}
 `;document.head.append(style);
}
async function loadCodeLocks(){try{const res=await fetch('/api/threads?action=auto-status',{method:'POST',credentials:'same-origin',cache:'no-store',headers:{'Content-Type':'application/json'},body:'{}',signal:timeoutSignal(9000)});const d=await res.json();if(!res.ok)return;autoCodeLocked=d.codes_locked===true;codeLocked=autoCodeLocked||Date.parse(d.code_edit_after??'')>Date.now();couponLocked=autoCodeLocked||Date.parse(d.coupon_edit_after??'')>Date.now();field.disabled=codeLocked;couponField.disabled=parentField.disabled=couponLocked;const show=(f:HTMLFormElement,locked:boolean,until:string)=>{const n=f.querySelector('.affiliateCodeLock');if(n&&locked)n.textContent=autoCodeLocked?'Terkunci sampai semua konten AUTOJUALAN terbit. Hubungi admin jika ada konten gagal.':'Terkunci hingga '+new Date(until).toLocaleString('id-ID',{timeZone:'Asia/Jakarta'})+' WIB.';};show(form,codeLocked,d.code_edit_after);show(couponForm,couponLocked,d.coupon_edit_after);}catch{/* Database enforces locks even if display refresh fails. */}}
async function run(op='affiliate',data:object={}){requestButton.disabled=true;const submit=form.querySelector('button')!;submit.disabled=true;const couponSubmit=couponForm.querySelector('button')!;couponSubmit.disabled=true;try{render(await api(op,data));if(!affiliateFree)await loadCodeLocks();}catch(e){notice.textContent=e instanceof Error?e.message:'Akses belum tersedia.';}finally{requestButton.disabled=false;submit.disabled=codeLocked;couponSubmit.disabled=couponLocked;}}
requestButton.onclick=()=>void run('affiliate-request');
form.onsubmit=e=>{e.preventDefault();if(codeLocked)return;const code=field.value.trim().toUpperCase();if(['MEMBER-AREA','AFFILIASI','UJI-KOTA'].includes(code)){notice.textContent='Kode dicadangkan. Pilih kode lain.';return;}if(!/^[A-Z0-9][A-Z0-9-]{2,29}$/.test(code)){notice.textContent='Kode 3–30 karakter: huruf, angka, atau tanda hubung.';return;}if(confirm('Simpan kode affiliate ini? Setelah perubahan, kode dikunci selama 30 hari.'))void run('affiliate-save',{code,kind:'affiliate'});};
couponForm.onsubmit=e=>{e.preventDefault();if(couponLocked)return;const code=couponField.value.trim().toUpperCase();if(['MEMBER-AREA','AFFILIASI','UJI-KOTA'].includes(code)){notice.textContent='Kode dicadangkan. Pilih kode lain.';return;}if(!/^[A-Z0-9][A-Z0-9-]{2,29}$/.test(code)){notice.textContent='Kode 3–30 karakter: huruf, angka, atau tanda hubung.';return;}if(!parentField.value){notice.textContent='Pilih kupon induk aktif terlebih dahulu.';return;}if(confirm('Simpan kode kupon ini? Setelah perubahan, kode dan kupon induk dikunci selama 30 hari.'))void run('affiliate-save',{code,kind:'coupon',parent_coupon_code:parentField.value});};
withdrawForm.onsubmit=async e=>{e.preventDefault();if(submitting||bankSaving||!walletState?.allowed)return;const f=new FormData(withdrawForm);const useSaved=!!bankProfile&&savedCheck.checked;const payload={amount:Number(f.get('amount')),bank:useSaved?'':String(f.get('bank')??'').trim(),holder:useSaved?'':String(f.get('holder')??'').trim(),account:useSaved?'':String(f.get('account')??'').trim(),use_saved_bank:useSaved,bank_version:useSaved?bankProfile!.updated_at:null};if(!Number.isSafeInteger(payload.amount)||payload.amount<walletState.min||payload.amount>walletState.available||!useSaved&&(payload.bank.length<2||payload.holder.length<2||!/^\d{5,30}$/.test(payload.account))){walletMessage.textContent='Periksa nominal dan rekening tujuan.';return;}const serialized=JSON.stringify(payload);if(requestId&&requestPayload!==serialized){walletMessage.textContent='Pengajuan sebelumnya belum terkonfirmasi. Gunakan data yang sama untuk mencoba lagi atau hubungi admin.';return;}if(!confirm('Ajukan '+money(payload.amount)+' ke '+(useSaved?bankProfile!.bank+' • '+bankProfile!.masked_account+' atas nama '+bankProfile!.holder:payload.bank+' • '+payload.account+' atas nama '+payload.holder)+'? Saldo akan ditahan setelah pengajuan tercatat.'))return;if(!requestId){requestId=crypto.randomUUID();requestPayload=serialized;}const submit=withdrawForm.querySelector('button.primary') as HTMLButtonElement;submitting=true;submit.disabled=true;cancel.disabled=true;refreshWallet.disabled=true;try{const result=await api('affiliate-withdraw',{...payload,request_id:requestId});requestId=null;requestPayload='';withdrawForm.reset();savedCheck.checked=!!bankProfile;withdrawForm.hidden=true;render(result);walletMessage.textContent='Pengajuan tercatat. Pantau status di riwayat pencairan.';}catch(e){walletMessage.textContent=(e instanceof Error?e.message:'Pengajuan belum terkonfirmasi.')+' Coba kembali dengan data yang sama.';}finally{submitting=false;submit.disabled=false;cancel.disabled=false;refreshWallet.disabled=false;}};
async function bootAffiliate(){
 const params=new URLSearchParams(location.search),view=viewMode;
 if(params.get('embedded')==='1'&&window.parent!==window){document.body.classList.add('affiliateEmbedded');}
 if(view==='jaringan'){document.body.dataset.affiliateView=view;$('affiliateData').hidden=true;$('affiliateHeading').textContent='Jaringan Saya';$('affiliateOverline').hidden=true;document.title='Jaringan — AUTOJUALAN';const back=document.querySelector<HTMLAnchorElement>('header a:last-child');if(back){back.href='/member-area';back.textContent='Kembali ke Member Area';}}
 if(view==='affiliate'||view==='commission'){
  document.body.dataset.affiliateView=view;
  $('affiliatePromotion').hidden=view==='commission';
  $('affiliateCommission').hidden=view==='affiliate';
  $('affiliateHeading').textContent=view==='commission'?'Komisi Saya':'Affiliate Saya';
  $('affiliateOverline').textContent=view==='commission'?'PENGHASILAN AFFILIATE':'PROGRAM AFFILIATE';
  document.title=$('affiliateHeading').textContent+' — AUTOJUALAN';
 }
 const hash=new URLSearchParams(location.hash.slice(1)),token=hash.get('token');
 if(location.hash){window.history.replaceState(null,'',location.pathname+location.search);}
 if(!affiliateFree&&(token!==null||new URLSearchParams(location.search).get('access')==='1')){
  if(!token||!/^[a-f0-9]{64}$/.test(token)){notice.textContent='Magic Link affiliate tidak valid. Gunakan tautan lengkap dari admin.';return;}
  if(location.origin==='https://hajji.digital'){
   const dest=new URL('/affiliate.html?access=1',APP_ORIGIN);
   if(view==='affiliate'||view==='commission'||view==='jaringan')dest.searchParams.set('view',view);
   dest.hash='token='+token;
   location.replace(dest.href);return;
  }
  try{const res=await fetch('/api/registration/redeem',{method:'POST',credentials:'same-origin',cache:'no-store',headers:{'Content-Type':'application/json'},body:JSON.stringify({token}),signal:timeoutSignal(8000)});const data=await res.json();if(!res.ok||data.registration?.status!=='approved'||data.registration.access_suspended)throw Error(data.error||'Magic Link affiliate belum aktif.');window.history.replaceState(null,'',location.pathname+(networkOnly?'?view=jaringan':''));}
  catch(e){notice.textContent=e instanceof Error?e.message:'Akses affiliate gagal. Buka kembali Magic Link dari admin.';return;}
 }
 if(affiliateFree){
  document.body.dataset.affiliateView='affiliate-free';document.body.classList.add('contestAffiliateDashboard');mountContestDashboardStyle();
  document.title='Affiliate AUTOJUALAN · Kontes 50 Juta';
  $('affiliateHeading').textContent='Affiliate Saya';$('affiliateOverline').textContent='KONTES 50 JUTA';
  const back=document.querySelector<HTMLAnchorElement>('header a:last-child');if(back){back.href='/member-area';back.textContent='Kembali ke Member Area';}
  const brand=document.querySelector<HTMLAnchorElement>('header .brand');if(brand)brand.href='/affiliasi';
  const bottom=document.querySelector<HTMLAnchorElement>('main>a:last-child');if(bottom)bottom.hidden=true;
  const access=await checkCityAccess();
  if(access.status==='approved'){location.replace('/member-area');return;}
  if(access.status!=='affiliate_only'){notice.textContent=access.status==='unavailable'?'Akses belum bisa diperiksa. Muat ulang halaman.':'Gunakan Magic Link pribadi dari admin.';return;}
  const groupArea=document.createElement('section');$('affiliateNotice').after(groupArea);mountContestGroupAccess(groupArea);
  // A free affiliate does not get paid activation, CRM, KULWA, network or support shortcuts.
 }
 if(networkOnly){const {mountMemberNetwork}=await import('./memberNetwork.ts');mountMemberNetwork($('memberNetwork'),notice);return;}
 await run();
}
void bootAffiliate().then(()=>{if(!affiliateOnly&&!affiliateFree&&!networkOnly)mountMemberSupportShortcut();});
