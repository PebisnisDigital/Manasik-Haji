import {captureTicketProgress,fingerprint,saveTicketProgress,syncTicketProgress,ticketOwner,snapshotConfirmed,notifyTicketSync,ticketSyncState,type Snapshot} from './ticketProgress.ts';
import {loadNusukRoute} from './adventure/nusukRoute.ts';
import {readStars} from './adventure/cityStars.ts';
import {readCore,type Program} from './coreProgress.ts';
import {readSetup} from './frontSettings.ts';
import {activeReplay} from './adventure/levelReplay.ts';
import {isExampleMode} from './adventure/exampleAccess.ts';
export function ticketProgressRank(program:Program=readSetup()?.program??'hajj'){
 if(program==='umrah')return (readCore('umrah')?.step??0)*13;
 const route=loadNusukRoute();return route.done*13+readStars(route.chapters).length;
}
/** Only changed data is uploaded. Never import remote state into a live ritual arena. */
export function installTicketAutosave(program:Program=readSetup()?.program??'hajj',district=false){
 const id=ticketOwner();if(!id||isExampleMode()||activeReplay())return;
 // A prior boot may have failed to sync. Never treat disk contents as a receipt.
 let receipt:Snapshot|null=null,rankAtSave=ticketProgressRank(program),lastAttempt=0,inFlight=false,exitSent='',timer=0,retryRequested=false;
 const valid=()=>ticketOwner()===id&&!activeReplay()&&!isExampleMode();
 const dirty=(local:Snapshot)=>receipt===null||!snapshotConfirmed(local,receipt);
 async function flush(force=false,pull=false){
  if(!valid())return;
  if(inFlight){if(force)retryRequested=true;return;}
  if(!navigator.onLine){notifyTicketSync('pending');return;}
  const local=captureTicketProgress(id),rank=ticketProgressRank(program);
  if(!pull&&!dirty(local))return;
  if(dirty(local)&&ticketSyncState()!=='pending')notifyTicketSync('pending');
  if(!force&&rank<=rankAtSave&&Date.now()-lastAttempt<60000)return;
  if(!force&&rank>rankAtSave&&Date.now()-lastAttempt<4000)return;
  inFlight=true;lastAttempt=Date.now();
  try{
   const result=pull?await syncTicketProgress(()=>ticketProgressRank(program)):await saveTicketProgress(rank,{restore:district});
   if(!valid())return;
   if(result!==null)receipt=result;
   if(!dirty(captureTicketProgress(id))){rankAtSave=ticketProgressRank(program);notifyTicketSync('saved');}else notifyTicketSync('pending');
  }catch{if(valid())notifyTicketSync('pending');}finally{
   inFlight=false;
   if(retryRequested){retryRequested=false;if(valid()&&!document.hidden&&navigator.onLine)void flush(true,district);}
  }
 }
 function leave(){
  if(!valid())return;
  if(!navigator.onLine){notifyTicketSync('pending');return;}
  const local=captureTicketProgress(id),current=fingerprint(local);
  if(!dirty(local)||current===exitSent)return;
  exitSent=current;
  void saveTicketProgress(ticketProgressRank(program),{restore:false,keepalive:true}).then(result=>{if(valid()&&result&&!dirtyAgainst(result))receipt=result;}).catch(()=>{exitSent='';});
 }
 const dirtyAgainst=(r:Snapshot)=>!snapshotConfirmed(captureTicketProgress(id),r);
 function visible(){if(document.hidden)leave();else{exitSent='';void flush(true,district);}}
 function start(){if(!timer)timer=window.setInterval(()=>{if(!document.hidden)void flush();},5000);}
 document.addEventListener('visibilitychange',visible);window.addEventListener('online',()=>{exitSent='';void flush(true,district);});
 window.addEventListener('offline',()=>{if(valid())notifyTicketSync('pending');});
 window.addEventListener('pagehide',()=>{leave();clearInterval(timer);timer=0;});window.addEventListener('pageshow',e=>{if(e.persisted){exitSent='';start();void flush(true,district);}});
 start();void flush(true,district);
}
