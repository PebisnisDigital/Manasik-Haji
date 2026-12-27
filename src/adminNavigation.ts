/** Shared admin navigation. Old hashes remain valid; only their parent navigation changes. */
export const adminPages=['overview','tickets','participants','payments','referrals','autojualan','settings','hajji-bonus','social-proof','kulwa','kulwa-archive','kulwa-peserta','materikulwa'] as const;
export type AdminPage=typeof adminPages[number];
export const adminNav=['overview','tickets','autojualan','referrals','kulwa','payments','settings'] as const;
export type AdminNav=typeof adminNav[number];
export function resolveAdminRoute(raw:string):{page:AdminPage;params:URLSearchParams;nav:AdminNav}{
 const [hash,query]=raw.replace(/^#/,'').split('?');
 const aliases:Record<string,AdminPage>={finance:'payments',kontes:'kulwa',archive:'kulwa-archive'};
 const page=adminPages.find(p=>p===hash)??(Object.hasOwn(aliases,hash)?aliases[hash]:'overview');
 const params=new URLSearchParams(query??'');
 let nav:AdminNav='overview';
 if(page==='referrals'&&params.get('tab')==='payout')nav='payments';
 else if(page==='referrals'&&params.get('tab')==='settings')nav=params.get('section')==='contest'?'kulwa':'settings';
 else if(page==='referrals'&&params.get('type')==='contest')nav='kulwa';
 else if(page==='tickets'&&params.get('status')==='kulwa')nav='settings';
 else if(['participants','hajji-bonus','social-proof','kulwa-archive','kulwa-peserta','materikulwa'].includes(page))nav='settings';
 else nav=adminNav.find(p=>p===page)??'overview';
 return {page,params,nav};
}
