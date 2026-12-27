/** Only copy actual server-issued public promotion links, never personal Magic Link tokens. */
export type AffiliateAdminLink={id:string;affiliate_code:string|null;coupon_code:string|null;parent_coupon_code:string|null;sales_link:string|null;contest_link:string|null;sales_ready:boolean;contest_ready:boolean;coupon_ready?:boolean;affiliate_type?:'contest'|'paid'|null;eligible:boolean;active:boolean;access_suspended:boolean};
const privateSlugs=new Set(['affiliasi','member-area','admin','50juta','kontes','kulwa','akses-member','lp2','bankkonten','api','member','affiliate','account','checkout','district']);
export function promotionLink(value:unknown,kind:'sales'|'contest'):string|null{
 if(typeof value!=='string')return null;
 try{const u=new URL(value);if(u.origin!=='https://autojualan.biz.id'||u.username||u.password||u.hash)return null;
  if(kind==='contest')return !u.search&&/^\/50juta\/[A-Z0-9][A-Z0-9-]{2,29}$/.test(u.pathname)?u.href:null;
  if(u.pathname==='/'&&[...u.searchParams.keys()].length===1&&u.searchParams.has('ref')&&/^HJ-[A-F0-9]{12}$/.test(u.searchParams.get('ref')??''))return u.href;
  const slug=u.pathname.slice(1);return !u.search&&/^[a-z0-9][a-z0-9-]{2,29}$/.test(slug)&&!privateSlugs.has(slug)&&!slug.startsWith('hj-')?u.href:null;
 }catch{return null;}
}
export function rupiah(value:unknown):string{return typeof value==='number'&&Number.isFinite(value)&&value>=0?'Rp'+value.toLocaleString('id-ID'):'—';}
export function countLabel(value:unknown):string{return typeof value==='number'&&Number.isSafeInteger(value)&&value>=0?value.toLocaleString('id-ID'):'—';}
export function transactionStatus(value:unknown):{label:string;state:string}{
 return value==='approved'?{label:'Lunas',state:'active'}:value==='reported'?{label:'Menunggu verifikasi',state:'reported'}:value==='pending'?{label:'Belum bayar',state:'pending'}:{label:'Belum diketahui',state:'unknown'};
}
