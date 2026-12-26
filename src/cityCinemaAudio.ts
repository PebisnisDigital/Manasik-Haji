/** Official YouTube IFrame API only. The cross-origin player owns its audio stream. */
type YouTubePlayer = {
 getIframe(): HTMLIFrameElement;
 setVolume(value:number):void;
 mute():void;
 unMute():void;
 isMuted():boolean;
 playVideo():void;
 stopVideo():void;
 destroy():void;
};
type PlayerEvent={target:YouTubePlayer};
type YouTubeAPI={Player:new (element:HTMLIFrameElement,options:{events:{
 onReady:(event:PlayerEvent)=>void;
 onAutoplayBlocked:(event:PlayerEvent)=>void;
 onStateChange:(event:PlayerEvent)=>void;
 onError:(event:PlayerEvent)=>void;
}})=>YouTubePlayer};
type YouTubeWindow=Window&{YT?:YouTubeAPI;onYouTubeIframeAPIReady?:()=>void};
let loading:Promise<YouTubeAPI>|undefined;

/** Load once, only during a lesson; don't fetch or manipulate media directly. */
function loadYouTubeAPI():Promise<YouTubeAPI>{
 const w=window as YouTubeWindow;
 if(w.YT?.Player)return Promise.resolve(w.YT);
 if(loading)return loading;
 const task=new Promise<YouTubeAPI>((resolve,reject)=>{
  const previous=w.onYouTubeIframeAPIReady;
  const script=document.createElement('script');
  script.src='https://www.youtube.com/iframe_api';script.async=true;
  const cleanup=()=>{window.clearTimeout(timer);if(w.onYouTubeIframeAPIReady===ready)w.onYouTubeIframeAPIReady=previous;};
  const fail=()=>{cleanup();script.remove();reject(new Error('YouTube API belum tersedia'));};
  function ready(){cleanup();if(w.YT?.Player)resolve(w.YT);else{script.remove();reject(new Error('YouTube API belum siap'));}previous?.();}
  const timer=window.setTimeout(fail,12000);
  w.onYouTubeIframeAPIReady=ready;script.onerror=fail;document.head.append(script);
 });
 loading=task;void task.catch(()=>{if(loading===task)loading=undefined;});
 return task;
}
const normalized=(value:number)=>Number.isFinite(value)?Math.round(Math.max(0,Math.min(100,value))):75;
const playerOrigin='https://www.youtube-nocookie.com';
export function cinemaEmbedURL(embed:string,origin:string):string{
 const url=new URL(embed);
 if(url.origin!==playerOrigin||!/^\/embed\/[A-Za-z0-9_-]{11}$/.test(url.pathname))throw new Error('URL kelas tidak valid');
 url.searchParams.set('autoplay','1');url.searchParams.set('mute','1');
 url.searchParams.set('enablejsapi','1');url.searchParams.set('origin',origin);
 return url.href;
}
export type CinemaAudioOptions={volume:number;onVolumeChange?:(value:number)=>void};
export type CinemaAudio={setVolume(value:number):void;dispose():void};
/** Existing iframe (no replacement, no overlaying player internals), with a native user-gesture unlock. */
export function connectCinemaAudio(iframe:HTMLIFrameElement,button:HTMLButtonElement,options:CinemaAudioOptions):CinemaAudio{
 let volume=normalized(options.volume),player:YouTubePlayer|null=null,ready=false,disposed=false,enabled=false,failed=false,gesturePending=false;
 function render(){
  button.disabled=disposed||!ready||failed;
  button.textContent=failed?'Suara di kontrol video':!ready?'Menyiapkan suara…':enabled?'Bisukan suara':'Aktifkan suara';
  button.setAttribute('aria-pressed',String(enabled));
  button.dataset.audioState=failed?'unavailable':!ready?'loading':enabled?'audible-requested':'muted';
 }
 function api(action:(p:YouTubePlayer)=>void){
  if(disposed||!ready||!player)return false;
  try{action(player);return true;}catch{enabled=false;failed=true;render();return false;}
 }
 function trustedTarget(event:PlayerEvent){
  // The official API handles the cross-origin message protocol, and the origin parameter
  // binds commands to this page. Never accept our own arbitrary message events.
  return !disposed&&event.target===player&&event.target.getIframe()===iframe&&new URL(iframe.src).origin===playerOrigin;
 }
 function setVolume(value:number){
  volume=normalized(value);if(volume===0)enabled=false;
  api(p=>{p.setVolume(volume);if(volume===0)p.mute();else if(enabled)p.unMute();});
  if(volume>0&&!enabled&&navigator.userActivation?.isActive)activate();
  render();
 }
 function activate(){
  if(!ready||failed||disposed)return;
  if(volume===0){volume=75;options.onVolumeChange?.(volume);}
  enabled=api(p=>{p.setVolume(volume);p.unMute();p.playVideo();});
  render();
 }
 button.onclick=()=>{
  if(failed){return;} // Surface the normal player via the separate Kontrol video button.
  if(enabled){enabled=false;api(p=>p.mute());render();return;}
  // Native click is the browser-supported media activation. A purely scripted click
  // does not bypass autoplay restrictions; onAutoplayBlocked restores the prompt.
  activate();
 };
 render();
 void loadYouTubeAPI().then(YT=>{
  if(disposed)return;
  player=new YT.Player(iframe,{events:{
   onReady:event=>{
    if(!trustedTarget(event))return;
    ready=true;failed=false;
    // Browser may allow audible playback during an actual transient user gesture.
    // Otherwise begin muted and wait for the player's explicit sound button.
    if(navigator.userActivation?.isActive&&volume>0){gesturePending=true;activate();}
    else{api(p=>{p.setVolume(volume);p.mute();p.playVideo();});render();}
   },
   onStateChange:event=>{
    if(!trustedTarget(event)||!ready)return;
    // Keep status in sync when the viewer uses YouTube's native mute control.
    try{enabled=!event.target.isMuted()&&volume>0;}catch{/* previous selection */}
    if(volume===0)api(p=>p.mute());
    gesturePending=false;render();
   },
   onAutoplayBlocked:event=>{
    if(!trustedTarget(event)||!ready)return;
    const retryMuted=gesturePending||enabled;
    gesturePending=false;enabled=false;api(p=>p.mute());
    if(retryMuted)api(p=>p.playVideo());
    render();
   },
   onError:event=>{if(!trustedTarget(event))return;failed=true;enabled=false;render();}
  }});
 }).catch(()=>{if(!disposed){failed=true;render();}});
 return {setVolume,dispose(){
  if(disposed)return;disposed=true;button.onclick=null;
  if(player){try{player.stopVideo();}catch{}try{player.destroy();}catch{}}
  player=null;ready=false;enabled=false;
 }};
}
