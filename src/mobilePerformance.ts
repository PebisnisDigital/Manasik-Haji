/** Schedule against a deadline rather than the previous RAF timestamp.
 * At 60 Hz, 24 fps alternates 2/3 refresh intervals instead of rounding to 20 fps.
 * Never catch up by rendering multiple frames after a stall. */
export function nextFrameDeadline(now:number,deadline:number,fps:number):number|null{
 if(!Number.isFinite(now)||!Number.isFinite(fps)||fps<=0)return null;
 const interval=1000/fps;
 if(!Number.isFinite(deadline)||now-deadline>interval*3)return now+interval;
 if(now+.6<deadline)return null;
 return Math.max(deadline+interval,now+interval*.25);
}
export function performanceWindow(previous:number,now:number){
 const delta=now-previous;return previous>0&&delta>0&&delta<=1000?delta:0;
}
export function activeUploadRange(count:number,itemSize:number){return {start:0,count:Math.max(0,Math.floor(count))*itemSize};}
