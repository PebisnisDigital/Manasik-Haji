import {describe,expect,it,vi} from 'vitest';
import {LIBRARY_DOWNLOADS,resolveLibraryDownload,openLibraryDownload,setLibraryDownloads,nearestLibraryBook,type LibraryDownloadManifest,type LibraryBookFootprint} from '../src/cityLibraryDownload.ts';
import {libraryBookPlacements,LIBRARY_CASE_WIDTH,LIBRARY_CASE_DEPTH} from '../src/cityLibrary.ts';
const SYNTHETIC='https://drive.google.com/uc?export=download&id=SYNTHETIC_TEST_FILE';
const records:LibraryDownloadManifest={whatsapp:{driveUrl:SYNTHETIC,verified:true,authorized:true}};
describe('exact per-book Google Drive access from the paid member bootstrap',()=>{
 it('ships no download URLs in the client bundle, validates all 27 exact session links',()=>{
  setLibraryDownloads(null);
  const ids=libraryBookPlacements().map(b=>b.id);
  expect(Object.keys(LIBRARY_DOWNLOADS)).toEqual(ids);
  expect(ids.every(id=>resolveLibraryDownload(id)===null)).toBe(true);
  const links=Object.fromEntries(ids.map((id,i)=>[id,SYNTHETIC+'_'+i]));
  expect(setLibraryDownloads(links)).toBe(true);
  for(const id of ids){const spy=vi.fn();expect(openLibraryDownload(id,spy)).toBe(true);expect(spy).toHaveBeenCalledWith(links[id],'_blank','noopener,noreferrer');}
  expect(setLibraryDownloads({...links,whatsapp:links['ref-01']})).toBe(false);
  expect(resolveLibraryDownload('whatsapp')).toBeNull();
  expect(setLibraryDownloads({...links,'ref-10':'https://evil.example/file'})).toBe(false);
  expect(resolveLibraryDownload('ref-10')).toBeNull();
  expect(setLibraryDownloads({...links,extra:SYNTHETIC})).toBe(false);
  const missing={...links};delete missing.whatsapp;
  expect(setLibraryDownloads(missing)).toBe(false);
  expect(setLibraryDownloads(links)).toBe(true);expect(setLibraryDownloads(null)).toBe(false);
  const open=vi.fn();expect(openLibraryDownload('not-a-book',open)).toBe(false);expect(open).not.toHaveBeenCalled();
 });
 it('opens the exact direct URL using opener-safe navigation, never the private API',()=>{
  const open=vi.fn();expect(resolveLibraryDownload('whatsapp',records)).toBe(SYNTHETIC);
  expect(openLibraryDownload('whatsapp',open,records)).toBe(true);expect(open).toHaveBeenCalledOnce();
  expect(open).toHaveBeenCalledWith(SYNTHETIC,'_blank','noopener,noreferrer');
  expect(openLibraryDownload('passive-income',open,records)).toBe(false);
  expect(resolveLibraryDownload('ref-01',records)).toBeNull();
  expect(resolveLibraryDownload('constructor',records)).toBeNull();
  expect(open).toHaveBeenCalledOnce();
 });
 it('rejects unsafe origins, ambiguous parameters and folder/view links',()=>{
  for(const flags of [{verified:false,authorized:true},{verified:true,authorized:false},{verified:false,authorized:false}])
   expect(resolveLibraryDownload('whatsapp',{whatsapp:{driveUrl:SYNTHETIC,...flags}})).toBeNull();
  const bad=[
   SYNTHETIC.replace('https:','http:'),SYNTHETIC.replace('google.com','google.com.evil.test'),
   SYNTHETIC.replace('drive.google.com','drive.google.com:444'),
   SYNTHETIC.replace('drive.google.com','example.test@drive.google.com'),SYNTHETIC+'&redirect=https://evil.test',
   SYNTHETIC+'&id=ANOTHER_TEST_FILE',SYNTHETIC+'&export=view',SYNTHETIC+'&resourcekey=https://evil.test',
   SYNTHETIC+'&resourcekey=x&resourcekey=y',SYNTHETIC+'#bad',
   'https://drive.google.com/file/d/SYNTHETIC_TEST_FILE/view','https://drive.google.com/drive/folders/SYNTHETIC_TEST_FILE',
   '/api/registration/library-download?book=whatsapp','javascript:alert(1)'
  ];
  for(const driveUrl of bad)expect(resolveLibraryDownload('whatsapp',{whatsapp:{driveUrl,verified:true,authorized:true}})).toBeNull();
  expect(resolveLibraryDownload('ref-01',{'ref-01':{driveUrl:SYNTHETIC+'&resourcekey=0-a_bc',verified:true,authorized:true}})).toBe(SYNTHETIC+'&resourcekey=0-a_bc');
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
