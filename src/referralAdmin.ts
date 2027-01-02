import {registrationTime} from './memberRegistrationTime.ts';
import {memberProductNav} from './adminNavigation.ts';
import {rest} from './commercialApi.ts';
import {createPayoutInbox,type PayoutInbox} from './payoutInbox.ts';
import {encodePayoutProof,showPayoutProof} from './payoutProof.ts';
import {mountAffiliateCommand} from './affiliateCommand.ts';
import {contestRegistrationTime,contestParticipants,contestParticipantCounts,filterContestParticipants,normalizeContestPhone,type ContestStatus} from './contestAdminParticipants.ts';
type Wallet={earned:number;paid:number;reserved:number;available:number;shortfall:number};
type ParentCoupon={code:string;kind:'fixed'|'percent';value:number;enabled:boolean};
type Member={contest_registration_status?:'registered'|null;contest_registered_at?:string|null;contest_invited?:number;contest_payout_verified?:boolean;affiliate_type?:'contest'|'paid';coupon_code?:string|null;parent_coupon_code?:string|null;id:string;name:string;email:string|null;phone:string|null;code:string|null;active:boolean;requested_at:string;referrals:number;paid_referrals:number;earned:number;wallet:Wallet};
type AdminPayoutBank={bank:string;holder:string;account:string;updated_at:string;pending_identity?:boolean};
type PayoutDestination={name:string;available:number;shortfall:number;bank_profile:AdminPayoutBank|null};
type Withdrawal={admin_quick_record?:boolean;has_proof?:boolean;id:string;registration_id:string;name:string;amount:number;bank:string|null;holder:string|null;account:string|null;status:string;created_at:string;reference:string|null;note:string|null;mine:boolean};
type Traffic={game_visits:number;kulwa_visits:number};
type Config={self_purchase_earned?:number;payout_inbox?:PayoutInbox;traffic?:Record<string,Traffic>|null;parent_coupons?:ParentCoupon[];members?:Member[];withdrawals?:Withdrawal[];enabled:boolean;discount:number;commission_percent:number;free_commission_percent?:number|null;contest_group_url?:string|null;paid_referrals:number;earned:number;payout_enabled?:boolean;payout_minimum?:number};
async function rpc(op:string,data:object={}){
 const base=await rest<Config>('rpc/hajji_referral_admin',{auth:true,method:'POST',body:{op,data}});
 let timer:ReturnType<typeof setTimeout>|undefined;
 try{base.traffic=await Promise.race([rest<Record<string,Traffic>>('rpc/hajji_affiliate_traffic_admin',{auth:true,method:'POST',body:{}}),new Promise<null>(resolve=>{timer=setTimeout(()=>resolve(null),4500);})]);}catch{base.traffic=null;}finally{if(timer!==undefined)clearTimeout(timer);}
 return base;
}
const money=(v:number)=>'Rp'+v.toLocaleString('id-ID');
const status:Record<string,string>={pending:'Menunggu',processing:'Diproses',paid:'Dibayar',rejected:'Ditolak'};
function node<K extends keyof HTMLElementTagNameMap>(tag:K,text=''){const el=document.createElement(tag);el.textContent=text;return el;}
export type AffiliateDashboardSnapshot={active:number|null;earned:number|null;paid:number|null;reserved:number|null;available:number|null};
export function mountReferralAdmin(onDashboard?:(snapshot?:AffiliateDashboardSnapshot)=>void){
 const f=document.getElementById('referralSettings') as HTMLFormElement,n=document.getElementById('referralNotice')!,t=document.getElementById('referralTotals')!;
 const paidRate=f.elements.namedItem('commission_percent') as HTMLInputElement;
 const paidLabel=paidRate.closest('label')!;paidLabel.firstChild!.textContent='Affiliate Berbayar (%)';
 const enabled=f.elements.namedItem('enabled') as HTMLInputElement,enabledLabel=enabled.closest('label')!;
 const saveButton=f.querySelector('button')!;saveButton.textContent='Simpan pengaturan';
 const freeRate=node('label','Affiliate Gratis / Kontes (%)');const input=node('input');input.type='number';input.name='free_commission_percent';input.min='0';input.max='50';input.step='1';input.placeholder='Belum diatur';freeRate.append(input);
 const freeHelp=node('small','Kosong = komisi penjualan affiliate gratis nonaktif.');freeHelp.id='freeCommissionHelp';input.setAttribute('aria-describedby',freeHelp.id);freeRate.append(freeHelp);
 const rates=node('div');rates.className='affiliateSettingsGrid';rates.append(paidLabel,freeRate);
 const commission=node('section');commission.className='affiliateSettingsSection';commission.append(node('h3','Komisi Affiliate'),rates,enabledLabel);
 const contestGroup=node('label','Link Grup WhatsApp');const groupInput=node('input');groupInput.type='url';groupInput.name='contest_group_url';groupInput.placeholder='https://chat.whatsapp.com/...';groupInput.autocomplete='off';groupInput.spellcheck=false;contestGroup.append(groupInput);
 const contest=node('section');contest.id='contestSettings';contest.className='affiliateSettingsSection';contest.append(node('h3','Kontes 50 Juta'),contestGroup);
 const settings=node('section');settings.className='affiliateSettingsSection';settings.innerHTML='<h3>Pencairan Komisi</h3><p>Komisi dibayarkan langsung oleh admin melalui Data Affiliate.</p><input type="checkbox" name="payout_enabled" hidden disabled><input type="number" name="payout_minimum" value="50000" hidden>';
 const actions=node('div');actions.className='affiliateSettingsActions';actions.append(saveButton);
 f.classList.remove('bankSettings');f.classList.add('affiliateSettingsForm');const group=(title:string,content:HTMLElement)=>{
  const box=node('details');box.className='affiliateSettingGroup';
  content.querySelector('h3')?.remove();
  box.append(node('summary',title),content);
  return box;
 };
 const commissionGroup=group('Komisi affiliate',commission);
 const payoutGroup=group('Pencairan komisi',settings);
 const contestGroupBox=group('Grup WA Kontes',contest);
 f.replaceChildren(commissionGroup,payoutGroup,contestGroupBox,actions);
 f.addEventListener('invalid',event=>{
  const box=(event.target as HTMLElement).closest('details');
  if(box)box.open=true;
 },true);
 saveButton.disabled=true;
 const list=node('div'),payout=node('div'),overview=node('div'),tabs=node('nav'),settingsPanel=node('div'),commandPanel=node('div');
 list.className=payout.className=settingsPanel.className=commandPanel.className='affiliateWorkspace';overview.className='affiliateOverview';tabs.className='affiliateTabs';tabs.setAttribute('aria-label','Menu pengelolaan affiliate');
 const root=f.closest('#referrals')!;root.querySelector(':scope > h2 + p.muted')?.remove();
 const oldHelp=t.nextElementSibling;if(oldHelp?.classList.contains('muted'))oldHelp.remove();
 f.before(tabs,list,payout,commandPanel,settingsPanel);tabs.before(n);payout.append(overview);
 const styles=node('style');styles.textContent=`
 #referrals{min-width:0}#referrals .affiliateWorkspace[hidden],#referrals .affiliateOverview[hidden]{display:none!important}
 #referrals .affiliateSettingsForm{display:grid;gap:0;max-width:820px;margin:0;min-width:0}
 #referrals .affiliateSettingsSection{display:grid;gap:12px;min-width:0;padding:16px 0;border-bottom:1px solid var(--admin-border)}
 #referrals .affiliateSettingGroup{border-top:1px solid var(--admin-border)}
 #referrals .affiliateSettingGroup>summary{cursor:pointer;padding:13px 0;font-weight:650;font-size:14px}
 #referrals .affiliateSettingGroup[open]>summary{color:var(--admin-gold)}
 #referrals .affiliateSettingGroup .affiliateSettingsSection{padding:0 0 12px;border:0}
 #referrals .affiliateSettingsSection h3{margin:0;font-size:16px;line-height:1.25;font-weight:750;color:var(--admin-text)}
 #referrals .affiliateSettingsGrid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px;align-items:start}
 #referrals .affiliateSettingsForm label{display:grid;gap:5px;font-size:13px;font-weight:650;min-width:0;line-height:1.4;color:var(--admin-text)}
 #referrals .affiliateSettingsForm input:not([type=checkbox]){box-sizing:border-box;width:100%;min-width:0;min-height:42px;padding:8px 11px;font-size:15px}
 #referrals .affiliateSettingsForm input[type=number]{font-variant-numeric:tabular-nums}
 #referrals .affiliateSettingsForm label.check{display:flex;gap:8px;align-items:center;min-height:32px}
 #referrals .affiliateSettingsForm .check input{width:18px;height:18px;min-height:0;flex:0 0 18px;margin:0}
 #referrals .affiliateSettingsForm small{font-size:11px;font-weight:400;color:var(--admin-muted);line-height:1.35}
 #referrals .affiliateSettingsActions{display:flex;justify-content:flex-start;padding-top:14px}
 #referrals .affiliateSettingsActions button{padding:10px 22px;min-height:42px}
 @media(max-width:640px){#referrals .affiliateSettingsGrid{grid-template-columns:minmax(0,1fr);gap:10px}#referrals .affiliateSettingsForm input:not([type=checkbox]){font-size:16px}#referrals .affiliateSettingsActions button{width:100%}}
 #referrals .affiliateOverview{margin:20px 0}#referrals .affiliateFinanceGrid{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:12px}
 #referrals .affiliateMetric{min-width:0;padding:15px;border:1px solid #b99a5444;border-radius:12px;background:#b99a5408}
 #referrals .affiliateMetric strong{display:block;font-size:clamp(1.1rem,2vw,1.55rem);margin-top:8px;overflow-wrap:anywhere;font-variant-numeric:tabular-nums;color:#e4c580}
 #referrals .affiliateTabs{display:flex;gap:6px;flex-wrap:wrap;margin:20px 0 12px;border-bottom:1px solid #b99a5444;padding-bottom:10px}
 #referrals .affiliateTabs button{padding:10px 14px;border:1px solid #b99a5444;border-radius:8px;background:transparent;color:inherit;cursor:pointer}
 #referrals .affiliateTabs button[aria-pressed=true]{background:#d6b66c;color:#17130c;border-color:#d6b66c;font-weight:700}
 #referrals .affiliateWorkspace{min-width:0;padding:16px 0}
 #referrals .affiliateSectionHeader{display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap;margin-bottom:12px}
 #referrals .affiliateSectionHeader h3{margin:0}
 #referrals #referralNotice:empty{display:none}
 #referrals .affiliateCommand.panel{padding:0;border:0;background:transparent;box-shadow:none}
 #referrals .affiliateCommand .commandGrid{grid-template-columns:repeat(auto-fit,minmax(160px,1fr))}
 #referrals .affiliateCommand .commandHint{margin:12px 0}
 #referrals .affiliateTable td:last-child button{margin:4px 0;padding:7px 10px}
 #referrals .contestMagicControls{display:grid;gap:6px;max-width:440px;margin:8px 0;border:1px solid var(--admin-border);padding:10px;border-radius:8px}
 #referrals .contestMagicControls textarea{width:100%;min-width:0;resize:vertical;font:inherit;overflow-wrap:anywhere}
 #referrals .contestMagicControls a{font-weight:700;color:var(--admin-gold)}
 #referrals .contestMagicControls [hidden]{display:none!important}
 @media(max-width:1000px){#referrals .affiliateFinanceGrid{grid-template-columns:repeat(2,minmax(0,1fr))}}
 #referrals .affiliateWorkspace h3{margin:0 0 12px}#referrals .affiliateWorkspace .panel{margin:0}
 #referrals .affiliateTableWrap{overflow-x:auto;max-width:100%;border:1px solid #b99a5440;border-radius:10px}
 #referrals .affiliateTable{width:100%;min-width:900px;border-collapse:collapse;font-size:.88rem}
 #referrals .affiliateTable th,#referrals .affiliateTable td{padding:12px 10px;border-bottom:1px solid #b99a5426;text-align:left;vertical-align:middle}
 #referrals .affiliateTable th{background:#b99a5414;font-size:.76rem;white-space:nowrap}
 #referrals .affiliateTable tbody tr:last-child td{border-bottom:0}#referrals .affiliateTable tbody tr:hover{background:#b99a5408}
 #referrals .affiliateTable small{display:block;margin-top:4px;opacity:.75;overflow-wrap:anywhere}
 #referrals .affiliateTable .affMoney{text-align:right;white-space:nowrap;font-variant-numeric:tabular-nums}
 #referrals .affiliateTable details{min-width:140px}#referrals .affiliateTable summary{cursor:pointer;color:#e4c580}
 #referrals .affStatus{display:inline-block;border:1px solid #b99a5455;border-radius:20px;padding:3px 8px;white-space:nowrap;font-size:.75rem}
 #referrals .affStatus[data-state=active],#referrals .affStatus[data-state=paid]{color:#86d6a1;border-color:#86d6a155}
 #referrals .affStatus[data-state=processing],#referrals .affStatus[data-state=pending]{color:#e4c580}
 #referrals .affiliatePager{display:flex;align-items:center;justify-content:flex-end;gap:10px;flex-wrap:wrap;margin-top:12px}
 #referrals .affiliateFilters button{display:none}
 #referrals .affiliateFilters{display:grid;grid-template-columns:1.55fr 1fr 1.1fr 1.15fr;gap:8px;margin:0 0 14px}
 #referrals .affiliateFilters>*{width:100%;min-width:0;box-sizing:border-box;min-height:44px}
 #referrals .affiliateWorkspace{scroll-margin-top:76px}
 #referrals.rosterMode>h2{display:none}
 #referrals .rosterHead{display:flex;align-items:center;flex-wrap:wrap;gap:8px;margin:0 0 16px}
 #referrals .rosterHead h2{font-size:clamp(19px,2vw,22px);line-height:1.15;margin:0;letter-spacing:-.035em}
 #referrals .rosterHead .affiliateFilterResult{font-size:14px;color:var(--admin-muted);font-variant-numeric:tabular-nums;margin-right:auto}
 #referrals .rosterTools{display:flex;align-items:center;gap:6px;flex-wrap:wrap}
 #referrals .rosterTools :is(button,a){display:inline-flex;align-items:center;justify-content:center;min-height:42px;padding:8px 12px;font-size:13px;font-weight:650;border-radius:9px;text-decoration:none}
 #referrals .rosterTools button[aria-expanded=true]{border-color:var(--admin-gold)}
 #referrals .affiliatePerformance{margin:0 0 16px}
 #referrals .affiliatePerformance p{margin:8px 0 0;font-size:13px}
 #referrals .rosterWrap{border:1px solid var(--admin-border);border-radius:12px;overflow:hidden}
 #referrals .rosterTable{border-collapse:collapse;width:100%;min-width:0;table-layout:fixed;font-size:13px;color:var(--admin-text);font-variant-numeric:tabular-nums}
 #referrals .rosterTable :is(th,td){text-align:left;vertical-align:middle;padding:8px 10px;border:0;white-space:normal;overflow-wrap:anywhere;line-height:1.4}
 #referrals .rosterTable th{background:var(--admin-field);color:var(--admin-muted);font-size:13px;font-weight:600}
 #referrals .rosterTable th:first-child{width:30%}
 #referrals .rosterTable th:nth-child(2){width:15%}
 #referrals .rosterTable th:last-child{width:110px}
 #referrals .rosterTable .affMoney,#referrals .rosterTable tr>:last-child{text-align:right}
 #referrals .rosterTable td{border-top:1px solid var(--admin-border)}
 #referrals .rosterTable td:before{content:none}
 #referrals .rosterTable td:first-child{font-weight:400}
 #referrals .rosterTable td strong{font-size:13px}
 #referrals .rosterTable td small{display:block;color:var(--admin-muted);font-size:12px;margin-top:2px}
 #referrals .rosterTable td.affMoney{font-weight:650}
 #referrals .rosterTable tbody tr:hover{background:#ffffff04}
 #referrals .rosterTable button{min-height:42px;padding:9px 17px;font-size:13px}
 @media(min-width:768px) and (pointer:fine){#referrals .rosterTable button{min-height:34px;padding:6px 14px}}
 #referrals .rosterTable .affStatus{background:#303030;color:#ddd;border:0;font-size:12px;padding:4px 9px}
 #referrals .rosterTable .affStatus[data-state=active]{color:#9ae3b5;background:#1a392b}
 .contestManageDialog.affiliateDialog :is(dt,dd,summary,p){font-size:14px;line-height:1.45}
 .affiliateDialog summary{cursor:pointer;font-weight:700;color:var(--admin-gold);padding:11px 0}
 .affiliateDialog details{border-top:1px solid var(--admin-border);margin-top:12px;overflow-wrap:anywhere}
 .affiliateDialog details p{margin:0 0 8px;color:var(--admin-muted)}
 .affiliateDialog .contestDialogActions :is(button,p){margin:0}
 .affiliateDialog [role=status]:empty{display:none}
 @media(max-width:960px){
  #referrals .affiliateFilters{grid-template-columns:repeat(3,minmax(0,1fr))}
  #referrals .affiliateFilters input{grid-column:1/-1}
 }
 @media(max-width:767px){
  #referrals .rosterWrap{border:0;overflow:visible}
  #referrals .rosterTable,#referrals .rosterTable tbody{display:block}
  #referrals .rosterTable thead{position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%)}
  #referrals .rosterTable tbody tr{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr) auto;align-items:center;gap:12px 6px;border:1px solid var(--admin-border);border-radius:12px;margin-bottom:9px;padding:13px;min-width:0}
  #referrals .rosterTable tbody td{display:block;min-width:0;text-align:left;border:0;padding:0}
  #referrals .rosterTable td:first-child{grid-column:1/3}
  #referrals .rosterTable td:nth-child(2),#referrals .rosterTable tbody td:last-child{text-align:right}
  #referrals .rosterTable .affMoney:before{content:attr(data-label);text-transform:none;display:block;font-size:12px;color:var(--admin-muted);font-weight:400}
  #referrals .rosterTable button{padding:8px 12px}
  #referrals .affiliatePager{justify-content:space-between;gap:5px}
  #referrals .affiliatePager button{padding:8px;min-height:42px}
 }
 @media(max-width:360px){
  #referrals .rosterTable tbody tr{grid-template-columns:repeat(2,minmax(0,1fr))}
  #referrals .rosterTable td:first-child{grid-column:1}
  #referrals .rosterTable tbody td:last-child{grid-column:1/-1}
  #referrals .rosterTable button{width:100%}
 }
 @media(max-width:540px){
  #referrals .rosterHead{gap:10px;margin-bottom:10px}
  #referrals .rosterTools{width:100%;display:grid;grid-template-columns:repeat(2,minmax(0,1fr))}
  #referrals .rosterTools :is(button,a){flex:1 1 auto;padding:8px 5px}
  #referrals .affiliateFilters{grid-template-columns:minmax(0,1fr) auto;gap:6px}
  #referrals .affiliateFilters input{grid-column:auto;font-size:16px}
  #referrals .affiliateFilters button{display:block;width:auto}
  #referrals .affiliateFilters button[aria-expanded=false]~select{display:none}
  #referrals .affiliateFilters select{grid-column:1/-1;padding-inline:8px;font-size:16px}
 }
 #referrals .affiliateMetric{border-color:var(--admin-border);background:var(--admin-field)}
 #referrals .affiliateMetric strong{color:var(--admin-text)}
 #referrals .affiliateTabs button[aria-pressed=true]{background:var(--admin-gold);color:#111;border-color:var(--admin-gold)}
 #referrals .affiliateTabs button{border-color:var(--admin-border);min-height:42px}
 #referrals .affiliateWorkspace :is(button,summary){max-width:100%;white-space:normal}
 #referrals .affiliateWorkspace .commandControls>*{min-height:44px}
 #referrals .affiliateCommand .commandGrid{grid-template-columns:repeat(2,minmax(0,1fr))}
 #referrals .affiliateTableWrap{border-color:var(--admin-border)}
 @media(max-width:1400px){
  #referrals .affiliateTableWrap{overflow:visible;border:0;border-radius:0}
  #referrals .affiliateTable,#referrals .affiliateTable tbody{display:block;width:100%;min-width:0}
  #referrals .affiliateTable thead{position:absolute!important;width:1px;height:1px;padding:0;overflow:hidden;clip-path:inset(50%);white-space:nowrap}
  #referrals .affiliateTable tbody tr{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px 14px;min-width:0;border:1px solid var(--admin-border);border-radius:12px;background:var(--admin-field);padding:12px;margin:0 0 10px}
  #referrals .affiliateTable tbody td{display:block;padding:0;min-width:0;border:0!important;text-align:left!important;white-space:normal;overflow-wrap:anywhere;font-size:13px}
  #referrals .affiliateTable tbody td:not(:first-child):before{content:attr(data-label);display:block;margin-bottom:4px;font-size:11px;color:var(--admin-muted);font-weight:600}
  #referrals .affiliateTable tbody td:first-child,#referrals .affiliateTable tbody td:last-child{grid-column:1/-1}
  #referrals .affiliateTable tbody td:last-child{border-top:1px solid var(--admin-border)!important;padding-top:8px}
  #referrals .affiliateTable tbody td:last-child :is(button,summary){min-height:40px}
  #referrals .affiliateTable details{min-width:0}
 }
 @media(max-width:640px){#referrals .affiliateFinanceGrid{grid-template-columns:repeat(2,minmax(0,1fr));gap:8px}#referrals .affiliateMetric{padding:10px}#referrals .affiliateTabs button{flex:1 1 40%}#referrals .affiliateWorkspace{padding:8px 0}#referrals .affiliateTable tbody td:nth-child(5):not(.affMoney){grid-column:1/-1}}
 /* Contest participant manager mirrors Member's compact admin treatment only. */
 #referrals.contestAdminMode>h2{display:none}
 #referrals.contestAdminMode .affiliateWorkspace{padding:0}
 #referrals .contestAdminHead{display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap;margin:0 0 10px}
 #referrals .contestAdminHead h2{font-size:clamp(19px,2vw,22px);line-height:1.15;margin:0;letter-spacing:-.035em}
 #referrals .contestAdminActions,#referrals .contestStatusTabs{display:flex;align-items:center;gap:7px;flex-wrap:wrap}
 #referrals .contestAdminActions button{min-height:44px;padding:10px 15px}
 #referrals .contestAdminSummary{margin:0 0 10px}
 #referrals .contestStatusTabs{margin:0 0 14px}
 #referrals .contestStatusTabs button{color:var(--admin-text);background:var(--admin-field);border:1px solid var(--admin-border);min-height:42px;padding:9px 14px;border-radius:10px;font-weight:800}
 #referrals .contestStatusTabs button[aria-pressed=true]{color:#141414;background:#ffea00;border-color:#ffea00}
 #referrals .contestAdminFilters{display:grid;grid-template-columns:minmax(0,2.5fr) minmax(145px,1fr) auto;align-items:end;gap:9px;margin:0 0 12px}
 #referrals .contestAdminFilters label{display:grid;gap:5px;font-size:13px;font-weight:700;min-width:0}
 #referrals .contestAdminFilters :is(input,select,button){min-width:0;width:100%;min-height:43px}
 #referrals .contestAdminResult{font-size:13px;color:var(--admin-muted);margin:12px 0 8px}
 #referrals .contestAdminRows{display:grid;gap:7px}
 #referrals :is(.contestAdminTableHead,.contestAdminTableRow){display:grid;grid-template-columns:27px minmax(0,2fr) 100px minmax(0,1.24fr) minmax(0,1fr) minmax(0,.9fr) minmax(78px,.75fr);align-items:center;gap:10px;padding:12px;border:1px solid var(--admin-border);border-radius:11px;background:var(--admin-field)}
 #referrals .contestAdminTableHead{padding:10px 12px;min-height:38px;text-transform:uppercase;color:#ffea00;font-size:11px;font-weight:800}
 #referrals .contestAdminCell{display:grid;gap:3px;min-width:0;overflow-wrap:anywhere;font-size:13px;color:var(--admin-text)}
 #referrals .contestAdminCell strong{font-size:13px;font-weight:750;line-height:1.3}
 #referrals .contestAdminCell[data-label=Peserta] strong{font-size:14px}
 #referrals .contestAdminCell small{color:var(--admin-muted);font-size:12px;line-height:1.35}
 #referrals .contestStatusChip{padding:4px 8px;border-radius:20px;width:fit-content;font-size:10px;font-weight:800;line-height:1.2;background:#323232;color:#e2e2e2}
 #referrals .contestStatusChip[data-state=active]{background:#1a3b2b;color:#9ae3b5}
 #referrals .contestUpgradeButton{width:100%;min-height:40px;font-size:12px;font-weight:800;padding:8px 4px;border-color:#ffea00;color:#ffea00;border-radius:9px}
 #referrals .contestManageButton{background:#ffea00!important;border-color:#ffea00!important;color:#111!important;font-size:12px;font-weight:800;min-height:40px;padding:9px 12px;border-radius:9px;width:100%}
 .hajjiAdmin dialog.contestManageDialog{max-height:calc(100dvh - 26px);width:min(520px,94vw);padding:19px;background:var(--admin-surface,#171717);color:#fff;border:1px solid #555;overflow:auto}
 .contestManageDialog .contestDialogHead{display:flex;align-items:center;justify-content:space-between;gap:12px;margin:0 0 12px}
 .contestManageDialog .contestDialogHead h2{margin:0;font-size:22px;color:#fff}
 .contestManageDialog .contestDialogHead button{font-size:22px;min-width:38px;min-height:38px;padding:4px}
 .contestManageDialog .contestManageIdentity{display:grid;gap:3px;overflow-wrap:anywhere;background:#242424;border:1px solid #414141;border-radius:10px;padding:12px;margin-bottom:12px}
 .contestManageDialog .contestManageIdentity strong{font-size:18px}
 .contestManageDialog .contestManageIdentity :is(span,small){font-size:13px;color:#d3d3d3}
 .contestManageDialog .contestManageDetails{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:7px;margin:0 0 12px}
 .contestManageDialog .contestManageDetails div{display:grid;gap:4px;border:1px solid #414141;background:#202020;border-radius:8px;padding:10px;min-width:0;overflow-wrap:anywhere}
 .contestManageDialog .contestManageDetails dt{font-size:11px;color:#aaa}.contestManageDialog .contestManageDetails dd{margin:0;font-size:13px;font-weight:700;color:#fff}
 .contestManageDialog .contestMagicControls{display:grid;gap:7px;border:1px solid #414141;padding:11px;border-radius:10px;margin:8px 0}
 .contestManageDialog .contestMagicControls textarea{width:100%;min-width:0;border-radius:8px;resize:vertical;background:#131313;color:#fff;border:1px solid #555}
 .contestManageDialog :is(button,a.secondary){min-height:42px}.contestManageDialog a.secondary{display:inline-flex;justify-content:center;align-items:center;text-decoration:none;padding:10px 13px}
 .contestManageDialog .contestMagicControls [hidden]{display:none!important}.contestManageDialog .contestMagicControls a{color:#ffea00;font-weight:700}
 .contestManageDialog :is(.contestDialogActions,.contestManualSuccess){display:grid;gap:8px;margin-top:12px}
 .contestManageDialog .contestManageForm{gap:10px}.contestManageDialog .contestManageForm input{min-height:43px}
 @media(max-width:1050px){#referrals .contestAdminTableHead{display:none}#referrals .contestAdminTableRow{grid-template-columns:repeat(2,minmax(0,1fr));align-items:start;gap:11px;padding:12px}#referrals .contestAdminCell[data-label=No]{display:none}#referrals .contestAdminCell[data-label=Peserta],#referrals .contestAdminCell[data-label=Aksi]{grid-column:1/-1}#referrals .contestAdminCell:not([data-label=Peserta]):not([data-label=Aksi])::before{content:attr(data-label);font-size:11px;color:var(--admin-muted);font-weight:700}#referrals .contestManageButton{max-width:140px}}
 @media(max-width:580px){#referrals .contestAdminFilters{grid-template-columns:minmax(0,1fr) auto}#referrals .contestAdminFilters label:first-child{grid-column:1/-1}#referrals .contestAdminActions{width:100%}#referrals .contestAdminActions button:first-child{flex:1}#referrals .contestAdminFilters :is(input,select){font-size:16px}#referrals .contestStatusTabs button{font-size:12px;min-height:40px;padding:8px}#referrals .contestAdminCell[data-label=Peserta] strong{font-size:15px}#referrals .contestManageButton{max-width:none}}
 `;document.head.append(styles);
 const views=[['members','Data Affiliate',list],['command','Pembinaan',commandPanel],['payout','Pencairan',payout],['settings','Pengaturan',settingsPanel]] as const;
 let selected='members';let memberContest=false,contestMode=false,contestStatus:ContestStatus='all',contestSearch='',contestPage=0,contestDialog:HTMLDialogElement|null=null;
 const tabButtons=views.map(([key,label])=>{const b=node('button',label);b.type='button';b.onclick=()=>showView(key);b.hidden=key!=='members';tabs.append(b);return b;});
 const back=node('a','‹ Data Affiliate');back.href='#referrals?tab=members';back.className='adminBack';tabs.before(back);
 function showView(key:string){if(!views.some(([id])=>id===key))return;selected=key;root.classList.toggle('rosterMode',!contestMode&&key==='members');root.classList.toggle('contestAdminMode',contestMode&&key==='members');if(key!=='members'||!contestMode)closeContestDialog();tabs.hidden=true;back.hidden=key==='members';if(key==='settings'){back.href='#settings';back.textContent='‹ Pengaturan';}else{back.href='#referrals?tab=members';back.textContent='‹ Data Affiliate';}const heading=root.querySelector(':scope > h2');if(heading)heading.textContent=key==='payout'?'Pencairan Komisi':key==='settings'?'Affiliate & kontes':key==='command'?'Pembinaan Affiliate':'Affiliate AUTOJUALAN';views.forEach(([id,,panel],i)=>{panel.hidden=id!==key;tabButtons[i].setAttribute('aria-pressed',String(id===key));});if(active&&key==='command'&&!commandLoaded){commandLoaded=true;command.start();}}
 function metric(label:string,value:string){const tile=node('div');tile.className='affiliateMetric';tile.append(node('small',label),node('strong',value));return tile;}
 function table(headers:string[],moneyColumns:number[]=[]){const wrap=node('div'),tbl=node('table'),head=node('thead'),tr=node('tr'),body=node('tbody');wrap.className='affiliateTableWrap';tbl.className='affiliateTable';tbl.setAttribute('role','table');head.setAttribute('role','rowgroup');body.setAttribute('role','rowgroup');tr.setAttribute('role','row');for(const [i,label] of headers.entries()){const th=node('th',label);th.scope='col';th.setAttribute('role','columnheader');if(moneyColumns.includes(i))th.className='affMoney';tr.append(th);}head.append(tr);tbl.append(head,body);wrap.append(tbl);body.dataset.headers=JSON.stringify(headers);return {wrap,body};}
 function cell(row:HTMLTableRowElement,value:string,cls=''){const td=node('td',value);td.className=cls;td.setAttribute('role','cell');row.setAttribute('role','row');row.append(td);return td;}
 function labelTableRows(body:HTMLTableSectionElement){const headers=JSON.parse(body.dataset.headers??'[]') as string[];for(const row of Array.from(body.rows))for(const [index,td] of Array.from(row.cells).entries())td.dataset.label=headers[index]??'';}
 function chip(label:string,state:string){const badge=node('span',label);badge.className='affStatus';badge.dataset.state=state;return badge;}
 let active=false,epoch=0,commandLoaded=false;let search='',filter='all',typeFilter='all',sort='earned';let currentConfig:Config|null=null;let page=0;const pageSize=20;const commandAnchor=node('span');commandAnchor.hidden=true;commandPanel.append(commandAnchor);const command=mountAffiliateCommand(commandAnchor,id=>{contestMode=false;closeContestDialog();search=id;filter='all';typeFilter='all';page=0;showView('members');if(currentConfig)render(currentConfig);list.scrollIntoView({block:'start'});});settingsPanel.append(f);t.remove();const field=(name:string)=>f.elements.namedItem(name) as HTMLInputElement;
 showView(selected);
 function setRouteTab(key:string,type='',section='',fromMember=false){
  const nextContest=key==='members'&&type==='contest';
  memberContest=fromMember&&nextContest;
  t.hidden=nextContest;
  if(contestMode!==nextContest)closeContestDialog();contestMode=nextContest;if(key==='members'){typeFilter=['contest','paid'].includes(type)?type:'all';filter='all';search='';page=0;contestStatus='all';contestSearch='';contestPage=0;}showView(key);if(key==='members'){
   if(currentConfig)render(currentConfig);
   else loading();
  }
  if(key==='settings'){
   commissionGroup.open=section!=='contest'&&section!=='payout';
   payoutGroup.open=section==='payout';
   contestGroupBox.open=section==='contest';
   saveButton.disabled=!currentConfig;
  }
 }
 const payoutInbox=createPayoutInbox(true,async id=>{if(!active)throw Error('Sesi admin tidak aktif.');const ep=epoch;const c=await rpc('payout-notification-read',{through_id:id});if(!active||ep!==epoch)return;if(currentConfig)currentConfig.payout_inbox=c.payout_inbox;tabButtons[2].textContent='Pencairan'+(c.payout_inbox?.unread?' ('+c.payout_inbox.unread+')':'');return c.payout_inbox;},async()=>{if(!active)throw Error('Sesi admin tidak aktif.');const ep=epoch;const c=await rpc('get');if(!active||ep!==epoch)return;if(currentConfig)currentConfig.payout_inbox=c.payout_inbox;tabButtons[2].textContent='Pencairan'+(c.payout_inbox?.unread?' ('+c.payout_inbox.unread+')':'');return c.payout_inbox;},()=>{location.hash='#referrals?tab=payout';void load();});
 function financeHeader(label='Ringkasan komisi'){const head=node('div');head.className='affiliateSectionHeader';const title=node('h3',label);const reload=node('button','Muat ulang');reload.type='button';reload.className='secondary';reload.onclick=()=>void load();head.append(title,reload);return head;}
 function loading(){overview.replaceChildren(financeHeader());const grid=node('div');grid.className='affiliateFinanceGrid';for(const label of ['Total komisi tercatat','Sudah dicairkan','Saldo siap dicairkan','Dalam proses / ditahan'])grid.append(metric(label,'—'));overview.append(grid);list.replaceChildren(contestMode?contestHeader():financeHeader('Kelola affiliate'),...(memberContest?[memberProductNav('50juta')]:[]),node('p',contestMode?'Memuat peserta Kontes 50 Juta…':'Memuat data affiliate…'));payout.replaceChildren(overview,node('p','Memuat data pencairan…'));}
 async function load(){if(!active)return;const ep=++epoch;n.textContent='Memuat data affiliate…';try{const c=await rpc('get');if(active&&ep===epoch)render(c);}catch(e){if(active&&ep===epoch){n.textContent=e instanceof Error?e.message:'Data affiliate belum tersedia.';onDashboard?.();if(!currentConfig){list.replaceChildren(contestMode?contestHeader():financeHeader('Kelola affiliate'),...(memberContest?[memberProductNav('50juta')]:[]),node('p','Data belum tersedia. Gunakan Muat ulang.'));payout.replaceChildren(financeHeader(),node('p','Data belum tersedia. Gunakan Muat ulang.'));}}}}
 function contestMagicControls(m:Member,onChanged?:()=>void){
  const panel=node('div'),issue=node('button','Buat pesan akses Kontes'),revoke=node('button','Cabut Magic Link Kontes'),copy=node('button','Salin pesan akses'),wa=node('a','Buka WA peserta'),message=node('textarea'),feedback=node('small');
  panel.className='contestMagicControls';for(const button of [issue,revoke,copy])button.type='button';
  message.readOnly=true;message.rows=6;message.setAttribute('aria-label','Pesan pribadi untuk peserta');message.hidden=true;copy.hidden=true;wa.hidden=true;
  wa.target='_blank';wa.rel='noopener noreferrer';
  feedback.setAttribute('role','status');
  const clear=()=>{message.value='';message.hidden=copy.hidden=wa.hidden=true;};
  issue.disabled=!m.active;revoke.disabled=false;
  issue.onclick=async()=>{
   if(!active||!m.active||!confirm('Pastikan pemilik '+m.name+' sudah menghubungi admin dan identitasnya cocok. Link ini khusus akun tersebut. Buat Magic Link?'))return;
   clear();const ep=epoch;issue.disabled=revoke.disabled=true;feedback.textContent='Menyiapkan link pribadi…';
   try{
    const result=await rest<{ok?:boolean;href?:string;group_url?:string}>('rpc/autojualan_contest_magic_admin',{auth:true,method:'POST',body:{op:'issue',data:{id:m.id,confirmed:true}}});
    if(!active||epoch!==ep||!panel.isConnected)return;
    if(result.ok!==true||typeof result.href!=='string'||!/^https:\/\/autojualan\.biz\.id\/akses-member\.html\?access=contest#token=[a-f0-9]{64}$/.test(result.href))throw Error('Magic Link belum tersedia.');
    const group=typeof result.group_url==='string'&&/^https:\/\/chat\.whatsapp\.com\/[A-Za-z0-9]{16,64}$/.test(result.group_url)?result.group_url:null;
    message.value=['Assalamualaikum '+m.name+',','Kamu sudah terdaftar di Kontes 50 Juta. Buka link ini untuk masuk ke halaman Afiliasi. Setelah pembayaran AUTOJUALAN disetujui, link ini akan membuka Member Area.','','Magic Link pribadi: '+result.href,...(group?['','Grup WhatsApp Kontes: '+group]:[]),'','Simpan Magic Link ini dan jangan bagikan ke orang lain.'].join('\n');
    message.hidden=copy.hidden=false;
    let phone=(m.phone??'').trim().replace(/[\s()+.-]/g,'').replace(/^0/,'62');
    if(/^628\d{7,12}$/.test(phone)){wa.href='https://wa.me/'+phone;wa.hidden=false;}
    feedback.textContent=group?'Salin pesan lalu buka WhatsApp peserta dan kirim manual.':'Link grup belum diatur; pesan hanya berisi Magic Link pribadi.';onChanged?.();
   }catch{if(active&&epoch===ep)feedback.textContent='Magic Link belum bisa dibuat. Periksa status peserta dan coba lagi.';}
   finally{if(active&&epoch===ep){issue.disabled=!m.active;revoke.disabled=false;}}
  };
  copy.onclick=async()=>{if(!message.value)return;try{await navigator.clipboard.writeText(message.value);feedback.textContent='Pesan disalin. Buka WA peserta, tempel, lalu kirim.';}catch{message.focus();message.select();feedback.textContent='Pesan dipilih. Salin secara manual.';}};
  revoke.onclick=async()=>{
   if(!active||!confirm('Cabut Magic Link Kontes milik '+m.name+'? Peserta harus meminta link baru.'))return;
   const ep=epoch;clear();issue.disabled=revoke.disabled=true;feedback.textContent='Mencabut Magic Link…';
   try{const result=await rest<{ok?:boolean}>('rpc/autojualan_contest_magic_admin',{auth:true,method:'POST',body:{op:'revoke',data:{id:m.id,confirmed:true}}});if(active&&epoch===ep){feedback.textContent=result.ok===true?'Magic Link dicabut.':'Magic Link belum berhasil dicabut.';if(result.ok===true)onChanged?.();}}
   catch{if(active&&epoch===ep)feedback.textContent='Magic Link belum berhasil dicabut.';}
   finally{if(active&&epoch===ep)issue.disabled=!m.active;revoke.disabled=false;}
  };
  panel.append(issue,revoke,message,copy,wa,feedback);return panel;
 }
 function contestButton(label:string,handler:()=>void,primary=false){const b=node('button',label);b.type='button';b.className=primary?'primary':'secondary';b.onclick=handler;return b;}
 function closeContestDialog(){const old=contestDialog;contestDialog=null;if(old?.open)old.close();old?.remove();}
 function openContestDialog(title:string){
  closeContestDialog();const d=node('dialog');d.className='ticketDialog contestManageDialog';d.setAttribute('aria-label',title);
  const head=node('div');head.className='contestDialogHead';head.append(node('h2',title),contestButton('×',closeContestDialog));head.lastElementChild!.setAttribute('aria-label','Tutup');d.append(head);
  d.addEventListener('close',()=>{if(contestDialog===d)contestDialog=null;d.remove();});document.body.append(d);contestDialog=d;d.showModal();return d;
 }
 function contestHeader(){
  const header=node('div');header.className='contestAdminHead';const title=node('h2',memberContest?'Member':'Peserta Kontes 50 Juta');const actions=node('div');actions.className='contestAdminActions';
  actions.append(contestButton('+ Tambah Peserta',()=>openManualContest(),true),contestButton('Muat ulang',()=>void load()));header.append(title,actions);return header;
 }
 function openManualContest(){
  if(!active||!contestMode)return;const d=openContestDialog('Tambah Peserta Kontes'),form=node('form');form.className='contestManageForm';
  const note=node('p','Daftarkan peserta secara manual. Program Kontes gratis; Magic Link baru dibuat oleh admin.');note.className='muted';d.append(note,form);
  const inputs:{[key:string]:HTMLInputElement}={};
  for(const [name,label,type,max,placeholder] of [['name','Nama lengkap','text','60','Nama peserta'],['email','Email','email','150','nama@email.com'],['phone','WhatsApp','tel','20','08xxxxxxxxxx']]){const row=node('label',label),field=node('input');field.name=name;field.type=type;field.maxLength=Number(max);field.required=true;field.placeholder=placeholder;field.autocomplete='off';if(name==='name')field.minLength=2;if(name==='phone')field.inputMode='tel';inputs[name]=field;row.append(field);form.append(row);}
  const msg=node('p');msg.setAttribute('role','status');msg.className='muted';const submit=node('button','Daftarkan Peserta');submit.type='submit';submit.className='primary';const controls=node('div');controls.className='contestDialogActions';controls.append(submit,contestButton('Batal',closeContestDialog));form.append(msg,controls);
  let busy=false;form.onsubmit=async event=>{
   event.preventDefault();if(!active||!contestMode||busy||contestDialog!==d)return;
   const name=inputs.name.value.trim().replace(/\s+/g,' '),email=inputs.email.value.trim().toLowerCase(),phone=normalizeContestPhone(inputs.phone.value);
   if(name.length<2||email.length>150||!/^([^\s@]+)@([^\s@]+)\.([^\s@]+)$/.test(email)||!/^628[0-9]{7,12}$/.test(phone)){msg.textContent='Periksa kembali nama, email, dan nomor WhatsApp Indonesia.';return;}
   busy=true;submit.disabled=true;msg.textContent='Menyimpan pendaftaran…';
   const ep=epoch;
   try{
    const result=await rest<{ok?:boolean;id?:string;existing?:boolean;already_registered?:boolean;affiliate_type?:'contest'|'paid';active?:boolean;contest_registration_status?:string}>('rpc/autojualan_contest_magic_admin',{auth:true,method:'POST',body:{op:'manual-register',data:{name,email,phone,confirmed:true}}});
    if(!active||!contestMode||contestDialog!==d||ep!==epoch)return;
    if(!result.ok||typeof result.id!=='string'||!/^HJ-[A-F0-9]{12}$/.test(result.id)||result.contest_registration_status!=='registered')throw Error('Pendaftaran belum terkonfirmasi. Muat ulang sebelum mencoba lagi.');
    const id=result.id;const success=node('section');success.className='contestManualSuccess';success.append(node('h3',result.already_registered?'Peserta sudah terdaftar':'Peserta berhasil terdaftar'),node('p',name+' · '+id),node('p',result.affiliate_type==='paid'?'Pendaftaran Kontes tercatat. Akses dan status AUTOJUALAN berbayar tetap sama.':(result.already_registered?'Pendaftaran Kontes sudah tercatat. Kelola Magic Link dari data peserta.':'Pendaftaran Kontes tercatat. Magic Link dikelola dari data peserta.')));
    success.append(contestButton('Kelola peserta',()=>{const member=currentConfig?.members?.find(m=>m.id===id);if(member)openContestManage(member);else{closeContestDialog();void load();}},true),contestButton('Tutup',closeContestDialog));form.replaceWith(success);contestSearch=id;contestStatus='all';contestPage=0;await load();
   }catch(err){if(active&&contestMode&&contestDialog===d)msg.textContent=err instanceof Error?err.message:'Pendaftaran belum bisa dibuat.';}
   finally{busy=false;submit.disabled=false;}
  };
 }

 function openContestUpgrade(m:Member){
  if(!active||!contestMode||m.affiliate_type!=='contest'||!m.active)return;
  const d=openContestDialog('Upgrade AUTOJUALAN'),identity=node('section');identity.className='contestManageIdentity';
  identity.append(node('strong',m.name),node('span',m.email??'—'),node('span',m.phone??'—'),node('small','ID '+m.id));d.append(identity);
  d.append(node('p','Catat pembayaran yang sudah diterima. Akun yang sama menjadi premium; kode, jaringan dan saldo affiliate tetap tersimpan.'));
  const form=node('form');form.className='contestManageForm';d.append(form);
  const couponLabel=node('label','Kode kupon / affiliate'),coupon=node('input');coupon.maxLength=30;coupon.autocomplete='off';coupon.value=m.coupon_code||'MAUCUAN';couponLabel.append(coupon);
  const apply=contestButton('Hitung ulang',()=>void quote());
  const summary=node('section');summary.className='contestManageDetails';summary.setAttribute('aria-live','polite');
  const bankLabel=node('label','Rekening penerima transfer'),bank=node('select');bank.required=true;bankLabel.append(bank);
  const referenceLabel=node('label','Referensi transaksi bank'),reference=node('input');reference.required=true;reference.minLength=4;reference.maxLength=120;reference.autocomplete='off';reference.placeholder='Nomor referensi dari mutasi';referenceLabel.append(reference);
  const confirmLabel=node('label'),confirmed=node('input');confirmed.type='checkbox';confirmed.required=true;confirmLabel.className='check';confirmLabel.append(confirmed,node('span','Saya sudah mencocokkan pembayaran masuk dan nominalnya.'));
  const msg=node('p');msg.className='muted';msg.setAttribute('role','status');
  const submit=node('button','ACC & UPGRADE');submit.type='submit';submit.className='primary';submit.disabled=true;
  const controls=node('div');controls.className='contestDialogActions';controls.append(submit,contestButton('Batal',closeContestDialog));
  form.append(couponLabel,apply,summary,bankLabel,referenceLabel,confirmLabel,msg,controls);
  type Quote={ok:boolean;id:string;updated_at:string;existing_invoice:boolean;code:string;amount:number;discount:number;commission:number;self_commission:number;referrer_name?:string;bank_label?:string;bank_options:{id:string;bank:string;account:string;holder:string}[]};
  let current:Quote|null=null,busy=false,seq=0;
  const normalized=()=>coupon.value.trim().toUpperCase();
  const ready=()=>{submit.disabled=busy||!current||(!current.existing_invoice&&current.code!==normalized())||(!current.existing_invoice&&!bank.value)||!confirmed.checked||reference.value.trim().length<4;};
  const detail=(label:string,value:string)=>{const row=node('div');row.append(node('dt',label),node('dd',value));return row;};
  async function quote(){
   if(busy||!active||contestDialog!==d)return;const key=++seq;current=null;confirmed.checked=false;ready();apply.disabled=true;msg.textContent='Memeriksa nominal dan komisi…';
   try{
    const q=await rest<Quote>('rpc/autojualan_contest_upgrade_admin',{auth:true,method:'POST',body:{op:'quote',data:{id:m.id,coupon:normalized()}}});
    if(contestDialog!==d||!active||key!==seq)return;
    if(q.ok!==true||q.id!==m.id||typeof q.updated_at!=='string'||![q.amount,q.discount,q.commission,q.self_commission].every(v=>Number.isSafeInteger(v)&&v>=0)||q.amount<1000)throw Error('Nominal belum terkonfirmasi.');
    current=q;coupon.value=q.code;coupon.readOnly=q.existing_invoice;apply.hidden=q.existing_invoice;
    bankLabel.hidden=q.existing_invoice;bank.required=!q.existing_invoice;bank.replaceChildren();
    if(!q.existing_invoice){for(const option of q.bank_options??[])bank.add(new Option(option.bank+' · '+option.account+' · '+option.holder,option.id));if(bank.options.length>1){bank.add(new Option('Pilih rekening',''),0);bank.value='';}}
    summary.replaceChildren(detail('Total dibayar',money(q.amount)),detail('Potongan',money(q.discount)),detail('Komisi affiliate'+(q.referrer_name?' · '+q.referrer_name:''),money(q.commission)),detail('Komisi pembelian sendiri',money(q.self_commission)));
    msg.textContent=q.existing_invoice?'Tagihan sebelumnya digunakan. Nominal, kupon dan komisi tidak diubah.':'Pastikan nominal sesuai mutasi bank.';
   }catch(err){if(contestDialog===d&&key===seq)msg.textContent=err instanceof Error?err.message:'Nominal belum tersedia.';}
   finally{if(contestDialog===d&&key===seq){apply.disabled=false;ready();}}
  }
  coupon.oninput=()=>{if(current&&!current.existing_invoice&&normalized()!==current.code){current=null;confirmed.checked=false;msg.textContent='Klik Hitung ulang setelah mengubah kupon.';}ready();};
  bank.onchange=()=>{confirmed.checked=false;ready();};reference.oninput=()=>{confirmed.checked=false;ready();};confirmed.onchange=ready;
  form.onsubmit=async event=>{
   event.preventDefault();if(!active||contestDialog!==d||busy||!current||submit.disabled)return;
   const q=current;if(!confirmed.checked||!confirm('ACC pembayaran '+money(q.amount)+' untuk '+m.name+' dan upgrade ke AUTOJUALAN?'))return;
   busy=true;ready();apply.disabled=true;msg.textContent='Mencatat pembayaran dan mengaktifkan akses…';
   try{
    const r=await rest<{ok:boolean;id:string;status:string;affiliate_type:string;amount:number}>('rpc/autojualan_contest_upgrade_admin',{auth:true,method:'POST',body:{op:'confirm',data:{id:m.id,coupon:q.code,amount:q.amount,discount:q.discount,commission:q.commission,self_commission:q.self_commission,updated_at:q.updated_at,bank_id:bank.value,bank_reference:reference.value.trim(),confirmed:true}}});
    if(r.ok!==true||r.id!==m.id||r.status!=='approved'||r.affiliate_type!=='paid'||r.amount!==q.amount)throw Error('Status belum terkonfirmasi. Muat ulang data sebelum mencoba lagi.');
    if(contestDialog!==d||!active)return;
    form.replaceWith(node('h3','Upgrade berhasil'),node('p',m.name+' · LUNAS '+money(r.amount)),node('p','Aplikasi menampilkan akses premium saat dibuka kembali. Tidak perlu instal ulang.'),contestButton('Tutup',closeContestDialog,true));
    await load();
   }catch(err){if(contestDialog===d){current=null;confirmed.checked=false;msg.textContent=(err instanceof Error?err.message:'Upgrade belum terkonfirmasi.')+' Muat ulang nominal atau data peserta sebelum mencoba lagi.';apply.hidden=false;}}
   finally{busy=false;apply.disabled=false;ready();}
  };void quote();
 }
 function openContestManage(m:Member){
  if(!active||!contestMode)return;const d=openContestDialog('Kelola Peserta'),identity=node('section');identity.className='contestManageIdentity';identity.append(node('strong',m.name),node('span',m.email??'Email belum tersedia'),node('span',m.phone??'WhatsApp belum tersedia'),node('small','ID '+m.id));d.append(identity);
  const details=node('dl');details.className='contestManageDetails';
  for(const [label,value] of [['Paket','Kontes 50 Juta · Gratis'],['Jenis affiliate',m.affiliate_type==='paid'?'Member AUTOJUALAN berbayar':'Affiliate Kontes'],['Kode affiliate',m.code??'Belum tersedia'],['Kode kupon',m.coupon_code??'Belum tersedia'],['Status affiliate',m.active?'Aktif':'Nonaktif']]){const row=node('div');row.append(node('dt',label),node('dd',value));details.append(row);}d.append(details);
  const actions=node('div');actions.className='contestDialogActions';
  const phone=normalizeContestPhone(m.phone??'');if(/^628\d{7,12}$/.test(phone)){const wa=node('a','Hubungi WhatsApp peserta');wa.href='https://wa.me/'+phone;wa.target='_blank';wa.rel='noopener noreferrer';wa.className='secondary';actions.append(wa);}
  const statusLine=node('p');statusLine.className='muted';statusLine.setAttribute('role','status');
  if(m.affiliate_type==='contest'){
   if(m.active)actions.append(contestButton('UPGRADE AUTOJUALAN',()=>openContestUpgrade(m),true));
   const magicStatus=node('p','Memeriksa Magic Link…');magicStatus.className='muted';magicStatus.setAttribute('role','status');d.append(magicStatus);
   const getStatus=async()=>{try{const result=await rest<{ok?:boolean;magic_link_status?:'not_issued'|'active'|'revoked';access_suspended?:boolean}>('rpc/autojualan_contest_magic_admin',{auth:true,method:'POST',body:{op:'status',data:{id:m.id}}});if(contestDialog!==d||!active)return;const label=result.magic_link_status==='active'?'Aktif':result.magic_link_status==='revoked'?'Dicabut':result.magic_link_status==='not_issued'?'Belum dibuat':'Belum dapat diperiksa';magicStatus.textContent='Magic Link: '+label+(result.access_suspended?' · Akses akun diblokir':'');}catch{if(contestDialog===d)magicStatus.textContent='Status Magic Link belum dapat diperiksa.';}};
   d.append(contestMagicControls(m,()=>void getStatus()));void getStatus();
   const toggle=contestButton(m.active?'Nonaktifkan affiliate':'Aktifkan affiliate',()=>void (async()=>{if(!active||contestDialog!==d||!confirm(m.active?'Nonaktifkan affiliate Kontes ini?':'Aktifkan kembali affiliate Kontes ini?'))return;const ep=epoch;toggle.disabled=true;statusLine.textContent='Menyimpan status…';try{const desired=!m.active;const next=await rest<{ok?:boolean;id?:string;active?:boolean}>('rpc/autojualan_contest_magic_admin',{auth:true,method:'POST',body:{op:'set-active',data:{id:m.id,active:desired,confirmed:true}}});if(!next.ok||next.id!==m.id||next.active!==desired)throw Error('Status belum terkonfirmasi. Muat ulang data peserta.');if(active&&contestDialog===d&&ep===epoch){closeContestDialog();await load();if(active&&contestMode)n.textContent='Status affiliate Kontes berhasil diperbarui.';}}catch(err){if(contestDialog===d)statusLine.textContent=err instanceof Error?err.message:'Status belum tersimpan.';}finally{toggle.disabled=false;}})());actions.append(toggle);
  }else if(m.affiliate_type==='paid'){
   d.append(node('p','Magic Link dan status AUTOJUALAN berbayar dikelola melalui menu Member. Pengaturan Kontes tidak mengubah akses member berbayar.'));
   const memberLink=node('a','Buka menu Member');memberLink.href='#tickets?status=approved';memberLink.className='secondary';memberLink.onclick=()=>closeContestDialog();actions.append(memberLink);
   const group=currentConfig?.contest_group_url;if(group&&/^https:\/\/chat\.whatsapp\.com\/[A-Za-z0-9]{16,64}$/.test(group)){const copy=contestButton('Salin link grup Kontes',()=>void navigator.clipboard.writeText(group).then(()=>statusLine.textContent='Link grup disalin. Kirim manual melalui WhatsApp peserta.').catch(()=>{statusLine.textContent='Tidak dapat menyalin. Buka pengaturan grup Kontes.';}));actions.append(copy);}
  }
  actions.append(contestButton('Tutup',closeContestDialog));d.append(actions,statusLine);
 }
 function renderContestList(c:Config){
  const members=c.members??[],counts=contestParticipantCounts(members),registered=contestParticipants(members);list.replaceChildren(contestHeader());
  const summary=node('div');summary.className='memberSummary contestAdminSummary';summary.setAttribute('aria-label','Ringkasan peserta Kontes');
  for(const [label,value] of [['Affiliate aktif',counts.active],['Nonaktif',counts.inactive],['Total peserta',counts.total]] as const){const card=node('article');card.append(node('span',label),node('strong',Array.isArray(c.members)?value.toLocaleString('id-ID'):'—'));summary.append(card);}list.append(summary);
  const statusTabs=node('nav');statusTabs.className='contestStatusTabs';statusTabs.setAttribute('aria-label','Status peserta Kontes');
  const options:[ContestStatus,string,number][]=[['all','Semua peserta',counts.total],['active','Aktif',counts.active],['inactive','Nonaktif',counts.inactive]];
  const filters=node('form');filters.className='contestAdminFilters';const searchLabel=node('label','Cari peserta'),query=node('input');query.type='search';query.maxLength=100;query.placeholder='Nama, email, WhatsApp, ID';query.value=contestSearch;searchLabel.append(query);
  const selectLabel=node('label','Status'),select=node('select');for(const [key,label] of options)select.add(new Option(label,key));select.value=contestStatus;selectLabel.append(select);const find=node('button','Cari');find.type='submit';find.className='primary';filters.append(searchLabel,selectLabel,find);
  const result=node('p');result.className='contestAdminResult';result.setAttribute('role','status');const rows=node('div');rows.className='contestAdminRows';const pager=node('div');pager.className='affiliatePager';
  const statusButtons=options.map(([key,label,count])=>{const b=contestButton(label+' '+count,()=>{contestStatus=key;select.value=key;contestPage=0;draw();});b.dataset.contestStatus=key;statusTabs.append(b);return b;});
  list.append(memberContest?memberProductNav('50juta'):statusTabs,filters,result,rows,pager);
  function draw(){
   const found=filterContestParticipants(registered,contestStatus,contestSearch);const pages=Math.max(1,Math.ceil(found.length/pageSize));contestPage=Math.min(contestPage,pages-1);
   statusButtons.forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.contestStatus===contestStatus)));
   result.textContent=found.length.toLocaleString('id-ID')+' hasil ditemukan.';rows.replaceChildren();
   if(!found.length){rows.append(node('p','Tidak ada peserta sesuai filter.'));}else{
    const head=node('div');head.className='contestAdminTableHead';head.setAttribute('aria-hidden','true');for(const label of ['No','Peserta','Waktu daftar','Paket','Afiliasi','Status','Aksi'])head.append(node('span',label));rows.append(head);
    const cell=(label:string,...children:Node[])=>{const el=node('div');el.className='contestAdminCell';el.dataset.label=label;el.append(...children);return el;};
    for(const [index,m] of found.slice(contestPage*pageSize,(contestPage+1)*pageSize).entries()){
     const row=node('article');row.className='contestAdminTableRow';const identity=cell('Peserta',node('strong',m.name),node('span',m.email??'—'),node('span',m.phone??'—'));
     const stamp=registrationTime(contestRegistrationTime(m));
     const registered=cell('Waktu daftar',node('strong',stamp.date),node('small',stamp.time));
     registered.classList.add('registrationTime');
     registered.setAttribute('aria-label','Waktu daftar '+stamp.date+' '+stamp.time);
     const packageCell=cell('Paket',node('strong',m.affiliate_type==='paid'?'AUTOJUALAN':'Kontes 50 Juta'),node('small',m.affiliate_type==='paid'?'Premium · Lunas':'Gratis'));
     const affiliation=cell('Afiliasi',node('strong',m.code??'Belum ada kode'),node('small','Undangan: '+(Number.isSafeInteger(m.contest_invited)?Number(m.contest_invited).toLocaleString('id-ID'):'—')));
     const chipLabel=node('span',m.active?'AKTIF':'NONAKTIF');chipLabel.className='contestStatusChip';chipLabel.dataset.state=m.active?'active':'inactive';const state=cell('Status',chipLabel,node('small','Terdaftar'));
     const manage=contestButton('KELOLA',()=>openContestManage(m),true);manage.classList.add('contestManageButton');const actionCell=cell('Aksi',manage);if(m.affiliate_type==='contest'&&m.active){const upgrade=contestButton('UPGRADE',()=>openContestUpgrade(m));upgrade.classList.add('contestUpgradeButton');actionCell.append(upgrade);}
     row.append(cell('No',node('strong',String(contestPage*pageSize+index+1))),identity,registered,packageCell,affiliation,state,actionCell);rows.append(row);
    }
   }
   const prev=contestButton('Sebelumnya',()=>{contestPage--;draw();}),next=contestButton('Berikutnya',()=>{contestPage++;draw();});prev.disabled=contestPage===0;next.disabled=contestPage+1>=pages;pager.replaceChildren(prev,node('span','Halaman '+(contestPage+1)+' / '+pages),next);
  }
  filters.onsubmit=e=>{e.preventDefault();contestSearch=query.value;contestStatus=select.value as ContestStatus;contestPage=0;draw();};select.onchange=()=>{contestStatus=select.value as ContestStatus;contestPage=0;draw();};draw();
 }
 function action(label:string,op:string,data:()=>object|null,feedback:HTMLElement=n){const b=node('button',label);b.type='button';b.onclick=async()=>{if(!active)return;const value=data();if(!value)return;const ep=epoch;b.disabled=true;try{const next=await rpc(op,value);if(active&&ep===epoch)render(next);}catch(e){if(active&&ep===epoch&&feedback.isConnected)feedback.textContent=e instanceof Error?e.message:'Gagal menyimpan.';b.disabled=false;}};return b;}
 function payoutWhatsApp(m:Member,w:Withdrawal,includeBalance=false){
  const link=node('a','Kirim notifikasi WA');link.className='secondary';
  const raw=(m.phone??'').trim();let phone=raw.replace(/[\s()+.-]/g,'');
  if(phone.startsWith('0'))phone='62'+phone.slice(1);else if(phone.startsWith('8'))phone='62'+phone;
  if(!/^[1-9][0-9]{7,14}$/.test(phone)){const unavailable=node('small','Nomor WhatsApp belum valid.');return unavailable;}
  const lines=['Assalamu’alaikum, '+m.name+'.','','Alhamdulillah, komisi affiliate AUTOJUALAN sebesar *'+money(w.amount)+'* sudah kami transfer.','Silakan cek rekening tujuan.'];
  if(includeBalance&&m.wallet)lines.push('','Sisa saldo tersedia: '+money(m.wallet.available)+'.');
  lines.push('','Terima kasih sudah menjadi bagian dari AUTOJUALAN.');
  link.href='https://wa.me/'+phone+'?text='+encodeURIComponent(lines.join('\n'));link.target='_blank';link.rel='noopener noreferrer';
  link.style.cssText='display:inline-block;margin:6px 0;padding:8px 12px;border:1px solid #5c9c70;border-radius:8px;color:#a3e6b8;text-decoration:none;text-align:center;';
  return link;
 }
 function payoutSaved(m:Member,w:Withdrawal){
  const dialog=node('dialog');dialog.className='panel';dialog.style.cssText='width:min(94vw,460px);max-height:90dvh;overflow:auto;margin:auto;padding:22px;border:1px solid #b99a54;background:#191815;color:#fff;border-radius:14px;';
  dialog.append(node('h3','Pencairan berhasil dicatat'),node('p',m.name+' · '+money(w.amount)),node('p','Saldo tersedia sekarang: '+(m.wallet?money(m.wallet.available):'—')),node('p','Buka WhatsApp untuk mengirim pesan yang sudah disiapkan.'),payoutWhatsApp(m,w,true));
  const close=node('button','Selesai');close.type='button';close.className='secondary';close.onclick=()=>dialog.close();dialog.append(close);dialog.addEventListener('close',()=>dialog.remove(),{once:true});document.body.append(dialog);dialog.showModal();
 }
 function manualPayout(m:Member){
  const b=node('button','Cairkan komisi');b.type='button';b.className='primary';
  b.disabled=!m.wallet||m.wallet.available<=0;
  b.onclick=async()=>{
   if(!active||!m.wallet||m.wallet.available<=0)return;
   const ep=epoch,dialog=node('dialog');dialog.className='panel manualPayoutDialog';dialog.style.cssText='width:min(94vw,480px);max-height:90dvh;overflow:auto;margin:auto;padding:20px;border:1px solid #ffea00;background:#191919;color:#fff;border-radius:12px;';
   const title=node('h3','Cairkan komisi'),intro=node('p',m.name),loading=node('p','Memuat saldo dan rekening…'),dismiss=node('button','Tutup');dismiss.type='button';dismiss.className='secondary';dismiss.onclick=()=>dialog.close();
   dialog.append(title,intro,loading,dismiss);dialog.addEventListener('close',()=>dialog.remove(),{once:true});document.body.append(dialog);dialog.showModal();
   let destination:PayoutDestination;
   try{destination=await rest<PayoutDestination>('rpc/hajji_referral_admin',{auth:true,method:'POST',body:{op:'payout-bank-get',data:{id:m.id}}});}catch(error){if(dialog.isConnected)loading.textContent=error instanceof Error?error.message:'Rekening belum dapat dimuat.';return;}
   if(!active||ep!==epoch||!dialog.isConnected){if(dialog.isConnected)dialog.close();return;}
   const max=destination.available,bank=destination.bank_profile;
   intro.textContent=destination.name+' · Saldo tersedia '+(Number.isSafeInteger(max)?money(max):'—');
   if(!bank){loading.textContent='Member belum mengisi rekening pencairan. Minta member mengisi rekening di menu Komisi.';return;}
   if(!Number.isSafeInteger(max)||max<=0||destination.shortfall!==0){loading.textContent='Saldo tidak tersedia atau perlu rekonsiliasi. Muat ulang data.';return;}
   if(!bank.updated_at||!bank.bank||!bank.holder||!/^\d{5,30}$/.test(bank.account)){loading.textContent='Rekening belum valid. Minta member memperbarui rekening.';return;}
   const details=node('section');details.className='payoutDestination';details.style.cssText='display:grid;gap:5px;padding:12px;border:1px solid #555;border-radius:10px;overflow-wrap:anywhere;';details.append(node('strong','Rekening tujuan'),node('p','Bank: '+bank.bank),node('strong',bank.account),node('p','Atas nama: '+bank.holder));details.append(node('p','Cocokkan nama pemilik rekening sebelum transfer.'));
   const copy=node('button','Salin nomor rekening');copy.type='button';copy.className='secondary';copy.onclick=async()=>{try{await navigator.clipboard.writeText(bank.account);copy.textContent='Nomor disalin';}catch{copy.textContent='Salin nomor secara manual';}};details.append(copy);
   const form=node('form');form.style.cssText='display:grid;gap:10px;margin-top:12px;';
   const lab=node('label','Nominal dicairkan (Rp)'),amount=node('input');amount.type='number';amount.required=true;amount.min='1';amount.max=String(max);amount.step='1';amount.value=String(max);lab.append(amount);form.append(lab);
   const full=node('button','Gunakan seluruh saldo');full.type='button';full.className='secondary';full.onclick=()=>{amount.value=String(max);amount.dispatchEvent(new Event('input'));};form.append(full);
   const total=node('strong','Total dicairkan: '+money(max)),remainder=node('p','Sisa saldo '+money(0));form.append(total,remainder);amount.oninput=()=>{const v=Number(amount.value);const valid=Number.isSafeInteger(v)&&v>0&&v<=max;total.textContent='Total dicairkan: '+(valid?money(v):'—');remainder.textContent=valid?'Sisa saldo '+money(max-v):'Nominal harus antara Rp1 dan '+money(max);};
   const checkLabel=node('label',''),checked=node('input');checked.type='checkbox';checked.required=true;checkLabel.style.cssText='display:flex;align-items:flex-start;gap:8px;';checkLabel.append(checked,node('span','Saya sudah transfer ke rekening di atas dan memeriksa nama pemilik.'));form.append(checkLabel);
   const message=node('p');message.setAttribute('role','status');let busy=false;
   const submit=node('button','Catat sudah ditransfer'),cancel=node('button','Batal');submit.type='submit';submit.className='primary';cancel.type='button';cancel.className='secondary';
   const requestId=crypto.randomUUID();
   const fields=[amount,full,cancel,checked,copy];cancel.onclick=()=>{if(!busy)dialog.close();};dialog.addEventListener('cancel',e=>{if(busy)e.preventDefault();});
   form.onsubmit=async e=>{
    e.preventDefault();if(!active||ep!==epoch||busy||!checked.checked)return;
    const amt=Number(amount.value);if(!Number.isSafeInteger(amt)||amt<=0||amt>max){message.textContent='Nominal tidak valid.';return;}
    if(!confirm('Catat '+money(amt)+' yang SUDAH ditransfer ke '+bank.bank+' '+bank.account+' atas nama '+bank.holder+'?'))return;
    busy=true;submit.disabled=true;fields.forEach(x=>x.disabled=true);message.textContent='Menyimpan pencairan…';
    try{const next=await rpc('payout-record-quick',{id:m.id,request_id:requestId,amount:amt,bank_version:bank.updated_at,confirmed:true});busy=false;dialog.close();if(active&&ep===epoch){render(next);n.textContent='Pencairan '+money(amt)+' untuk '+m.name+' berhasil dicatat.';const saved=next.withdrawals?.find(w=>w.id===requestId&&w.status==='paid'&&w.registration_id===m.id);const updated=next.members?.find(x=>x.id===m.id);if(saved&&updated)payoutSaved(updated,saved);}}
    catch(err){busy=false;if(active&&ep===epoch){message.textContent=err instanceof Error?err.message:'Pencairan belum terkonfirmasi. Periksa riwayat sebelum mencoba ulang.';fields.forEach(x=>x.disabled=false);submit.disabled=false;}else dialog.close();}
   };
   form.append(message,submit,cancel);dialog.replaceChildren(title,intro,details,node('p','Transfer dilakukan manual oleh admin. Sistem tidak mengirim uang.'),form);
  };
  return b;
 }
 function render(c:Config){
  currentConfig=c;saveButton.disabled=false;
  if(!contestMode)closeContestDialog();list.replaceChildren();payout.replaceChildren(overview);
  const members=c.members??[],withdrawals=c.withdrawals??[];
  const parents=c.parent_coupons??[];
  const personal=(code?:string|null)=>Boolean(code&&!code.startsWith('HJ-'));
  const isReady=(m:Member)=>personal(m.code)&&personal(m.coupon_code)&&parents.some(p=>p.enabled&&p.code===m.parent_coupon_code);
  const ready=members.filter(m=>m.active&&isReady(m)).length;
  const activeCount=members.filter(m=>m.active).length, selling=members.filter(m=>m.active&&m.paid_referrals>0).length;
  const leads=members.reduce((sum,m)=>sum+(m.referrals??0),0);
  const visits=(m:Member)=>c.traffic?.[m.id]??{game_visits:0,kulwa_visits:0};const totalTraffic=(m:Member)=>Number(visits(m).game_visits)+Number(visits(m).kulwa_visits);
  const sumWallet=(key:keyof Wallet)=>members.reduce((sum,m)=>sum+(m.wallet?.[key]??0),0);
  const completeWallets=members.every(m=>!!m.wallet);
  const dashboardWallet=(key:keyof Wallet)=>Array.isArray(c.members)&&members.every(m=>Number.isFinite(m.wallet?.[key])&&m.wallet[key]>=0)?sumWallet(key):null;
  onDashboard?.({active:Array.isArray(c.members)&&members.every(m=>typeof m.active==='boolean')?activeCount:null,earned:Number.isFinite(c.earned)&&c.earned>=0?c.earned:null,paid:dashboardWallet('paid'),reserved:dashboardWallet('reserved'),available:dashboardWallet('available')});
  const walletMoney=(key:keyof Wallet)=>completeWallets?money(sumWallet(key)):'—';
  overview.replaceChildren(financeHeader());
  const finance=node('div');finance.className='affiliateFinanceGrid';
  finance.append(metric('Total komisi tercatat',money(c.earned)),...(typeof c.self_purchase_earned==='number'?[metric('Komisi Pembelian Sendiri',money(c.self_purchase_earned))]:[]),metric('Sudah dicairkan',walletMoney('paid')),metric('Saldo siap dicairkan',walletMoney('available')),metric('Dalam proses / ditahan',walletMoney('reserved')));overview.append(finance);payoutInbox.render(c.payout_inbox);overview.append(payoutInbox.panel);tabButtons[2].textContent='Pencairan'+(c.payout_inbox?.unread?' ('+c.payout_inbox.unread+')':'');
  if(!completeWallets)overview.append(node('p','Sebagian data dompet belum tersedia.'));
  if(sumWallet('shortfall')>0)overview.append(node('p','Perlu rekonsiliasi: '+money(sumWallet('shortfall'))));
  if(contestMode&&selected==='members'){renderContestList(c);}else{
  const performance=node('section');performance.id='affiliateStats';performance.hidden=true;const summary=node('div');summary.className='affiliateFinanceGrid';
  for(const [label,value] of [['Affiliate aktif',String(activeCount)+' / '+members.length],['Siap jualan',String(ready)+' / '+activeCount],['Affiliate menghasilkan',String(selling)],['Kunjungan pendaftaran · 30 hari',c.traffic?String(members.reduce((sum,m)=>sum+Number(visits(m).game_visits),0)):'—'],['Kunjungan kontes · 30 hari',c.traffic?String(members.reduce((sum,m)=>sum+Number(visits(m).kulwa_visits),0)):'—'],['Referral pendaftaran',String(leads)],['Referral lunas',String(c.paid_referrals)],['Konversi pendaftaran',leads?(100*c.paid_referrals/leads).toFixed(1)+'%':'—']])summary.append(metric(label,value));
  const trafficNote=node('p',c.traffic?'Kunjungan dihitung per 30 menit. Referral dan konversi mencakup seluruh riwayat.':'Statistik kunjungan belum tersedia. Data referral tetap dapat dilihat.');trafficNote.className='muted';performance.append(summary,trafficNote);performance.className='affiliatePerformance';
  const controls=node('div');controls.className='affiliateFilters';
  const query=node('input');query.type='search';query.placeholder='Cari nama, kode, email, WA';query.setAttribute('aria-label','Cari affiliate');query.value=search;
  const select=node('select');select.setAttribute('aria-label','Filter affiliate');for(const [v,l] of [['all','Semua status'],['active','Aktif'],['inactive','Nonaktif'],['setup','Kode belum lengkap'],['ready_no_referral','Siap, belum ada referral'],['lead_no_sale','Ada referral, belum lunas'],['selling','Sudah menghasilkan'],['zero','Belum menghasilkan']])select.add(new Option(l,v));select.value=filter;
  const affiliateType=node('select');affiliateType.setAttribute('aria-label','Jenis affiliate');for(const [v,l] of [['all','Semua jenis'],['contest','Kontes'],['paid','Berbayar']])affiliateType.add(new Option(l,v));affiliateType.value=typeFilter;
  const ordering=node('select');ordering.setAttribute('aria-label','Urutkan affiliate');for(const [v,l] of [['earned','Komisi tertinggi'],['paid','Penjualan terbanyak'],['traffic','Kunjungan terbanyak (30 hari)'],['available','Saldo tersedia tertinggi'],['withdrawn','Pencairan tertinggi'],['recent','Terbaru'],['name','Nama A–Z']])ordering.add(new Option(l,v));ordering.value=sort;
  const head=node('div'),tools=node('div'),result=node('span');
  head.className='rosterHead';tools.className='rosterTools';
  result.className='affiliateFilterResult';result.setAttribute('aria-live','polite');
  const stats=contestButton('Statistik',()=>{
   performance.hidden=!performance.hidden;
   stats.setAttribute('aria-expanded',String(!performance.hidden));
  });
  stats.setAttribute('aria-controls',performance.id);stats.setAttribute('aria-expanded','false');
  const coach=node('a','Pembinaan');coach.href='#referrals?tab=command';coach.className='secondary';
  const queue=node('a','Pencairan');queue.href='#referrals?tab=payout';queue.className='secondary';
  tools.append(stats,coach,queue,contestButton('Muat ulang',()=>void load()));
  head.append(node('h2','Affiliate'),result,tools);
  const filters=contestButton('Filter',()=>{
   filters.setAttribute('aria-expanded',String(filters.getAttribute('aria-expanded')!=='true'));
  });
  filters.setAttribute('aria-expanded','false');
  controls.append(query,filters,affiliateType,select,ordering);
  list.append(head,performance,controls);
  const memberType=(m:Member)=>m.affiliate_type==='contest'?'Kontes':m.affiliate_type==='paid'?(m.contest_registration_status==='registered'?'Berbayar + Kontes':'Berbayar'):'Jenis belum diketahui';
  const amountFor=(m:Member,key:keyof Wallet)=>m.wallet?money(m.wallet[key]):key==='earned'?money(m.earned):'—';
  function manageAffiliate(m:Member){
   if(!active||contestMode||selected!=='members')return;
   const d=openContestDialog('Kelola affiliate');
   d.classList.add('affiliateDialog');
   const identity=node('section');identity.className='contestManageIdentity';
   identity.append(node('strong',m.name),node('span',[memberType(m),m.active?'Aktif':'Nonaktif',m.code??m.id].join(' · ')));
   for(const contact of [m.email,m.phone])if(contact)identity.append(node('span',contact));
   const balance=node('dl');balance.className='contestManageDetails';
   for(const [key,label] of [['earned','Total komisi'],['available','Saldo tersedia'],['paid','Sudah cair'],['reserved','Ditahan']] as const){
    const item=node('div');item.append(node('dt',label),node('dd',amountFor(m,key)));balance.append(item);
   }
   d.append(identity,balance);
   if(m.wallet?.shortfall>0)d.append(node('p','Perlu rekonsiliasi '+money(m.wallet.shortfall)));
   const actions=node('div'),feedback=node('p');actions.className='contestDialogActions';feedback.setAttribute('role','status');
   actions.append(manualPayout(m),feedback);d.append(actions);
   const invited=typeof m.contest_invited==='number'&&Number.isSafeInteger(m.contest_invited)&&m.contest_invited>=0?m.contest_invited.toLocaleString('id-ID'):'—';
   const conversion=m.referrals?(100*m.paid_referrals/m.referrals).toFixed(1)+'%':'—';
   const details=node('details');
   details.append(node('summary','Referral dan kupon'),
    node('p',(m.referrals??0)+' referral · '+m.paid_referrals+' lunas · Konversi '+conversion),
    node('p','Undangan Kontes: '+invited),
    node('p',c.traffic?'Kunjungan 30 hari: '+visits(m).game_visits+' pendaftaran · '+visits(m).kulwa_visits+' kontes':'Kunjungan belum tersedia'),
    node('p','Kupon: '+(m.coupon_code??m.code??m.id)+' · Induk: '+(m.parent_coupon_code??'Belum dipilih')),
    node('p',isReady(m)?'Kode siap digunakan':'Kode belum lengkap'));
   const access=node('details');access.append(node('summary','Akses affiliate'));
   if(m.affiliate_type==='contest')access.append(contestMagicControls(m));
   access.append(action(m.active?'Nonaktifkan affiliate':'Aktifkan affiliate',m.active?'disable':'approve',()=>confirm(m.active?'Nonaktifkan affiliate ini?':'Aktifkan kembali affiliate ini?')?{id:m.id}:null,feedback));
   d.append(details,access);
  }
  const memberRows=node('div'),pager=node('div');pager.className='affiliatePager';list.append(memberRows,pager);
  function drawMembers(){
   memberRows.replaceChildren();const q=search.trim().toLowerCase();
   const displayed=members.filter(m=>{
    const matches=!q||[m.name,m.code,m.coupon_code,m.email,m.phone,m.id].some(x=>String(x??'').toLowerCase().includes(q));
    const incomplete=!isReady(m);
    return matches&&(typeFilter==='all'||(typeFilter==='contest'?(m.contest_registration_status==='registered'||m.affiliate_type==='contest'):m.affiliate_type===typeFilter))&&(filter==='all'||filter==='active'&&m.active||filter==='inactive'&&!m.active||filter==='setup'&&m.active&&incomplete||filter==='ready_no_referral'&&m.active&&!incomplete&&m.referrals===0||filter==='lead_no_sale'&&m.active&&m.referrals>0&&m.paid_referrals===0||filter==='selling'&&m.active&&m.paid_referrals>0||filter==='zero'&&m.paid_referrals===0);
   }).sort((a,b)=>sort==='name'?a.name.localeCompare(b.name,'id'):sort==='recent'?Date.parse(b.requested_at)-Date.parse(a.requested_at):sort==='paid'?b.paid_referrals-a.paid_referrals:sort==='traffic'&&c.traffic?totalTraffic(b)-totalTraffic(a):sort==='available'?(b.wallet?.available??0)-(a.wallet?.available??0):sort==='withdrawn'?(b.wallet?.paid??0)-(a.wallet?.paid??0):(b.wallet?.earned??b.earned)-(a.wallet?.earned??a.earned));
   const pages=Math.max(1,Math.ceil(displayed.length/pageSize));page=Math.min(page,pages-1);
   const selectedFilters=Number(typeFilter!=='all')+Number(filter!=='all')+Number(sort!=='earned');
   filters.textContent=selectedFilters?'Filter ('+selectedFilters+')':'Filter';
   result.textContent=(displayed.length===members.length?'':displayed.length+' dari ')+members.length;
   const {wrap,body}=table(['Nama','Status','Total komisi','Saldo tersedia','Aksi'],[2,3]);
   wrap.className='rosterWrap';body.parentElement!.className='rosterTable';
   for(const m of displayed.slice(page*pageSize,(page+1)*pageSize)){
    const row=node('tr'),identity=cell(row,'');
    identity.append(node('strong',m.name),node('small',memberType(m)+' · '+(m.code??m.id)));
    cell(row,'').append(chip(m.active?'Aktif':'Nonaktif',m.active?'active':'inactive'));
    for(const key of ['earned','available'] as const)cell(row,amountFor(m,key),'affMoney');
    const manage=contestButton('Kelola',()=>manageAffiliate(m),true);
    manage.setAttribute('aria-label','Kelola '+m.name);manage.setAttribute('aria-haspopup','dialog');
    cell(row,'').append(manage);body.append(row);
   }
   if(!displayed.length)memberRows.append(node('p','Tidak ada affiliate yang sesuai.'));else{labelTableRows(body);memberRows.append(wrap);}
   pager.replaceChildren();pager.hidden=pages===1;if(pager.hidden)return;const prev=node('button','Sebelumnya'),next=node('button','Berikutnya');prev.type=next.type='button';prev.disabled=page===0;next.disabled=page+1>=pages;prev.onclick=()=>{page--;drawMembers();list.scrollIntoView({block:'start'});};next.onclick=()=>{page++;drawMembers();list.scrollIntoView({block:'start'});};pager.append(prev,node('span',String(page+1)+' / '+pages),next);
  }
  affiliateType.onchange=()=>{typeFilter=affiliateType.value;page=0;drawMembers();};query.oninput=()=>{search=query.value;page=0;drawMembers();};select.onchange=()=>{filter=select.value;page=0;drawMembers();};ordering.onchange=()=>{sort=ordering.value;page=0;drawMembers();};drawMembers();}
  const reserved=withdrawals.filter(w=>w.status==='pending'||w.status==='processing').reduce((s,w)=>s+w.amount,0),paid=withdrawals.filter(w=>w.status==='paid').reduce((s,w)=>s+w.amount,0);
  const payoutMetrics=node('div');payoutMetrics.className='affiliateFinanceGrid';payoutMetrics.append(metric('Pengajuan baru',String(withdrawals.filter(w=>w.status==='pending').length)),metric('Sedang diproses',String(withdrawals.filter(w=>w.status==='processing').length)),metric('Dana ditahan',money(reserved)),metric('Sudah dibayar',money(paid)));payout.append(payoutMetrics);
  const policy=node('p','Pembayaran hanya dilakukan admin. Riwayat pengajuan lama tetap tersimpan.');policy.className='muted';payout.append(policy);const settingsLink=node('button','Atur pencairan');settingsLink.type='button';settingsLink.className='secondary';settingsLink.onclick=()=>{location.hash='#settings?section=payout';};payout.append(settingsLink);
  payout.append(node('p','Tandai dibayar setelah transfer berhasil. Isi referensi dan bukti transfer.'));
  const payoutFilter=node('select');payoutFilter.setAttribute('aria-label','Filter status pencairan');for(const [v,l] of [['all','Semua status'],['pending','Menunggu'],['processing','Diproses'],['paid','Dibayar'],['rejected','Ditolak']])payoutFilter.add(new Option(l,v));payoutFilter.style.margin='12px 0';payout.append(payoutFilter);
  const payoutRows=node('div');payout.append(payoutRows);
  function drawPayouts(){payoutRows.replaceChildren();const {wrap,body}=table(['Affiliate','Nominal','Status','Tanggal pengajuan','Rekening & referensi','Tindakan'],[1]);const rank=(w:Withdrawal)=>w.status==='processing'?0:w.status==='pending'?1:2;const found=withdrawals.filter(w=>payoutFilter.value==='all'||w.status===payoutFilter.value).slice().sort((a,b)=>rank(a)-rank(b)||Date.parse(b.created_at)-Date.parse(a.created_at));
  for(const w of found){
   const tr=node('tr');cell(tr,'').append(node('strong',w.name));cell(tr,money(w.amount),'affMoney');cell(tr,'').append(chip(status[w.status]??w.status,w.status));cell(tr,new Date(w.created_at).toLocaleString('id-ID',{timeZone:'Asia/Jakarta'})+' WIB');const bank=cell(tr,w.bank??'Pencatatan manual');if(w.holder||w.account)bank.append(node('small',[w.holder,w.account].filter(Boolean).join(' · ')));if(w.reference)bank.append(node('small',(w.admin_quick_record?'ID pencatatan: ':'Referensi: ')+w.reference));if(w.note)bank.append(node('small','Catatan: '+w.note));const copyAccount=node('button','Salin rekening');copyAccount.type='button';copyAccount.className='secondary';copyAccount.onclick=async()=>{try{await navigator.clipboard.writeText(w.account??'');n.textContent='Nomor rekening disalin. Periksa nama pemilik sebelum transfer.';}catch{n.textContent='Tidak dapat menyalin. Gunakan nomor rekening yang ditampilkan.';}};if(w.account)bank.append(copyAccount);const row=cell(tr,'');body.append(tr);
   if(w.status==='pending')row.append(action('Mulai proses','payout-process',()=>confirm('Ambil pengajuan ini untuk diproses? Periksa rekening tujuan dan pemiliknya sebelum transfer. Belum ada transfer otomatis.')?{id:w.id}:null));
   if(w.status==='processing'&&w.mine){
    const details=node('details'),head=node('summary','Konfirmasi transfer');details.append(head);
    const reference=node('input');reference.placeholder='Referensi bank';reference.setAttribute('aria-label','Referensi transfer bank');reference.maxLength=120;
    const upload=node('input');upload.type='file';upload.accept='image/jpeg,image/png,image/webp';upload.setAttribute('aria-label','Unggah bukti transfer');
    const preview=node('div'),message=node('p');message.setAttribute('role','status');let proof='',generation=0;
    const submit=node('button','Tandai sudah dibayar');submit.type='button';submit.disabled=true;
    upload.onchange=async()=>{const g=++generation;proof='';submit.disabled=true;preview.replaceChildren();const file=upload.files?.[0];if(!file)return;message.textContent='Menyiapkan bukti…';try{const encoded=await encodePayoutProof(file);if(g!==generation)return;showPayoutProof(preview,encoded);proof=encoded;message.textContent='Periksa keterbacaan bukti sebelum menyimpan.';submit.disabled=false;}catch(e){if(g===generation)message.textContent=e instanceof Error?e.message:'Bukti tidak valid.';}};
    submit.onclick=async()=>{if(!active||!proof||reference.value.trim().length<4){message.textContent='Masukkan referensi transfer dan bukti.';return;}if(!confirm('Konfirmasi: '+money(w.amount)+' benar-benar sudah ditransfer ke rekening '+w.account+' atas nama '+w.holder+'?'))return;const ep=epoch;submit.disabled=upload.disabled=reference.disabled=true;try{const next=await rpc('payout-paid',{id:w.id,reference:reference.value.trim(),proof});if(active&&ep===epoch)render(next);}catch(e){if(active&&ep===epoch){message.textContent=e instanceof Error?e.message:'Status belum terkonfirmasi. Muat ulang sebelum melakukan tindakan lain.';submit.disabled=upload.disabled=reference.disabled=false;}}};
    details.append(node('small','JPG, PNG, atau WebP · otomatis dikompres. Unggah hanya bukti transaksi ini.'),reference,upload,preview,message,submit);row.append(details);
   }
   if(w.status==='paid'){const member=members.find(m=>m.id===w.registration_id);if(member)row.append(payoutWhatsApp(member,w));}
   if(w.status==='paid'&&w.has_proof){const view=node('button','Lihat bukti transfer'),preview=node('div');view.type='button';view.onclick=async()=>{if(!active)return;view.disabled=true;try{const data=await rest<{proof:string}>('rpc/hajji_referral_admin',{auth:true,method:'POST',body:{op:'payout-proof-get',data:{id:w.id}}});if(active&&data?.proof)showPayoutProof(preview,data.proof);else preview.textContent='Bukti tidak tersedia.';}catch(e){preview.textContent=e instanceof Error?e.message:'Bukti belum tersedia.';}finally{view.disabled=false;}};row.append(view,preview);}
   if(w.status==='pending'||(w.status==='processing'&&w.mine))row.append(action('Tolak pengajuan','payout-reject',()=>{const note=prompt('Alasan penolakan. Pastikan belum ada transfer uang.');return note&&confirm('Tolak dan kembalikan saldo yang dicadangkan?')?{id:w.id,note}:null;}));
   if(w.status==='processing'&&!w.mine)row.append(node('p','Sedang ditangani admin lain.'));
  }
  if(!found.length)payoutRows.append(node('p','Tidak ada permintaan pencairan sesuai filter.'));else{labelTableRows(body);payoutRows.append(wrap);}
  }payoutFilter.onchange=drawPayouts;drawPayouts();
  field('enabled').checked=c.enabled;field('commission_percent').value=String(c.commission_percent);field('free_commission_percent').value=c.free_commission_percent==null?'':String(c.free_commission_percent);field('contest_group_url').value=c.contest_group_url??'';field('payout_enabled').checked=false;field('payout_minimum').value=String(c.payout_minimum??50000);
  n.textContent=contestMode||c.enabled?'':'Kupon belum aktif. Periksa pengaturan affiliate.';t.textContent=c.paid_referrals+' referral lunas · '+money(c.earned)+' komisi tercatat.';
 }
 f.onsubmit=async e=>{e.preventDefault();if(!active||!currentConfig||saveButton.disabled)return;const groupUrl=field('contest_group_url').value.trim();if(groupUrl&&!/^https:\/\/chat\.whatsapp\.com\/[A-Za-z0-9]{16,64}$/.test(groupUrl)){contestGroupBox.open=true;n.textContent='Masukkan link undangan grup WhatsApp yang valid.';return;}const ep=epoch,b=f.querySelector('button')!;b.disabled=true;try{const c=await rpc('save',{enabled:field('enabled').checked,commission_percent:Number(field('commission_percent').value),free_commission_percent:field('free_commission_percent').value===''?null:Number(field('free_commission_percent').value),contest_group_url:groupUrl||null,payout_enabled:false,payout_minimum:Number(field('payout_minimum').value)});if(active&&ep===epoch){render(c);n.textContent='Pengaturan tersimpan.'+(c.enabled?'':' Kupon belum aktif.');}}catch(e){if(active&&ep===epoch)n.textContent=e instanceof Error?e.message:'Gagal menyimpan.';}finally{b.disabled=false;}};
 return {refresh:load,setRouteTab,async start(){active=true;commandLoaded=false;showView(selected);loading();await load();},stop(){active=false;closeContestDialog();memberContest=false;contestMode=false;t.hidden=false;root.classList.remove('contestAdminMode','rosterMode');contestStatus='all';contestSearch='';contestPage=0;onDashboard?.();payoutInbox.render(undefined);tabButtons[2].textContent='Pencairan';command.stop();commandLoaded=false;currentConfig=null;saveButton.disabled=true;epoch++;f.reset();overview.replaceChildren();list.replaceChildren();payout.replaceChildren();selected='members';search='';filter='all';typeFilter='all';page=0;n.textContent=t.textContent='';}};
}
