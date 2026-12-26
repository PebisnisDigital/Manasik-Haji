import {describe,it,expect} from 'vitest';
import {cityBusinessPages,readCityMember} from '../src/cityBusinessMenu.ts';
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
  expect(cityBusinessPages).toEqual({affiliate:{title:'Affiliate Saya',path:'/affiliate.html?embedded=1&view=affiliate'},network:{title:'Jaringan Saya',path:'/affiliate.html?embedded=1&view=jaringan'},commission:{title:'Komisi Saya',path:'/affiliate.html?embedded=1&view=commission'},bankkonten:{title:'Bank Konten',path:'/bankkonten?embedded=1'}});
 });
});
