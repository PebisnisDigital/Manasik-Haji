import {existsSync,readFileSync} from 'node:fs';
import { describe, expect, it } from 'vitest';
import {libraryBookPlacements,LIBRARY_GALLERY_DEPTH,LIBRARY_GALLERY_WIDTH,LIBRARY_CASE_DEPTH,LIBRARY_CASE_WIDTH} from '../src/cityLibrary.ts';
import {ebookPreviews,libraryPreviews} from '../src/cityBonus.ts';

describe('library bonus books',()=>{
 it('fits 27 unique one-book vitrines in a walkable expanded gallery',()=>{
  const books=libraryBookPlacements();
  expect(books).toHaveLength(27);
  expect(new Set(books.map(b=>b.id))).toEqual(new Set(libraryPreviews.map(e=>e.id)));
  expect(new Set(books.map(b=>b.x))).toEqual(new Set([-3.55,-1.35,1.35,3.55]));
  expect(new Set(books.map(b=>b.z)).size).toBe(7);
  expect(new Set(books.map(b=>b.x+','+b.z)).size).toBe(27);
  for(const b of books){
   expect(Math.abs(b.x)+LIBRARY_CASE_WIDTH/2).toBeLessThan(LIBRARY_GALLERY_WIDTH/2-.29);
   expect(Math.abs(b.z)+LIBRARY_CASE_DEPTH/2).toBeLessThan(LIBRARY_GALLERY_DEPTH/2-.27);
   expect(Math.abs(b.x)-LIBRARY_CASE_WIDTH/2).toBeGreaterThan(.9);
   for(const other of books.filter(o=>o!==b))expect(Math.abs(b.x-other.x)>=LIBRARY_CASE_WIDTH+.65||Math.abs(b.z-other.z)>=LIBRARY_CASE_DEPTH+.65).toBe(true);
  }
  expect(libraryPreviews.filter(b=>b.reference)).toHaveLength(25);
  expect(libraryPreviews.every(b=>!Object.hasOwn(b,'url')&&!Object.hasOwn(b,'download'))).toBe(true);
 });
 it('uses one unified landing section for both bonus and reference covers',()=>{
  const landing=readFileSync('landing/autojualan/src/bagian/12a-bonus-ebook.html','utf8');
  expect(existsSync('landing/autojualan/src/bagian/12b-perpustakaan-referensi.html')).toBe(false);
  expect(landing.match(/<section\b/g)).toHaveLength(1);
  expect(landing.match(/<ul\b/g)).toHaveLength(1);
  expect(landing.match(/<li><img\b/g)).toHaveLength(27);
  expect(landing).toContain('lp-ebook-mockups-alpha/01.webp');
  expect(landing).toContain('lp-ebook-mockups-alpha/02.webp');
  expect(landing).toContain('2 bonus e-book dan 25 rekomendasi bacaan pilihan.');
  expect(landing).toContain('Satu ide baru bisa membuka peluang cuan baru.');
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
  expect(landing).toContain('File unduhan belum tersedia.');
  const member=readFileSync('src/cityBonus.ts','utf8');
  expect(member).toContain('Satu ide baru bisa membuka peluang cuan baru. Jelajahi 2 bonus e-book dan 25 rekomendasi bacaan pilihan. File unduhan belum tersedia.');
  expect(member).toContain('Referensi bacaan, bukan bonus unduhan. Izin distribusi belum tersedia.');
  expect(readFileSync('src/cityLibrary.ts','utf8')).toContain('TEMUKAN IDE CUAN BARU');
 });
 it('uses two authentic preview images without a fabricated download URL',()=>{
  expect(ebookPreviews.map(e=>e.cover)).toEqual(['bonus-ebook-whatsapp-sampul.png','bonus-ebook-passive-income-sampul.png']);
  expect(ebookPreviews.every(e=>!Object.hasOwn(e,'url')&&!Object.hasOwn(e,'download'))).toBe(true);
 });
});

