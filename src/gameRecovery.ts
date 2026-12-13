import {districtReturnUrl} from './adventure/districtReturn.ts';
import {tenantUrl} from './tenant.ts';

export const RECOVERY_GRAPHICS_KEY='umroh-graphics-v1';
export function prepareLite(storage:Pick<Storage,'setItem'>):boolean{
 try{storage.setItem(RECOVERY_GRAPHICS_KEY,'low');return true;}catch{return false;}
}
export function recoveryDestination(onDistrict:boolean,returnUrl:string|null):string|null{
 return onDistrict?null:returnUrl;
}
export function requestGameReload(lite=false){
 if(!window.confirm('Muat ulang permainan dari checkpoint terakhir yang tersimpan? Progres yang belum tersimpan mungkin perlu diulang.'))return;
 if(lite){let ok=false;try{ok=prepareLite(localStorage);}catch{}if(!ok){window.alert('Mode LITE belum dapat disimpan. Periksa penyimpanan browser.');return;}}
 window.dispatchEvent(new Event('blur'));
 location.reload();
}
export function mountRecoveryActions(host:HTMLElement,options:{resetCamera?:()=>void}={}){
 const group=document.createElement('section');group.className='gameRecoveryActions';
 group.setAttribute('aria-label','Bantuan permainan');
 const title=document.createElement('strong');title.textContent='Bantuan permainan';group.append(title);
 const note=document.createElement('small');note.textContent='Jika tersangkut, kembali ke checkpoint terakhir. Tidak menghapus data permainan.';group.append(note);
 function add(label:string,run:()=>void){const b=document.createElement('button');b.type='button';b.textContent=label;b.style.cssText='min-height:44px;width:100%;margin-top:6px;white-space:normal';b.onclick=run;group.append(b);}
 if(options.resetCamera)add('Reset kamera',options.resetCamera);
 add('Pulihkan dari checkpoint',()=>requestGameReload());
 add('Muat ulang mode LITE',()=>requestGameReload(true));
 const onDistrict=location.pathname.endsWith('/district.html');
 const destination=recoveryDestination(onDistrict,districtReturnUrl());
 if(destination)add('Kembali ke District City',()=>{if(window.confirm('Kembali ke District City? Progres yang belum tersimpan mungkin perlu diulang.')){window.dispatchEvent(new Event('blur'));location.assign(destination);}});
 else if(!onDistrict)add('Kembali ke peta perjalanan',()=>{if(window.confirm('Kembali ke peta? Progres yang belum tersimpan mungkin perlu diulang.'))location.assign(tenantUrl('./adventure-map.html'));});
 group.style.cssText='display:grid;gap:6px;margin-top:12px;padding-top:12px;border-top:1px solid currentColor';host.append(group);return group;
}
