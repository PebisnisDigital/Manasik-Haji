import {timeoutSignal} from './requestTimeout.ts';
export function pushSupported(){
 return 'Notification' in window && 'serviceWorker' in navigator && 'PushManager' in window && window.isSecureContext;
}
export async function requestPush(action:string,body:object={}){
 const r=await fetch('/api/push?action='+action,{method:'POST',credentials:'same-origin',cache:'no-store',headers:{'Content-Type':'application/json'},body:JSON.stringify(body),signal:timeoutSignal(9000)});
 const d=await r.json();if(!r.ok)throw Error(d.error||'Notifikasi belum tersedia.');return d;
}
export async function worker(){
 return Promise.race([navigator.serviceWorker.ready,new Promise<never>((_,reject)=>setTimeout(()=>reject(Error('Aplikasi belum siap. Coba lagi.')),10000))]);
}
export function decodeKey(key:string){
 const binary=atob(key.replace(/-/g,'+').replace(/_/g,'/')+'='.repeat((4-key.length%4)%4));
 return Uint8Array.from(binary,c=>c.charCodeAt(0));
}
export function equalKeys(a:ArrayBuffer|null,b:Uint8Array){
 return a!==null&&a.byteLength===b.byteLength&&new Uint8Array(a).every((x,i)=>x===b[i]);
}
export async function devicePushStatus(){
 if(!pushSupported()||Notification.permission!=='granted')return false;
 const reg=await worker(),sub=await reg.pushManager.getSubscription();
 if(!sub)return false;
 return (await requestPush('status',{endpoint:sub.endpoint})).active===true;
}
export async function enableDevicePush(){
 if(!pushSupported())throw Error('Browser ini belum mendukung notifikasi. Pasang aplikasi terlebih dahulu.');
 // Permission request happens in the user's click, before any network operation.
 const permission=Notification.permission==='granted'?'granted':await Notification.requestPermission();
 if(permission!=='granted')throw Error('Izin notifikasi belum diberikan. Cek pengaturan notifikasi perangkat.');
 const config=await requestPush('config');
 if(typeof config.publicKey!=='string'||!/^[A-Za-z0-9_-]{87}$/.test(config.publicKey))throw Error('Notifikasi belum tersedia.');
 const key=decodeKey(config.publicKey);
 const reg=await worker();let sub=await reg.pushManager.getSubscription();
 if(sub&&!equalKeys(sub.options.applicationServerKey,key)){await sub.unsubscribe();sub=null;}
 let created=false;
 if(!sub){sub=await reg.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:key});created=true;}
 const json=sub.toJSON();
 try{
  const result=await requestPush('enable',{endpoint:sub.endpoint,p256dh:json.keys?.p256dh,auth:json.keys?.auth,consent:true});
  if(!result.active)throw Error('Notifikasi belum aktif.');
 }catch(e){if(created)await sub.unsubscribe().catch(()=>false);throw e;}
}
export async function disableDevicePush(){
 if(!pushSupported())return;
 const reg=await navigator.serviceWorker.getRegistration('/');
 const sub=await reg?.pushManager.getSubscription();
 if(!sub)return;
 let saved=false,unsubscribed=false;
 try{await requestPush('disable',{endpoint:sub.endpoint});saved=true;}catch{}
 try{unsubscribed=await sub.unsubscribe();}catch{}
 if(!saved&&!unsubscribed)throw Error('Notifikasi belum bisa dinonaktifkan. Coba lagi.');
}
