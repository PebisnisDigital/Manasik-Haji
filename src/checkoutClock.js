// Use elapsed time instead of counting ticks. Sleeping tabs must catch up.
export function checkoutSeconds(deadline,serverNow,elapsed=0){
 const ms=Date.parse(deadline)-Date.parse(serverNow);
 if(!Number.isFinite(ms))return null;
 return Math.max(0,Math.ceil((ms-Math.max(0,elapsed))/1000));
}
export function clockParts(seconds){
 return [Math.floor(seconds/3600),Math.floor(seconds/60)%60,seconds%60].map(n=>String(n).padStart(2,'0'));
}
export function drawClock(time,seconds){
 const units=['Jam','Menit','Detik'];
 const parts=clockParts(seconds);
 if(!time.classList.contains('aj-clock')){
  time.classList.add('aj-clock');time.replaceChildren();
  for(const unit of units){
   const box=document.createElement('span'),label=document.createElement('small');
   label.textContent=unit;
   box.append(document.createElement('b'),label);time.append(box);
  }
 }
 parts.forEach((part,i)=>{
  const cell=time.children[i].firstElementChild;
  if(cell.textContent!==part)cell.textContent=part;
 });
 time.setAttribute('datetime','PT'+seconds+'S');
 time.setAttribute('aria-label',parts.map((n,i)=>n+' '+units[i]).join(' '));
}
