/** Shared admin navigation. Old hashes remain valid; only their parent navigation changes. */
export const adminPages=['overview','tickets','participants','payments','referrals','autojualan','settings','hajji-bonus','social-proof','notifications'] as const;
export type AdminPage=typeof adminPages[number];
export const adminNav=['overview','tickets','autojualan','referrals','payments','settings'] as const;
export type AdminNav=typeof adminNav[number];
export function resolveAdminRoute(raw:string):{page:AdminPage;params:URLSearchParams;nav:AdminNav}{
 const [hash,query]=raw.replace(/^#/,'').split('?');
 const aliases:Record<string,AdminPage>={finance:'payments'};
 const page=adminPages.find(p=>p===hash)??(Object.hasOwn(aliases,hash)?aliases[hash]:'overview');
 const params=new URLSearchParams(query??'');
 // Retired archive bookmarks must not load participant data or trigger settings actions.
 if(['archive','kulwa-archive','kulwa-peserta','materikulwa','kulwa2'].includes(hash)||(page==='tickets'&&params.get('status')==='kulwa')){
  return {page:'settings',nav:'settings',params:new URLSearchParams()};
 }
 // The Settings hub owns these editors, including their earlier direct URLs.
 if(page==='settings'){
  const section=params.get('section');
  if(section==='automation')return {page:'autojualan',nav:'settings',params:new URLSearchParams({tab:'settings'})};
  if(section==='testimonials')return {page:'social-proof',nav:'settings',params};
  if(section==='affiliate'||section==='contest'||section==='payout'){
   return {page:'referrals',nav:'settings',params:new URLSearchParams({tab:'settings',section})};
  }
 }
 // Old contest bookmarks now open the existing Member product tab.
 if(hash==='kulwa'||hash==='kontes'||(page==='tickets'&&params.get('product')==='50juta')){
  return {page:'referrals',nav:'tickets',params:new URLSearchParams({tab:'members',type:'contest',product:'50juta'})};
 }
 let nav:AdminNav='overview';
 if(page==='referrals'&&params.get('tab')==='payout')nav='referrals';
 else if((page==='referrals'||page==='autojualan')&&params.get('tab')==='settings')nav='settings';
 else if(page==='referrals'&&(params.get('tab')??'members')==='members'&&params.get('type')==='contest')nav='tickets';
 else if(['participants','hajji-bonus','social-proof','notifications'].includes(page))nav='settings';
 else nav=adminNav.find(p=>p===page)??'overview';
 return {page,params,nav};
}

export const memberProducts=[
 {id:'50juta',label:'Kontes 50 Juta'},
 {id:'autojualan',label:'Autojualan'}
] as const;
export function memberProductNav(current:typeof memberProducts[number]['id']){
 const nav=document.createElement('nav');
 nav.className='memberProductNav';
 nav.setAttribute('aria-label','Produk member');
 for(const product of memberProducts){
  const link=document.createElement('a');
  link.href='#tickets?product='+product.id;
  link.textContent=product.label;
  if(current===product.id)link.setAttribute('aria-current','page');
  nav.append(link);
 }
 return nav;
}
