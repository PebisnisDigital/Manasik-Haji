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

export const paidMenuItems=[
 ['menu-profil','Profile'],['menu-karakter','Karakter'],
 ['menu-grafis','Grafis'],['menu-kamera','Kamera'],
 ['menu-volume','Volume'],['menu-logout','Logout']
] as const;
