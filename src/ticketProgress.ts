import { timeoutSignal } from './requestTimeout.ts';
/** Paid-ticket progress uses the stable registration ID, never the rotating Magic Link token. */
const OWNER='hajji-ticket-progress-owner-v1';
const LEGACY='hajji-ticket-legacy-owner-v1';
const idPattern=/^HJ-[A-F0-9]{12}$/;
export function ticketOwner(){try{const id=sessionStorage.getItem(OWNER)??'';return idPattern.test(id)?id:'';}catch{return '';}}
export function clearTicketOwner(){try{sessionStorage.removeItem(OWNER);}catch{}}
export const ticketKey=(base:string,id=ticketOwner())=>id?base+':ticket:'+id:base;
const progressBase=(key:string)=>/^(?:manasik-(?:hajj-[a-z-]+-v1|miqat-room-(?:hajj|umrah)-(?:male|female)-v1|arrival-walk-(?:hajj|umrah)-(?:male|female)-v1|continuous-[a-z-]+-v1|(?:sai|tahallul)-approach-(?:male|female)-v1|(?:tawaf|sai|tahallul)-quest-v1|(?:aqabah|arafah|muzdalifah)-activities-v1:[a-z0-9-]{1,80}|mina-camp-v1:[a-z0-9-]{1,80}|(?:mina|arafah)-activity-v1:[a-z0-9-]{1,80}|city-stars-v1|travel-story-v1|player-appearance-v1)|umroh-digital-(?:preview|checkpoint)-(?:hajj|umrah))(?:\.backup)?$/i.test(key);
const storageKeys=()=>{const keys:string[]=[];for(let i=0;i<localStorage.length;i++){const k=localStorage.key(i);if(k!==null)keys.push(k);}return keys;};
const physicalKey=(base:string,id:string)=>base.endsWith('.backup')?ticketKey(base.slice(0,-7),id)+'.backup':ticketKey(base,id);
export type Snapshot=Record<string,string>;
type Remote={rank:number;snapshot:Snapshot}|null;
export const STAR_BASE='manasik-city-stars-v1';
export const uniqueStars=(raw:unknown):number[]=>Array.isArray(raw)?[...new Set(raw.filter((n):n is number=>typeof n==='number'&&Number.isInteger(n)&&n>=1&&n<=12))].sort((a,b)=>a-b):[];
export function mergeStars(...lists:unknown[]){return uniqueStars(lists.flatMap(uniqueStars));}
export const fingerprint=(s:Snapshot)=>JSON.stringify(Object.entries(s).sort(([a],[b])=>a.localeCompare(b)));
export const TICKET_PROGRESS_EVENT='hajji-ticket-progress-sync';
export type TicketSyncState='saving'|'saved'|'pending';
let syncState:TicketSyncState='pending';
export const ticketSyncState=()=>syncState;
export const notifyTicketSync=(state:TicketSyncState)=>{syncState=state;if(typeof window!=='undefined')window.dispatchEvent(new CustomEvent(TICKET_PROGRESS_EVENT,{detail:state}));};
const notify=notifyTicketSync;
function parse(raw:string|null){try{return JSON.parse(raw??'null');}catch{return null;}}
const nameKey=(n:unknown)=>typeof n==='string'?n.trim().replace(/\s+/g,' ').toLowerCase():'';
function legacyMatches(name:string,program:string){const expected=nameKey(name);if(!expected||expected==='petualang')return false;const story=parse(localStorage.getItem('manasik-travel-story-v1'));const key=program==='hajj'?'manasik-hajj-miqat-v1':'umroh-digital-preview-umrah';const core=parse(localStorage.getItem(key))??parse(localStorage.getItem(key+'.backup'));return nameKey(story?.name)===expected&&nameKey(core?.name)===expected&&core?.program===program&&core?.version===1;}
export function bindTicket(id:string,name:string,program:string){if(!idPattern.test(id))throw Error('ID tiket tidak valid.');try{const prior=localStorage.getItem(LEGACY);if((!prior||prior===id)&&legacyMatches(name,program)){const keys=storageKeys().filter(progressBase);for(const base of keys){const key=physicalKey(base,id),raw=localStorage.getItem(base);if(raw!==null&&localStorage.getItem(key)===null)localStorage.setItem(key,raw);}localStorage.setItem(LEGACY,id);}sessionStorage.setItem(OWNER,id);}catch{throw Error('Penyimpanan progres tidak tersedia.');}}
export function captureTicketProgress(id=ticketOwner()):Snapshot{const out:Snapshot={};if(!id)return out;const suffix=':ticket:'+id;for(const key of storageKeys()){const primary=key.endsWith('.backup')?key.slice(0,-7):key;if(!primary.endsWith(suffix))continue;const base=primary.slice(0,-suffix.length)+(key.endsWith('.backup')?'.backup':'');const raw=localStorage.getItem(key);if(progressBase(base)&&raw!==null&&raw.length<=6000&&parse(raw)!==null)out[base]=raw;}return out;}
export function restoreTicketProgress(snapshot:Snapshot,replace:boolean,id=ticketOwner(),baseline?:Snapshot){
 if(!id||ticketOwner()!==id)return;
 for(const [base,raw] of Object.entries(snapshot)){
  if(!progressBase(base)||typeof raw!=='string'||raw.length>6000||parse(raw)===null)continue;
  const key=physicalKey(base,id),local=localStorage.getItem(key);
  if(base===STAR_BASE){const stars=JSON.stringify(mergeStars(parse(local),parse(raw)));if(stars!==local)localStorage.setItem(key,stars);continue;}
  if(typeof parse(local)?.version==='number'&&parse(local).version>1)continue;
  // A request may finish after another tab or the current game has saved again.
  if(baseline&&local!==null&&local!==(baseline[base]??null)&&parse(local)!==null)continue;
  if((local===null||parse(local)===null||replace)&&local!==raw)localStorage.setItem(key,raw);
 }
}
async function request(op:'progress-get'|'progress-save',id:string,extra:object={},keepalive=false):Promise<Remote>{
 const response=await fetch('/api/registration/'+op,{method:'POST',credentials:'same-origin',cache:'no-store',headers:{'Content-Type':'application/json'},body:JSON.stringify({member_id:id,...extra}),keepalive,signal:timeoutSignal(9000)});
 const data=await response.json();if(!response.ok||!('progress' in data))throw Error(data.error||'Sinkronisasi progres belum tersedia.');
 if(ticketOwner()!==id)throw Error('Akun pemain berubah.');
 const p=data.progress;if(p!==null&&(!Number.isInteger(p?.rank)||p.rank<0||p.rank>168||!p.snapshot||typeof p.snapshot!=='object'||Array.isArray(p.snapshot)))throw Error('Cadangan progres tidak valid.');
 return p;
}
/** Server may merge additional stars or choose a newer canonical checkpoint. Never acknowledge a local write absent from its receipt. */
export function snapshotConfirmed(local:Snapshot,remote:Snapshot){return Object.entries(local).every(([base,raw])=>base===STAR_BASE?uniqueStars(parse(raw)).every(n=>uniqueStars(parse(remote[base]??null)).includes(n)):remote[base]===raw);}
function confirmSaved(result:Remote,snapshot:Snapshot){
 if(!result||uniqueStars(parse(snapshot[STAR_BASE]??null)).some(n=>!uniqueStars(parse(result.snapshot[STAR_BASE]??null)).includes(n)))throw Error('Bintang belum dikonfirmasi server.');
}
export async function syncTicketProgress(rank:()=>number):Promise<Snapshot|null>{
 const id=ticketOwner();if(!id)return null;
 notify('saving');
 try{
  const remote=await request('progress-get',id),local=captureTicketProgress(id);
  // Compare every record, not merely the aggregate rank.
  const differs=Object.keys(local).some(k=>local[k]!==remote?.snapshot[k]);
  if(differs)return await saveTicketProgress(Math.max(rank(),remote?.rank??0));
  if(remote)restoreTicketProgress(remote.snapshot,true,id,local);
  const receipt=remote?.snapshot??{};
  notify(snapshotConfirmed(captureTicketProgress(id),receipt)?'saved':'pending');return receipt;
 }catch(error){if(ticketOwner()===id)notify('pending');throw error;}
}
export async function saveTicketProgress(rank:number,options:{restore?:boolean;keepalive?:boolean}={}):Promise<Snapshot|null>{
 const id=ticketOwner();if(!id)return null;
 const snapshot=captureTicketProgress(id);if(!Object.keys(snapshot).length)return {};
 notify('saving');
 try{
  // Fetch keepalive has a small body quota. Do not truncate a checkpoint or claim success.
  const payload={rank:Math.max(0,Math.min(168,Math.round(rank))),snapshot};
  if(options.keepalive&&new TextEncoder().encode(JSON.stringify({member_id:id,...payload})).byteLength>60000)throw Error('Cadangan terlalu besar untuk dikirim saat keluar.');
  const result=await request('progress-save',id,payload,options.keepalive??false);
  confirmSaved(result,snapshot);
  if(options.restore!==false&&result)restoreTicketProgress(result.snapshot,true,id,snapshot);
  const receipt=result?.snapshot??{};
  notify(snapshotConfirmed(captureTicketProgress(id),receipt)?'saved':'pending');return receipt;
 }catch(error){if(ticketOwner()===id)notify('pending');throw error;}
}
