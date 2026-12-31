// Campaign dates follow WIB, not the browser's local timezone.
const DAY_MS=86_400_000;
export const UPGRADE_DAYS=7;
export type UpgradeReminder={startedDay:number;shownDay:number|null;optedOut:boolean};
export function wibDay(now=Date.now()){return Math.floor((now+7*60*60*1000)/DAY_MS);}
export function parseUpgradeReminder(raw:string|null):UpgradeReminder|null{
 try {
  const v=JSON.parse(raw??'null');
  if(!v||!Number.isSafeInteger(v.startedDay)||v.startedDay<0||
    !(v.shownDay===null||(Number.isSafeInteger(v.shownDay)&&v.shownDay>=v.startedDay))||
    typeof v.optedOut!=='boolean')return null;
  return {startedDay:v.startedDay,shownDay:v.shownDay,optedOut:v.optedOut};
 }catch{return null;}
}
export function reminderIndex(state:UpgradeReminder|null,day:number):number|null{
 if(!state||state.optedOut||state.shownDay!==null&&state.shownDay>=day)return null;
 const index=day-state.startedDay;
 return Number.isSafeInteger(index)&&index>=0&&index<UPGRADE_DAYS?index:null;
}
