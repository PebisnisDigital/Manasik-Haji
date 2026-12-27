import {rest} from './commercialApi.ts';
import {createPayoutInbox,type PayoutInbox} from './payoutInbox.ts';
import {encodePayoutProof,showPayoutProof} from './payoutProof.ts';
import {mountAffiliateCommand} from './affiliateCommand.ts';
type Wallet={earned:number;paid:number;reserved:number;available:number;shortfall:number};
type ParentCoupon={code:string;kind:'fixed'|'percent';value:number;enabled:boolean};
type Member={contest_registration_status?:'registered'|null;contest_registered_at?:string|null;contest_invited?:number;contest_payout_verified?:boolean;affiliate_type?:'contest'|'paid';coupon_code?:string|null;parent_coupon_code?:string|null;id:string;name:string;email:string|null;phone:string|null;code:string|null;active:boolean;requested_at:string;referrals:number;paid_referrals:number;earned:number;wallet:Wallet};
type Withdrawal={admin_quick_record?:boolean;has_proof?:boolean;id:string;registration_id:string;name:string;amount:number;bank:string|null;holder:string|null;account:string|null;status:string;created_at:string;reference:string|null;note:string|null;mine:boolean};
type Traffic={game_visits:number;kulwa_visits:number};
type Config={payout_inbox?:PayoutInbox;traffic?:Record<string,Traffic>|null;parent_coupons?:ParentCoupon[];members?:Member[];withdrawals?:Withdrawal[];enabled:boolean;discount:number;commission_percent:number;free_commission_percent?:number|null;contest_group_url?:string|null;paid_referrals:number;earned:number;payout_enabled?:boolean;payout_minimum?:number};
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
 const settings=node('section');settings.className='affiliateSettingsSection';settings.innerHTML='<h3>Pencairan Komisi</h3><div class="affiliateSettingsGrid"><label class="check"><input type="checkbox" name="payout_enabled"> Buka pengajuan pencairan</label><label>Minimum pencairan (Rp)<input type="number" name="payout_minimum" min="1000" max="100000000" step="1" required value="50000"></label></div>';
 const actions=node('div');actions.className='affiliateSettingsActions';actions.append(saveButton);
 f.classList.remove('bankSettings');f.classList.add('affiliateSettingsForm');f.replaceChildren(commission,contest,settings,actions);
 const list=node('div'),payout=node('div'),overview=node('div'),tabs=node('nav'),settingsPanel=node('div'),commandPanel=node('div');
 list.className=payout.className=settingsPanel.className=commandPanel.className='affiliateWorkspace';overview.className='affiliateOverview';tabs.className='affiliateTabs';tabs.setAttribute('aria-label','Menu pengelolaan affiliate');
 const root=f.closest('#referrals')!;const title=root.querySelector('h2');if(title)title.textContent='Affiliate AUTOJUALAN';const intro=title?.nextElementSibling;if(intro)intro.textContent='Komisi mengikuti kupon terakhir, dari harga setelah diskon dan pembayaran terverifikasi.';
 const oldHelp=t.nextElementSibling;if(oldHelp?.classList.contains('muted'))oldHelp.remove();
 f.before(tabs,list,payout,commandPanel,settingsPanel);tabs.before(n);payout.append(overview);
 const styles=node('style');styles.textContent=`
 #referrals{min-width:0}#referrals .affiliateWorkspace[hidden],#referrals .affiliateOverview[hidden]{display:none!important}
 #referrals .affiliateSettingsForm{display:grid;gap:0;max-width:820px;margin:0;min-width:0}
 #referrals .affiliateSettingsSection{display:grid;gap:12px;min-width:0;padding:16px 0;border-bottom:1px solid var(--admin-border)}
 #referrals .affiliateSettingsSection:first-child{padding-top:0}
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
 #referrals .affiliatePriorities{margin:14px 0}#referrals button.affiliatePriority{display:block;text-align:left;color:inherit;cursor:pointer;white-space:normal}#referrals button.affiliatePriority[aria-pressed=true]{border-color:#d6b66c;background:#b99a5420}#referrals button.affiliatePriority small:last-child{display:block;margin-top:6px;line-height:1.4}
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
 #referrals .affiliateWorkspace .affiliateFilters{display:grid;grid-template-columns:2fr 1fr 1fr 1fr;gap:8px;margin:14px 0}
 #referrals .affiliateFilters>*{width:100%;min-width:0;box-sizing:border-box}
 #referrals .affiliatePerformance{border-top:1px solid var(--admin-border);border-bottom:1px solid var(--admin-border);padding:12px 0;margin:12px 0}
 #referrals .affiliateFilterResult,#referrals .affiliateWorkspace{scroll-margin-top:76px}
 #referrals .affiliatePerformance>summary{cursor:pointer;color:var(--admin-gold);font-weight:700;min-height:32px}
 #referrals .affiliatePriorities>.primary{margin-top:10px;min-height:42px}
 #referrals .affiliateMetric{border-color:var(--admin-border);background:var(--admin-field)}
 #referrals .affiliateMetric strong{color:var(--admin-text)}
 #referrals .affiliatePriority[aria-pressed=true]{background:#2e2a09;border-color:var(--admin-gold)}
 #referrals .affiliatePriority[aria-pressed=true] strong{color:var(--admin-gold)}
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
 @media(max-width:640px){#referrals .affiliateFinanceGrid{grid-template-columns:repeat(2,minmax(0,1fr));gap:8px}#referrals .affiliateMetric{padding:10px}#referrals .affiliateWorkspace .affiliateFilters{grid-template-columns:1fr}#referrals .affiliateTabs button{flex:1 1 40%}#referrals .affiliateWorkspace{padding:8px 0}#referrals .affiliateTable tbody td:nth-child(5):not(.affMoney){grid-column:1/-1}}
 `;document.head.append(styles);
 const views=[['members','Data Affiliate',list],['command','Pembinaan',commandPanel],['payout','Pencairan',payout],['settings','Pengaturan',settingsPanel]] as const;
 let selected='members';
 const tabButtons=views.map(([key,label])=>{const b=node('button',label);b.type='button';b.onclick=()=>showView(key);b.hidden=key!=='members';tabs.append(b);return b;});
 const back=node('a','‹ Data Affiliate');back.href='#referrals?tab=members';back.className='adminBack';tabs.before(back);
 function showView(key:string){if(!views.some(([id])=>id===key))return;selected=key;tabs.hidden=true;back.hidden=key==='members';if(key==='payout'){back.href='#payments';back.textContent='‹ Keuangan';}else if(key==='settings'){back.href='#settings';back.textContent='‹ Pengaturan';}else{back.href='#referrals?tab=members';back.textContent='‹ Data Affiliate';}const heading=root.querySelector('h2');if(heading)heading.textContent=key==='payout'?'Pencairan Komisi':key==='settings'?'Aturan Affiliate':key==='command'?'Pembinaan Affiliate':'Affiliate AUTOJUALAN';views.forEach(([id,,panel],i)=>{panel.hidden=id!==key;tabButtons[i].setAttribute('aria-pressed',String(id===key));});if(active&&key==='command'&&!commandLoaded){commandLoaded=true;command.start();}}
 function metric(label:string,value:string){const tile=node('div');tile.className='affiliateMetric';tile.append(node('small',label),node('strong',value));return tile;}
 function table(headers:string[],moneyColumns:number[]=[]){const wrap=node('div'),tbl=node('table'),head=node('thead'),tr=node('tr'),body=node('tbody');wrap.className='affiliateTableWrap';tbl.className='affiliateTable';tbl.setAttribute('role','table');head.setAttribute('role','rowgroup');body.setAttribute('role','rowgroup');tr.setAttribute('role','row');for(const [i,label] of headers.entries()){const th=node('th',label);th.scope='col';th.setAttribute('role','columnheader');if(moneyColumns.includes(i))th.className='affMoney';tr.append(th);}head.append(tr);tbl.append(head,body);wrap.append(tbl);body.dataset.headers=JSON.stringify(headers);return {wrap,body};}
 function cell(row:HTMLTableRowElement,value:string,cls=''){const td=node('td',value);td.className=cls;td.setAttribute('role','cell');row.setAttribute('role','row');row.append(td);return td;}
 function labelTableRows(body:HTMLTableSectionElement){const headers=JSON.parse(body.dataset.headers??'[]') as string[];for(const row of Array.from(body.rows))for(const [index,td] of Array.from(row.cells).entries())td.dataset.label=headers[index]??'';}
 function chip(label:string,state:string){const badge=node('span',label);badge.className='affStatus';badge.dataset.state=state;return badge;}
 let active=false,epoch=0,commandLoaded=false;let search='',filter='all',typeFilter='all',sort='earned';let currentConfig:Config|null=null;let page=0;const pageSize=20;const commandAnchor=node('span');commandAnchor.hidden=true;commandPanel.append(commandAnchor);const command=mountAffiliateCommand(commandAnchor,id=>{search=id;filter='all';typeFilter='all';page=0;showView('members');if(currentConfig)render(currentConfig);list.scrollIntoView({block:'start'});});settingsPanel.append(f);t.remove();const field=(name:string)=>f.elements.namedItem(name) as HTMLInputElement;
 showView(selected);
 function setRouteTab(key:string,type='',section=''){if(key==='members'){typeFilter=['contest','paid'].includes(type)?type:'all';filter='all';search='';page=0;}showView(key);if(currentConfig&&key==='members')render(currentConfig);if(key==='members'&&typeFilter==='contest'){const heading=root.querySelector('h2');if(heading)heading.textContent='Affiliate Kontes 50 Juta';}if(key==='settings'&&section==='contest'){back.href='#kulwa';back.textContent='‹ Kontes 50 Juta';requestAnimationFrame(()=>contest.scrollIntoView({block:'start'}));}}
 const payoutInbox=createPayoutInbox(true,async id=>{if(!active)throw Error('Sesi admin tidak aktif.');const ep=epoch;const c=await rpc('payout-notification-read',{through_id:id});if(!active||ep!==epoch)return;if(currentConfig)currentConfig.payout_inbox=c.payout_inbox;tabButtons[2].textContent='Pencairan'+(c.payout_inbox?.unread?' ('+c.payout_inbox.unread+')':'');return c.payout_inbox;},async()=>{if(!active)throw Error('Sesi admin tidak aktif.');const ep=epoch;const c=await rpc('get');if(!active||ep!==epoch)return;if(currentConfig)currentConfig.payout_inbox=c.payout_inbox;tabButtons[2].textContent='Pencairan'+(c.payout_inbox?.unread?' ('+c.payout_inbox.unread+')':'');return c.payout_inbox;},()=>{location.hash='#referrals?tab=payout';void load();});
 function financeHeader(label='Ringkasan komisi'){const head=node('div');head.className='affiliateSectionHeader';const title=node('h3',label);const reload=node('button','Muat ulang');reload.type='button';reload.className='secondary';reload.onclick=()=>void load();head.append(title,reload);return head;}
 function loading(){overview.replaceChildren(financeHeader());const grid=node('div');grid.className='affiliateFinanceGrid';for(const label of ['Total komisi tercatat','Sudah dicairkan','Saldo siap dicairkan','Dalam proses / ditahan'])grid.append(metric(label,'—'));overview.append(grid);list.replaceChildren(financeHeader('Kelola affiliate'),node('p','Memuat data affiliate…'));payout.replaceChildren(overview,node('p','Memuat data pencairan…'));}
 async function load(){if(!active)return;const ep=++epoch;n.textContent='Memuat data affiliate…';try{const c=await rpc('get');if(active&&ep===epoch)render(c);}catch(e){if(active&&ep===epoch){n.textContent=e instanceof Error?e.message:'Data affiliate belum tersedia.';onDashboard?.();if(!currentConfig){list.replaceChildren(financeHeader('Kelola affiliate'),node('p','Data belum tersedia. Gunakan Muat ulang.'));payout.replaceChildren(financeHeader(),node('p','Data belum tersedia. Gunakan Muat ulang.'));}}}}
 function contestMagicControls(m:Member){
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
    message.value=['Assalamualaikum '+m.name+',','Pendaftaran Kontes 50 Juta kamu sudah tercatat.','','Magic Link pribadi: '+result.href,...(group?['','Grup WhatsApp Kontes: '+group]:[]),'','Simpan Magic Link ini dan jangan bagikan ke orang lain.'].join('\n');
    message.hidden=copy.hidden=false;
    let phone=(m.phone??'').trim().replace(/[\s()+.-]/g,'').replace(/^0/,'62');
    if(/^628\d{7,12}$/.test(phone)){wa.href='https://wa.me/'+phone;wa.hidden=false;}
    feedback.textContent=group?'Salin pesan lalu buka WhatsApp peserta dan kirim manual.':'Link grup belum diatur; pesan hanya berisi Magic Link pribadi.';
   }catch{if(active&&epoch===ep)feedback.textContent='Magic Link belum bisa dibuat. Periksa status peserta dan coba lagi.';}
   finally{if(active&&epoch===ep){issue.disabled=!m.active;revoke.disabled=false;}}
  };
  copy.onclick=async()=>{if(!message.value)return;try{await navigator.clipboard.writeText(message.value);feedback.textContent='Pesan disalin. Buka WA peserta, tempel, lalu kirim.';}catch{message.focus();message.select();feedback.textContent='Pesan dipilih. Salin secara manual.';}};
  revoke.onclick=async()=>{
   if(!active||!confirm('Cabut Magic Link Kontes milik '+m.name+'? Peserta harus meminta link baru.'))return;
   const ep=epoch;clear();issue.disabled=revoke.disabled=true;feedback.textContent='Mencabut Magic Link…';
   try{const result=await rest<{ok?:boolean}>('rpc/autojualan_contest_magic_admin',{auth:true,method:'POST',body:{op:'revoke',data:{id:m.id,confirmed:true}}});if(active&&epoch===ep)feedback.textContent=result.ok===true?'Magic Link dicabut.':'Magic Link belum berhasil dicabut.';}
   catch{if(active&&epoch===ep)feedback.textContent='Magic Link belum berhasil dicabut.';}
   finally{if(active&&epoch===ep)issue.disabled=!m.active;revoke.disabled=false;}
  };
  panel.append(issue,revoke,message,copy,wa,feedback);return panel;
 }
 function action(label:string,op:string,data:()=>object|null){const b=node('button',label);b.type='button';b.onclick=async()=>{if(!active)return;const value=data();if(!value)return;const ep=epoch;b.disabled=true;try{const next=await rpc(op,value);if(active&&ep===epoch)render(next);}catch(e){if(active&&ep===epoch)n.textContent=e instanceof Error?e.message:'Gagal menyimpan.';b.disabled=false;}};return b;}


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
  b.disabled=!m.wallet||m.wallet.available<=0||(m.affiliate_type==='contest'&&!m.contest_payout_verified);
  b.onclick=()=>{
   if(!active||!m.wallet||m.wallet.available<=0||(m.affiliate_type==='contest'&&!m.contest_payout_verified))return;
   const max=m.wallet.available,dialog=node('dialog');dialog.className='panel manualPayoutDialog';dialog.style.cssText='width:min(94vw,480px);max-height:90dvh;overflow:auto;margin:auto;padding:20px;border:1px solid #b99a54;background:#191815;color:#fff;border-radius:14px;';
   const title=node('h3','Cairkan komisi langsung'),intro=node('p',m.name+' · Saldo tersedia '+money(max));
   const form=node('form');form.style.display='grid';form.style.gap='10px';
   function input(label:string,type:string,placeholder:string){const lab=node('label',label),el=node('input');el.type=type;el.placeholder=placeholder;el.required=true;lab.append(el);form.append(lab);return el;}
   const amount=input('Nominal dicairkan (Rp)','number','Contoh: 20000');amount.min='1';amount.max=String(max);amount.step='1';amount.value=String(max);
   const full=node('button','Gunakan seluruh saldo');full.type='button';full.className='secondary';full.onclick=()=>{amount.value=String(max);amount.dispatchEvent(new Event('input'));};form.append(full);
   const remainder=node('p','Sisa saldo '+money(0));form.append(remainder);amount.oninput=()=>{const v=Number(amount.value);remainder.textContent=Number.isInteger(v)&&v>0&&v<=max?'Sisa saldo '+money(max-v):'Nominal harus antara Rp1 dan '+money(max);};
   const message=node('p');message.setAttribute('role','status');let busy=false;
   const submit=node('button','Simpan pencairan'),cancel=node('button','Batal');submit.type='submit';submit.className='primary';cancel.type='button';cancel.className='secondary';
   const requestId=crypto.randomUUID();
   const fields=[amount,full,cancel];
   const close=()=>{if(!busy)dialog.close();};cancel.onclick=close;dialog.addEventListener('cancel',e=>{if(busy)e.preventDefault();});dialog.addEventListener('close',()=>dialog.remove(),{once:true});
   form.onsubmit=async e=>{
    e.preventDefault();if(!active||busy)return;
    const amt=Number(amount.value);if(!Number.isInteger(amt)||amt<=0||amt>max){message.textContent='Nominal tidak valid.';return;}
    if(!confirm('Catat '+money(amt)+' sebagai komisi yang SUDAH ditransfer kepada '+m.name+'? Pastikan rekening tujuan dan pemiliknya telah diperiksa. Tidak ada transfer otomatis.'))return;
    const ep=epoch;busy=true;submit.disabled=true;fields.forEach(x=>x.disabled=true);message.textContent='Menyimpan pencairan…';
    try{const next=await rpc('payout-record-quick',{id:m.id,request_id:requestId,amount:amt});busy=false;dialog.close();if(active&&ep===epoch){render(next);n.textContent='Pencairan '+money(amt)+' untuk '+m.name+' berhasil dicatat.';const saved=next.withdrawals?.find(w=>w.id===requestId&&w.status==='paid'&&w.registration_id===m.id);const updated=next.members?.find(x=>x.id===m.id);if(saved&&updated)payoutSaved(updated,saved);}}
    catch(err){busy=false;if(active&&ep===epoch){message.textContent=err instanceof Error?err.message:'Pencairan belum terkonfirmasi. Periksa riwayat sebelum mencoba ulang.';fields.forEach(x=>x.disabled=false);submit.disabled=false;}else dialog.close();}
   };
   form.append(message,submit,cancel);dialog.append(title,intro,node('p','Catat komisi yang sudah ditransfer. Notifikasi WhatsApp tersedia setelah disimpan.'),form);document.body.append(dialog);dialog.showModal();
  };
  return b;
 }
 function render(c:Config){
  currentConfig=c;
  list.replaceChildren(financeHeader('Kelola affiliate'));payout.replaceChildren(overview,node('h3','Pencairan komisi'));
  const members=c.members??[],withdrawals=c.withdrawals??[];
  const parents=c.parent_coupons??[];
  const previous=settingsPanel.querySelector('.affiliateParents');if(previous)previous.remove();const parentSummary=node('div');parentSummary.className='affiliateParents';parentSummary.append(node('h3','Kupon induk AUTOJUALAN'));for(const p of parents)parentSummary.append(node('p',p.code+' · '+(p.kind==='percent'?p.value+'%':money(p.value))+' · '+(p.enabled?'Aktif':'Nonaktif')));if(!parents.length)parentSummary.append(node('p','Belum ada kupon pusat.'));const pricing=node('a','Atur di Pengaturan → Harga & Kode Kupon AUTOJUALAN');pricing.href='#settings';parentSummary.append(pricing);settingsPanel.append(parentSummary);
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
  finance.append(metric('Total komisi tercatat',money(c.earned)),metric('Sudah dicairkan',walletMoney('paid')),metric('Saldo siap dicairkan',walletMoney('available')),metric('Dalam proses / ditahan',walletMoney('reserved')));overview.append(finance);payoutInbox.render(c.payout_inbox);overview.append(payoutInbox.panel);tabButtons[2].textContent='Pencairan'+(c.payout_inbox?.unread?' ('+c.payout_inbox.unread+')':'');
  if(!completeWallets)overview.append(node('p','Sebagian data dompet belum tersedia.'));
  if(sumWallet('shortfall')>0)overview.append(node('p','Perlu rekonsiliasi: '+money(sumWallet('shortfall'))));
  const performance=node('details');performance.append(node('summary','Lihat statistik penjualan & traffic'));const summary=node('div');summary.className='affiliateFinanceGrid';summary.style.marginTop='12px';
  for(const [label,value] of [['Affiliate aktif',String(activeCount)+' / '+members.length],['Siap jualan',String(ready)+' / '+activeCount],['Affiliate menghasilkan',String(selling)],['Kunjungan pendaftaran · 30 hari',c.traffic?String(members.reduce((sum,m)=>sum+Number(visits(m).game_visits),0)):'—'],['Kunjungan jalur /kulwa · 30 hari',c.traffic?String(members.reduce((sum,m)=>sum+Number(visits(m).kulwa_visits),0)):'—'],['Referral pendaftaran',String(leads)],['Referral lunas',String(c.paid_referrals)],['Konversi pendaftaran',leads?(100*c.paid_referrals/leads).toFixed(1)+'%':'—']])summary.append(metric(label,value));
  const trafficNote=node('p',c.traffic?'Kunjungan: estimasi 30 menit, rentang 30 hari. Referral dan konversi: seluruh riwayat, termasuk game lama.':'Statistik kunjungan belum tersedia. Data referral tetap dapat dilihat.');trafficNote.className='muted';performance.append(summary,trafficNote);performance.className='affiliatePerformance';
  const controls=node('div');controls.className='affiliateFilters';
  const query=node('input');query.type='search';query.placeholder='Cari nama, kode, email, WA';query.setAttribute('aria-label','Cari affiliate');query.value=search;
  const select=node('select');select.setAttribute('aria-label','Filter affiliate');for(const [v,l] of [['all','Semua affiliate'],['active','Aktif'],['inactive','Nonaktif'],['setup','Kode belum lengkap'],['ready_no_referral','Siap, belum ada referral'],['lead_no_sale','Ada referral, belum lunas'],['selling','Sudah menghasilkan'],['zero','Belum menghasilkan']])select.add(new Option(l,v));select.value=filter;
  const affiliateType=node('select');affiliateType.setAttribute('aria-label','Jenis affiliate');for(const [v,l] of [['all','Semua jenis'],['contest','Affiliate Kontes'],['paid','Affiliate Berbayar']])affiliateType.add(new Option(l,v));affiliateType.value=typeFilter;
  const ordering=node('select');ordering.setAttribute('aria-label','Urutkan affiliate');for(const [v,l] of [['earned','Komisi tertinggi'],['paid','Penjualan terbanyak'],['traffic','Kunjungan terbanyak (30 hari)'],['available','Saldo tersedia tertinggi'],['withdrawn','Pencairan tertinggi'],['recent','Terbaru'],['name','Nama A–Z']])ordering.add(new Option(l,v));ordering.value=sort;
  const priorities=node('section');priorities.className='affiliatePriorities';priorities.append(node('h3','Prioritas pembinaan'));const note=node('p','Pilih kelompok untuk menindaklanjuti. Riwayat referral kumulatif, termasuk program lama; kelompok dapat tumpang tindih.');note.className='muted';priorities.append(note);const groupGrid=node('div');groupGrid.className='affiliateFinanceGrid';
  const groups:[string,string,string,number][]=[
   ['lead_no_sale','Kejar closing','Bantu tindak lanjut prospek',members.filter(m=>m.active&&m.referrals>0&&m.paid_referrals===0).length],
   ['setup','Lengkapi identitas','Bantu kode dan kupon',members.filter(m=>m.active&&!isReady(m)).length],
   ['ready_no_referral','Mulai jualan','Bantu bagikan link pertama',members.filter(m=>m.active&&isReady(m)&&m.referrals===0).length],
   ['selling','Sudah menghasilkan','Bantu ulangi pola berhasil',members.filter(m=>m.active&&m.paid_referrals>0).length]
  ];
  const groupButtons=groups.map(([key,label,hint,count])=>{const b=node('button');b.type='button';b.className='affiliateMetric affiliatePriority';b.append(node('small',label),node('strong',String(count)),node('small',hint));b.setAttribute('aria-pressed',String(filter===key));b.onclick=()=>{search='';query.value='';filter=key;select.value=key;page=0;drawMembers();result.focus({preventScroll:true});result.scrollIntoView({block:'start'});};groupGrid.append(b);return b;});const openCoach=node('button','Pembinaan lanjutan (7 hari)');openCoach.type='button';openCoach.className='primary';openCoach.onclick=()=>{location.hash='#referrals?tab=command';};priorities.append(groupGrid,openCoach);list.append(priorities,performance);controls.append(query,affiliateType,select,ordering);list.append(controls);
  const result=node('p');result.setAttribute('aria-live','polite');result.tabIndex=-1;result.className='affiliateFilterResult';list.append(result);
  const memberRows=node('div'),pager=node('div');pager.className='affiliatePager';list.append(memberRows,pager);
  function drawMembers(){
   groupButtons.forEach((b,i)=>b.setAttribute('aria-pressed',String(filter===groups[i][0])));memberRows.replaceChildren();const q=search.trim().toLowerCase();
   const displayed=members.filter(m=>{
    const matches=!q||[m.name,m.code,m.coupon_code,m.email,m.phone,m.id].some(x=>String(x??'').toLowerCase().includes(q));
    const incomplete=!isReady(m);
    return matches&&(typeFilter==='all'||(typeFilter==='contest'?(m.contest_registration_status==='registered'||m.affiliate_type==='contest'):m.affiliate_type===typeFilter))&&(filter==='all'||filter==='active'&&m.active||filter==='inactive'&&!m.active||filter==='setup'&&m.active&&incomplete||filter==='ready_no_referral'&&m.active&&!incomplete&&m.referrals===0||filter==='lead_no_sale'&&m.active&&m.referrals>0&&m.paid_referrals===0||filter==='selling'&&m.active&&m.paid_referrals>0||filter==='zero'&&m.paid_referrals===0);
   }).sort((a,b)=>sort==='name'?a.name.localeCompare(b.name,'id'):sort==='recent'?Date.parse(b.requested_at)-Date.parse(a.requested_at):sort==='paid'?b.paid_referrals-a.paid_referrals:sort==='traffic'&&c.traffic?totalTraffic(b)-totalTraffic(a):sort==='available'?(b.wallet?.available??0)-(a.wallet?.available??0):sort==='withdrawn'?(b.wallet?.paid??0)-(a.wallet?.paid??0):(b.wallet?.earned??b.earned)-(a.wallet?.earned??a.earned));
   const pages=Math.max(1,Math.ceil(displayed.length/pageSize));page=Math.min(page,pages-1);
   result.textContent=displayed.length+' dari '+members.length+' affiliate.';
   const {wrap,body}=table(['Affiliate','Status','Referral / Lunas','Total komisi','Sudah cair','Saldo tersedia','Ditahan','Detail & aksi'],[3,4,5,6]);
   for(const m of displayed.slice(page*pageSize,(page+1)*pageSize)){
    const row=node('tr');const identity=cell(row,'');identity.append(node('strong',m.name),node('small',m.code??m.id),node('small',m.affiliate_type==='contest'?'Affiliate Kontes · Terdaftar':m.affiliate_type==='paid'?(m.contest_registration_status==='registered'?'Affiliate Berbayar · Terdaftar Kontes':'Affiliate Berbayar'):'Jenis belum diketahui'));
    cell(row,'').append(chip(m.active?'Aktif':'Nonaktif',m.active?'active':'inactive'));
    const referral=cell(row,(m.referrals??0)+' / '+m.paid_referrals);referral.append(node('small','Undangan Kontes: '+(typeof m.contest_invited==='number'&&Number.isSafeInteger(m.contest_invited)&&m.contest_invited>=0?m.contest_invited.toLocaleString('id-ID'):'—')));
    for(const key of ['earned','paid','available','reserved'] as const)cell(row,m.wallet?money(m.wallet[key]):key==='earned'?money(m.earned):'—','affMoney');
    const detail=cell(row,''),d=node('details');d.append(node('summary','Lihat detail'));
    d.append(node('small',[m.email,m.phone].filter(Boolean).join(' · ')),node('small','Kupon: '+(m.coupon_code??m.code??m.id)),node('small','Induk: '+(m.parent_coupon_code??'Belum dipilih')));
    d.append(node('small',(!personal(m.code)||!personal(m.coupon_code)||!parents.some(p=>p.enabled&&p.code===m.parent_coupon_code)?'Kode belum lengkap':'Kode siap digunakan')+' · Konversi '+(m.referrals?(100*m.paid_referrals/m.referrals).toFixed(1)+'%':'—')));
    d.append(node('small',c.traffic?'30 hari: '+visits(m).game_visits+' kunjungan pendaftaran · '+visits(m).kulwa_visits+' kunjungan jalur /kulwa':'Kunjungan belum tersedia'));
    if(m.wallet&&m.wallet.shortfall>0)d.append(node('small','Perlu rekonsiliasi '+money(m.wallet.shortfall)));
    if(m.affiliate_type==='contest'){detail.append(contestMagicControls(m));detail.append(node('small',m.contest_payout_verified?'Identitas pencairan terverifikasi':'Pencairan menunggu verifikasi identitas'));if(!m.contest_payout_verified)detail.append(action('Verifikasi identitas','verify-contest-payout',()=>confirm('Pastikan identitas pemilik akun sudah diperiksa secara sah oleh admin. Ini membuka akses pengajuan pencairan, bukan menyetujui rekening atau transfer. Periksa pemilik rekening tujuan pada setiap pencairan.')?{id:m.id,confirmed:true}:null));}
    detail.append(manualPayout(m));
    d.append(action(m.active?'Nonaktifkan':'Aktifkan',m.active?'disable':'approve',()=>confirm(m.active?'Nonaktifkan affiliate ini?':'Aktifkan kembali affiliate ini?')?{id:m.id}:null));detail.append(d);body.append(row);
   }
   if(!displayed.length)memberRows.append(node('p','Tidak ada affiliate yang sesuai.'));else{labelTableRows(body);memberRows.append(wrap);}
   pager.replaceChildren();const prev=node('button','Sebelumnya'),next=node('button','Berikutnya');prev.type=next.type='button';prev.disabled=page===0;next.disabled=page+1>=pages;prev.onclick=()=>{page--;drawMembers();};next.onclick=()=>{page++;drawMembers();};pager.append(prev,node('span','Halaman '+(page+1)+' / '+pages),next);
  }
  affiliateType.onchange=()=>{typeFilter=affiliateType.value;page=0;drawMembers();};query.oninput=()=>{search=query.value;page=0;drawMembers();};select.onchange=()=>{filter=select.value;page=0;drawMembers();};ordering.onchange=()=>{sort=ordering.value;page=0;drawMembers();};drawMembers();
  const reserved=withdrawals.filter(w=>w.status==='pending'||w.status==='processing').reduce((s,w)=>s+w.amount,0),paid=withdrawals.filter(w=>w.status==='paid').reduce((s,w)=>s+w.amount,0);
  const payoutMetrics=node('div');payoutMetrics.className='affiliateFinanceGrid';payoutMetrics.append(metric('Pengajuan baru',String(withdrawals.filter(w=>w.status==='pending').length)),metric('Sedang diproses',String(withdrawals.filter(w=>w.status==='processing').length)),metric('Dana ditahan',money(reserved)),metric('Sudah dibayar',money(paid)));payout.append(payoutMetrics);
  const policy=node('p',c.payout_enabled?'Pengajuan dibuka · Minimum '+money(c.payout_minimum??50000):'Pengajuan pencairan masih ditutup.');policy.className='muted';payout.append(policy);const settingsLink=node('button','Atur pencairan');settingsLink.type='button';settingsLink.className='secondary';settingsLink.onclick=()=>{location.hash='#referrals?tab=settings';};payout.append(settingsLink);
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
  field('enabled').checked=c.enabled;field('commission_percent').value=String(c.commission_percent);field('free_commission_percent').value=c.free_commission_percent==null?'':String(c.free_commission_percent);field('contest_group_url').value=c.contest_group_url??'';field('payout_enabled').checked=!!c.payout_enabled;field('payout_minimum').value=String(c.payout_minimum??50000);
  n.textContent=c.enabled?'Kupon referral aktif.':'Kupon belum aktif. Atur kupon induk pusat dan komisi, lalu aktifkan.';t.textContent=c.paid_referrals+' referral lunas · '+money(c.earned)+' komisi tercatat.';
 }
 f.onsubmit=async e=>{e.preventDefault();if(!active)return;const groupUrl=field('contest_group_url').value.trim();if(groupUrl&&!/^https:\/\/chat\.whatsapp\.com\/[A-Za-z0-9]{16,64}$/.test(groupUrl)){n.textContent='Masukkan link undangan grup WhatsApp yang valid.';return;}const ep=epoch,b=f.querySelector('button')!;b.disabled=true;try{const c=await rpc('save',{enabled:field('enabled').checked,commission_percent:Number(field('commission_percent').value),free_commission_percent:field('free_commission_percent').value===''?null:Number(field('free_commission_percent').value),contest_group_url:groupUrl||null,payout_enabled:field('payout_enabled').checked,payout_minimum:Number(field('payout_minimum').value)});if(active&&ep===epoch)render(c);}catch(e){if(active&&ep===epoch)n.textContent=e instanceof Error?e.message:'Gagal menyimpan.';}finally{b.disabled=false;}};
 return {refresh:load,setRouteTab,async start(){active=true;commandLoaded=false;showView(selected);loading();await load();},stop(){active=false;onDashboard?.();payoutInbox.render(undefined);tabButtons[2].textContent='Pencairan';command.stop();commandLoaded=false;currentConfig=null;epoch++;f.reset();overview.replaceChildren();list.replaceChildren();payout.replaceChildren();selected='members';search='';filter='all';typeFilter='all';page=0;n.textContent=t.textContent='';}};
}
