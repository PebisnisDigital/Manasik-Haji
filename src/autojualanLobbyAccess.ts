import {timeoutSignal} from './requestTimeout.ts';

export type LobbyAccess='checking'|'locked'|'active'|'unavailable';
type Result={ok:boolean;status:number;data:Record<string,unknown>};
const packageReady=(value:unknown,platform?:string)=>{
 if(!value||typeof value!=='object')return false;
 const p=value as Record<string,unknown>;
 return p.dispatch_state==='approved'&&typeof p.total==='number'&&p.total>0
  &&(typeof p.cancelled!=='number'||p.cancelled<p.total)
  &&(platform==='threads'?p.destination==='threads':platform==='whatsapp'?p.destination==='wa_status'||p.destination==='status':true);
};
async function read(op:'auto-status'|'status',fetcher:typeof fetch):Promise<Result>{
 const r=await fetcher('/api/threads?action='+op,{method:'POST',credentials:'same-origin',cache:'no-store',
  headers:{'Content-Type':'application/json'},body:'{}',signal:timeoutSignal(8000)});
 const data:unknown=await r.json();
 return {ok:r.ok,status:r.status,data:data&&typeof data==='object'&&!Array.isArray(data)?data as Record<string,unknown>:{}};
}
const blocked=(r:Result):LobbyAccess=>r.status===401||r.status===403?'locked':'unavailable';
/** The public lobby only reads server status; local storage is never used to unlock the game. */
export async function lobbyAccess(fetcher:typeof fetch=fetch):Promise<LobbyAccess>{
 try{
  const campaign=await read('auto-status',fetcher);
  if(!campaign.ok)return blocked(campaign);
  const packages=campaign.data.packages;
  if(!Array.isArray(packages)||!packages.some(p=>packageReady(p)))return 'locked';
  const connection=await read('status',fetcher);
  if(!connection.ok)return blocked(connection);
  const {accountId,platform,status}=connection.data;
  return status==='connected'&&typeof accountId==='string'&&accountId.length>0&&(platform==='threads'||platform==='whatsapp')
    &&packages.some(p=>packageReady(p,platform))?'active':'locked';
 }catch{return 'unavailable';}
}
