import {clearSimpleInput,setSimpleMenu} from './simpleInput.ts';
import './gameAffiliateHud.css';
import {getSupportGroup,supportContent,whatsappIcon} from './memberSupport.ts';
import {threadsContent,speakerIcon,paidMember} from './memberThreads.ts';
type View='affiliate'|'commission'|'support'|'threads'|'bank';
export function mountAffiliateHud(gear:HTMLElement,canOpen:()=>boolean=()=>true){
 if(document.getElementById('gameAffiliateButton'))return;
 const svg=(shape:string)=>'<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'+shape+'</svg>';
 function makeButton(id:string,label:string,shape:string){const b=document.createElement('button');b.id=id;b.type='button';b.className='gameAffiliateButton '+(gear.classList.contains('iconButton')?'iconButton secondary':'');b.title=label;b.setAttribute('aria-label',label);b.setAttribute('aria-controls','gameAffiliateDialog');b.setAttribute('aria-expanded','false');b.innerHTML=svg(shape);return b;}
 const network=makeButton('gameAffiliateButton','Affiliate','<circle cx="18" cy="5" r="3"/><circle cx="6" cy="12" r="3"/><circle cx="18" cy="19" r="3"/><path d="m8.6 10.5 6.8-4m-6.8 7 6.8 4"/>');
 const money=makeButton('gameCommissionButton','Komisi Saya','<rect x="2" y="5" width="20" height="14" rx="2"/><circle cx="12" cy="12" r="3"/><path d="M2 9a4 4 0 0 0 4-4m12 0a4 4 0 0 0 4 4M2 15a4 4 0 0 1 4 4m12 0a4 4 0 0 1 4-4"/>');
 const whatsapp=makeButton('gameSupportButton','Grup WhatsApp',whatsappIcon);whatsapp.hidden=true;
 const threads=makeButton('gameThreadsButton','AUTOJUALAN',speakerIcon);
 const bank=makeButton('gameBankButton','Bank Konten','<path d="M12 6c-3-2-6-2-10-1v14c4-1 7-1 10 1 3-2 6-2 10-1V5c-4-1-7-1-10 1v14"/>');bank.dataset.hudLabel='BANK KONTEN';gear.before(network,money,whatsapp,threads,bank);
 gear.parentElement?.classList.add('memberHudLabeled');
 network.dataset.hudLabel='Affiliate';money.dataset.hudLabel='Komisi';whatsapp.dataset.hudLabel='Grup WA';threads.dataset.hudLabel='AUTOJUALAN';gear.dataset.hudLabel='Pengaturan';
 void getSupportGroup().then(()=>{whatsapp.hidden=false;alignIcons();}).catch(()=>{});
 const panel=document.createElement('aside');panel.id='gameAffiliateDialog';panel.hidden=true;panel.setAttribute('role','region');panel.setAttribute('aria-labelledby','gameAffiliateTitle');
 const header=document.createElement('header'),title=document.createElement('strong'),close=document.createElement('button');title.id='gameAffiliateTitle';title.textContent='Affiliate Saya';close.type='button';close.textContent='×';close.setAttribute('aria-label','Tutup panel');const headerIcon=document.createElement('span');headerIcon.className='memberSupportHeaderIcon';headerIcon.innerHTML=svg(whatsappIcon);headerIcon.hidden=true;header.append(headerIcon,title,close);
 const frame=document.createElement('iframe');frame.title='Dashboard pemain';frame.referrerPolicy='no-referrer';frame.allow='clipboard-write; web-share';const support=supportContent();support.body.hidden=true;const tp=threadsContent();tp.body.hidden=true;const verify=document.createElement('div');verify.className='memberSupportContent memberFeatureVerify';verify.hidden=true;
 const verifyNote=document.createElement('p');verifyNote.setAttribute('role','status');
 const verifyRetry=document.createElement('button');verifyRetry.type='button';verifyRetry.className='memberSupportRetry';verifyRetry.textContent='Coba Lagi';verifyRetry.hidden=true;
 verify.append(verifyNote,verifyRetry);panel.append(header,frame,support.body,tp.body,verify);document.body.append(panel);
 let verifyGen=0;
 async function verifyFeature(view:'threads'|'bank'){
  const id=++verifyGen;verify.hidden=false;verifyRetry.hidden=true;verifyNote.textContent='Memeriksa akses member…';
  let ok=await paidMember();if(id!==verifyGen)return;
  if(!ok){verifyNote.textContent='Memeriksa ulang akses member…';ok=await paidMember();if(id!==verifyGen)return;}
  if(!ok){verifyNote.textContent='Akses member belum dapat diverifikasi. Coba lagi atau buka game melalui magic link resmi Anda.';verifyRetry.hidden=false;return;}
  verify.hidden=true;
  if(view==='threads'){tp.body.hidden=false;void tp.refresh();}
  else{frame.hidden=false;frame.src='/bankkonten?embedded=1';}
 }
 verifyRetry.onclick=()=>{const view=panel.dataset.view;if(!panel.hidden&&(view==='threads'||view==='bank'))void verifyFeature(view);};
 let trigger=network;
 function alignIcons(){const rect=gear.getBoundingClientRect();if(rect.width&&rect.height){for(const b of [network,money,whatsapp,threads,bank]){b.style.setProperty('--affiliate-icon-width',rect.width+'px');b.style.setProperty('--affiliate-icon-height',rect.height+'px');}}}
 function position(){const rect=gear.getBoundingClientRect();panel.style.top=Math.round(rect.bottom+25)+'px';panel.style.right=Math.max(8,Math.round(innerWidth-rect.right))+'px';panel.style.maxHeight=Math.max(100,innerHeight-rect.bottom-37)+'px';panel.style.height=['support','threads'].includes(panel.dataset.view??'')?'auto':'min('+ (panel.dataset.view==='bank'?820:620) +'px, '+Math.max(100,innerHeight-rect.bottom-37)+'px)';}
 function finish(restoreFocus=true){if(panel.hidden)return;verifyGen++;verify.hidden=true;panel.hidden=true;frame.removeAttribute('src');support.clear();support.body.hidden=true;tp.clear();tp.body.hidden=true;threads.setAttribute('aria-expanded','false');bank.setAttribute('aria-expanded','false');document.body.classList.remove('affiliateHudOpen');setSimpleMenu(false);clearSimpleInput();network.setAttribute('aria-expanded','false');money.setAttribute('aria-expanded','false');whatsapp.setAttribute('aria-expanded','false');window.dispatchEvent(new Event('blur'));if(restoreFocus)trigger.focus({preventScroll:true});}
 close.onclick=()=>finish();
 document.addEventListener('pointerdown',e=>{if(!panel.hidden&&e.target instanceof Node&&!panel.contains(e.target)&&!network.contains(e.target)&&!money.contains(e.target)&&!whatsapp.contains(e.target)&&!threads.contains(e.target)&&!bank.contains(e.target))finish(false);},true);
 document.addEventListener('keydown',e=>{if(e.key==='Escape'&&!panel.hidden){e.preventDefault();e.stopPropagation();finish();}},true);
 frame.addEventListener('load',()=>{try{frame.contentDocument?.addEventListener('keydown',e=>{if(e.key==='Escape'){e.preventDefault();finish();}});}catch{}});
 function open(view:View,b:HTMLButtonElement){if(!panel.hidden){if(trigger===b){finish();return;}finish(false);}if(!canOpen()||document.querySelector('dialog[open]'))return;trigger=b;title.textContent=view==='affiliate'?'Affiliate Saya':view==='commission'?'Komisi Saya':view==='threads'?'AUTOJUALAN':view==='bank'?'BANK KONTEN':'Grup WhatsApp Member';frame.title=title.textContent;panel.dataset.view=view;headerIcon.hidden=view!=='support';position();clearSimpleInput();setSimpleMenu(true);window.dispatchEvent(new Event('blur'));document.body.classList.add('affiliateHudOpen');frame.hidden=view==='support'||view==='threads'||view==='bank';support.body.hidden=view!=='support';tp.body.hidden=true;verify.hidden=true;if(view==='threads'||view==='bank'){frame.removeAttribute('src');void verifyFeature(view);}else if(view==='support'){frame.removeAttribute('src');void support.refresh();}else frame.src='/affiliate.html?embedded=1&view='+view;panel.hidden=false;b.setAttribute('aria-expanded','true');close.focus({preventScroll:true});}
 network.onclick=()=>open('affiliate',network);money.onclick=()=>open('commission',money);whatsapp.onclick=()=>open('support',whatsapp);threads.onclick=()=>open('threads',threads);bank.onclick=()=>open('bank',bank);
 alignIcons();requestAnimationFrame(alignIcons);
 const returnUrl=new URL(location.href);
 if(returnUrl.searchParams.get('autojualan')==='1'){
  const openReturn=()=>{if(!canOpen()||!panel.hidden)return;returnUrl.searchParams.delete('autojualan');history.replaceState(null,'',returnUrl.href);open('threads',threads);};
  void paidMember().then(()=>openReturn());
 }
 window.addEventListener('resize',()=>{alignIcons();if(!panel.hidden)position();});
 window.addEventListener('pagehide',()=>finish(false),{once:true});
}
