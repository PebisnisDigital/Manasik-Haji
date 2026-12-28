import {describe,expect,it,vi} from 'vitest';
import {LIBRARY_DOWNLOADS,resolveLibraryDownload,openLibraryDownload,nearestLibraryBook,type LibraryDownloadManifest,type LibraryBookFootprint} from '../src/cityLibraryDownload.ts';
import {libraryBookPlacements,LIBRARY_CASE_WIDTH,LIBRARY_CASE_DEPTH} from '../src/cityLibrary.ts';
const SYNTHETIC='https://drive.google.com/file/d/SYNTHETIC_TEST_FILE/view';
const records:LibraryDownloadManifest={whatsapp:{driveUrl:SYNTHETIC,verified:true,authorized:true}};
describe('exact per-book verified Google Drive access',()=>{
 it('ships zero guessed or unverified file links',()=>{
  expect(Object.keys(LIBRARY_DOWNLOADS)).toEqual(libraryBookPlacements().map(b=>b.id));
  expect(libraryBookPlacements().every(b=>resolveLibraryDownload(b.id)==='/api/registration/library-download?book='+b.id)).toBe(true);
  expect(resolveLibraryDownload('ref-10')).toBe('/api/registration/library-download?book=ref-10');
  const open=vi.fn();expect(openLibraryDownload('not-a-book',open)).toBe(false);expect(open).not.toHaveBeenCalled();
 });
 it('opens only a correctly mapped verified and authorized exact file using opener-safe navigation',()=>{
  const open=vi.fn();expect(resolveLibraryDownload('whatsapp',records)).toBe(SYNTHETIC);
  expect(openLibraryDownload('whatsapp',open,records)).toBe(true);expect(open).toHaveBeenCalledOnce();
  expect(open).toHaveBeenCalledWith(SYNTHETIC,'_blank','noopener,noreferrer');
  expect(openLibraryDownload('passive-income',open,records)).toBe(false);
  expect(resolveLibraryDownload('ref-01',records)).toBeNull();
  expect(resolveLibraryDownload('constructor',records)).toBeNull();
  expect(open).toHaveBeenCalledOnce();
 });
 it('requires both flags, rejects unsafe origins, redirects and non-file paths',()=>{
  for(const flags of [{verified:false,authorized:true},{verified:true,authorized:false},{verified:false,authorized:false}]){
   expect(resolveLibraryDownload('whatsapp',{whatsapp:{driveUrl:SYNTHETIC,...flags}})).toBeNull();
  }
  const bad=['http://drive.google.com/file/d/SYNTHETIC_TEST_FILE/view',
   'https://drive.google.com.evil.example/file/d/SYNTHETIC_TEST_FILE/view',
   'https://evil.example/file/d/SYNTHETIC_TEST_FILE/view',
   'https://example.com@drive.google.com/file/d/SYNTHETIC_TEST_FILE/view',
   'https://drive.google.com:444/file/d/SYNTHETIC_TEST_FILE/view',
   'https://drive.google.com/drive/folders/SYNTHETIC_TEST_FILE',
   'https://drive.google.com/open?id=SYNTHETIC_TEST_FILE',
   'https://drive.google.com/file/d/SYNTHETIC_TEST_FILE/view?continue=https://evil.example',
   'https://drive.google.com/file/d/SYNTHETIC_TEST_FILE/view?resourcekey=https://evil.example',
   'https://drive.google.com/file/d/SYNTHETIC_TEST_FILE/view?resourcekey=x&resourcekey=y',
   'https://drive.google.com/file/d/SYNTHETIC_TEST_FILE/view#x','javascript:alert(1)','/file/d/SYNTHETIC_TEST_FILE/view'];
  for(const driveUrl of bad)expect(resolveLibraryDownload('whatsapp',{whatsapp:{driveUrl,verified:true,authorized:true}})).toBeNull();
  expect(resolveLibraryDownload('ref-01',{'ref-01':{driveUrl:SYNTHETIC.replace('/view','/preview?usp=sharing&resourcekey=0-a_bc'),verified:true,authorized:true}})).toBe(SYNTHETIC+'?resourcekey=0-a_bc');
 });
});
describe('walkable library interaction proximity',()=>{
 const footprint=(id:string,x:number,z:number):LibraryBookFootprint=>({id,box:{min:{x:x-.4,z:z-.4},max:{x:x+.4,z:z+.4}}});
 const books=[footprint('whatsapp',0,0),footprint('passive-income',1.64,0)];
 it('enters only in near range and exits hysteresis cleanly',()=>{
  expect(nearestLibraryBook({x:0,z:1.21},books)).toBe('whatsapp');
  expect(nearestLibraryBook({x:0,z:1.25},books)).toBeNull();
  expect(nearestLibraryBook({x:0,z:1.25},books,'whatsapp')).toBe('whatsapp');
  expect(nearestLibraryBook({x:0,z:1.41},books,'whatsapp')).toBeNull();
  expect(nearestLibraryBook({x:0,z:1.25},books,null)).toBeNull();
  expect(nearestLibraryBook({x:0,z:1.21},books,null)).toBe('whatsapp');
  expect(nearestLibraryBook({x:NaN,z:0},books,'whatsapp')).toBeNull();
 });
 it('retains previous when almost tied, switches at real approach to next book without crossing identity',()=>{
  expect(nearestLibraryBook({x:.85,z:0},books,'whatsapp')).toBe('whatsapp');
  expect(nearestLibraryBook({x:.91,z:0},books,'whatsapp')).toBe('passive-income');
  expect(nearestLibraryBook({x:.79,z:0},books,'passive-income')).toBe('passive-income');
  expect(nearestLibraryBook({x:.70,z:0},books,'passive-income')).toBe('whatsapp');
  expect(nearestLibraryBook({x:10,z:10},books,'passive-income')).toBeNull();
 });
 it('selects each exact display ID and none in the central walking lane',()=>{
  const gallery=libraryBookPlacements().map(b=>({id:b.id,box:{min:{x:b.x-LIBRARY_CASE_WIDTH/2,z:b.z-LIBRARY_CASE_DEPTH/2},max:{x:b.x+LIBRARY_CASE_WIDTH/2,z:b.z+LIBRARY_CASE_DEPTH/2}}}));
  for(const p of libraryBookPlacements()){
   expect(nearestLibraryBook({x:p.x-.78*Math.sign(p.x),z:p.z},gallery)).toBe(p.id);
  }
  expect(nearestLibraryBook({x:0,z:0},gallery)).toBeNull();
  expect(nearestLibraryBook({x:0,z:6},gallery)).toBeNull();
 });
});
