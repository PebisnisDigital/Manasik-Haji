/** Contest administration: only rows actually recorded as contest participants (including legacy free profiles). */
export type ContestParticipant={id:string;name:string;email:string|null;phone:string|null;active:boolean;affiliate_type?:'contest'|'paid';contest_registration_status?:'registered'|null;contest_registered_at?:string|null;requested_at:string;code:string|null;coupon_code?:string|null};
export type ContestStatus='all'|'active'|'inactive';
export function contestParticipants<T extends ContestParticipant>(members:readonly T[]):T[]{
 return members.filter(m=>m.contest_registration_status==='registered'||m.affiliate_type==='contest');
}
export function contestParticipantCounts(members:readonly ContestParticipant[]){
 const list=contestParticipants(members);const active=list.filter(m=>m.active===true).length;
 return {total:list.length,active,inactive:list.filter(m=>m.active===false).length};
}
export function normalizeContestPhone(value:string):string{
 return value.trim().replace(/[\s()+.\-]/g,'').replace(/^0/,'62').replace(/^8/,'628');
}
// Only legacy free profiles use their affiliate request time as the enrollment time.
export function contestRegistrationTime(m:ContestParticipant){
 return m.contest_registered_at??(m.affiliate_type==='contest'?m.requested_at:null);
}
export function filterContestParticipants<T extends ContestParticipant>(members:readonly T[],status:ContestStatus,search:string):T[]{
 const query=search.trim().toLowerCase(),phoneQuery=/^[+()\d\s.-]+$/.test(query)?normalizeContestPhone(query):'';
 return contestParticipants(members).filter(m=>(status==='all'||(status==='active'?m.active===true:m.active===false))&&(!query||[m.name,m.email,m.phone,m.id,m.code,m.coupon_code].some(value=>String(value??'').toLowerCase().includes(query))||Boolean(phoneQuery&&normalizeContestPhone(m.phone??'').includes(phoneQuery)))).sort((a,b)=>{
  const date=(m:T)=>Date.parse(contestRegistrationTime(m)??'')||0;
  return date(b)-date(a)||a.name.localeCompare(b.name,'id')||a.id.localeCompare(b.id);
 });
}
