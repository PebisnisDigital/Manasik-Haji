export type AmbienceKind='city'|'day-travel'|'night-travel';
export const AMBIENCE_PROFILES:Record<AmbienceKind,{wind:number;filter:number;hum:number;birds:number;traffic:number}>={
 city:{wind:.18,filter:410,hum:.035,birds:6200,traffic:13700},
 'day-travel':{wind:.21,filter:520,hum:.018,birds:8500,traffic:19000},
 'night-travel':{wind:.13,filter:260,hum:.024,birds:0,traffic:23000}
};
export function stepDistance(remainder:number,distance:number,active:boolean,stride=.62){
 if(!active||!Number.isFinite(distance)||distance<0||distance>1||!Number.isFinite(stride)||stride<=0)return {remainder:0,play:false};
 const total=Math.max(0,Number.isFinite(remainder)?remainder:0)+distance;
 return {remainder:total%stride,play:total>=stride};
}
export function starCelebration(number:number,total:number,fresh:boolean){
 if(!fresh||!Number.isInteger(number)||number<1||number>12||!Number.isInteger(total)||total<1||total>12)return null;
 return {title:total===12?'Alhamdulillah, 12 bintang lengkap!':'Bintang Level '+number+' diterima',detail:total+' / 12 bintang perjalanan',complete:total===12};
}
