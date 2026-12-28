/** Only populate this reviewed manifest for exact titles whose file and distribution authorization are verified.
 * No guessed links, generic folders, user-entered URLs, hidden test overrides, or remote lookup. */
export type LibraryDownloadRecord=Readonly<{driveUrl?:string;privatePath?:string;verified:boolean;authorized:boolean}>;
export type LibraryDownloadManifest=Readonly<Record<string,LibraryDownloadRecord|undefined>>;
const verifiedIds=['whatsapp','passive-income',...Array.from({length:25},(_,i)=>'ref-'+String(i+1).padStart(2,'0'))];
export const LIBRARY_DOWNLOADS:LibraryDownloadManifest=Object.freeze(Object.fromEntries(verifiedIds.map(id=>[id,{privatePath:'/api/registration/library-download?book='+id,verified:true,authorized:true}])));
const isKnownBook=(id:string)=>/^(?:whatsapp|passive-income|ref-(?:0[1-9]|1\d|2[0-5]))$/.test(id);
export function resolveLibraryDownload(id:string,records:LibraryDownloadManifest=LIBRARY_DOWNLOADS):string|null{
 if(!isKnownBook(id)||!Object.hasOwn(records,id))return null;
 const record=records[id];
 if(!record||record.verified!==true||record.authorized!==true )return null;
 const expected='/api/registration/library-download?book='+id;
 if(record.privatePath!==undefined)return record.privatePath===expected?expected:null;
 if(typeof record.driveUrl!=='string')return null;
 try{
  const url=new URL(record.driveUrl);
  if(url.protocol!=='https:'||url.hostname!=='drive.google.com'||url.port||url.username||url.password||url.hash)return null;
  const match=/^\/file\/d\/([A-Za-z0-9_-]{10,100})\/(?:view|preview)\/?$/.exec(url.pathname);
  if(!match)return null;
  if([...url.searchParams.keys()].some(key=>key!=='usp'&&key!=='resourcekey'))return null;
  if(url.searchParams.getAll('resourcekey').length>1||url.searchParams.getAll('usp').length>1)return null;
  const key=url.searchParams.get('resourcekey');
  if(key!==null&&!/^[A-Za-z0-9_-]{1,200}$/.test(key))return null;
  return 'https://drive.google.com/file/d/'+match[1]+'/view'+(key?'?resourcekey='+key:'');
 }catch{return null;}
}
export function openLibraryDownload(id:string,open:(url:string,target:string,features:string)=>unknown=(url,target,features)=>window.open(url,target,features),records:LibraryDownloadManifest=LIBRARY_DOWNLOADS):boolean{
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
