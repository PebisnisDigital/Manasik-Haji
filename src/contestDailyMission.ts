const formatter=new Intl.DateTimeFormat('id-ID',{timeZone:'Asia/Jakarta',year:'numeric',month:'2-digit',day:'2-digit'});
export function missionDay(date=new Date()){
 const parts=formatter.formatToParts(date),get=(name:string)=>parts.find(p=>p.type===name)?.value??'';
 return get('year')+'-'+get('month')+'-'+get('day');
}
const validMember=(id:unknown):id is string=>typeof id==='string'&&/^HJ-[A-F0-9]{12}$/.test(id);
export function missionStorageKey(id:unknown){return validMember(id)?'aj-daily-mission-v1:'+id:null;}
export function missionMask(saved:string|null,day:string){
 if(!saved)return 0;
 try{const value=JSON.parse(saved);return value?.day===day&&Number.isInteger(value.mask)&&value.mask>=0&&value.mask<=7?value.mask:0;}catch{return 0;}
}
export function mountContestDailyMission(host:HTMLElement){
 const checks=[...host.querySelectorAll<HTMLInputElement>('input[type="checkbox"]')];
 const count=host.querySelector<HTMLElement>('#ajMissionCount')!;
 let key:string|null=null,day=missionDay(),mask=0,initialized=false;
 function render(){
  checks.forEach((check,i)=>check.checked=(mask&(1<<i))!==0);
  count.textContent=String(checks.filter(c=>c.checked).length)+' / '+checks.length;
 }
 function load(){try{mask=missionMask(key?localStorage.getItem(key):null,day);}catch{mask=0;}render();}
 function currentDay(){const now=missionDay();if(day!==now){day=now;load();}}
 checks.forEach((check,i)=>check.onchange=()=>{
  const checked=check.checked;currentDay();mask=checked?mask|(1<<i):mask&~(1<<i);
  try{if(key)localStorage.setItem(key,JSON.stringify({day,mask}));}catch{/* Checklist remains usable in this session. */}
  render();
 });
 window.addEventListener('focus',currentDay);
 document.addEventListener('visibilitychange',()=>{if(!document.hidden)currentDay();});
 window.setInterval(currentDay,60000);
 render();
 return (id:unknown)=>{
  const next=missionStorageKey(id);
  if(!initialized||next!==key){initialized=true;key=next;day=missionDay();load();}
  else currentDay();
 };
}
