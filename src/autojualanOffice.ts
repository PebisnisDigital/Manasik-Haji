import * as T from 'three';

const w=22,d=4.5, back=-10.95, front=-6.45, z=(back+front)/2, roof=9.2;
export function officeBounds(){
 return new T.Box3(new T.Vector3(-w/2,0,back),new T.Vector3(w/2,roof+.54,front+.14));
}
export const officeGreeting='Selamat Datang di';
export const officeName='AUTOJUALAN';
export const officeTagline='Buat Kolamnya, Hubungkan, Aktifkan, Kami yang Jualan, Anda Dibayar Komisi';
export function createAutojualanOffice(scene:T.Scene){
 const group=new T.Group();group.name='Gedung Perkantoran Autojualan';scene.add(group);
 const m=(color:number,roughness=.78,metalness=0)=>new T.MeshStandardMaterial({color,roughness,metalness});
 const warm=m(0xe4d9c6), ivory=m(0xf4efe4), dark=m(0x222c2f), muted=m(0xad9b77), glass=m(0x344f5b,.31,.12), accent=m(0xc2a167,.56,.18);
 const clear=m(0x415e6b,.36,.08), doorway=m(0x182f37);
 function box(a:number,b:number,c:number,x:number,y:number,p:number,material:T.Material){
  const o=new T.Mesh(new T.BoxGeometry(a,b,c),material);o.position.set(x,y,p);group.add(o);return o;
 }
 // A rectangular 3-storey office with parapet, recessed glazing and a flat canopy.
 box(w,roof,d,0,roof/2,z,warm);
 box(21.9,.42,4.61,0,roof+.21,z,dark);
 box(22.02,.065,4.73,0,roof+.42,z,accent);
 box(22.16,.32,4.64,0,.16,z,muted);
 box(w-.22,.24,.34,0,3.25,front+.015,dark);
 for(const x of [-10.66,-5.46,5.46,10.66]){
  box(.36,roof-.40,.43,x,(roof+.40)/2,front+.024,ivory);
  box(.13,roof-.45,.055,x+.20,(roof+.45)/2,front+.247,accent);
 }
 for(const y of [4.67,7.38]){
  for(const cx of [-8.09,8.09]){
   box(4.66,2.07,.12,cx,y,front+.082,dark);
   for(const dx of [-1.51,0,1.51]){
    const glassPanel=box(1.44,1.91,.056,cx+dx,y,front+.156,glass);
    glassPanel.name='Office glass window';
    box(1.4,.033,.025,cx+dx,y+.30,front+.19,clear);
   }
   box(4.75,.11,.32,cx,y-1.047,front+.115,ivory);
  }
 }
 for(const cx of [-8.10,-4.45,4.45,8.10]){
  box(3.02,2.23,.14,cx,1.55,front+.081,dark);
  for(const dx of [-.73,.73])box(1.39,2.07,.057,cx+dx,1.55,front+.163,glass);
  box(2.92,.044,.026,cx,1.72,front+.20,clear);
 }
 box(3.49,2.9,.19,0,1.56,front+.083,dark);
 for(const x of [-.82,.82])box(1.53,2.67,.046,x,1.56,front+.196,doorway);
 for(const x of [-.18,.18])box(.055,.39,.067,x,1.40,front+.246,accent);
 box(4.48,.19,1.42,0,3.04,front+.53,dark);
 box(4.48,.05,.09,0,3.02,front+1.247,accent);
 for(const x of [-1.99,1.99])box(.095,.39,.14,x,2.79,front+.50,dark);
 // One dedicated sign, low enough to read from the entrance camera and the plaza.
 const sx=10.1,sy=4.32,signY=5.94;
 box(sx+.29,sy+.29,.22,0,signY,front+.18,accent);
 box(sx+.17,sy+.17,.18,0,signY,front+.25,dark);
 const c=document.createElement('canvas');c.width=1152;c.height=492;
 const ctx=c.getContext('2d');
 if(ctx){
  ctx.fillStyle='#192525';ctx.fillRect(0,0,c.width,c.height);
  ctx.strokeStyle='#d7b978';ctx.lineWidth=3;ctx.strokeRect(15,15,1122,462);
  ctx.textAlign='center';ctx.font='600 54px system-ui, sans-serif';ctx.fillStyle='#f6ebd7';ctx.fillText(officeGreeting,576,115,1000);
  ctx.font='900 122px system-ui, sans-serif';ctx.fillStyle='#f0cf88';ctx.fillText(officeName,576,249,1010);
  ctx.strokeStyle='#8c764e';ctx.beginPath();ctx.moveTo(170,291);ctx.lineTo(982,291);ctx.stroke();
  const phraseSplit=officeTagline.indexOf('Kami');
  ctx.font='650 44px system-ui, sans-serif';ctx.fillStyle='#f9f2e7';
  ctx.fillText(officeTagline.slice(0,phraseSplit).trim(),576,364,1020);
  ctx.fillText(officeTagline.slice(phraseSplit),576,423,1035);
  const map=new T.CanvasTexture(c);map.colorSpace=T.SRGBColorSpace;map.anisotropy=4;
  const sign=new T.Mesh(new T.PlaneGeometry(sx,sy),new T.MeshBasicMaterial({map,toneMapped:false}));
  sign.name=officeGreeting+' '+officeName;sign.position.set(0,signY,front+.359);group.add(sign);
 }
 return group;
}
