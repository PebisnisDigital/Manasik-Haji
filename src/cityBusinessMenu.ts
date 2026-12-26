/** Same-origin, paid-member menu bridge for the city shell. The original
 * Affiliate and Bank Konten pages retain all their own authorization checks,
 * business operations, forms and validation. Never forward URL/session tokens. */
export type CityBusinessView='profile'|'affiliate'|'network'|'commission'|'bankkonten';
export type CityMember={name:string|null;email:string|null;id:string|null};
export const cityBusinessPages={
 affiliate:{title:'Affiliate Saya',path:'/affiliate.html?embedded=1&view=affiliate'},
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
 if(r.status!=='approved'||r.access_suspended!==false||(r.program!=='hajj'&&r.program!=='umrah'))return null;
 return {name:nonempty(r.name),email:nonempty(r.email),id:nonempty(r.id)};
}
const make=<K extends keyof HTMLElementTagNameMap>(tag:K,content?:string)=>{const e=document.createElement(tag);if(content!==undefined)e.textContent=content;return e;};
export function openCityBusinessMenu(root:HTMLElement,view:CityBusinessView,options:{readOnly?:boolean}={}):()=>void {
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
   const member=r.ok?readCityMember(await r.json()):null;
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
    if(options.readOnly){frame.sandbox.add('allow-scripts','allow-same-origin');frame.allow='';}
    frame.className='city-business-frame';frame.style.cssText='display:block;width:100%;height:min(62vh,680px);min-height:230px;border:0;background:#fff;border-radius:8px';
    frame.src=feature.path;
    // Native embedded panels may trigger a close via Escape; the shell owns
    // the actual dialog visibility and keyboard/focus recovery.
    frame.addEventListener('load',()=>{if(!active)return;try{const doc=frame.contentDocument;doc?.addEventListener('keydown',e=>{if(e.key==='Escape'){e.preventDefault();root.dispatchEvent(new CustomEvent('city-member-menu-close',{bubbles:true}));}});if(options.readOnly&&doc){const block=(event:Event)=>{const element=event.target as Element|null;if(event.type==='submit'||element?.closest?.('button,a,input,select,textarea,form,[role=button]')){event.preventDefault();event.stopImmediatePropagation();}};doc.addEventListener('click',block,true);doc.addEventListener('submit',block,true);doc.addEventListener('keydown',event=>{if(event.key==='Enter'||event.key===' '||event.key==='Spacebar')block(event);},true);}}catch{/* Parent close button remains available. */}});
    if(options.readOnly){const note=make('p','Uji baca saja. Kontrol perubahan dinonaktifkan.');content.replaceChildren(note,frame);}else content.replaceChildren(frame);
   }
  }catch(err){if(!active||id!==run)return;status.textContent=err instanceof Error&&err.message.startsWith('Akses member')?err.message:'Layanan member belum tersedia. Coba lagi.';retry.hidden=false;}
  finally{clearTimeout(timer);}
 }
 retry.onclick=()=>void refresh();void refresh();
 return ()=>{active=false;run++;controller?.abort();content.remove();};
}
