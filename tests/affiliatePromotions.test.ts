import {describe,it,expect} from 'vitest';
import {promoChannels,promoTexts} from '../src/affiliatePromotions.ts';
describe('Kontes 50 Juta promo materials',()=>{
 it('uses the account link and coupon for sales, keeping contest invitations separate',()=>{
  const unique=new Set<string>();
  for(const channel of promoChannels){
   for(const goal of ['contest','sales'] as const){
    const link='https://autojualan.biz.id/'+(goal==='sales'?'ujicoba':'50juta/CONTOH');
    const texts=promoTexts(goal,channel,link,'KUPONKU');
    expect(texts).toHaveLength(3);
    for(const t of texts){
     expect(t.includes(link)).toBe(true);
     expect(t.includes('KUPONKU')).toBe(goal==='sales');
     expect(t.length).toBeLessThan(500);
     unique.add(t);
    }
   }
  }
  expect(unique.size).toBe(18);
 });
 it('returns no copyable text for incomplete destinations',()=>{
  for(const channel of promoChannels){
   expect(promoTexts('contest',channel,'','')).toEqual([]);
   expect(promoTexts('sales',channel,'','KUPON')).toEqual([]);
   expect(promoTexts('sales',channel,'https://autojualan.biz.id/uji','')).toEqual([]);
  }
 });
});
