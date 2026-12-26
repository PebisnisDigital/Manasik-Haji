/** Temporary read-only owner pilot. Cookie restricts, never grants, access.
 * Set only after server verifies the designated dedicated owner test member.
 */
export const CITY_PILOT_COOKIE='city_owner_pilot';
export const CITY_PILOT_PARAM='uji-kota';
export const pilotCookie=(enabled)=>CITY_PILOT_COOKIE+'='+(enabled?'1':'')+'; HttpOnly; Secure; SameSite=Strict; Path=/; Max-Age='+(enabled?'3600':'0');
export function pilotMarker(cookie=''){
 return String(cookie).split(';').map(value=>value.trim()).some(value=>value===CITY_PILOT_COOKIE+'=1');
}
export function pilotRequested(url){
 return url.hostname==='autojualan.biz.id'&&!url.searchParams.has('access')&&!url.searchParams.has('mode')&&(url.pathname==='/uji-kota'&&!url.searchParams.has(CITY_PILOT_PARAM)||url.pathname==='/member-area'&&url.searchParams.getAll(CITY_PILOT_PARAM).length===1&&url.searchParams.get(CITY_PILOT_PARAM)==='1');
}
export function pilotOwnerId(env=process.env){
 const value=env.CITY_OWNER_TEST_MEMBER_ID;
 return typeof value==='string'&&/^HJ-[A-F0-9]{12}$/.test(value)?value:null;
}
const registrationReads=new Set(['get','affiliate','affiliate-network','progress-get']);
const threadsReads=new Set(['status','auto-status','bank-content']);
export function blockedPilotOperation(cookie,service,op){
 if(!pilotMarker(cookie))return false;
 return !(service==='registration'?registrationReads:service==='threads'?threadsReads:new Set()).has(op);
}
