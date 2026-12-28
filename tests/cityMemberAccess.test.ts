import {describe,it,expect,vi} from 'vitest';
import {parseCityAccess,checkCityAccess,canUseCityBusiness,canEnterCityBuilding,lockFreeCityWorld} from '../src/cityMemberAccess.ts';
const r={id:'HJ-ABCDEF012345',program:'hajj',avatar:'female',status:'approved',access_suspended:false};
describe('official city paid member gate',()=>{
 it('requires approval, valid ticket, supported program and strict suspension false',()=>{
  expect(parseCityAccess({registration:r}).status).toBe('approved');
  for(const value of [{registration:{...r,status:'pending'}},{registration:{...r,access_suspended:true}},{registration:{...r,access_suspended:undefined}},{registration:{...r,program:'invalid'}},{registration:null}])expect(parseCityAccess(value).status).toBe('denied');
  expect(parseCityAccess({registration:{...r,id:'fake'}}).status).toBe('unavailable');
 });
 it('checks the existing same-origin session read only',async()=>{
  const f=vi.fn(async()=>new Response(JSON.stringify({registration:r}),{status:200}));
  expect((await checkCityAccess(f as typeof fetch)).status).toBe('approved');
  expect(f).toHaveBeenCalledWith('/api/registration',expect.objectContaining({credentials:'same-origin',cache:'no-store'}));
 });
 it('fails closed on unavailable or denied responses',async()=>{
  expect((await checkCityAccess(async()=>new Response('{}',{status:503}))).status).toBe('unavailable');
  expect((await checkCityAccess(async()=>new Response('{}',{status:403}))).status).toBe('denied');
  expect((await checkCityAccess(async()=>{throw Error('offline')})).status).toBe('unavailable');
 });
});

const free={...r,program:'affiliate_only',status:'affiliate_only'};
describe('free Affiliate-only city entitlement',()=>{
 it('requires the exact server entitlement and unsuspended nonpayment identity',()=>{
  expect(parseCityAccess({memberAreaAccess:'affiliate_only',registration:free})).toEqual({status:'affiliate_only',member:{id:free.id,avatar:'female',program:'affiliate_only'}});
  for(const value of [{registration:free},{memberAreaAccess:'paid',registration:free},{memberAreaAccess:'affiliate_only',registration:{...free,status:'pending'}},{memberAreaAccess:'affiliate_only',registration:{...free,access_suspended:true}},{memberAreaAccess:'affiliate_only',registration:r},{memberAreaAccess:'unknown',registration:r}])expect(parseCityAccess(value).status).toBe('denied');
 });
 it('locks every building and exposes only Affiliate, while retaining paid gates',()=>{
  const member={id:free.id,avatar:'female',program:'affiliate_only'} as const;
  for(const id of ['office','manasik','ai01','ai02','ai03','ai04','ai05','ai06','ai07','ai08','library'])expect(canEnterCityBuilding(member,id)).toBe(false);
  for(const view of ['profile','promosi','network','commission','bankkonten','camera','graphics','volume'])expect(canUseCityBusiness(member,view)).toBe(false);
  expect(canUseCityBusiness(member,'affiliate')).toBe(true);
  const paid={id:r.id,avatar:'female',program:'hajj'} as const;
  expect(canEnterCityBuilding(paid,'office')).toBe(true);
  expect(canEnterCityBuilding(null,'manasik')).toBe(false);
  expect(canEnterCityBuilding(paid,'manasik')).toBe(true);
  expect(canEnterCityBuilding({...paid,program:'umrah'},'manasik')).toBe(true);
  expect(canUseCityBusiness(paid,'commission')).toBe(true);
  expect(canUseCityBusiness(null,'affiliate')).toBe(false);
 });
});

it('recognizes a separate registered contest enrollment on a pending invoice only',()=>{
 const data={memberAreaAccess:'affiliate_only',registration:{...r,status:'pending'},contestRegistration:{status:'registered',product:'contest_50juta'}};
 expect(parseCityAccess(data).status).toBe('affiliate_only');
 expect(parseCityAccess({...data,contestRegistration:undefined}).status).toBe('denied');
 expect(parseCityAccess({...data,registration:{...data.registration,access_suspended:true}}).status).toBe('denied');
});

it('locks every native door and adds a private interior envelope to player and camera collisions',()=>{
 const ids=['office','manasik','ai01','ai02','ai03','ai04','ai05','ai06','ai07','ai08','library'];
 const boxes=ids.map(id=>({id}));
 const world={portals:ids.map((id,i)=>({id,bounds:{clone:()=>boxes[i]}})),setHouseState:vi.fn(),colliders:[],cameraColliders:[]};
 lockFreeCityWorld(world as unknown as Parameters<typeof lockFreeCityWorld>[0]);
 expect(world.setHouseState.mock.calls).toEqual(ids.map(id=>[id,'locked']));
 expect(world.colliders).toEqual(boxes);expect(world.cameraColliders).toEqual(boxes);
});

describe('superadmin city scope',()=>{
 it('does not fabricate a transaction account or accept a mixed session',()=>{
  const access=parseCityAccess({memberAreaAccess:'admin',registration:null});
  expect(access.status).toBe('admin');
  if(access.status==='admin'){
   expect(canEnterCityBuilding(access.member,'office')).toBe(true);
   expect(canEnterCityBuilding(access.member,'manasik')).toBe(true);
   expect(canUseCityBusiness(access.member,'commission')).toBe(false);
   expect(canUseCityBusiness(access.member,'affiliate')).toBe(false);
  }
  expect(parseCityAccess({memberAreaAccess:'admin',registration:r}).status).toBe('denied');
  expect(parseCityAccess({registration:null,admin:true}).status).toBe('denied');
 });
});
