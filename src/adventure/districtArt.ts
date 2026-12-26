import * as THREE from 'three';
/** AUTOJUALAN's flat district art direction. Natural skies, foliage, skin and
 * semantic statuses remain intact; yellow is reserved for navigation/reward. */
export const DISTRICT_ART=Object.freeze({
 ink:0x0a0a0a, charcoal:0x303237, slate:0x55585e, gray:0xc6c6c6,
 paving:0xe8e8e8, wall:0xffffff, yellow:0xffea00, leaf:0x628c62,
 glass:0x555c65, sky:0xdce8f1, fog:0xe2e9ee,
});

/** Canvas-backed world signs stay legible and matte, without gold gradients. */
export function drawDistrictNamePlate(ctx:CanvasRenderingContext2D,name:string,subtitle?:string){
 const w=ctx.canvas.width,h=ctx.canvas.height;
 ctx.clearRect(0,0,w,h);ctx.beginPath();ctx.roundRect(3,3,w-6,h-6,Math.min(12,h*.16));
 ctx.fillStyle='#ffffff';ctx.fill();ctx.lineWidth=Math.max(3,w/128);ctx.strokeStyle='#0a0a0a';ctx.stroke();
 ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillStyle='#0a0a0a';
 const fit=(text:string,size:number,weight:number,y:number)=>{ctx.font=weight+' '+size+'px system-ui,sans-serif';while(ctx.measureText(text).width>w-22&&size>12){size--;ctx.font=weight+' '+size+'px system-ui,sans-serif';}ctx.fillText(text,w/2,y,w-18);};
 fit(name,Math.round(h*(subtitle?.36:.48)),750,h*(subtitle?.34:.5));
 if(subtitle){ctx.fillStyle='#55585e';fit(subtitle,Math.round(h*.22),650,h*.73);}
}

// The existing VAT poses, scale, skin colours, wardrobe and hair remain the
// authoritative character model. A scoped three-band lighting treatment gives
// District the flat cartoon look without a second rig, texture or draw call.
const shaded=new WeakSet<THREE.Material>();
export function styleDistrictCharacters(root:THREE.Object3D){
 root.traverse(object=>{
  if(!(object instanceof THREE.Mesh)||!object.name.startsWith('crowd-lod')||!(object.material instanceof THREE.MeshLambertMaterial))return;
  const material=object.material;if(shaded.has(material))return;shaded.add(material);
  const base=material.onBeforeCompile.bind(material),key=material.customProgramCacheKey.bind(material);
  material.onBeforeCompile=(shader,renderer)=>{
   base(shader,renderer);
   shader.fragmentShader=shader.fragmentShader.replace('#include <opaque_fragment>',`
    // Relight the original per-pose skin/cloth colour in clean, matte bands.
    float districtShade=dot(outgoingLight,vec3(.2126,.7152,.0722))/max(.001,dot(diffuseColor.rgb,vec3(.2126,.7152,.0722)));
    outgoingLight=diffuseColor.rgb*(districtShade<.48?.47:districtShade<.83?.72:1.0);
    #include <opaque_fragment>`);
  };
  material.customProgramCacheKey=()=>key()+'-district-cartoon-v1';material.dithering=false;material.toneMapped=false;material.needsUpdate=true;
 });
}
