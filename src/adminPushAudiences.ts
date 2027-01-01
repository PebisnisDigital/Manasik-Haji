// The existing "all" audience is members only. Public app visitors must be chosen explicitly.
export const pushSegmentKeys=['visitor_lp','visitor_contest','free','paid'] as const;
export type PushSegmentKey=typeof pushSegmentKeys[number];
export type PushSegmentMetric={installed:number;opted_in:number};
export type PushSegments=Partial<Record<PushSegmentKey,PushSegmentMetric>>;
export const pushAudienceLabels={
 all:'Semua member',
 free:'Affiliate gratis 30%',
 paid:'Member berbayar 50%',
 member:'Member tertentu',
 visitor_lp:'Pengunjung landing page',
 visitor_contest:'Pengunjung Kontes (belum daftar)'
} as const;
export type PushAudience=keyof typeof pushAudienceLabels;
export function isPushAudience(value:string):value is PushAudience{
 return Object.hasOwn(pushAudienceLabels,value);
}
export function isVisitorPushAudience(value:string):value is 'visitor_lp'|'visitor_contest'{
 return value==='visitor_lp'||value==='visitor_contest';
}
export function pushSegmentMetric(segments:PushSegments|undefined,key:PushSegmentKey):PushSegmentMetric|null{
 const m=segments?.[key];return m&&Number.isSafeInteger(m.installed)&&m.installed>=0&&Number.isSafeInteger(m.opted_in)&&m.opted_in>=0?m:null;
}
const memberDestinations=[
 {value:'home',label:'Home'},
 {value:'jaringan',label:'Jaringan'},
 {value:'komisi',label:'Komisi'},
 {value:'kelas',label:'Kelas AI'},
 {value:'ebook',label:'Ebook Bisnis'},
 {value:'profile',label:'Profile'}
];
const publicDestinations=[{value:'lp',label:'Landing page AUTOJUALAN'},{value:'contest',label:'Daftar Kontes 50 Juta'}];
export function pushDestinations(audience:PushAudience){
 return isVisitorPushAudience(audience)?(audience==='visitor_contest'?[publicDestinations[1],publicDestinations[0]]:publicDestinations):memberDestinations;
}
export function acceptsPushDestination(audience:string,destination:string){
 return isPushAudience(audience)&&pushDestinations(audience).some(d=>d.value===destination);
}
