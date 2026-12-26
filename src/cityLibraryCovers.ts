/** Exact front-plane textures cropped from approved AUTOJUALAN landing-page mockups.
 * Reference covers remain curated reference previews, not downloadable publications. */
const FRONT_IDS=['whatsapp','passive-income',...Array.from({length:25},(_,i)=>'ref-'+String(i+1).padStart(2,'0'))];
const FRONT_PATHS=new Map(FRONT_IDS.map((id,i)=>[id,'/lp3-media/library-cover-fronts/'+String(i+1).padStart(2,'0')+'.webp']));
export function libraryFrontCover(id:string):string|undefined{return FRONT_PATHS.get(id);}
