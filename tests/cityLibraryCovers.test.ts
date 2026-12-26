import {readFileSync} from 'node:fs';
import {describe,expect,it} from 'vitest';
import {libraryPreviews} from '../src/cityBonus.ts';
import {libraryFrontCover} from '../src/cityLibraryCovers.ts';

describe('museum library book fronts',()=>{
 it('maps all existing 27 library IDs in exact approved landing cover order',()=>{
  expect(libraryPreviews).toHaveLength(27);
  const paths=libraryPreviews.map(b=>libraryFrontCover(b.id));
  expect(paths).toEqual(Array.from({length:27},(_,i)=>'/lp3-media/library-cover-fronts/'+String(i+1).padStart(2,'0')+'.webp'));
  expect(new Set(paths).size).toBe(27);
  for(const path of paths){
   const data=readFileSync('public'+path);
   expect(data.subarray(8,12).toString()).toBe('WEBP');
   expect(data.length).toBeLessThan(60000);
  }
  expect(libraryFrontCover('not-a-book')).toBeUndefined();
  expect(libraryPreviews.filter(book=>book.reference)).toHaveLength(25);
  expect(libraryPreviews.every(book=>!Object.hasOwn(book,'url')&&!Object.hasOwn(book,'download'))).toBe(true);
 });
});
