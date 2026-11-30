// Portrait never blocks play; fullscreen remains optional.
export function installLandscape(onChange:()=>void=()=>{}):()=>boolean{
 const touch=matchMedia('(pointer: coarse)').matches||(navigator.maxTouchPoints>1&&Math.min(screen.width,screen.height)<=1024);document.documentElement.classList.toggle('coreTouch',touch);document.documentElement.classList.remove('coreBlocked');if(!touch)return ()=>false;
 const full=document.createElement('button');full.type='button';full.className='coreFull';full.textContent='⛶';full.setAttribute('aria-label','Layar penuh');full.hidden=typeof document.documentElement.requestFullscreen!=='function';full.onclick=async()=>{try{if(document.fullscreenElement)await document.exitFullscreen();else await document.documentElement.requestFullscreen();}catch{/* optional */}};document.body.append(full);
 let portrait=matchMedia('(orientation: portrait)').matches;const sync=()=>{const next=matchMedia('(orientation: portrait)').matches;document.documentElement.classList.toggle('corePortrait',next);if(next!==portrait){portrait=next;onChange();}};window.addEventListener('resize',sync);window.addEventListener('orientationchange',sync);sync();return ()=>false;
}
