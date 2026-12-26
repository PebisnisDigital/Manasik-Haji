import {timeoutSignal} from './requestTimeout.ts';
export type CityPaidMember={program:'hajj'|'umrah';avatar:'male'|'female';id:string};
export type CityAccess={status:'approved';member:CityPaidMember}|{status:'denied'|'unavailable'};
/** Same server-backed predicate as middleware. Never infer paid status from URL or local state. */
export function parseCityAccess(value:unknown):CityAccess{
 if(!value||typeof value!=='object'||Array.isArray(value))return {status:'unavailable'};
 const data=value as Record<string,unknown>;
 if(data.error)return {status:'unavailable'};
 const r=data.registration;
 if(!r||typeof r!=='object'||Array.isArray(r))return {status:'denied'};
 const registration=r as Record<string,unknown>;
 if(registration.status!=='approved'||registration.access_suspended!==false||!['hajj','umrah'].includes(String(registration.program)))return {status:'denied'};
 if(typeof registration.id!=='string'||!/^HJ-[A-F0-9]{12}$/.test(registration.id)||!['male','female'].includes(String(registration.avatar)))return {status:'unavailable'};
 return {status:'approved',member:{id:registration.id,program:registration.program as CityPaidMember['program'],avatar:registration.avatar as CityPaidMember['avatar']}};
}
export async function checkCityAccess(fetcher:typeof fetch=fetch):Promise<CityAccess>{
 try{
  const response=await fetcher('/api/registration',{credentials:'same-origin',cache:'no-store',signal:timeoutSignal(10000)});
  if(response.status===401||response.status===403)return {status:'denied'};
  if(!response.ok)return {status:'unavailable'};
  return parseCityAccess(await response.json());
 }catch{return {status:'unavailable'};}
}
