import { describe, expect, it } from 'vitest';
import {libraryBookPlacements} from '../src/cityLibrary.ts';
import {ebookPreviews} from '../src/cityBonus.ts';

describe('library bonus books',()=>{
 it('fills both existing shelves with copies of only the two bonus covers',()=>{
  const books=libraryBookPlacements(4.3*Math.sqrt(1.5));
  expect(books).toHaveLength(18);
  expect(new Set(books.map(b=>b.id))).toEqual(new Set(ebookPreviews.map(e=>e.id)));
  for(const x of [-1.68,1.68])for(const y of [.22,.77,1.32]){
   expect(books.filter(b=>Math.abs(b.x-x)<.45&&Math.abs(b.y-y-.04-.462/2)<.001)).toHaveLength(3);
  }
  expect(books.every(b=>Number.isFinite(b.z))).toBe(true);
 });
 it('uses two authentic preview images without a fabricated download URL',()=>{
  expect(ebookPreviews.map(e=>e.cover)).toEqual(['bonus-ebook-whatsapp-sampul.png','bonus-ebook-passive-income-sampul.png']);
  expect(ebookPreviews.every(e=>!Object.hasOwn(e,'url')&&!Object.hasOwn(e,'download'))).toBe(true);
 });
});

