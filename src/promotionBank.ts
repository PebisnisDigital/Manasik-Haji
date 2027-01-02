import { upgradeDestination } from './appLaunch.ts';
import { runningInstalled } from './area/install.ts';
import './promotionBank.css';
import {checkCityAccess} from './cityMemberAccess.ts';
import {salesLinks,type SalesAccount} from './memberGuidance.ts';
import {timeoutSignal} from './requestTimeout.ts';
import {caption,images,promos,videos,stories,mediaPromo,type PromoMedia} from './promotionCatalog.ts';
type Tab='text'|'image'|'video'|'story';
const base='/promo-bank/';
const el=<K extends keyof HTMLElementTagNameMap>(tag:K,text?:string,cls?:string)=>{const n=document.createElement(tag);if(text!==undefined)n.textContent=text;if(cls)n.className=cls;return n;};
function colorButton(n:HTMLElement,primary:boolean){n.style.setProperty('background',primary?'#ffea00':'#fff','important');n.style.setProperty('color','#161616','important');n.style.setProperty('border-color',primary?'#ffea00':'#b9b9b9','important');}
const btn=(label:string,cls:string,fn:()=>void)=>{const b=el('button',label,cls);b.type='button';b.onclick=fn;if(cls!=='pbTab')colorButton(b,cls==='pbPrimary');return b;};
const a=(label:string,href:string,cls:string)=>{const n=el('a',label,cls);n.href=href;if(cls==='pbPrimary')colorButton(n,true);return n;};
function mediaHref(file:string,premium=false){if(!/^[a-z0-9-]+\.(jpg|mp4)$/.test(file))throw Error('Bahan promosi tidak valid.');return base+file+(premium?'?v=paid-20270102':'');}
export function mountPromotionBank(){
 document.body.classList.remove('bankPage');document.body.classList.add('promoBank');document.documentElement.removeAttribute('data-hajji-office');document.title='Bank Konten · AUTOJUALAN';
 const header=el('header');header.className='pbHeader';const back=a('‹  Kembali','/member-area','pbBack');back.setAttribute('aria-label','Kembali ke Member Area');
 const brand=el('div',undefined,'pbBrand');const logo=el('img');logo.src='/pwa-icon-192.png';logo.alt='';brand.append(logo,el('b','AUTOJUALAN'));header.append(back,brand);
 const main=el('main',undefined,'pbMain');const heading=el('div',undefined,'pbHeading');heading.append(el('h1','Bank Konten'),el('p','Pilih bahan promosi, salin caption, dan posting di sosmed.'));
 const session=el('section',undefined,'pbSession');session.setAttribute('aria-label','Link affiliate Anda');const state=el('p','Memeriksa akses member…','pbStatus');state.setAttribute('role','status');session.append(state);
 const retry=btn('Coba lagi','pbOutline',()=>void load());retry.hidden=true;session.append(retry);
 const content=el('section',undefined,'pbContent');content.hidden=true;const nav=el('nav',undefined,'pbTabs');nav.setAttribute('aria-label','Jenis bahan promosi');
 const tabs:{key:Tab;name:string;count:number}[]=[{key:'text',name:'Teks',count:promos.length},{key:'image',name:'Gambar',count:images.length},{key:'video',name:'Video',count:videos.length},{key:'story',name:'Story WA',count:stories.length}];
 const tabButtons=new Map<Tab,HTMLButtonElement>(),tabCounts=new Map<Tab,HTMLElement>();let active:Tab='text';
 for(const t of tabs){const b=btn(t.name,'pbTab',()=>{active=t.key;search.value='';render();});const count=el('small',String(t.count));b.append(count);tabCounts.set(t.key,count);b.setAttribute('aria-pressed',String(t.key===active));tabButtons.set(t.key,b);nav.append(b);}
 const search=el('input');search.type='search';search.placeholder='Cari bahan promosi';search.setAttribute('aria-label','Cari bahan promosi');search.className='pbSearch';
 const results=el('p',undefined,'pbResults');results.setAttribute('aria-live','polite');
 const grid=el('div',undefined,'pbGrid');content.append(nav,search,results,grid);
 const toast=el('div',undefined,'pbToast');toast.setAttribute('role','status');toast.setAttribute('aria-live','polite');toast.hidden=true;let timer:number|undefined;
 main.append(heading,session,content);document.body.replaceChildren(header,main,toast);
 let sale='',seq=0,paidAccess=false;
 function say(t:string){toast.textContent=t;toast.hidden=false;if(timer!==undefined)clearTimeout(timer);timer=window.setTimeout(()=>{toast.hidden=true;},3500);}
 async function copy(t:string){if(!t)return;try{await navigator.clipboard.writeText(t);}catch{const p=el('textarea');p.value=t;p.style.cssText='position:fixed;left:-9999px';document.body.append(p);p.select();const copied=document.execCommand('copy');p.remove();if(!copied){say('Salin belum berhasil. Coba lagi.');return;}}say('Berhasil disalin.');}
 function textCard(p:typeof promos[number]){const card=el('article',undefined,'pbCard pbTextCard');const h=el('h2',p.title);const body=el('p',caption(p,sale),'pbCopy');const b=btn('Salin teks','pbPrimary',()=>void copy(caption(p,sale)));card.append(h,body,b);return card;}
 function mediaCard(p:PromoMedia,kind:'image'|'video'|'story'){
  const card=el('article',undefined,'pbCard pbMediaCard');const preview=el('div',undefined,'pbPreview');const path=mediaHref(p.file,kind!=='image');
  if(kind!=='video'){if(kind==='story')card.classList.add('pbStoryCard');const img=el('img');img.src=path;img.alt=p.title;img.loading='lazy';img.decoding='async';preview.append(img);}
  else{const video=el('video');video.preload='none';video.playsInline=true;video.controls=true;video.src=path;if(p.poster)video.poster=mediaHref(p.poster,true);video.setAttribute('aria-label',p.title);video.onplay=()=>{for(const item of grid.querySelectorAll('video'))if(item!==video)item.pause();};preview.append(video);}
  const info=el('div',undefined,'pbMediaInfo');info.append(el('h2',p.title));
  const actions=el('div',undefined,'pbMediaActions');const download=a(kind==='video'?'Download video':kind==='story'?'Download story':'Download gambar',path,'pbPrimary');download.download='AUTOJUALAN-'+p.file;actions.append(download,btn(kind==='story'?'Salin teks WA':'Salin caption','pbOutline',()=>void copy(caption(mediaPromo(p),sale))));
  const detail=el('details');detail.append(el('summary','Lihat caption'),el('p',caption(mediaPromo(p),sale),'pbCopy'));
  info.append(actions,detail);card.append(preview,info);return card;
 }
 function render(){
  for(const[key,b]of tabButtons){b.setAttribute('aria-pressed',String(active===key));colorButton(b,active===key);if(active!==key)b.style.setProperty('border-color','transparent','important');}
  for(const t of tabs){const locked=!paidAccess&&(t.key==='video'||t.key==='story');const b=tabButtons.get(t.key)!;tabCounts.get(t.key)!.textContent=(locked?'🔒 ':'')+t.count;b.setAttribute('aria-label',t.name+(locked?', terkunci, Upgrade AUTOJUALAN':'')+', '+t.count+' bahan');}
  const locked=!paidAccess&&(active==='video'||active==='story');
  grid.replaceChildren();grid.classList.toggle('pbMediaGrid',active!=='text'&&!locked);search.hidden=locked;
  if(locked){
   const isVideo=active==='video';const panel=el('article',undefined,'pbCard pbUpgradeCard');
   const icon=el('div','🔒','pbUpgradeIcon');icon.setAttribute('aria-hidden','true');
   const title=el('h2',isVideo?'30 Video Promosi Eksklusif':'30 Story WA Eksklusif');
   const note=el('p','Khusus member AUTOJUALAN. Upgrade untuk membuka, mengunduh, dan menyalin bahan promosi ini.');
   const dest=upgradeDestination({pending:false,standalone:runningInstalled(),userAgent:navigator.userAgent,origin:location.origin});const upgrade=a('UPGRADE AUTOJUALAN',dest.href,'pbPrimary');upgrade.target=dest.target;upgrade.rel='noopener noreferrer';panel.append(icon,title,note,upgrade);grid.append(panel);
   results.textContent='Khusus member berbayar';return;
  }
  const term=search.value.toLowerCase().trim();
  if(active==='text'){const rows=promos.filter(p=>(p.title+' '+p.body).toLowerCase().includes(term));for(const p of rows)grid.append(textCard(p));results.textContent=rows.length+' bahan teks';}
  else{const rows=(active==='image'?images:active==='story'?stories:videos).filter(p=>(p.title+' '+mediaPromo(p).body).toLowerCase().includes(term));for(const p of rows)grid.append(mediaCard(p,active));results.textContent=rows.length+(active==='image'?' gambar promosi':active==='story'?' Story WA':' video promosi');}
  if(!grid.children.length)grid.append(el('p','Belum ada bahan yang cocok. Coba kata lain.','pbStatus'));
 }
 search.oninput=render;
 async function load(){
  const id=++seq;sale='';paidAccess=false;content.hidden=true;grid.replaceChildren();retry.hidden=true;session.replaceChildren(state,retry);state.textContent='Memeriksa akses member…';
  try{
   const access=await checkCityAccess();if(id!==seq)return;
   if(access.status==='unavailable')throw Error('Akses belum dapat diperiksa. Coba lagi.');
   if(access.status!=='approved'&&access.status!=='affiliate_only'){state.textContent='Masuk ke akun affiliate Anda untuk membuka bahan promosi.';session.append(a('Masuk Member Area','/member-area','pbPrimary'));return;}
   const response=await fetch('/api/registration/affiliate',{method:'POST',credentials:'same-origin',cache:'no-store',headers:{'Content-Type':'application/json'},body:'{}',signal:timeoutSignal(15000)});
   const data=await response.json();if(id!==seq)return;
   const profile=data?.affiliate as (SalesAccount&{member_id:string;commission_percent:number|null})|undefined;
   if(!response.ok||!profile||profile.member_id!==access.member.id)throw Error('Sesi affiliate belum dapat diverifikasi. Coba lagi.');
   const result=profile.commission_percent==null?{sale:''}:salesLinks(profile);
   if(!profile.eligible||!profile.enabled||!result.sale){state.textContent='Atur link affiliate Anda untuk membuka bahan promosi.';session.append(a('Atur link affiliate','/member-area#link','pbPrimary'));return;}
   sale=result.sale;paidAccess=access.status==='approved';
   const label=el('div',undefined,'pbLinkLabel');label.append(el('strong','Link jualan Anda'));
   const url=el('div',sale,'pbSaleLink');const tools=el('div',undefined,'pbLinkTools');tools.append(btn('Salin link','pbOutline',()=>void copy(sale)));
   const identity=el('div',undefined,'pbLinkData');identity.append(label,url,el('small','Semua teks dan caption sudah memakai link pribadi Anda.'));
   session.replaceChildren(identity,tools);
   content.hidden=false;render();
  }catch(e){if(id!==seq)return;state.textContent=e instanceof Error?e.message:'Data belum tersedia.';retry.hidden=false;}
 }
 window.addEventListener('pageshow',e=>{if(e.persisted)void load();});
 // Re-resolve ownership and sales link when returning to the PWA from another page.
 document.addEventListener('visibilitychange',()=>{if(!document.hidden)void load();});
 void load();
}

