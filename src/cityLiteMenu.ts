import {logoutButton} from './memberLogout.ts';
import type {CityBusinessView} from './cityBusinessMenu.ts';

type Actions={
 activate:()=>void;
 business:(view:CityBusinessView,title:string)=>void;
 lessons:()=>void;
 library:()=>void;
 manasik:()=>void;
 support:()=>void;
 profile:()=>void;
};
const paths={
 activate:'M13 2 4 14h7l-1 8 10-12h-8z',
 bank:'M6 4h14v15H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2Zm2 0v15m4-10h4m-4 4h3',
 link:'m10 14 4-4m-6 1-2 2a4 4 0 1 0 5 5l2-2m3-3 2-2a4 4 0 1 0-5-5l-2 2',
 promo:'M4 9h4l12-5v15L8 14H4zM8 9v5l2 6H7l-2-6',
 people:'M15 8a4 4 0 1 1-8 0 4 4 0 0 1 8 0ZM3 20v-1a6 5 0 0 1 6-5h4a6 5 0 0 1 6 5v1M18 5q5 3 0 6m2 4q2 1 2 4',
 wallet:'M20 9V7H5a2 2 0 0 1 0-4h12v4M3 5v13a2 2 0 0 0 2 2h15v-4m1-5h-5a2 2 0 0 0 0 5h5z',
 video:'M3 5h18v14H3zm7 4 5 3-5 3z',
 books:'M12 6Q8 3 2 5v14q6-2 10 1 4-3 10-1V5Q16 3 12 6v14',
 cube:'m12 2 9 5v10l-9 5-9-5V7zM3 7l9 5 9-5m-9 5v10',
 user:'M16 8a4 4 0 1 1-8 0 4 4 0 1 1 8 0ZM4 21v-1a8 6 0 0 1 16 0v1',
 chat:'M21 12a9 9 0 0 1-13 8l-5 1 1-5a9 9 0 1 1 17-4ZM8 11h8m-8 4h5'
};
export function renderLiteMenu(host:HTMLElement,actions:Actions){
 host.replaceChildren();
 function section(label:string){
  const group=document.createElement('section'),heading=document.createElement('h2');
  heading.textContent=label;group.append(heading);host.append(group);
  return (name:keyof typeof paths,title:string,action:()=>void)=>{
   const button=document.createElement('button');
   button.type='button';button.id='lite-'+name;button.onclick=action;
   const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');
   svg.setAttribute('viewBox','0 0 24 24');svg.setAttribute('aria-hidden','true');
   const path=document.createElementNS(svg.namespaceURI!,'path');path.setAttribute('d',paths[name]);svg.append(path);
   button.append(svg,title);group.append(button);
  };
 }
 const auto=section('Autojualan');
 auto('activate','Atur Autojualan',actions.activate);
 auto('bank','Bank Konten',()=>actions.business('bankkonten','Bank Konten'));
 const aff=section('Affiliate');
 aff('link','Link Affiliate',()=>actions.business('affiliate','Link Affiliate'));
 aff('promo','Bahan Promosi',()=>actions.business('promosi','Bahan Promosi'));
 aff('people','Jaringan',()=>actions.business('network','Jaringan'));
 aff('wallet','Komisi & Pencairan',()=>actions.business('commission','Komisi & Pencairan'));
 const study=section('Belajar');
 study('video','Kelas AI',actions.lessons);
 study('books','Perpustakaan',actions.library);
 study('cube','Game Manasik 3D',actions.manasik);
 const account=section('Akun');
 account('user','Profil Saya',actions.profile);
 account('chat','Grup WhatsApp',actions.support);
 const logout=logoutButton();logout.id='lite-logout';host.append(logout);
}
