import { timeoutSignal } from './requestTimeout.ts';
import {mountMemberSupportShortcut} from './memberSupport.ts';
import {buyerFollowUpUrl} from './affiliateFollowUp.ts';
import {ADMIN_WHATSAPP} from './registrationHandoff.ts';
type Withdrawal={id:string;amount:number;status:string;created_at:string;reference:string|null;note:string|null};
type Wallet={earned:number;paid:number;reserved:number;available:number;shortfall:number};
type Buyer={id:string;name:string;program:string;status:string;amount:number;commission:number;created:string};
type ParentCoupon={code:string;kind:'fixed'|'percent';value:number;discount:number};
type Referral={parent_coupon_code?:string|null;parent_coupons?:ParentCoupon[];coupon_code?:string;member_id?:string;member_name?:string;buyers?:Buyer[];wallet?:Wallet;payout_enabled?:boolean;payout_minimum?:number;can_withdraw?:boolean;withdrawals?:Withdrawal[];code:string;requested:boolean;eligible:boolean;enabled:boolean;discount:number;commission_percent:number;referrals:number;paid_referrals:number;earned:number};
const $=(id:string)=>document.getElementById(id)!;const money=(n:number)=>'Rp'+n.toLocaleString('id-ID');
const notice=$('affiliateNotice'),form=$('editAffiliate') as HTMLFormElement,field=$('customCode') as HTMLInputElement,requestButton=$('requestAffiliate') as HTMLButtonElement,copyCode=$('copyCode') as HTMLButtonElement,copyLink=$('copyLink') as HTMLButtonElement;
const couponForm=$('editCoupon') as HTMLFormElement,couponField=$('customCoupon') as HTMLInputElement,wa=$('withdrawWhatsApp') as HTMLAnchorElement;
const parentField=$('parentCoupon') as HTMLSelectElement,parentPreview=$('parentCouponPreview');let parentCoupons:ParentCoupon[]=[];let commissionPercent=0;let autoCodeLocked=false,codeLocked=false,couponLocked=false;
function previewParent(){const p=parentCoupons.find(c=>c.code===parentField.value);parentPreview.textContent=p?'Potongan '+money(p.discount)+' · komisi '+commissionPercent+'% dari harga setelah diskon.':'Pilih kupon induk yang aktif.';}
parentField.onchange=previewParent;
const withdrawForm=$('withdrawForm') as HTMLFormElement;let requestId:string|null=null;let requestPayload='';
const statusLabel:Record<string,string>={pending:'Menunggu admin',processing:'Sedang diproses',paid:'Dibayar',rejected:'Ditolak'};
async function api(op='affiliate',data:object={}){const res=await fetch('/api/registration/'+op,{method:'POST',credentials:'same-origin',cache:'no-store',headers:{'Content-Type':'application/json'},body:JSON.stringify(data)});const d=await res.json();if(!res.ok||!d.affiliate)throw Error(d.error||'Buka Magic Link tiket aktif Anda terlebih dahulu.');return d.affiliate as Referral;}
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
type KulwaParticipant={id:string;name:string;created:string;game_id:string|null;status:string;amount:number|null;access_suspended:boolean};
function renderBuyers(a:Referral,participants:KulwaParticipant[]=[],unconverted=0){
 const active=a.eligible&&a.enabled,buyers=$('affiliateBuyers'),items=a.buyers??[],existing=new Set(items.map(b=>b.id)),kulwaByGame=new Map(participants.filter(p=>p.game_id).map(p=>[p.game_id!,p]));
 buyers.replaceChildren();$('affiliateCount').textContent=(a.referrals+unconverted)+' pendaftar · '+unconverted+' peserta KULWA belum checkout · '+a.paid_referrals+' lunas';
 const entries:[string,HTMLElement][]=[];
 function make(name:string,detail:string,created:string){const row=document.createElement('article');row.className='affiliateBuyer';const heading=document.createElement('strong');heading.textContent=name;const p=document.createElement('p');p.textContent=detail;const date=document.createElement('small');date.textContent=new Date(created).toLocaleDateString('id-ID',{timeZone:'Asia/Jakarta'});row.append(heading,p,date);entries.push([created,row]);return row;}
 for(const b of items){const lead=kulwaByGame.get(b.id),row=make(b.name,(lead?'KULWA → Game · ':'Game · ')+(lead?.access_suspended?'Akses nonaktif':b.status==='approved'?'Lunas':b.status==='reported'?'Menunggu verifikasi pembayaran':'Belum bayar')+' · '+money(b.amount),b.created);if(active&&b.status==='pending'){const follow=document.createElement('button');follow.type='button';follow.className='affiliateFollowUp';follow.textContent='Follow Up WhatsApp';follow.onclick=()=>void followUp(b,follow,row);row.append(follow);}}
 for(const p of participants){if(p.game_id&&existing.has(p.game_id))continue;make(p.name,!p.game_id?'Peserta KULWA · Belum checkout':'KULWA → Game · '+(p.access_suspended?'Akses nonaktif':p.status==='approved'?'Lunas':p.status==='reported'?'Menunggu verifikasi pembayaran':'Belum bayar')+(p.amount===null?'':' · '+money(p.amount)),p.created);}
 entries.sort((x,y)=>Date.parse(y[0])-Date.parse(x[0]));for(const [,row] of entries)buyers.append(row);if(!entries.length)buyers.textContent='Belum ada peserta atau pembeli.';
}
let kulwaGeneration=0;
async function renderKulwa(a:Referral){
 const g=++kulwaGeneration,button=$('copyKulwa') as HTMLButtonElement,link=$('openKulwa') as HTMLAnchorElement;
 const url='https://hajji.digital/kulwa/'+encodeURIComponent(a.code.toLowerCase());
 $('kulwaLink').textContent=a.eligible?url:'Belum aktif';button.disabled=true;link.hidden=true;
 button.onclick=()=>void copy(url);link.href=url;
 if(!a.eligible||!a.enabled){$('kulwaStats').textContent='Program affiliate belum aktif.';return;}
 $('kulwaStats').textContent='Memuat statistik KULWA…';
 // The authenticated affiliate already owns this link; a statistics outage must not block copying it.
 button.disabled=false;link.hidden=false;
 try{const r=await fetch('/api/kulwa',{method:'POST',credentials:'same-origin',cache:'no-store',headers:{'Content-Type':'application/json'},body:JSON.stringify({op:'stats'}),signal:timeoutSignal(9000)});const d=await r.json();if(g!==kulwaGeneration)return;if(!r.ok)throw Error(d.error||'Data belum tersedia.');if(Array.isArray(d.participants))renderBuyers(a,d.participants,Number(d.unconverted)||0);$('kulwaStats').textContent=(d.open?'Pendaftaran dibuka. ':'Pendaftaran belum dibuka. ')+d.leads+' peserta KULWA · '+d.checkout+' checkout · '+d.paid+' lunas';}catch{
  if(g!==kulwaGeneration)return;
  $('kulwaStats').textContent='Statistik belum dapat dimuat. Link tetap dapat disalin.';
  try{const r=await fetch('/api/kulwa?code='+encodeURIComponent(a.code),{cache:'no-store',signal:timeoutSignal(7000)});const d=await r.json();if(g===kulwaGeneration&&r.ok&&typeof d.open==='boolean')$('kulwaStats').textContent=(d.open?'Pendaftaran dibuka. ':'Pendaftaran belum dibuka. ')+'Statistik belum dapat dimuat.';}catch{/* Do not fabricate a registration status or participant count. */}
 }
}
function render(a:Referral){void renderKulwa(a);
 const active=a.eligible&&a.enabled,custom=!a.code.startsWith('HJ-');$('affiliateData').hidden=false;
 notice.textContent=active?'Program affiliate aktif.':a.eligible?'Program referral sedang dinonaktifkan admin.':'Affiliate belum aktif. Hubungi admin jika tiket sudah lunas.';
 $('affiliateEligibility').textContent=a.eligible?'Tiket lunas. Affiliate aktif tanpa syarat level.':'Akses affiliate belum aktif.';
 const lockNotice=(target:HTMLFormElement)=>{if(target.querySelector('.affiliateCodeLock'))return;const note=document.createElement('p');note.className='muted affiliateCodeLock';note.textContent='Kode hanya bisa diubah sekali setiap 30 hari. Kode affiliate, link, kupon dan kupon induk dikunci sampai seluruh konten AUTOJUALAN benar-benar terbit. Pastikan kode sudah benar sebelum menyimpan.';target.append(note);};lockNotice(form);lockNotice(couponForm);
 requestButton.hidden=true;form.hidden=couponForm.hidden=!active;field.value=custom?a.code:'';const coupon=a.coupon_code??a.code;couponField.value=coupon.startsWith('HJ-')?'':coupon;$('couponCode').textContent=a.eligible?coupon:'Belum aktif';
 const url=new URL(custom?'/'+a.code.toLowerCase():'/lp3?ref='+encodeURIComponent(a.code),'https://hajji.digital');
 $('affiliateCode').textContent=a.eligible?a.code:'Belum aktif';$('affiliateLink').textContent=a.eligible?url.href:'';
 copyCode.disabled=copyLink.disabled=!active;copyCode.onclick=()=>void copy(coupon);copyLink.onclick=()=>void copy(url.href);
 parentCoupons=a.parent_coupons??[];commissionPercent=a.commission_percent;parentField.replaceChildren(new Option('Pilih kupon induk',''));for(const p of parentCoupons)parentField.add(new Option(p.code+' · '+(p.kind==='percent'?p.value+'%':money(p.discount)),p.code));parentField.value=a.parent_coupon_code??'';previewParent();$('affiliateTerms').textContent=parentField.value?'Induk aktif: '+parentField.value+' · Potongan '+money(a.discount):'Kupon induk belum aktif. Pilih kupon induk sebelum membagikan kode.';copyCode.disabled=copyLink.disabled=!active||!parentField.value;
 $('affiliateCount').textContent=a.referrals+' pendaftar · '+a.paid_referrals+' lunas';$('affiliateEarned').textContent=money(a.wallet?.earned??a.earned);
 const w=a.wallet??{earned:a.earned,paid:0,reserved:0,available:0,shortfall:0},min=a.payout_minimum??50000;
 $('walletUnpaid').textContent=money(Math.max(0,w.earned-w.paid));
 $('walletAvailable').textContent='Siap dicairkan: '+money(w.available);
 $('walletReserved').textContent=w.reserved>0?'Dalam proses: '+money(w.reserved):'';
 $('walletPaid').textContent=money(w.paid);
 $('walletPolicy').textContent=(a.payout_enabled?'Minimum pencairan '+money(min):'Pencairan melalui formulir sedang ditutup; hubungi admin via WhatsApp jika ada saldo.')+' · Transfer manual oleh admin.';
 const canContact=Boolean(a.eligible&&w.available>0);wa.setAttribute('aria-disabled',String(!canContact));if(canContact){wa.href='https://wa.me/'+ADMIN_WHATSAPP+'?text='+encodeURIComponent('Assalamualaikum Admin HAJJI.DIGITAL, saya ingin mengajukan pencairan komisi.\nNama: '+(a.member_name??'—')+'\nID: '+(a.member_id??'—')+'\nKode affiliate: '+a.code+'\nSaldo tersedia: '+money(w.available)+'\nMohon verifikasi saldo dan panduan pencairan.');}else wa.removeAttribute('href');
 renderBuyers(a);
 withdrawForm.hidden=!(a.can_withdraw&&a.payout_enabled&&w.available>=min);
 const amount=withdrawForm.elements.namedItem('amount') as HTMLInputElement;amount.min=String(min);amount.max=String(w.available);
 const history=$('withdrawHistory');history.replaceChildren();for(const item of a.withdrawals??[]){const p=document.createElement('p');p.textContent=money(item.amount)+' · '+(statusLabel[item.status]??item.status)+' · '+new Date(item.created_at).toLocaleDateString('id-ID')+(item.reference?' · Ref: '+item.reference:'')+(item.note?' · '+item.note:'');history.append(p);}if(!a.withdrawals?.length)history.textContent='Belum ada pencairan.';

}
async function loadCodeLocks(){try{const res=await fetch('/api/threads?action=auto-status',{method:'POST',credentials:'same-origin',cache:'no-store',headers:{'Content-Type':'application/json'},body:'{}',signal:timeoutSignal(9000)});const d=await res.json();if(!res.ok)return;autoCodeLocked=d.codes_locked===true;codeLocked=autoCodeLocked||Date.parse(d.code_edit_after??'')>Date.now();couponLocked=autoCodeLocked||Date.parse(d.coupon_edit_after??'')>Date.now();field.disabled=codeLocked;couponField.disabled=parentField.disabled=couponLocked;const show=(f:HTMLFormElement,locked:boolean,until:string)=>{const n=f.querySelector('.affiliateCodeLock');if(n&&locked)n.textContent=autoCodeLocked?'Terkunci sampai semua konten AUTOJUALAN terbit. Hubungi admin jika ada konten gagal.':'Terkunci hingga '+new Date(until).toLocaleString('id-ID',{timeZone:'Asia/Jakarta'})+' WIB.';};show(form,codeLocked,d.code_edit_after);show(couponForm,couponLocked,d.coupon_edit_after);}catch{/* Database enforces locks even if display refresh fails. */}}
async function run(op='affiliate',data:object={}){requestButton.disabled=true;const submit=form.querySelector('button')!;submit.disabled=true;const couponSubmit=couponForm.querySelector('button')!;couponSubmit.disabled=true;try{render(await api(op,data));await loadCodeLocks();}catch(e){notice.textContent=e instanceof Error?e.message:'Akses belum tersedia.';}finally{requestButton.disabled=false;submit.disabled=codeLocked;couponSubmit.disabled=couponLocked;}}
requestButton.onclick=()=>void run('affiliate-request');
form.onsubmit=e=>{e.preventDefault();if(codeLocked)return;const code=field.value.trim().toUpperCase();if(!/^[A-Z0-9][A-Z0-9-]{2,29}$/.test(code)){notice.textContent='Kode 3–30 karakter: huruf, angka, atau tanda hubung.';return;}if(confirm('Simpan kode affiliate ini? Setelah perubahan, kode dikunci selama 30 hari.'))void run('affiliate-save',{code,kind:'affiliate'});};
couponForm.onsubmit=e=>{e.preventDefault();if(couponLocked)return;const code=couponField.value.trim().toUpperCase();if(!/^[A-Z0-9][A-Z0-9-]{2,29}$/.test(code)){notice.textContent='Kode 3–30 karakter: huruf, angka, atau tanda hubung.';return;}if(!parentField.value){notice.textContent='Pilih kupon induk aktif terlebih dahulu.';return;}if(confirm('Simpan kode kupon ini? Setelah perubahan, kode dan kupon induk dikunci selama 30 hari.'))void run('affiliate-save',{code,kind:'coupon',parent_coupon_code:parentField.value});};
withdrawForm.onsubmit=async e=>{e.preventDefault();const f=new FormData(withdrawForm);const payload={amount:Number(f.get('amount')),bank:String(f.get('bank')).trim(),holder:String(f.get('holder')).trim(),account:String(f.get('account')).trim()};if(!confirm('Ajukan pencairan '+money(payload.amount)+' ke rekening yang diisi?'))return;const serialized=JSON.stringify(payload);if(requestPayload!==serialized||!requestId){requestId=crypto.randomUUID();requestPayload=serialized;}const submit=withdrawForm.querySelector('button')!;submit.disabled=true;try{const result=await api('affiliate-withdraw',{...payload,request_id:requestId});requestId=null;requestPayload='';withdrawForm.reset();render(result);notice.textContent='Pengajuan pencairan tercatat.';}catch(e){notice.textContent=e instanceof Error?e.message:'Pengajuan belum terkonfirmasi. Coba lagi dengan data yang sama.';}finally{submit.disabled=false;}};
async function bootAffiliate(){
 const params=new URLSearchParams(location.search),view=params.get('view');
 if(params.get('embedded')==='1'&&window.parent!==window){document.body.classList.add('affiliateEmbedded');}
 if(view==='affiliate'||view==='commission'){
  document.body.dataset.affiliateView=view;
  $('affiliatePromotion').hidden=view==='commission';
  $('affiliateCommission').hidden=view==='affiliate';
  $('affiliateHeading').textContent=view==='commission'?'Komisi Saya':'Affiliate Saya';
  $('affiliateOverline').textContent=view==='commission'?'PENGHASILAN AFFILIATE':'PROGRAM AFFILIATE';
  document.title=$('affiliateHeading').textContent+' — HAJJI.DIGITAL';
 }
 const hash=new URLSearchParams(location.hash.slice(1)),token=hash.get('token');
 if(location.hash){history.replaceState(null,'',location.pathname+location.search);}
 if(token!==null||new URLSearchParams(location.search).get('access')==='1'){
  if(!token||!/^[a-f0-9]{64}$/.test(token)){notice.textContent='Magic Link affiliate tidak valid. Gunakan tautan lengkap dari admin.';return;}
  try{const res=await fetch('/api/registration/redeem',{method:'POST',credentials:'same-origin',cache:'no-store',headers:{'Content-Type':'application/json'},body:JSON.stringify({token}),signal:timeoutSignal(8000)});const data=await res.json();if(!res.ok||data.registration?.status!=='approved'||data.registration.access_suspended)throw Error(data.error||'Magic Link affiliate belum aktif.');history.replaceState(null,'',location.pathname);}
  catch(e){notice.textContent=e instanceof Error?e.message:'Akses affiliate gagal. Buka kembali Magic Link dari admin.';return;}
 }
 await run();
}
void bootAffiliate().then(()=>mountMemberSupportShortcut());
