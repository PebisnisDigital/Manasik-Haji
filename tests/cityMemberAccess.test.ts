import {describe,it,expect,vi} from 'vitest';
import {parseCityAccess,checkCityAccess} from '../src/cityMemberAccess.ts';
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
