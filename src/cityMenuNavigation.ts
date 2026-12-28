// Only panels opened from MENU return to it. World interactions close normally.
export function cityMenuNavigation(){
 let trigger:string|null=null;
 return {
  enter(id:string){trigger=id;},
  clear(){trigger=null;},
  inSubmenu(){return trigger!==null;},
  takeParent(){const id=trigger;trigger=null;return id;}
 };
}

// Preserve the original member shortcuts and order, then add direct access
// to the actions that previously required entering a building or profile.
export const paidMenuItems=[
 ['menu-profil','Profil'],['menu-affiliate','Affiliate'],
 ['menu-jaringan','Jaringan'],['menu-komisi','Komisi'],
 ['menu-kamera','Kamera'],['menu-grafis','Grafis'],
 ['menu-volume','Volume'],['menu-bank-konten','Bank Konten'],
 ['menu-autojualan','Autojualan'],['menu-support','Grup WA'],
 ['menu-misi','Misi & Gedung'],['menu-karakter','Karakter']
] as const;
