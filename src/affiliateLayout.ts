import './affiliateLayout.css';

const byId=(id:string)=>document.getElementById(id)!;
const icon=(d:string)=>`<svg aria-hidden="true" viewBox="0 0 24 24" width="21" height="21" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"><path d="${d}"/></svg>`;
const copyIcon=icon('M10 8h9a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2h-9a2 2 0 0 1-2-2v-9a2 2 0 0 1 2-2ZM15 5V4a2 2 0 0 0-2-2H4a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h1');
const items=[
 ['link','Link','Link saya','M9 15l6-6m-8 1-3 3a5 5 0 0 0 7 7l3-3m-4-10 3-3a5 5 0 0 1 7 7l-3 3'],
 ['jaringan','Jaringan','Jaringan saya','M15 7a4 4 0 1 1-8 0 4 4 0 0 1 8 0M3 21v-2a6 5 0 0 1 6-5h4a6 5 0 0 1 6 5v2M18 4a4 4 0 0 1 0 7M21 15q2 1 2 5'],
 ['komisi','Komisi','Komisi saya','M20 8H5a2 2 0 1 1 0-4h13v4M3 6v12a2 2 0 0 0 2 2h15V8M21 12h-5a2 2 0 1 0 0 4h5z'],
 ['promosi','Promosi','Bahan promosi','M3 10v5h4l13 5V4L7 10zM7 10v5m-2 0 2 6h4l-2-5']
];
export const isMemberSection=(hash:string)=>items.some(([id])=>hash==='#'+id);

function fold(title:string, ...nodes:HTMLElement[]){
 const details=document.createElement('details'),summary=document.createElement('summary');
 summary.textContent=title;details.className='afFold';details.append(summary,...nodes);
 return details;
}
export function mountAffiliateLayout(full:boolean,linksOnly:boolean){
 const body=document.body,main=document.querySelector('main')!,heading=byId('affiliateHeading');
 document.documentElement.removeAttribute('data-hajji-office');
 body.classList.add('afMember');
 heading.tabIndex=-1;
 byId('affiliateOverline').hidden=true;
 const home=document.querySelector<HTMLAnchorElement>('header .brand')!;
 home.href='/member-area';
 const back=document.querySelector<HTMLAnchorElement>('header a:last-child')!;
 back.href='/member-area';back.textContent='Kembali';back.setAttribute('aria-label','Kembali ke Member Area');
 const data=byId('affiliateData'),links=byId('affiliatePromotion'),wallet=byId('affiliateCommission');
 if(full||linksOnly){
  const sale=byId('affiliateLink').parentElement!,contest=byId('kulwaAffiliate');
  const code=byId('affiliateCode').parentElement!,coupon=byId('couponCode').parentElement!;
  const pair=document.createElement('div');pair.className='afPair';
  const codes=document.createElement('div');codes.className='afCodes';
  sale.classList.add('afSale');pair.append(sale,contest);codes.append(code,coupon);
  links.prepend(pair,codes);
  for(const [id,label] of [['copyLink','Autojualan'],['copyKulwa','Kontes 50 Juta']]){
   const button=byId(id);button.innerHTML=copyIcon+'Salin link';button.setAttribute('aria-label','Salin link '+label);
  }
  byId('copyCode').innerHTML=copyIcon+'Salin';
  byId('copyCode').setAttribute('aria-label','Salin kupon');
  byId('couponCode').after(byId('copyCode'));
  coupon.append(byId('editCoupon'));
  if(linksOnly)heading.textContent='Link saya';
 }
 if(!full)return;
 const network=document.createElement('section'),promo=document.createElement('section');
 network.id='afNetwork';promo.id='afPromo';
 const section=(selector:string)=>links.querySelector<HTMLElement>(selector)!;
 const overview=byId('affiliateOverview');
 network.append(overview,section('.affiliateCrm'),section('.crmLegacyBuyers'),
  fold('Misi dan aktivasi',section('.affiliateMissions'),section('.affiliateActivation')),
  fold('Bantuan akun',section('.affiliateRecovery')));
 byId('kulwaStats').hidden=true;
 const visits=document.createElement('p');visits.id='afOldVisits';
 network.append(fold('Riwayat KULWA',byId('kulwaStats'),visits));
 data.append(network,promo);
 const panels=[links,network,wallet,promo];
 const nav=document.createElement('nav');nav.className='afNav';nav.setAttribute('aria-label','Menu afiliasi');
 data.prepend(nav);
 const buttons=items.map(([id,label,title,path],i)=>{
  panels[i].setAttribute('aria-label',title);
  const a=document.createElement('a');a.href='#'+id;a.innerHTML=icon(path)+label;
  a.setAttribute('aria-controls',panels[i].id);nav.append(a);return a;
 });
 const show=(focus:boolean)=>{
  const current=Math.max(0,items.findIndex(([id])=>location.hash==='#'+id));
  panels.forEach((panel,i)=>{
   panel.hidden=i!==current;
   if(i===current)buttons[i].setAttribute('aria-current','page');
   else buttons[i].removeAttribute('aria-current');
  });
  heading.textContent=items[current][2];document.title=heading.textContent+' — AUTOJUALAN';
  if(focus){heading.focus({preventScroll:true});window.scrollTo({top:0,behavior:'instant'});}
 };
 window.addEventListener('hashchange',()=>show(true));
 main.classList.add('afFull');show(false);
}
