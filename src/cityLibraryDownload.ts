/** The book IDs are public catalog metadata; exact Drive links arrive only in the paid member bootstrap. */
export type LibraryDownloadRecord=Readonly<{driveUrl?:string;verified:boolean;authorized:boolean}>;
export type LibraryDownloadManifest=Readonly<Record<string,LibraryDownloadRecord|undefined>>;
const verifiedIds=['whatsapp','passive-income',...Array.from({length:25},(_,i)=>'ref-'+String(i+1).padStart(2,'0'))];
export const LIBRARY_DOWNLOADS:LibraryDownloadManifest=Object.freeze(Object.fromEntries(verifiedIds.map(id=>[id,{verified:true,authorized:true}])));
let sessionDownloads:LibraryDownloadManifest=LIBRARY_DOWNLOADS;
const isKnownBook=(id:string)=>/^(?:whatsapp|passive-income|ref-(?:0[1-9]|1\d|2[0-5]))$/.test(id);
function directDriveUrl(raw:unknown):{id:string;url:string}|null{
 if(typeof raw!=='string'||raw.length>320)return null;
 const match=/^https:\/\/drive\.google\.com\/uc\?export=download&id=([A-Za-z0-9_-]{10,100})(?:&resourcekey=([A-Za-z0-9_-]{1,200}))?$/.exec(raw);
 if(!match||match[0]!==raw)return null;
 return {id:match[1],url:raw};
}
export function setLibraryDownloads(value:unknown):boolean{
 sessionDownloads=LIBRARY_DOWNLOADS;
 if(!value||typeof value!=='object'||Array.isArray(value)||Object.keys(value).length!==verifiedIds.length)return false;
 const links=value as Record<string,unknown>,records:Record<string,LibraryDownloadRecord>={},seen=new Set<string>();
 for(const id of verifiedIds){
  if(!Object.hasOwn(links,id))return false;
  const link=directDriveUrl(links[id]);if(!link||seen.has(link.id))return false;
  seen.add(link.id);records[id]={driveUrl:link.url,verified:true,authorized:true};
 }
 sessionDownloads=Object.freeze(records);return true;
}
export function resolveLibraryDownload(id:string,records:LibraryDownloadManifest=sessionDownloads):string|null{
 if(!isKnownBook(id)||!Object.hasOwn(records,id))return null;
 const record=records[id];
 if(!record||record.verified!==true||record.authorized!==true)return null;
 return directDriveUrl(record.driveUrl)?.url??null;
}
export function openLibraryDownload(id:string,open:(url:string,target:string,features:string)=>unknown=(url,target,features)=>window.open(url,target,features),records:LibraryDownloadManifest=sessionDownloads):boolean{
 const url=resolveLibraryDownload(id,records);if(!url)return false;
 open(url,'_blank','noopener,noreferrer');return true;
}
type Point=Readonly<{x:number;z:number}>;
export type LibraryBookFootprint=Readonly<{id:string;box:Readonly<{min:Point;max:Point}>}>;
export const LIBRARY_BOOK_ENTER=.82,LIBRARY_BOOK_EXIT=1.0,LIBRARY_BOOK_SWITCH=.12;
function footprintDistance(pos:Point,book:LibraryBookFootprint):number{
 const dx=Math.max(book.box.min.x-pos.x,0,pos.x-book.box.max.x);
 const dz=Math.max(book.box.min.z-pos.z,0,pos.z-book.box.max.z);
 return Math.hypot(dx,dz);
}
/** World-space horizontal distance from real vitrine footprint, with hysteresis against jitter near adjacent displays. */
export function nearestLibraryBook(pos:Point,books:readonly LibraryBookFootprint[],previous:string|null=null):string|null{
 if(!Number.isFinite(pos.x)||!Number.isFinite(pos.z))return null;
 let best:string|null=null,bestDistance=Infinity,previousDistance=Infinity;
 for(const b of books){
  const distance=footprintDistance(pos,b);
  if(b.id===previous)previousDistance=distance;
  if(distance<bestDistance){bestDistance=distance;best=b.id;}
 }
 if(previous&&previousDistance<=LIBRARY_BOOK_EXIT&&(bestDistance>LIBRARY_BOOK_ENTER||previousDistance-bestDistance<LIBRARY_BOOK_SWITCH))return previous;
 return bestDistance<=LIBRARY_BOOK_ENTER?best:null;
}
