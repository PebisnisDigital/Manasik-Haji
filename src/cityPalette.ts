import type * as THREE from 'three';
import type { CityClockTower, CityLocalTime, CityWorld } from './cityEngine.ts';

// AUTOJUALAN canonical brand (same vivid accent as admin). Keep the recovered,
// hash-verified renderer unchanged: only explicitly identified scene paints
// and its own procedural sign canvases are recolored, not geometry or artwork.
const WHITE = '#ffffff', BLACK = '#0a0a0a', ACCENT = '#ffea00';
const GREY = '#d8d8d8', LIGHT = '#f2f2f2', MID = '#a3a3a3';
const worldPaints: Record<string,string> = {
  // Broad ground and paving: no orange/gold pavements.
  '#ca854d':'#c6c6c6','#ffc18e':'#dedede','#f8b27d':'#e8e8e8','#ffc994':'#ececec','#ffd1a2':'#d8d8d8',
  '#ba8058':'#bebebe','#bd8057':'#bdbdbd','#d1c8b4':'#bdbdbd','#d7d5ca':'#dddddd','#f6efdc':WHITE,
  '#494c50':'#303237','#f7e3c2':LIGHT,'#f3c49a':'#d6d6d6','#754521':'#4b4b4b',
  // White plaster, charcoal trim and neutral roof details.
  '#fff8e7':WHITE,'#ffe2b9':LIGHT,'#fff2d9':WHITE,'#fff9e8':WHITE,'#654125':'#303030','#5e4632':'#343434',
  '#211e1c':BLACK,'#242629':'#202224','#45474c':'#45474c','#d46d21':'#525252','#ce973a':'#686868',
  '#d4a84d':GREY,'#edc864':GREY,'#cf8e64':GREY,'#8fbf9d':GREY,'#aebcd4':GREY,'#e0a6a0':GREY,
  '#f2874c':GREY,'#6ec8ea':LIGHT,'#a99ce3':GREY,'#86c991':LIGHT,'#e7a85c':GREY,'#df8da4':LIGHT,'#90b6d6':GREY,
  '#eea543':GREY,'#f2a539':GREY,'#ffc397':LIGHT,'#e58820':MID,
  '#6e4526':'#303030','#c5813b':'#707070','#4a4036':'#303030',
  // Existing paint is shared by large fascia/frames; make those neutral.
  // The existing small door path arrows keep the brand accent.
  '#ffcf00':WHITE,'#ffe300':ACCENT,'#ffdb00':ACCENT,'#887d73':'#777777',
};
const interiorPaints: Record<string,string> = {
  '#ffe5b9':LIGHT,'#ffebc6':WHITE,'#ffdbad':'#e6e6e6','#e4aa58':GREY,
  '#ffd518':ACCENT,'#fff4df':WHITE,'#f0dec1':GREY,'#fdebd0':WHITE,
  '#211c19':BLACK,'#302729':'#252525','#38313a':'#383838',
  '#9e6334':'#808080','#6c2734':'#303030','#9e3f43':'#555555','#92273e':'#333333',
  '#7a2336':'#3b3b3b','#a73b49':'#555555','#66545c':'#696969','#f9ac4b':GREY,
  '#ffd886':ACCENT,'#e8b04a':GREY,'#f0c54a':GREY,
};
const towerPaints: Record<string,string> = {
  '#ffe6a7':WHITE,'#e4c27c':LIGHT,'#b48b45':'#b7b7b7','#925d34':'#424242',
  '#25252a':'#202020','#ffcf16':ACCENT,
};
const labelPaints: Record<string,string> = {
  '#ffdc13':WHITE,'#ffce17':WHITE,'#ffd518':WHITE,'#ffdf35':'#eeeeee','#ffdc34':WHITE,
  '#ffe75e':'#eeeeee','#fff0a4':WHITE,'#fff2cc':WHITE,'#fff4df':WHITE,'#fff5df':WHITE,
  '#fff7e4':WHITE,'#eee4d9':'#dddddd','#e5d9c5':'#c6c6c6','#ffdb18':WHITE,'#ffcf16':ACCENT,
  '#302729':'#252525','#211e1c':'#181818','#211c19':'#181818','#29232a':'#242424','#6c625a':'#666666',
};

// Precise matching avoids recoloring humans, sky, trees and provider-specific
// WhatsApp / Instagram signage; original logo and lesson images stay untouched.
export function cityBrandPaint(hex: string, area: 'world'|'interior'|'tower'): string {
  const shades = area === 'world' ? worldPaints : area === 'interior' ? interiorPaints : towerPaints;
  return shades[hex.toLowerCase()] ?? hex;
}

function rgbHex(value: string):number { return Number.parseInt(value.slice(1),16); }
const labelLut = new Map(Object.entries(labelPaints).map(([from,to])=>[rgbHex(from),rgbHex(to)]));

