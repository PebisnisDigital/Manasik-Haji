import {timeoutSignal} from './requestTimeout.ts';
import {setLibraryDownloads} from './cityLibraryDownload.ts';
import type {CityWorld} from './cityEngine.ts';
export type CityPaidMember={program:'hajj'|'umrah';avatar:'male'|'female';id:string};
export type CityAffiliateMember={id:string;avatar:'male'|'female';program:'affiliate_only'};
type CityAdmin={id:'admin';avatar:'female';program:'admin'};
export type CityAccess={status:'admin';member:CityAdmin}|{status:'approved';member:CityPaidMember}|{status:'affiliate_only';member:CityAffiliateMember}|{status:'denied'|'unavailable'};
export type CityMember=CityPaidMember|CityAffiliateMember|CityAdmin;
export function isPaidCityMember(member:CityMember|null):member is CityPaidMember{return !!member&&(member.program==='hajj'||member.program==='umrah');}
export function canUseCityBusiness(member:CityMember|null,view:string){return !!member&&(isPaidCityMember(member)||(member.program==='affiliate_only'&&view==='affiliate'));}
export function canEnterCityBuilding(member:CityMember|null,id:string){return /^(office|manasik|ai0[1-8]|library)$/.test(id)&&(member?.program==='admin'||isPaidCityMember(member));}
/** Close all native doors before constructing the free city player. Native door blockers remain active; the full interior envelope also prevents crossing any unexpected gaps. */
export function lockFreeCityWorld(world:Pick<CityWorld,'portals'|'setHouseState'|'colliders'|'cameraColliders'>):void{
 for(const portal of world.portals){world.setHouseState(portal.id,'locked');const envelope=portal.bounds.clone();world.colliders.push(envelope);world.cameraColliders.push(envelope);}
}
/** Same server-backed predicate as middleware. Never infer paid status from URL or local state. */
export function parseCityAccess(value:unknown):CityAccess{
 if(!value||typeof value!=='object'||Array.isArray(value))return {status:'unavailable'};
 const data=value as Record<string,unknown>;
 if(data.error)return {status:'unavailable'};
 const r=data.registration;
 if(data.memberAreaAccess==='admin'&&r===null)return {status:'admin',member:{id:'admin',avatar:'female',program:'admin'}};
 if(!r||typeof r!=='object'||Array.isArray(r))return {status:'denied'};
 const registration=r as Record<string,unknown>;
 if(data.memberAreaAccess==='affiliate_only'){
  const enrollment=data.contestRegistration as Record<string,unknown>|undefined;
  const free=registration.status==='affiliate_only'&&registration.program==='affiliate_only';
  const pending=['pending','reported'].includes(String(registration.status))&&['hajj','umrah'].includes(String(registration.program))&&enrollment?.status==='registered'&&enrollment.product==='contest_50juta';
  if(!(free||pending)||registration.access_suspended!==false)return {status:'denied'};
  if(typeof registration.id!=='string'||!/^HJ-[A-F0-9]{12}$/.test(registration.id)||!['male','female'].includes(String(registration.avatar)))return {status:'unavailable'};
  return {status:'affiliate_only',member:{id:registration.id,program:'affiliate_only',avatar:registration.avatar as CityAffiliateMember['avatar']}};
 }
 if('memberAreaAccess' in data&&data.memberAreaAccess!=='paid')return {status:'denied'};
 if(registration.status!=='approved'||registration.access_suspended!==false||!['hajj','umrah'].includes(String(registration.program)))return {status:'denied'};
 if(typeof registration.id!=='string'||!/^HJ-[A-F0-9]{12}$/.test(registration.id)||!['male','female'].includes(String(registration.avatar)))return {status:'unavailable'};
 return {status:'approved',member:{id:registration.id,program:registration.program as CityPaidMember['program'],avatar:registration.avatar as CityPaidMember['avatar']}};
}
export async function checkCityAccess(fetcher:typeof fetch=fetch):Promise<CityAccess>{
 try{
  const response=await fetcher('/api/registration',{credentials:'same-origin',cache:'no-store',signal:timeoutSignal(10000)});
  if(response.status===401||response.status===403){setLibraryDownloads(null);return {status:'denied'};}
  if(!response.ok)return {status:'unavailable'};
  const data=await response.json(),access=parseCityAccess(data);
  if(access.status!=='unavailable')setLibraryDownloads(access.status==='approved'?data.libraryDownloads:null);
  return access;
 }catch{return {status:'unavailable'};}
}
