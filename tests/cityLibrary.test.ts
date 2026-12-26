import {existsSync,readFileSync} from 'node:fs';
import { describe, expect, it } from 'vitest';
import {libraryBookPlacements} from '../src/cityLibrary.ts';
import {ebookPreviews,libraryPreviews} from '../src/cityBonus.ts';

describe('library bonus books',()=>{
 it('fits every unique bonus and reference within both existing shelves',()=>{
  const books=libraryBookPlacements(4.3*Math.sqrt(1.5));
  expect(books).toHaveLength(27);
  expect(new Set(books.map(b=>b.id))).toEqual(new Set(libraryPreviews.map(e=>e.id)));
  for(const x of [-1.68,1.68])for(const y of [.22,.77,1.32]){
   expect(books.filter(b=>Math.abs(b.x-x)<.49&&Math.abs(b.y-y-.04-.287/2)<.001).length).toBeLessThanOrEqual(5);
  }
  expect(new Set(books.map(b=>b.id)).size).toBe(27);
  expect(libraryPreviews.filter(b=>b.reference)).toHaveLength(25);
  expect(libraryPreviews.every(b=>!Object.hasOwn(b,'url')&&!Object.hasOwn(b,'download'))).toBe(true);
  expect(books.every(b=>Number.isFinite(b.z))).toBe(true);
 });
 it('uses one unified landing section for both bonus and reference covers',()=>{
  const landing=readFileSync('landing/autojualan/src/bagian/12a-bonus-ebook.html','utf8');
  expect(existsSync('landing/autojualan/src/bagian/12b-perpustakaan-referensi.html')).toBe(false);
  expect(landing.match(/<section\b/g)).toHaveLength(1);
  expect(landing.match(/<ul\b/g)).toHaveLength(1);
  expect(landing.match(/<li><img\b/g)).toHaveLength(27);
  expect(landing).toContain('lp-ebook-mockups-alpha/01.webp');
  expect(landing).toContain('lp-ebook-mockups-alpha/02.webp');
  expect(landing).toContain('2 bonus e-book dan 25 referensi bacaan');
  const references=libraryPreviews.filter(book=>book.reference);
  expect(references).toHaveLength(25);
  expect(new Set(references.map(book=>book.title)).size).toBe(25);
  expect(new Set(references.map(book=>book.cover)).size).toBe(25);
  for(const [i,book] of references.entries()){
   const svg=readFileSync('public/lp3-media/'+book.cover,'utf8');
   expect(svg).toContain('Kurasi AUTOJUALAN');
   expect(svg).toContain('bukan sampul resmi');
   expect(svg).not.toMatch(/<(?:script|foreignObject|image)|href=/i);
   const asset='lp-ebook-mockups-alpha/'+String(i+3).padStart(2,'0')+'.webp';
   expect(landing).toContain(asset);
   expect(landing).not.toContain(book.cover);
   const bytes=readFileSync('public/lp3-media/'+asset);
   expect(bytes.subarray(8,12).toString()).toBe('WEBP');
   expect(bytes.subarray(12,16).toString()).toBe('VP8X');
   expect(bytes[20]&0x10).toBe(0x10);
   expect(bytes.length).toBeLessThan(95000);
  }
  expect(landing).toContain('bukan bonus unduhan');
 });
 it('uses two authentic preview images without a fabricated download URL',()=>{
  expect(ebookPreviews.map(e=>e.cover)).toEqual(['bonus-ebook-whatsapp-sampul.png','bonus-ebook-passive-income-sampul.png']);
  expect(ebookPreviews.every(e=>!Object.hasOwn(e,'url')&&!Object.hasOwn(e,'download'))).toBe(true);
 });
});