// Only the renderer's own CanvasTextures are transformed, never loaded bitmap
// photos/logos. Canvas text is preserved including all letter positions.
export function recolorCityLabel(data:Uint8ClampedArray):boolean {
  let changed=false;
  for(let i=0;i<data.length;i+=4){
    if(!data[i+3])continue;
    const next=labelLut.get((data[i]<<16)|(data[i+1]<<8)|data[i+2]);
    if(next===undefined)continue;
    data[i]=(next>>16)&255;data[i+1]=(next>>8)&255;data[i+2]=next&255;changed=true;
  }
  return changed;
}

type PaintedMaterial = THREE.Material & {color?:THREE.Color;map?:THREE.Texture|null};
function materials(root:THREE.Object3D):Set<PaintedMaterial> {
  const all=new Set<PaintedMaterial>();
  root.traverse(object=>{
    const material=(object as THREE.Mesh).material;
    if(material)for(const m of Array.isArray(material)?material:[material])all.add(m as PaintedMaterial);
  });
  return all;
}
function tintLabel(texture:THREE.Texture):void {
  const image=texture.image;
  if(typeof HTMLCanvasElement==='undefined'||!(image instanceof HTMLCanvasElement))return;
  const ctx=image.getContext('2d');
  if(!ctx||!image.width||!image.height)return;
  try{
    const pixels=ctx.getImageData(0,0,image.width,image.height);
    if(recolorCityLabel(pixels.data)){ctx.putImageData(pixels,0,0);texture.needsUpdate=true;}
  }catch{ /* Leave any non-readable texture unchanged, never break gameplay. */ }
}

export function applyCityPalette(scene:THREE.Scene,world:CityWorld,tower:CityClockTower,interiors:Iterable<{group:THREE.Group}>,localTime:CityLocalTime) {
  const labels=new WeakSet<THREE.Texture>();
  const markerMaterials:PaintedMaterial[]=[];
  const apply=(root:THREE.Object3D|undefined,area:'world'|'interior'|'tower')=>{
    if(!root)return;
    for(const material of materials(root)){
      if(material.map){
        if(!labels.has(material.map)){labels.add(material.map);tintLabel(material.map);}
        continue;
      }
      if(!material.color)continue;
      const old='#'+material.color.getHexString().toLowerCase();
      if(area==='world'&&(old==='#887d73'||old==='#ffdb00'||old==='#4bd14f'))markerMaterials.push(material);
      const next=cityBrandPaint(old,area);
      if(next!==old)material.color.set(next);
    }
  };
  apply(scene.getObjectByName('Kawasan Pelatihan AUTOJUALAN'),'world');
  const towerGroup=scene.getObjectByName('city-clock-tower');
  apply(towerGroup,'tower');
  for(const room of interiors)apply(room.group,'interior');

  // Time-of-day sky, fog, shadows and light intensities remain live. A neutral
  // light chroma prevents the monochrome architecture appearing metallic beige.
  const rig=scene.getObjectByName('Local-clock light rig');
  const neutralizeLight=()=>rig?.traverse(object=>{
    const light=object as THREE.Light & {groundColor?:THREE.Color};
    if(!light.isLight)return;
    for(const color of [light.color,light.groundColor])if(color){const value=Math.max(color.r,color.g,color.b);color.setRGB(value,value,value);}
  });
  const oldTimeUpdate=localTime.update.bind(localTime);
  localTime.update=(...args)=>{oldTimeUpdate(...args);neutralizeLight();};
  neutralizeLight();

  // The original setHouseState remains authoritative for collisions and doors.
  // Its small floor marker repaints only after the exact existing state update.
  const oldState=world.setHouseState.bind(world);
  world.setHouseState=(id,state)=>{
    oldState(id,state);
    for(const material of markerMaterials){
      const color=material.color;
      if(!color)continue;
      const old='#'+color.getHexString().toLowerCase(),next=cityBrandPaint(old,'world');
      if(old!==next)color.set(next);
    }
  };
  // Numeric clocks redraw once per minute; keep original time/rotation logic
  // and recolor just their shared canvas when the engine actually changes it.
  const clocks=new Set<THREE.Texture>();
  towerGroup?.traverse(object=>{
    if(!object.name.startsWith('numeric-clock-'))return;
    const material=(object as THREE.Mesh).material as PaintedMaterial|undefined;
    if(material?.map)clocks.add(material.map);
  });
  const oldUpdate=tower.update.bind(tower);
  tower.update=(date)=>{
    const prior=towerGroup?.userData.localTime;
    oldUpdate(date);
    if(prior!==towerGroup?.userData.localTime)for(const texture of clocks)tintLabel(texture);
  };
  return (group:THREE.Group)=>apply(group,'interior');
}
