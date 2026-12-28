import {describe,it,expect} from 'vitest';
import {cityBusinessPages,readCityMember,readFreeCityMember,affiliateFreeCityPage} from '../src/cityBusinessMenu.ts';
describe('city business menu strict session scoping',()=>{
 const good={status:'approved',access_suspended:false,program:'hajj',name:'Member uji',email:'member@example.test',id:'TEST-1'};
 it('accepts only supported approved sessions and only returns allowed profile fields',()=>{
  expect(readCityMember({registration:{...good,secret:'not exposed',amount:500000}})).toEqual({name:'Member uji',email:'member@example.test',id:'TEST-1'});
  expect(readCityMember({registration:{...good,program:'umrah',email:null}})?.email).toBeNull();
 });
 it('denies absent, suspended, unapproved, malformed and unsupported sessions',()=>{
  for(const r of [undefined,null,[],{}, {registration:{...good,access_suspended:true}}, {registration:{...good,access_suspended:undefined}}, {registration:{...good,status:'pending'}}, {registration:{...good,program:'other'}}, {error:'offline',registration:good}])expect(readCityMember(r)).toBeNull();
 });
 it('uses only fixed, existing same-origin member menu routes with no identity or token parameters',()=>{
  expect(cityBusinessPages).toEqual({affiliate:{title:'Affiliate Saya',path:'/affiliate.html?embedded=1&view=affiliate'},promosi:{title:'Bahan Promosi',path:'/affiliate.html?embedded=1&view=promosi'},network:{title:'Jaringan Saya',path:'/affiliate.html?embedded=1&view=jaringan'},commission:{title:'Komisi Saya',path:'/affiliate.html?embedded=1&view=commission'},bankkonten:{title:'Bank Konten',path:'/bankkonten?embedded=1'}});
 });
});

describe('free affiliate embedded menu',()=>{
 const free={id:'HJ-ABCDEF012345',avatar:'female',program:'affiliate_only',status:'affiliate_only',access_suspended:false,name:'A',email:'a@example.test'};
 it('requires canonical role and keeps paid menu separate',()=>{
  expect(readFreeCityMember({memberAreaAccess:'affiliate_only',registration:free})).toEqual({id:free.id,name:'A',email:'a@example.test'});
  expect(readFreeCityMember({registration:free})).toBeNull();
  expect(readFreeCityMember({memberAreaAccess:'affiliate_only',registration:{...free,access_suspended:true}})).toBeNull();
  expect(readCityMember({memberAreaAccess:'affiliate_only',registration:free})).toBeNull();
  expect(affiliateFreeCityPage).toBe('/affiliasi?embedded=1');
 });
});
