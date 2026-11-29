import {captureTicketProgress,fingerprint,saveTicketProgress,syncTicketProgress,ticketOwner} from './ticketProgress.ts';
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
 let acknowledged=district?fingerprint(captureTicketProgress(id)):'',rankAtSave=ticketProgressRank(program),lastAttempt=0,inFlight=false,exitSent='',timer=0;
 const valid=()=>ticketOwner()===id&&!activeReplay()&&!isExampleMode();
 const snapshot=()=>fingerprint(captureTicketProgress(id));
 async function flush(force=false,pull=false){
  if(!valid()||inFlight||!navigator.onLine)return;
  const current=snapshot(),rank=ticketProgressRank(program);
  if(!pull&&current===acknowledged)return;
  if(!force&&rank<=rankAtSave&&Date.now()-lastAttempt<60000)return;
  if(!force&&rank>rankAtSave&&Date.now()-lastAttempt<4000)return;
  inFlight=true;lastAttempt=Date.now();
  try{if(pull)await syncTicketProgress(()=>ticketProgressRank(program));else await saveTicketProgress(rank,{restore:district});acknowledged=pull||district?snapshot():current;rankAtSave=ticketProgressRank(program);}catch{/* Local checkpoints remain durable and are retried. */}finally{inFlight=false;}
 }
 function leave(){if(!valid()||!navigator.onLine)return;const current=snapshot();if(current===acknowledged||current===exitSent)return;exitSent=current;void saveTicketProgress(ticketProgressRank(program),{restore:false,keepalive:true}).catch(()=>{exitSent='';});}
 function visible(){if(document.hidden)leave();else{exitSent='';void flush(true,district);}}
 function start(){if(!timer)timer=window.setInterval(()=>void flush(),5000);}
 document.addEventListener('visibilitychange',visible);window.addEventListener('online',()=>{exitSent='';void flush(true,district);});
 window.addEventListener('pagehide',()=>{leave();clearInterval(timer);timer=0;});window.addEventListener('pageshow',e=>{if(e.persisted){exitSent='';start();void flush(true,district);}});
 start();
}
