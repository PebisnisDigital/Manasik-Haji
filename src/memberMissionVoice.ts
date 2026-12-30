/** Optional, on-device Indonesian narration. The visible mission text is always
 * the source of truth; speech never gates an action or completes a mission. */
const MUTE_KEY='autojualan:mission-voice-muted';

export type MissionVoice={
 speak:(text:string,onError?:()=>void)=>void;
 toggle:()=>boolean;
 isOn:()=>boolean;
 available:()=>boolean;
 stop:()=>void;
 destroy:()=>void;
};

export function createMissionVoice():MissionVoice {
 const win=typeof window==='undefined'?undefined:window;
 const doc=typeof document==='undefined'?undefined:document;
 let muted=false;
 try{muted=win?.localStorage.getItem(MUTE_KEY)==='1';}catch{/* local storage can be blocked */}
 let engine:SpeechSynthesis|undefined;
 try{engine=win?.speechSynthesis;}catch{/* no narration on unsupported devices */}
 let current:SpeechSynthesisUtterance|null=null;
 let unlocked=false;
 let disposed=false;
 const isOn=()=>!muted;
 const chooseVoice=()=>{
  if(disposed||!engine||!win?.SpeechSynthesisUtterance)return undefined;
  try{
   // Explicitly reject cloud/network voices, even if advertised as Indonesian.
   // Some Android devices use the legacy Indonesian language tag "in-ID".
   return engine.getVoices().find(v=>v.localService===true&&/^(?:id|in)(?:[-_]|$)/i.test(v.lang));
  }catch{return undefined;}
 };
 const available=()=>Boolean(chooseVoice());
 const stop=()=>{
  if(!current)return;
  const old=current;
  current=null;
  old.onend=null;
  old.onerror=null;
  try{engine?.cancel();}catch{/* unsupported or unavailable engine */}
 };
 const onGesture=(event:Event)=>{
  if(event.isTrusted)unlocked=true;
 };
 const onVisibility=()=>{if(doc?.hidden)stop();};
 const onStorage=(event:StorageEvent)=>{
  if(event.key===MUTE_KEY||event.key===null){
   muted=event.key===MUTE_KEY&&event.newValue==='1';
   if(muted)stop();
  }
 };
 const gestureEvents=['pointerup','touchend','click','keydown'] as const;
 for(const event of gestureEvents)doc?.addEventListener(event,onGesture,true);
 doc?.addEventListener('visibilitychange',onVisibility);
 win?.addEventListener('pagehide',stop);
 win?.addEventListener('storage',onStorage);
 const toggle=()=>{
  if(disposed)return false;
  muted=!muted;
  if(muted)stop();
  try{win?.localStorage.setItem(MUTE_KEY,muted?'1':'0');}catch{/* keep the in-memory preference */}
  return !muted;
 };
 const speak=(text:string,onError?:()=>void)=>{
  if(disposed||muted||doc?.hidden||!win||!engine||!text.trim())return;
  // Browsers with no userActivation API still unlock via trusted input capture.
  // Never unlock just because a script dispatched a synthetic event.
  if(!unlocked&&!win.navigator?.userActivation?.isActive)return;
  unlocked=true;
  const voice=chooseVoice();
  stop();
  if(!voice)return;
  try{
   const utterance=new win.SpeechSynthesisUtterance(text.trim());
   utterance.voice=voice;utterance.lang='id-ID';
   utterance.rate=.95;utterance.pitch=1;utterance.volume=1;
   const clear=()=>{if(current===utterance)current=null;};
   utterance.onend=clear;utterance.onerror=()=>{clear();onError?.();};
   current=utterance;
   engine.speak(utterance);
  }catch{current=null;onError?.();/* speech failures leave captions and normal navigation intact */}
 };
 const destroy=()=>{
  if(disposed)return;
  stop();disposed=true;
  for(const event of gestureEvents)doc?.removeEventListener(event,onGesture,true);
  doc?.removeEventListener('visibilitychange',onVisibility);
  win?.removeEventListener('pagehide',stop);
  win?.removeEventListener('storage',onStorage);
 };
 return {speak,toggle,isOn,available,stop,destroy};
}
