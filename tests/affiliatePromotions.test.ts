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

import {isContestSection} from '../src/contestDashboard.ts';
describe('Afiliasi bottom navigation',()=>{
 it('keeps only known tab hashes across reloads and never retains credentials',()=>{
  for(const page of ['link','jaringan','komisi','promosi'])expect(isContestSection('#'+page)).toBe(true);
  for(const hash of ['','#token='+'e'.repeat(64),'#link&token=x','#member-area','#jaringan?access=1','#//example.invalid'])expect(isContestSection(hash)).toBe(false);
 });
});

import {promos as promotionTexts,images as promotionImages,videos as promotionVideos,stories as promotionStories,mediaPromo,caption} from '../src/promotionCatalog.ts';
describe('manual promotional catalog',()=>{
 it('contains 30 distinct materials in each of four formats',()=>{
  expect(promotionTexts).toHaveLength(30);
  expect(promotionImages).toHaveLength(30);
  expect(promotionStories).toHaveLength(30);
  expect(new Set(promotionTexts.map(v=>v.title)).size).toBe(30);
  const media=[...promotionImages,...promotionVideos,...promotionStories];
  expect(new Set(media.map(v=>v.file)).size).toBe(90);
  expect(promotionStories.every(v=>v.file.endsWith('.jpg'))).toBe(true);
  expect(promotionVideos).toHaveLength(30);
  expect(new Set(promotionVideos.map(v=>v.file)).size).toBe(30);
  expect(new Set(promotionVideos.map(v=>v.title)).size).toBe(30);
  expect(promotionVideos.every(v=>v.poster&&v.file.endsWith('.mp4'))).toBe(true);
 });
 it('generates all 120 captions using only the member-owned sales link, without coupon text',()=>{
  const copies=[...promotionTexts,...[...promotionVideos,...promotionImages,...promotionStories].map(mediaPromo)];
  expect(copies).toHaveLength(120);
  for(const copy of copies){
   const a=caption(copy,'https://autojualan.biz.id/rina-demo');
   const b=caption(copy,'https://autojualan.biz.id/sari-demo');
   expect(a).toBe(copy.body+'\n\nCek program AUTOJUALAN di sini 👇\nhttps://autojualan.biz.id/rina-demo');
   expect(b).toContain('https://autojualan.biz.id/sari-demo');
   expect(b).not.toContain('rina-demo');
   expect(a).not.toMatch(/kupon|coupon/i);
   expect(b).not.toMatch(/kupon|coupon/i);
   expect(caption(copy,'')).toBe('');
  }
 });
});
