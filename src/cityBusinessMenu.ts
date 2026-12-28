import {parseCityAccess} from './cityMemberAccess.ts';
/** Same-origin, paid-member menu bridge for the city shell. The original
 * Affiliate and Bank Konten pages retain all their own authorization checks,
 * business operations, forms and validation. Never forward URL/session tokens. */
export type CityBusinessView='profile'|'affiliate'|'promosi'|'network'|'commission'|'bankkonten';
export type CityMember={name:string|null;email:string|null;id:string|null};
export const cityBusinessPages={
 affiliate:{title:'Affiliate Saya',path:'/affiliate.html?embedded=1&view=affiliate'},
 promosi:{title:'Bahan Promosi',path:'/affiliate.html?embedded=1&view=promosi'},
 network:{title:'Jaringan Saya',path:'/affiliate.html?embedded=1&view=jaringan'},
 commission:{title:'Komisi Saya',path:'/affiliate.html?embedded=1&view=commission'},
 bankkonten:{title:'Bank Konten',path:'/bankkonten?embedded=1'}
} as const;
function nonempty(value:unknown){return typeof value==='string'&&value.trim()?value:null;}
/** Same strict approval predicate as the server middleware. Only expose the
 * three profile fields this view consumes; no cookies, tokens or payment data. */
export function readCityMember(value:unknown):CityMember|null{
 if(!value||typeof value!=='object'||Array.isArray(value))return null;
 const data=value as Record<string,unknown>;
 if(data.error||!data.registration||typeof data.registration!=='object'||Array.isArray(data.registration))return null;
 const r=data.registration as Record<string,unknown>;
 if('memberAreaAccess' in data&&data.memberAreaAccess!=='paid')return null;
 if(r.status!=='approved'||r.access_suspended!==false||(r.program!=='hajj'&&r.program!=='umrah'))return null;
 return {name:nonempty(r.name),email:nonempty(r.email),id:nonempty(r.id)};
}
const make=<K extends keyof HTMLElementTagNameMap>(tag:K,content?:string)=>{const e=document.createElement(tag);if(content!==undefined)e.textContent=content;return e;};
export const affiliateFreeCityPage='/affiliasi?embedded=1';
export function readFreeCityMember(value:unknown):CityMember|null{
 const access=parseCityAccess(value);
 if(access.status!=='affiliate_only')return null;
 const r=(value as {registration:Record<string,unknown>}).registration;
 return {name:nonempty(r.name),email:nonempty(r.email),id:access.member.id};
}
export function openCityBusinessMenu(root:HTMLElement,view:CityBusinessView,access:'paid'|'affiliate_only'='paid'):()=>void {
 if(access==='affiliate_only'&&view!=='affiliate'){root.textContent='Akses ini tidak tersedia.';return ()=>root.replaceChildren();}
 const content=make('section');content.className='city-business-content';
 const status=make('p','Memeriksa akses member…');status.setAttribute('role','status');
 const retry=make('button','Coba lagi');retry.type='button';retry.hidden=true;
 content.append(status,retry);root.replaceChildren(content);
 let active=true,run=0,controller:AbortController|null=null;
 async function refresh(){
  const id=++run;controller?.abort();const signalController=new AbortController();controller=signalController;
  const timer=setTimeout(()=>signalController.abort(),10000);
  status.hidden=false;status.textContent='Memeriksa akses member…';retry.hidden=true;
  try{
   const r=await fetch('/api/registration',{credentials:'same-origin',cache:'no-store',signal:signalController.signal});
   const member=r.ok?(access==='affiliate_only'?readFreeCityMember(await r.json()):readCityMember(await r.json())):null;
   if(!active||id!==run)return;
   if(!member)throw Error('Akses member belum dapat diverifikasi. Masuk kembali melalui Magic Link pribadi.');
   if(view==='profile'){
    const profile=make('dl');profile.className='city-member-profile';
    for(const [label,value] of [['Nama',member.name],['Email',member.email],['ID Member',member.id],['Status','Aktif']] as const){
     const row=make('div');row.append(make('dt',label),make('dd',value??'Belum tersedia'));profile.append(row);
    }
    content.replaceChildren(profile);
   }else{
    const feature=cityBusinessPages[view];const frame=make('iframe');
    frame.title=feature.title;frame.referrerPolicy='no-referrer';frame.allow='clipboard-write; web-share';
    frame.className='city-business-frame';frame.style.cssText='display:block;width:100%;height:min(62vh,680px);min-height:230px;border:0;background:#fff;border-radius:8px';
    frame.src=access==='affiliate_only'?affiliateFreeCityPage:feature.path;
    // Native embedded panels may trigger a close via Escape; the shell owns
    // the actual dialog visibility and keyboard/focus recovery.
    frame.addEventListener('load',()=>{if(!active)return;try{frame.contentDocument?.addEventListener('keydown',e=>{if(active&&id===run&&e.key==='Escape'&&!e.defaultPrevented&&!e.repeat){e.preventDefault();root.dispatchEvent(new CustomEvent('city-member-menu-close',{bubbles:true}));}});}catch{/* Parent close button remains available. */}});
    content.replaceChildren(frame);
   }
  }catch(err){if(!active||id!==run)return;status.textContent=err instanceof Error&&err.message.startsWith('Akses member')?err.message:'Layanan member belum tersedia. Coba lagi.';retry.hidden=false;}
  finally{clearTimeout(timer);}
 }
 retry.onclick=()=>void refresh();void refresh();
 return ()=>{active=false;run++;controller?.abort();content.remove();};
}
