import {promoChannels,promoTexts,type PromoChannel} from './affiliatePromotions.ts';
import {APP_ORIGIN} from '../server/autojualanDomain.js';
import {checkCityAccess} from './cityMemberAccess.ts';
import {isContestSection,mountContestDashboard} from './contestDashboard.ts';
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
import {isMemberSection,mountAffiliateLayout} from './affiliateLayout.ts';
let dashboard:ReturnType<typeof mountContestDashboard>|undefined;
type Withdrawal={has_proof?:boolean;id:string;amount:number;status:string;created_at:string;reference:string|null;note:string|null};
type BankProfile={bank:string;holder:string;masked_account:string;updated_at:string};
type Wallet={earned:number;paid:number;reserved:number;available:number;shortfall:number;referral_earned?:number;self_purchase_earned?:number};
type Buyer={id:string;name:string;program:string;status:string;amount:number;commission:number;created:string};
type ParentCoupon={code:string;kind:'fixed'|'percent';value:number;discount:number};
type Referral={contest_enabled?:boolean;contest_code?:string;contest_invited?:number;contest_identity_verified?:boolean;payout_inbox?:PayoutInbox;bank_profile?:BankProfile|null;bank_profile_saved?:boolean;can_save_bank?:boolean;parent_coupon_code?:string|null;parent_coupons?:ParentCoupon[];coupon_code?:string;member_id?:string;member_name?:string;buyers?:Buyer[];wallet?:Wallet;payout_enabled?:boolean;payout_minimum?:number;can_withdraw?:boolean;withdrawals?:Withdrawal[];code:string;requested:boolean;eligible:boolean;enabled:boolean;discount:number;commission_percent:number|null;referrals:number;paid_referrals:number;earned:number};
const viewMode=location.pathname==='/affiliasi'?'affiliate-free':new URLSearchParams(location.search).get('view'),affiliateOnly=viewMode==='affiliate',affiliateFree=viewMode==='affiliate-free',commissionOnly=viewMode==='commission',networkOnly=viewMode==='jaringan',promoOnly=viewMode==='promosi',fullView=!promoOnly&&!affiliateOnly&&!affiliateFree&&!commissionOnly&&!networkOnly;
const $=(id:string)=>document.getElementById(id)!;const money=(n:number)=>'Rp'+n.toLocaleString('id-ID');
const notice=$('affiliateNotice'),form=$('editAffiliate') as HTMLFormElement,field=$('customCode') as HTMLInputElement,requestButton=$('requestAffiliate') as HTMLButtonElement,copyCode=$('copyCode') as HTMLButtonElement,copyLink=$('copyLink') as HTMLButtonElement;
const couponForm=$('editCoupon') as HTMLFormElement,couponField=$('customCoupon') as HTMLInputElement,wa=$('withdrawWhatsApp') as HTMLAnchorElement;
const parentField=$('parentCoupon') as HTMLSelectElement,parentPreview=$('parentCouponPreview');let parentCoupons:ParentCoupon[]=[];let commissionPercent:number|null=0;let autoCodeLocked=false,codeLocked=false,couponLocked=false;
function previewParent(){const p=parentCoupons.find(c=>c.code===parentField.value);parentPreview.textContent=p?'Potongan '+money(p.discount)+' · '+(commissionPercent===null?'Komisi belum diatur.':'komisi '+commissionPercent+'% dari harga setelah diskon.'):'Pilih kupon induk yang aktif.';}
parentField.onchange=previewParent;
const withdrawForm=$('withdrawForm') as HTMLFormElement;let requestId:string|null=null;let requestPayload='';let walletState:{available:number;min:number;allowed:boolean}|null=null;let submitting=false;
 const commission=$('affiliateCommission');const summary=commission.querySelector('.commissionSummary')!;
 const walletTitle=document.createElement('h2');walletTitle.textContent='Dompet komisi';commission.prepend(walletTitle);
 const earningsBreakdown=document.createElement('div');earningsBreakdown.className='walletPreview';earningsBreakdown.hidden=true;summary.after(earningsBreakdown);
 const openWithdraw=document.createElement('button');openWithdraw.type='button';openWithdraw.className='primary';openWithdraw.textContent='Cairkan komisi';openWithdraw.hidden=true;wa.before(openWithdraw);
 const refreshWallet=document.createElement('button');refreshWallet.type='button';refreshWallet.className='secondary';refreshWallet.textContent='Muat ulang saldo';wa.before(refreshWallet);
 const oldHelp=wa.nextElementSibling;if(oldHelp?.classList.contains('muted'))oldHelp.textContent='Cek transaksi di Jaringan sebelum meminta bantuan. Jangan kirim PIN atau OTP.';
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
 let bankProfile:BankProfile|null=null,bankSaving=false,bankAllowed=false;
 const profilePanel=document.createElement('section');profilePanel.className='walletBankProfile';const profileTitle=document.createElement('h3');profileTitle.textContent='Rekening pencairan';const profileInfo=document.createElement('p');const profileEdit=document.createElement('button');profileEdit.type='button';profileEdit.className='secondary';profileEdit.textContent='Atur rekening';const profileForm=document.createElement('form');profileForm.hidden=true;
 profileForm.innerHTML='<label>Bank<input name="bank" minlength="2" maxlength="40" required autocomplete="off" placeholder="Contoh: BRI"></label><label>Nomor rekening<input name="account" inputmode="numeric" pattern="[0-9]{5,30}" maxlength="30" required autocomplete="off" placeholder="Nomor rekening"></label><label>Atas nama<input name="holder" minlength="2" maxlength="80" required autocomplete="off" placeholder="Nama pemilik rekening"></label><button class="primary" type="submit">Simpan</button>';
 const profileCancel=document.createElement('button');profileCancel.type='button';profileCancel.className='secondary';profileCancel.textContent='Batal';profileForm.append(profileCancel);profilePanel.hidden=true;const profileMessage=document.createElement('p');profileMessage.setAttribute('role','status');profileMessage.setAttribute('aria-live','polite');profileMessage.className='walletBankMessage';profilePanel.append(profileTitle,profileInfo,profileEdit,profileForm,profileMessage);summary.after(profilePanel);
 if(!affiliateOnly&&!networkOnly&&!promoOnly){
  const compactHead=document.createElement('div');compactHead.className='walletBankHead';
  profileTitle.textContent='Rekening pencairan';profileEdit.textContent='Atur rekening';compactHead.append(profileTitle,profileEdit);profilePanel.prepend(compactHead);
  const labels=summary.querySelectorAll('article>span');if(labels[0])labels[0].textContent='Total komisi';if(labels[2])labels[2].textContent='Sudah dicairkan';
  const explanation=commission.querySelector<HTMLElement>(':scope > p.muted');if(explanation&&affiliateFree)explanation.hidden=true;
  if(oldHelp instanceof HTMLElement)oldHelp.hidden=affiliateFree;
  const historyHeading=withdrawalHistory.previousElementSibling;
  const history=document.createElement('details');history.className='walletHistory';const title=document.createElement('summary');title.textContent='Riwayat pencairan';
  historyHeading?.replaceWith(history);history.append(title,withdrawalHistory);commission.append(payoutInbox.panel);
  refreshWallet.textContent='Muat ulang';refreshWallet.classList.add('walletRefresh');commission.append(refreshWallet);
  rules.textContent='Admin transfer manual. Saldo ditahan saat pengajuan tercatat dan dikembalikan jika ditolak.';
  cancel.textContent='Batal';
 }
 const verificationHelp=document.createElement('a');verificationHelp.className='walletVerifyLink';verificationHelp.href='https://wa.me/'+ADMIN_WHATSAPP+'?text='+encodeURIComponent('Assalamualaikum Admin AUTOJUALAN, saya ingin verifikasi identitas untuk pencairan komisi.');verificationHelp.target='_blank';verificationHelp.rel='noopener noreferrer';verificationHelp.textContent='Hubungi admin';verificationHelp.hidden=true;
 if(affiliateFree)profilePanel.append(verificationHelp);
 const savedChoice=document.createElement('label');const savedCheck=document.createElement('input');savedCheck.type='checkbox';const savedLabel=document.createElement('span');savedChoice.append(savedCheck,savedLabel);savedChoice.hidden=true;withdrawHeading.after(savedChoice);
 const bankFields=['bank','holder','account'].map(name=>withdrawForm.elements.namedItem(name) as HTMLInputElement);
 function syncBankChoice(){const use=!!bankProfile&&savedCheck.checked;savedChoice.hidden=!bankProfile;for(const f of bankFields){f.disabled=use;f.parentElement!.hidden=use;}savedLabel.textContent=bankProfile?'Gunakan rekening tersimpan: '+bankProfile.bank+' '+bankProfile.masked_account+' · '+bankProfile.holder:'';}
 savedCheck.onchange=syncBankChoice;
 profileEdit.onclick=()=>{if(submitting||requestId||bankSaving)return;profileMessage.textContent='';if(!bankAllowed){if(affiliateFree){profileMessage.textContent='Verifikasi identitas diperlukan untuk mengubah rekening yang sudah terverifikasi.';verificationHelp.hidden=false;}return;}verificationHelp.hidden=true;profileForm.hidden=false;profileEdit.hidden=true;const fields=profileForm.elements; (fields.namedItem('bank') as HTMLInputElement).value=bankProfile?.bank??'';(fields.namedItem('holder') as HTMLInputElement).value=bankProfile?.holder??'';(fields.namedItem('account') as HTMLInputElement).value='';(fields.namedItem('bank') as HTMLInputElement).focus();};
 profileCancel.onclick=()=>{if(bankSaving)return;profileForm.reset();profileForm.hidden=true;profileEdit.hidden=false;};
 profileForm.onsubmit=async e=>{e.preventDefault();if(bankSaving||submitting||requestId||!bankAllowed)return;const f=new FormData(profileForm);const data={bank:String(f.get('bank')).trim(),holder:String(f.get('holder')).trim(),account:String(f.get('account')).trim()};if(!/^\d{5,30}$/.test(data.account)||data.bank.length<2||data.holder.length<2){profileMessage.textContent='Periksa nama bank, nama pemilik dan nomor rekening.';return;}const btn=profileForm.querySelector('button.primary') as HTMLButtonElement;bankSaving=true;btn.disabled=profileCancel.disabled=true;try{const result=await api('affiliate-bank-save',data);if(result.bank_profile_saved!==true&&!result.bank_profile)throw Error('Penyimpanan rekening belum terkonfirmasi. Coba lagi.');profileForm.reset();profileForm.hidden=true;profileEdit.hidden=false;render(result);profileMessage.textContent='Rekening tersimpan.';}catch(e){profileMessage.textContent=e instanceof Error?e.message:'Gagal menyimpan rekening.';}finally{bankSaving=false;btn.disabled=profileCancel.disabled=false;}};

 const css=document.createElement('style');css.textContent=`
 #affiliateCommission{min-width:0}#affiliateCommission [hidden]{display:none!important}
 #affiliateCommission .commissionSummary{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px}
 #affiliateCommission .commissionSummary article{min-width:0;border:1px solid #b99a5455;border-radius:12px;padding:14px}
 #affiliateCommission .commissionSummary article:nth-child(2){grid-column:1/-1;grid-row:1;border-color:#d6b66c;background:#b99a5410}
 #affiliateCommission .commissionSummary strong{display:block;font-size:clamp(18px,4vw,27px);overflow-wrap:anywhere;color:#e4c580}
 #affiliateCommission #withdrawForm{display:grid;gap:10px;padding:14px;margin:16px 0;border:1px solid #b99a5455;border-radius:12px}
 #affiliateCommission #withdrawForm input:not([type=checkbox]),#affiliateCommission .walletBankProfile input{width:100%;box-sizing:border-box;min-width:0}#affiliateCommission .walletBankProfile{padding:14px;border:1px solid #b99a5455;border-radius:12px;margin:14px 0}#affiliateCommission .walletBankProfile form{display:grid;grid-template-columns:minmax(0,1fr);gap:9px}#affiliateCommission .walletBankProfile label{display:grid;gap:4px;min-width:0}#affiliateCommission .walletBankProfile input{font-size:16px}#affiliateCommission .walletBankProfile h3{margin:0 0 7px;color:inherit}#affiliateCommission .walletBankProfile p{overflow-wrap:anywhere}#affiliateCommission .walletBankProfile>button{margin-top:8px;width:100%;min-height:40px}#affiliateCommission .walletBankMessage:empty{display:none}#affiliateCommission .walletBankMessage{margin-top:8px}#affiliateCommission #withdrawForm label:has(input[type=checkbox]){display:flex;align-items:center;gap:8px}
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
const feedback=document.createElement('div');feedback.className='afFeedback';feedback.setAttribute('role','status');
let feedbackTimer=0;
async function copy(s:string){
 if(!s)return;
 document.body.append(feedback);window.clearTimeout(feedbackTimer);
 try{
  await navigator.clipboard.writeText(s);feedback.textContent='Berhasil disalin';
  feedbackTimer=window.setTimeout(()=>feedback.remove(),2100);
 }catch{
  feedback.remove();
  const dialog=document.createElement('dialog'),hint=document.createElement('p'),text=document.createElement('textarea'),close=document.createElement('button');
  dialog.className='afManual';hint.textContent='Pilih teks lalu salin secara manual.';text.value=s;text.readOnly=true;
  text.setAttribute('aria-label','Teks untuk disalin');close.type='button';close.textContent='Tutup';
  close.onclick=()=>dialog.close();dialog.onclose=()=>dialog.remove();
  dialog.append(hint,text,close);document.body.append(dialog);dialog.showModal();text.select();
 }
}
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
const crmAnchor=$('affiliateBuyers').parentElement!;crmAnchor.classList.add('crmLegacyBuyers');const crm=fullView?mountAffiliateCrm(crmAnchor):null;if(!fullView)crmAnchor.hidden=true;const crmCss=document.createElement('style');crmCss.textContent='.crmLegacyBuyers[hidden]{display:none!important}';document.head.append(crmCss);
const overview=document.createElement('section');overview.className='affiliateSetting';overview.id='affiliateOverview';if(fullView)$('affiliatePromotion').prepend(overview);const missions=fullView?mountAffiliateMissions(overview):null;const activation=fullView?mountAffiliateActivation(overview):null;const recovery=fullView?mountAffiliateRecovery(overview):null;
type Traffic={game_visits:number;kulwa_visits:number};let personalTraffic:Traffic|null=null,trafficEpoch=0,latestUnconverted:number|null=null;
function renderOverview(a:Referral,unconverted:number|null=null){
 latestUnconverted=unconverted;
 overview.replaceChildren();const heading=document.createElement('h3');heading.textContent='Performa jualan';overview.append(heading);
 const grid=document.createElement('div');grid.className='affMetrics';
 for(const [label,value] of [['Daftar Autojualan',String(a.referrals)],['Lunas',String(a.paid_referrals)],['Kunjungan · 30 hari',personalTraffic?String(personalTraffic.game_visits):'—'],['Persentase lunas',a.referrals?(100*a.paid_referrals/a.referrals).toFixed(1)+'%':'—']]){
  const card=document.createElement('div');card.className='affMetric';const l=document.createElement('small'),v=document.createElement('strong');l.textContent=label;v.textContent=value;card.append(l,v);grid.append(card);
 }
 $('afOldVisits').textContent=personalTraffic?.kulwa_visits?'Kunjungan KULWA dalam 30 hari: '+personalTraffic.kulwa_visits:'';
 overview.append(grid);const note=document.createElement('small');note.textContent=personalTraffic?'Persentase lunas dihitung dari semua pendaftar Autojualan.':'Statistik kunjungan belum tersedia.';overview.append(note);
 if(a.eligible&&a.enabled){const setup=document.createElement('div');setup.className='affSetup';const code=personal(a.code),coupon=personal(a.coupon_code??a.code),parent=Boolean(a.parent_coupon_code&&a.parent_coupons?.some(p=>p.code===a.parent_coupon_code));const h=document.createElement('strong');h.textContent='Persiapan jualan · '+[code,coupon,parent].filter(Boolean).length+'/3';setup.append(h);for(const [ok,label] of [[code,'Kode afiliasi pribadi'],[coupon,'Kode kupon pribadi'],[parent,'Kupon induk aktif']] as [boolean,string][]){const line=document.createElement('span');line.textContent=(ok?'✓ ':'○ ')+label;setup.append(line);}
 if(!code||!coupon||!parent){const b=document.createElement('button');b.type='button';b.className='secondary';b.textContent='Lengkapi kode';b.onclick=()=>{const target=!code?field:!coupon?couponField:parentField;location.hash='link';const editor=target.closest('form');if(editor?.hidden)editButtons[editor===form?0:1]?.click();window.addEventListener('hashchange',()=>{target.scrollIntoView({block:'center'});if(!target.disabled)target.focus();},{once:true});};setup.append(b);}if(!code||!coupon||!parent)overview.append(setup);}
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
 const controls=document.createElement('div');controls.className='affBuyerControls';const search=document.createElement('input');search.type='search';search.placeholder='Cari nama';search.setAttribute('aria-label','Cari pembeli');search.value=buyerSearch;const filter=document.createElement('select');filter.setAttribute('aria-label','Filter pembeli');for(const [v,l] of affiliateFree?[['all','Semua pendaftar'],['unpaid','Belum lunas'],['paid','Lunas']]:[['all','Semua peserta'],['kulwa','KULWA belum checkout'],['unpaid','Game belum lunas'],['paid','Lunas'],['inactive','Akses nonaktif']])filter.add(new Option(l,v));filter.value=buyerFilter;controls.append(search,filter);controls.hidden=affiliateFree&&!items.length;buyers.append(controls);
 const results=document.createElement('div');buyers.append(results);function draw(){results.replaceChildren();for(const [,row,category,name] of entries){if((buyerFilter==='all'||buyerFilter===category)&&name.toLowerCase().includes(buyerSearch.trim().toLowerCase()))results.append(row);}if(!results.children.length)results.textContent=affiliateFree&&!a.referrals?'Belum ada pendaftar AUTOJUALAN.':'Tidak ada data yang sesuai.';}search.oninput=()=>{buyerSearch=search.value;draw();};filter.onchange=()=>{buyerFilter=filter.value;draw();};draw();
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
 return url;
}
let kulwaGeneration=0;
// Historical KULWA records stay tied to their original source, not registrations in the new contest.
async function loadLegacyKulwaStats(a:Referral){
 const g=++kulwaGeneration;
 if(!fullView||!a.eligible||!a.enabled)return;
 const stats=$('kulwaStats');
 stats.hidden=true;
 try{const r=await fetch('/api/kulwa',{method:'POST',credentials:'same-origin',cache:'no-store',headers:{'Content-Type':'application/json'},body:JSON.stringify({op:'stats'}),signal:timeoutSignal(9000)});const d=await r.json();if(g!==kulwaGeneration)return;if(!r.ok)throw Error(d.error||'Data belum tersedia.');if(Array.isArray(d.participants))renderBuyers(a,d.participants,Number(d.unconverted)||0);stats.hidden=!d.leads;stats.textContent=d.leads+' peserta · '+d.checkout+' checkout · '+d.paid+' lunas · '+d.unconverted+' belum checkout';}catch{
  if(g===kulwaGeneration){stats.hidden=false;stats.textContent='Riwayat lama belum dapat dimuat.';}
 }
}
async function loadPersonalTraffic(a:Referral){
 const g=++trafficEpoch;personalTraffic=null;if(!a.eligible||!a.enabled){$('kulwaStats').hidden=true;return;}
 try{const res=await fetch('/api/kulwa',{method:'POST',credentials:'same-origin',cache:'no-store',headers:{'Content-Type':'application/json'},body:JSON.stringify({op:'traffic'}),signal:timeoutSignal(9000)});const d=await res.json();if(!res.ok||typeof d.game_visits!=='number'||typeof d.kulwa_visits!=='number')return;if(g!==trafficEpoch)return;personalTraffic=d;renderOverview(a,latestUnconverted);}catch{/* Leave traffic unknown; never invent zero. */}
}
function render(a:Referral){const contestLink=commissionOnly?'':renderContestInvite(a);if(fullView){void loadLegacyKulwaStats(a);void loadPersonalTraffic(a);crm?.refresh(a.eligible&&a.enabled);missions?.refresh(a.eligible&&a.enabled);activation?.refresh(a.eligible&&a.enabled);recovery?.refresh(a.eligible&&a.enabled);}
 if(fullView)renderPromotions(a,contestLink,$('afPromo'));
 const freeRateUnset=affiliateFree&&a.commission_percent===null,identityVerified=!affiliateFree||a.contest_identity_verified===true;
 const active=a.eligible&&a.enabled&&!freeRateUnset,custom=!a.code.startsWith('HJ-');$('affiliateData').hidden=false;payoutInbox.render(a.payout_inbox);payoutInbox.panel.hidden=!!a.payout_inbox&&!a.payout_inbox.items.length&&!a.payout_inbox.unread;
 notice.textContent=freeRateUnset?'Komisi affiliate gratis belum diatur oleh admin. Kode dan link belum aktif.':active?'':a.eligible?'Admin sedang menonaktifkan program afiliasi.':affiliateFree?'Affiliate belum aktif. Hubungi admin.':'Affiliate belum aktif. Hubungi admin jika tiket sudah lunas.';
 $('affiliateEligibility').textContent=freeRateUnset?'Tunggu pengaturan komisi dari admin.':a.eligible?(affiliateFree?'Komisi '+a.commission_percent+'% dari harga setelah diskon.':'Tiket lunas. Affiliate aktif tanpa syarat level.'):'Akses affiliate belum aktif.';
 if(!affiliateFree){
  $('afRegister').hidden=true;
  $('affiliateEligibility').hidden=true;
 }
 const lockNotice=(target:HTMLFormElement)=>{if(target.querySelector('.affiliateCodeLock'))return;const note=document.createElement('p');note.className='muted affiliateCodeLock';note.textContent=affiliateFree?'Kode hanya bisa diubah sekali setiap 30 hari. Pastikan kode sudah benar sebelum menyimpan.':'Kode bisa diubah sekali dalam 30 hari. Selama masih ada konten terjadwal, kode dan kupon terkunci.';target.append(note);};lockNotice(form);lockNotice(couponForm);
 requestButton.hidden=true;form.hidden=couponForm.hidden=!active;field.value=custom?a.code:'';const coupon=a.coupon_code??a.code;couponField.value=coupon.startsWith('HJ-')?'':coupon;$('couponCode').textContent=a.eligible?coupon:'Belum aktif';
 const url=new URL(custom?'/'+a.code.toLowerCase():'/?ref='+encodeURIComponent(a.code),APP_ORIGIN);
 $('affiliateCode').textContent=a.eligible?a.code:'Belum aktif';$('affiliateLink').textContent=a.eligible?url.href:'';
 copyCode.disabled=copyLink.disabled=!active;copyCode.onclick=()=>void copy(coupon);copyLink.onclick=()=>void copy(url.href);
 parentCoupons=a.parent_coupons??[];commissionPercent=a.commission_percent;parentField.replaceChildren(new Option('Pilih kupon induk',''));for(const p of parentCoupons)parentField.add(new Option(p.code+' · '+(p.kind==='percent'?p.value+'%':money(p.discount)),p.code));parentField.value=a.parent_coupon_code??'';previewParent();$('affiliateTerms').textContent=parentField.value?'Induk aktif: '+parentField.value+' · Potongan '+money(a.discount):'Kupon induk belum aktif. Pilih kupon induk sebelum membagikan kode.';copyCode.disabled=copyLink.disabled=!active||!parentField.value;
 if(affiliateFree){
  $('affiliateTerms').textContent=parentField.value?'Potongan kupon '+money(a.discount):'Pilih kupon induk di Atur kupon untuk mengaktifkan link Autojualan.';
 }
 $('affiliateCount').textContent=a.referrals+' pendaftar · '+a.paid_referrals+' lunas';$('affiliateEarned').textContent=money(a.wallet?.earned??a.earned);
 if(fullView||affiliateOnly){
  setEditAvailability(active);
  $('affiliateTerms').hidden=!active;
  if(active){
   $('affiliateTerms').textContent=parentField.value?'Diskon '+money(a.discount)+(typeof a.commission_percent==='number'?' · Komisi '+a.commission_percent+'% dari harga setelah diskon.':''):'Pilih kupon induk untuk mengaktifkan link.';
   if(!parentField.value)$('affiliateLink').textContent='Link belum aktif. Pilih Atur kupon.';
  }
  if(affiliateOnly)return;
 }
 const w=a.wallet??{earned:a.earned,paid:0,reserved:0,available:0,shortfall:0},min=a.payout_minimum??50000;
 const selfEarned=a.wallet?.self_purchase_earned;
 earningsBreakdown.hidden=typeof selfEarned!=='number'||selfEarned<=0;
 if(!earningsBreakdown.hidden){earningsBreakdown.replaceChildren();for(const [label,amount] of [['Komisi Penjualan Affiliate',a.wallet?.referral_earned??w.earned-(selfEarned??0)],['Komisi Pembelian Sendiri',selfEarned??0]] as const){const row=document.createElement('p');row.textContent=label+': '+money(amount);earningsBreakdown.append(row);}}
 walletState={available:w.available,min,allowed:Boolean(identityVerified&&a.wallet&&a.can_withdraw&&a.payout_enabled&&w.available>=min&&w.shortfall===0)};
 const prior=bankProfile?.updated_at;bankProfile=identityVerified?a.bank_profile??null:null;profilePanel.hidden=false;
 const canSaveBank=a.can_save_bank===true||(a.can_save_bank===undefined&&identityVerified&&a.can_withdraw===true);
 const bankSaved=a.bank_profile_saved===true||!!bankProfile;
 profileInfo.textContent=bankProfile?bankProfile.bank+' · '+bankProfile.masked_account+' · '+bankProfile.holder:bankSaved?'Rekening tersimpan.':canSaveBank?'Belum diatur.':'Verifikasi admin diperlukan untuk mengatur rekening.';
 bankAllowed=canSaveBank;profileEdit.textContent='Atur rekening';
 if(!canSaveBank){profileForm.reset();profileForm.hidden=true;profileEdit.hidden=!affiliateFree;profileMessage.textContent='';verificationHelp.hidden=true;}
 else if(profileForm.hidden)profileEdit.hidden=false;
 // A submitted draft does not authorize a withdrawal. Identity and wallet gates are unchanged.
 if(affiliateFree&&!identityVerified&&bankSaved){profileInfo.textContent='Rekening tersimpan. Verifikasi identitas sebelum pencairan.';}
 if(!bankProfile||prior!==bankProfile.updated_at)savedCheck.checked=!!bankProfile;syncBankChoice();
 $('walletUnpaid').textContent=a.wallet?money(w.available):'—';const availableLabel=$('walletUnpaid').parentElement?.querySelector('span');if(availableLabel)availableLabel.textContent='Saldo tersedia';
 $('walletAvailable').textContent=w.shortfall>0?'Saldo perlu rekonsiliasi: '+money(w.shortfall):'Belum termasuk dana dalam proses';
 $('walletReserved').textContent='Dalam proses: '+(a.wallet?money(w.reserved):'—');$('walletAvailable').hidden=!w.shortfall;$('walletReserved').hidden=!!a.wallet&&w.reserved===0;
 $('walletPaid').textContent=a.wallet?money(w.paid):'—';
 $('walletPolicy').textContent=!identityVerified?'Verifikasi identitas pencairan oleh admin diperlukan. Komisi dari transaksi sah tetap tercatat.':!a.wallet?'Saldo belum dapat diverifikasi. Muat ulang sebelum mengajukan.':w.shortfall>0?'Saldo perlu diperiksa admin.':!a.payout_enabled?'Pengajuan pencairan sedang ditutup.':!a.can_withdraw?'Akses pencairan belum tersedia.':w.available<min?'Minimum pencairan '+money(min)+' · Kurang '+money(min-w.available):'Minimum pencairan '+money(min)+' · Transfer manual oleh admin.';
 if(affiliateFree)$('walletPolicy').textContent=!identityVerified?'':!a.wallet?'Saldo belum tersedia. Muat ulang.':w.shortfall>0?'Saldo perlu diperiksa admin.':!a.payout_enabled?'Pencairan sedang ditutup.':!a.can_withdraw?'Pencairan belum tersedia.':w.available<min?'Minimum pencairan '+money(min)+'.':'Transfer manual oleh admin.';
 const canContact=Boolean(identityVerified&&a.eligible&&w.available>=min);wa.setAttribute('aria-disabled',String(!canContact));if(canContact){wa.href='https://wa.me/'+ADMIN_WHATSAPP+'?text='+encodeURIComponent('Assalamualaikum Admin AUTOJUALAN, saya ingin mengajukan pencairan komisi.\nNama: '+(a.member_name??'—')+'\nID: '+(a.member_id??'—')+'\nKode affiliate: '+a.code+'\nSaldo tersedia: '+money(w.available)+'\nMohon verifikasi saldo dan panduan pencairan.');}else wa.removeAttribute('href');
 if(fullView)renderBuyers(a);
 dashboard?.({member_name:a.member_name,referrals:a.referrals,paid_referrals:a.paid_referrals,contest_invited:a.contest_invited,code:a.code,coupon,link:url.href,contestLink:active?contestLink:'',active,ready:!copyLink.disabled,commission_percent:a.commission_percent});
 if(!walletState.allowed)withdrawForm.hidden=true;
 openWithdraw.hidden=affiliateFree?!withdrawForm.hidden:!walletState.allowed||!withdrawForm.hidden;openWithdraw.disabled=affiliateFree&&!walletState.allowed;
 wa.hidden=walletState.allowed||!identityVerified||!canContact;
 if(!affiliateFree&&oldHelp instanceof HTMLElement)oldHelp.hidden=wa.hidden;
 const amount=withdrawForm.elements.namedItem('amount') as HTMLInputElement;amount.min=String(min);amount.max=String(w.available);updatePreview();
 withdrawalHistory.replaceChildren();for(const item of (a.withdrawals??[]).slice().sort((x,y)=>Date.parse(y.created_at)-Date.parse(x.created_at))){const row=document.createElement('article'),amount=document.createElement('strong'),p=document.createElement('p'),date=document.createElement('small');amount.textContent=money(item.amount);p.textContent=statusLabel[item.status]??item.status;date.textContent=new Date(item.created_at).toLocaleString('id-ID',{timeZone:'Asia/Jakarta'})+' WIB';row.append(amount,p,date);for(const line of [item.reference?'Referensi transfer: '+item.reference:'',item.note?'Catatan: '+item.note:''])if(line){const detail=document.createElement('p');detail.textContent=line;row.append(detail);}if(identityVerified&&item.status==='paid'&&item.has_proof){const button=document.createElement('button'),preview=document.createElement('div');button.type='button';button.className='secondary';button.textContent='Lihat bukti transfer';button.onclick=async()=>{button.disabled=true;try{const res=await fetch('/api/registration/affiliate-proof',{method:'POST',credentials:'same-origin',cache:'no-store',headers:{'Content-Type':'application/json'},body:JSON.stringify({id:item.id}),signal:timeoutSignal(12000)});const d=await res.json();if(!res.ok||typeof d.proof!=='string')throw Error(d.error||'Bukti tidak tersedia.');showPayoutProof(preview,d.proof);}catch(e){preview.textContent=e instanceof Error?e.message:'Bukti belum tersedia.';}finally{button.disabled=false;}};row.append(button,preview);}withdrawalHistory.append(row);}if(!a.withdrawals?.length)withdrawalHistory.textContent='Belum ada pencairan.';

}
const editButtons:HTMLButtonElement[]=[];
function setEditAvailability(active:boolean){for(const b of editButtons)b.hidden=!active;form.hidden=couponForm.hidden=true;for(const b of editButtons){b.setAttribute('aria-expanded','false');b.textContent=b.getAttribute('aria-controls')==='editAffiliate'?'Atur kode':'Atur kupon';}}
if(affiliateOnly||fullView){
 const pairs:[HTMLFormElement,string,string][]=[[form,'Atur kode','editAffiliate'],[couponForm,'Atur kupon','editCoupon']];
 for(const [target,label,id] of pairs){const b=document.createElement('button');b.type='button';b.className='secondary affiliateEditToggle';b.textContent=label;b.hidden=true;b.setAttribute('aria-controls',id);b.setAttribute('aria-expanded','false');target.before(b);editButtons.push(b);b.onclick=()=>{target.hidden=!target.hidden;b.setAttribute('aria-expanded',String(!target.hidden));b.textContent=target.hidden?label:'Tutup';if(!target.hidden){const input=target.querySelector('input');if(input&&!input.disabled)input.focus();}};}

}
async function loadCodeLocks(){try{const res=await fetch('/api/threads?action=auto-status',{method:'POST',credentials:'same-origin',cache:'no-store',headers:{'Content-Type':'application/json'},body:'{}',signal:timeoutSignal(9000)});const d=await res.json();if(!res.ok)return;autoCodeLocked=d.codes_locked===true;codeLocked=autoCodeLocked||Date.parse(d.code_edit_after??'')>Date.now();couponLocked=autoCodeLocked||Date.parse(d.coupon_edit_after??'')>Date.now();field.disabled=codeLocked;couponField.disabled=parentField.disabled=couponLocked;const show=(f:HTMLFormElement,locked:boolean,until:string)=>{const n=f.querySelector('.affiliateCodeLock');if(n&&locked)n.textContent=autoCodeLocked?'Terkunci sampai semua konten AUTOJUALAN terbit. Hubungi admin jika ada konten gagal.':'Terkunci hingga '+new Date(until).toLocaleString('id-ID',{timeZone:'Asia/Jakarta'})+' WIB.';};show(form,codeLocked,d.code_edit_after);show(couponForm,couponLocked,d.coupon_edit_after);}catch{/* Database enforces locks even if display refresh fails. */}}
async function run(op='affiliate',data:object={}){if(dashboard){$('ajRefresh').setAttribute('disabled','');notice.textContent=op==='affiliate'?'Memuat data…':'Menyimpan…';}requestButton.disabled=true;const submit=form.querySelector('button')!;submit.disabled=true;const couponSubmit=couponForm.querySelector('button')!;couponSubmit.disabled=true;try{render(await api(op,data));if(!affiliateFree)await loadCodeLocks();}catch(e){
  const message=e instanceof Error?e.message:'Akses belum tersedia.';
  if(!affiliateFree&&$('affiliateData').hidden&&message==='Tiket aktif diperlukan.'){
   document.body.classList.add('afSignedOut');
   $('affiliateHeading').textContent='Masuk ke akun afiliasi';
   document.title='Akses afiliasi — AUTOJUALAN';
   notice.textContent='Buka link masuk pribadi dari admin di browser ini untuk melihat link dan komisi kamu.';
   $('afRegister').textContent='Daftar Autojualan';
  }else notice.textContent=message;
 }finally{if(dashboard)$('ajRefresh').removeAttribute('disabled');requestButton.disabled=false;submit.disabled=codeLocked;couponSubmit.disabled=couponLocked;}}
requestButton.onclick=()=>void run('affiliate-request');
form.onsubmit=e=>{e.preventDefault();if(codeLocked)return;const code=field.value.trim().toUpperCase();if(['MEMBER-AREA','AFFILIASI','UJI-KOTA','KONTES50JUTA','PANDUAN50JUTA'].includes(code)){notice.textContent='Kode dicadangkan. Pilih kode lain.';return;}if(!/^[A-Z0-9][A-Z0-9-]{2,29}$/.test(code)){notice.textContent='Kode 3–30 karakter: huruf, angka, atau tanda hubung.';return;}if(confirm('Simpan kode affiliate ini? Setelah perubahan, kode dikunci selama 30 hari.'))void run('affiliate-save',{code,kind:'affiliate'});};
couponForm.onsubmit=e=>{e.preventDefault();if(couponLocked)return;const code=couponField.value.trim().toUpperCase();if(['MEMBER-AREA','AFFILIASI','UJI-KOTA','KONTES50JUTA','PANDUAN50JUTA'].includes(code)){notice.textContent='Kode dicadangkan. Pilih kode lain.';return;}if(!/^[A-Z0-9][A-Z0-9-]{2,29}$/.test(code)){notice.textContent='Kode 3–30 karakter: huruf, angka, atau tanda hubung.';return;}if(!parentField.value){notice.textContent='Pilih kupon induk aktif terlebih dahulu.';return;}if(confirm('Simpan kode kupon ini? Setelah perubahan, kode dan kupon induk dikunci selama 30 hari.'))void run('affiliate-save',{code,kind:'coupon',parent_coupon_code:parentField.value});};
withdrawForm.onsubmit=async e=>{e.preventDefault();if(submitting||bankSaving||!walletState?.allowed)return;const f=new FormData(withdrawForm);const useSaved=!!bankProfile&&savedCheck.checked;const payload={amount:Number(f.get('amount')),bank:useSaved?'':String(f.get('bank')??'').trim(),holder:useSaved?'':String(f.get('holder')??'').trim(),account:useSaved?'':String(f.get('account')??'').trim(),use_saved_bank:useSaved,bank_version:useSaved?bankProfile!.updated_at:null};if(!Number.isSafeInteger(payload.amount)||payload.amount<walletState.min||payload.amount>walletState.available||!useSaved&&(payload.bank.length<2||payload.holder.length<2||!/^\d{5,30}$/.test(payload.account))){walletMessage.textContent='Periksa nominal dan rekening tujuan.';return;}const serialized=JSON.stringify(payload);if(requestId&&requestPayload!==serialized){walletMessage.textContent='Pengajuan sebelumnya belum terkonfirmasi. Gunakan data yang sama untuk mencoba lagi atau hubungi admin.';return;}if(!confirm('Ajukan '+money(payload.amount)+' ke '+(useSaved?bankProfile!.bank+' • '+bankProfile!.masked_account+' atas nama '+bankProfile!.holder:payload.bank+' • '+payload.account+' atas nama '+payload.holder)+'? Saldo akan ditahan setelah pengajuan tercatat.'))return;if(!requestId){requestId=crypto.randomUUID();requestPayload=serialized;}const submit=withdrawForm.querySelector('button.primary') as HTMLButtonElement;submitting=true;submit.disabled=true;cancel.disabled=true;refreshWallet.disabled=true;try{const result=await api('affiliate-withdraw',{...payload,request_id:requestId});requestId=null;requestPayload='';withdrawForm.reset();savedCheck.checked=!!bankProfile;withdrawForm.hidden=true;render(result);walletMessage.textContent='Pengajuan tercatat. Pantau status di riwayat pencairan.';}catch(e){walletMessage.textContent=(e instanceof Error?e.message:'Pengajuan belum terkonfirmasi.')+' Coba kembali dengan data yang sama.';}finally{submitting=false;submit.disabled=false;cancel.disabled=false;refreshWallet.disabled=false;}};
async function showOfficePromotions(){
 document.body.dataset.affiliateView='promosi';
 document.title='Bahan Promosi — AUTOJUALAN';
 $('affiliateHeading').textContent='Bahan Promosi';$('affiliateOverline').hidden=true;
 $('affiliateData').hidden=true;
 notice.textContent='Menyiapkan bahan promosi…';
 try{
  const a=await api();
  if(!a.enabled||!a.eligible){notice.textContent='Afiliasi belum aktif. Hubungi admin.';return;}
  notice.textContent='';
  const container=document.createElement('div');notice.after(container);
  $('afRegister').hidden=true;
  renderPromotions(a,renderContestInvite(a),container);
 }catch{notice.textContent='Bahan promosi belum bisa dibuka. Tutup lalu coba lagi.';}
}

async function bootAffiliate(){
 const params=new URLSearchParams(location.search),view=viewMode;
 if(!affiliateFree&&window.parent===window&&view){
  const back=document.querySelector<HTMLAnchorElement>('header a:last-child');
  if(back){back.href='/member-area';back.textContent='Beranda member';}
  const home=document.querySelector<HTMLAnchorElement>('header .brand');
  if(home)home.href='/member-area';
 }
 if(params.get('embedded')==='1'&&window.parent!==window){document.body.classList.add('affiliateEmbedded');}
 if(view==='jaringan'){document.body.dataset.affiliateView=view;$('affiliateData').hidden=true;$('affiliateHeading').textContent='Jaringan Saya';$('affiliateOverline').hidden=true;document.title='Jaringan — AUTOJUALAN';const back=document.querySelector<HTMLAnchorElement>('header a:last-child');if(back){back.href='/member-area';back.textContent='Kembali ke Member Area';}}
 if(view==='affiliate'||view==='commission'){
  document.body.dataset.affiliateView=view;
  $('affiliatePromotion').hidden=view==='commission';
  $('affiliateCommission').hidden=view==='affiliate';
  $('affiliateHeading').textContent=view==='commission'?'Komisi Saya':'Affiliate Saya';
  document.title=$('affiliateHeading').textContent+' — AUTOJUALAN';
 }
 const hash=new URLSearchParams(location.hash.slice(1)),token=hash.get('token');
 if(location.hash&&!(affiliateFree&&isContestSection(location.hash))&&!(fullView&&isMemberSection(location.hash))){window.history.replaceState(null,'',location.pathname+location.search);}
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
  document.body.dataset.affiliateView='affiliate-free';document.body.classList.add('contestAffiliateDashboard');
  document.title='Affiliate AUTOJUALAN · Kontes 50 Juta';
  $('affiliateHeading').textContent='Afiliasi saya';$('affiliateOverline').hidden=true;notice.textContent='Memeriksa akses…';
  const back=document.querySelector<HTMLAnchorElement>('header a:last-child');if(back){back.href='/50juta';back.textContent='Kontes 50 Juta';}
  const brand=document.querySelector<HTMLAnchorElement>('header .brand');if(brand)brand.href='/affiliasi';
  const bottom=document.querySelector<HTMLAnchorElement>('main>a:last-child');if(bottom)bottom.hidden=true;
  const access=await checkCityAccess();
  if(access.status==='approved'){location.replace('/member-area');return;}
  if(access.status!=='affiliate_only'){notice.textContent=access.status==='unavailable'?'Akses belum bisa diperiksa. Muat ulang halaman.':'Gunakan Magic Link pribadi dari admin.';return;}
  dashboard=mountContestDashboard(()=>run(),access.member.id);
  // The contest network uses only direct referral data from the scoped affiliate response.
 }
 if(!affiliateFree)mountAffiliateLayout(fullView,affiliateOnly);
 if(networkOnly)$('afRegister').hidden=true;
 if(promoOnly){await showOfficePromotions();return;}
 if(networkOnly){const {mountMemberNetwork}=await import('./memberNetwork.ts');mountMemberNetwork($('memberNetwork'),notice);return;}
 await run();
}
void bootAffiliate().then(()=>{if(!affiliateOnly&&!affiliateFree&&!networkOnly&&!promoOnly){
 mountMemberSupportShortcut();
 for(const id of ['memberThreadsShortcut','memberSupportShortcut']){
  const shortcut=document.getElementById(id);
  if(shortcut)document.querySelector('body>header')?.append(shortcut);
 }
}});

function renderPromotions(a:Referral,contest:string,container:HTMLElement){
  container.replaceChildren();
  if(!a.enabled||!a.eligible){container.textContent='Afiliasi belum aktif.';return;}
  const sales=a.parent_coupons?.some(p=>p.code===a.parent_coupon_code)
   ?new URL(a.code.startsWith('HJ-')?'/?ref='+encodeURIComponent(a.code):'/'+a.code.toLowerCase(),APP_ORIGIN).href:'';
  const host=document.createElement('section');host.id='officePromo';
  const product=document.createElement('select'),channel=document.createElement('select');
  product.setAttribute('aria-label','Program');channel.setAttribute('aria-label','Media promosi');
  product.add(new Option('Kontes 50 Juta','contest'));product.add(new Option('Autojualan','sales'));
  product.value=contest?'contest':'sales';
  for(const name of promoChannels)channel.add(new Option(name,name));
  channel.value=promoChannels[0];
  const message=document.createElement('p');message.setAttribute('aria-live','polite');
  const next=document.createElement('button'),save=document.createElement('button');
  next.type=save.type='button';save.textContent='Salin teks';save.className='primary';
  const poster=document.createElement('a');poster.href='/kontes-media/50-juta.png';
  poster.download='Kontes-50-Juta.png';poster.textContent='Unduh poster kontes';
  let index=0;
  function draw(){

   const goal=product.value==='contest'?'contest':'sales';
   const texts=promoTexts(goal,channel.value as PromoChannel,goal==='contest'?contest:sales,a.coupon_code??a.code);
   const text=texts[index];
   message.textContent=text||(goal==='contest'?'Link kontes belum aktif.':'Buka menu Link dan atur kupon Autojualan.');
   poster.hidden=goal!=='contest';next.disabled=save.disabled=!text;
   next.textContent=text?'Teks lain · '+(index+1)+'/'+texts.length:'Teks lain';
   next.onclick=()=>{if(text){index=(index+1)%texts.length;draw();}};
   save.onclick=()=>{if(text)void copy(text);};
  }
  product.onchange=channel.onchange=()=>{index=0;draw();};
  host.append(product,channel,message,next,save,poster);container.append(host);draw();
}
