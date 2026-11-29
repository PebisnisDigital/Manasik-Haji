import {mountCharacterMenu} from '../characterMenu.ts';
import {journeyAvatar} from '../frontSettings.ts';
import * as THREE from 'three';
import { createAdventureFeel } from './feel.js';
import { createAdventureVisuals } from './visuals.js';
import { createAvatarUpgrade } from './avatarUpgrade.js';
const avatars=createAvatarUpgrade(THREE);
const visuals=createAdventureVisuals(THREE);
const feel=createAdventureFeel(THREE);
// Level 06: ihram haji preparation + Mina navigation. An educational, fictional route, not a real itinerary.
const $=id=>document.getElementById(id),KEY='manasik-mina-quest-v1',PREV='manasik-tahallul-quest-v1';
const params=new URLSearchParams(location.search),demo=params.has('demo');
function previousDone(){try{const p=JSON.parse(localStorage.getItem(PREV)||'null');return p?.version===1&&p.stage===4;}catch{return false;}}
if(!previousDone()&&!demo){location.replace('./adventure-map.html');throw new Error('Level 05 completion required');}
const GOALS=[
 {map:'makkah',x:-21,z:5,label:'Temui pembimbing',hint:'Cari pembimbing di halaman penginapan.',action:'Bicara'},
 {map:'makkah',x:-8,z:-6,label:'Persiapan ihram haji',hint:'Datangi area persiapan di penginapan.',action:'Persiapan'},
 {map:'makkah',x:10,z:6,label:'Cari ketua rombongan',hint:'Temukan koordinator rombongan A07.',action:'Temui ketua'},
 {map:'makkah',x:25,z:4,label:'Naik bus menuju Mina',hint:'Dekati bus rombongan hijau.',action:'Naik bus'},
 {map:'mina',x:-33,z:10,label:'Pos kedatangan Mina',hint:'Temui petugas saat tiba di kawasan tenda.',action:'Tanya petugas'},
 {map:'mina',x:-28,z:-13,label:'Temukan peta sektor',hint:'Cari papan peta kawasan Mina.',action:'Buka peta'},
 {map:'mina',x:15,z:-14,label:'Cari Tenda A07',hint:'Navigasi ke sektor A07, baris ketiga.',action:'Periksa tenda'},
 {map:'mina',x:21,z:-14,label:'Temui pembimbing tenda',hint:'Lapor kepada pembimbing dekat tenda A07.',action:'Lapor'},
 {map:'mina',x:21,z:-14,label:'Misi Mina selesai',hint:'Beristirahat dan siapkan tahap berikutnya.',action:''}
];
const initial={version:1,stage:0,avatar:'male',ticket:false},state={...initial};
let px=-34,pz=13,camYaw=Math.PI*.65,heading=0,scene,renderer,camera,player,beacon,guide,worldGroup,ground,showNpc=[];
let raf=0,last=0,active=false,transfer=false,toastUntil=0,voice=false,ambience=null,ambGain=null,bus=null;
const keys=new Set(),joy={pointer:null,x:0,y:0},look={pointer:null,x:0},cameraGoal=new THREE.Vector3(),lookAt=new THREE.Vector3(),matCache=new Map();
const box=(x,y,z)=>new THREE.BoxGeometry(x,y,z),sphere=(radius=1)=>new THREE.SphereGeometry(radius,10,8);
function material(color,glow=0){const key=color+'|'+glow;if(!matCache.has(key))matCache.set(key,new THREE.MeshStandardMaterial({color,roughness:.82,metalness:.04,emissive:color,emissiveIntensity:glow}));return matCache.get(key);}
function shape(geo,color,x,y,z,parent=worldGroup,glow=0){const o=new THREE.Mesh(geo,material(color,glow));o.position.set(x,y,z);o.castShadow=false;o.receiveShadow=true;parent.add(o);return o;}
function makePerson(parent,robe=0xf6f1e7,headwear=false){const group=new THREE.Group();parent.add(group);shape(new THREE.CylinderGeometry(.32,.49,1.45,9),robe,0,1.1,0,group);shape(sphere(.24),0x9c7458,0,2.07,0,group);for(const x of [-.19,.19])shape(new THREE.CylinderGeometry(.13,.15,.58,7),0xddd8ce,x,.32,0,group);if(headwear){shape(new THREE.ConeGeometry(.51,.95,10),robe,0,2.12,0,group);}else{shape(new THREE.SphereGeometry(.265,10,7,0,Math.PI*2,0,Math.PI*.48),0xf8f7ed,0,2.16,0,group);}return group;}
function makeSign(title,x,y,z,size=3.5,rot=0,background='#1d5b46'){const cv=document.createElement('canvas');cv.width=512;cv.height=192;const ctx=cv.getContext('2d');ctx.fillStyle=background;ctx.fillRect(0,0,512,192);ctx.strokeStyle='#efd18a';ctx.lineWidth=12;ctx.strokeRect(9,9,494,174);ctx.fillStyle='#f7edce';ctx.font='bold 67px Arial';ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillText(title,256,94,490);const tex=new THREE.CanvasTexture(cv);tex.colorSpace=THREE.SRGBColorSpace;const m=new THREE.Mesh(new THREE.PlaneGeometry(size,size*.375),new THREE.MeshBasicMaterial({map:tex,transparent:true,side:THREE.DoubleSide}));m.position.set(x,y,z);m.rotation.y=rot;worldGroup.add(m);return m;}
function tent(x,z,sector,highlight=false){shape(box(8.1,3.2,6.5),highlight?0xf2ecd9:0xf0ebe0,x,1.62,z);const roof=shape(new THREE.ConeGeometry(5.15,3.0,4),0xf5f3e7,x,4.55,z);roof.rotation.y=Math.PI/4;roof.scale.set(1,.88,.85);shape(box(1.8,2.3,.12),highlight?0x3c9675:0x698d7e,x,1.18,z+3.29);shape(box(8.3,.24,.22),highlight?0xe5be6a:0xb6b2a0,x,3.25,z+3.2);makeSign(sector,x,3.32,z+3.41,2.6,0,highlight?'#226b4c':'#556964');if(highlight){const ring=shape(new THREE.RingGeometry(4.7,4.9,48),0xe8c77d,x,.09,z);ring.rotation.x=-Math.PI/2;}}
function mountain(x,z,w,h,color){const mesh=shape(new THREE.ConeGeometry(w,h,7),color,x,h*.42,z);mesh.rotation.y=.5;}
function minacamp(){scene.background=new THREE.Color(0xc5cfbf);scene.fog=new THREE.Fog(0xc5cfbf,65,155);const road=shape(box(96,.12,67),0xbcb6ab,0,-.06,0);for(let j=-30;j<=30;j+=12){const stripe=shape(box(95,.035,.18),0xf3ead7,0,.025,j);stripe.material.transparent=false;}
for(const x of [-21,-9,3,15,27])for(const z of [-20,-8,4,16]){const sector=x===15&&z===-20?'A07':String.fromCharCode(65+Math.abs(Math.floor((x+21)/12))%3)+String(1+Math.floor((z+20)/12)).padStart(2,'0');tent(x,z,sector,sector==='A07');}
for(let i=-4;i<=4;i++){const x=i*12;for(const z of [-31,30]){shape(new THREE.CylinderGeometry(.44,.55,6,9),0xdfd4bf,x,3,z);shape(new THREE.SphereGeometry(.8,10,8),0xffeac0,x,6.2,z,worldGroup,.4);}}
shape(box(3.4,.6,1.2),0x3b6755,-28,2.7,-13);makeSign('PETA SEKTOR',-28,4,-12.45,5);
makePerson(worldGroup,0x407b6b,true).position.set(-33,0,10);
makePerson(worldGroup,0x517f6b,true).position.set(21,0,-14);
shape(box(7,1.1,2.2),0x768a74,-39,.55,11);
mountain(-65,68,33,29,0x9a8b75);mountain(58,66,45,37,0x9b8f79);mountain(-72,-66,44,42,0xaba089);mountain(58,-71,40,32,0x9e9179);
for(let i=0;i<48;i++){const z=(((i*13.27)%57)-27),x=(((i*17.13)%85)-42);if(Math.abs(x-15)<6&&Math.abs(z+14)<5)continue;const v=makePerson(worldGroup,i%5===0?0xc0c3b3:0xf1eee4,i%4===0);v.position.set(x,0,z);showNpc.push({mesh:v,seed:i,speed:(i%3+1)*.19,base:z});}
}
function makkahtown(){scene.background=new THREE.Color(0xb9c8b4);scene.fog=new THREE.Fog(0xb9c8b4,68,145);shape(box(95,.15,80),0xd2c8b6,0,-.06,0);for(let i=-6;i<=6;i++){const x=i*8.5;shape(box(7,10+(i%3)*3,8),i%2?0xe3d4bc:0xd2c5ad,x,5+(i%3)*1.5,-27);shape(box(7,6,8),0xe3dac8,x,3,31);}
for(let i=-3;i<=3;i++){shape(new THREE.CylinderGeometry(.52,.56,7,10),0xefdfc5,i*12,3.5,-16);shape(new THREE.SphereGeometry(.7,10,8),0xffe1b6,i*12,7.4,-16,worldGroup,.55);}
shape(box(10,.8,6),0x4c7865,-8,.4,-6);shape(box(7,2.4,.5),0x3c6e5a,-8,2.0,-9);makeSign('PERSIAPAN IHRAM',-8,3.7,-8.7,8);
shape(box(11,3.4,1.5),0x35594a,-21,1.7,-14);makeSign('HOTEL',-21,4.7,-12.9,4);
makePerson(worldGroup,0x45826d,true).position.set(-21,0,5);
makePerson(worldGroup,0x517864,true).position.set(10,0,6);
bus=new THREE.Group();bus.position.set(25,0,4);worldGroup.add(bus);shape(box(4.1,3.7,10.8),0xf1f1e7,0,2.27,0,bus);shape(box(4.3,1.05,10.95),0x45816a,0,2.25,0,bus);shape(box(4.21,1.02,9.1),0x547e81,0,3.15,0,bus);for(const x of [-2.03,2.03])for(const z of [-3.3,3.3]){const wheel=shape(new THREE.CylinderGeometry(.78,.78,.37,14),0x222c2a,x,1.0,z,bus);wheel.rotation.z=Math.PI/2;shape(new THREE.CylinderGeometry(.43,.43,.39,14),0xa5aca7,x,1,z,bus).rotation.z=Math.PI/2;}shape(box(3.1,1.05,.13),0x426f68,0,3.3,-5.47,bus);makeSign('A07',0,4.3,5.55,2.5,Math.PI);
for(let i=0;i<15;i++){const c=makePerson(worldGroup,i%2?0xf0e8d9:0xe4e4d9,i%5===0);c.position.set(-15+i*2.4+Math.sin(i)*1.7,0,17+i%3*2.2);showNpc.push({mesh:c,seed:i,speed:.18+(i%3)*.1,base:c.position.z});}
}
function marker(){beacon=new THREE.Group();worldGroup.add(beacon);shape(new THREE.CylinderGeometry(.14,.24,1.9,12),0xf0bf5c,0,1.55,0,beacon,.55);shape(new THREE.OctahedronGeometry(.51),0xffd77f,0,2.86,0,beacon,.75);const light=new THREE.PointLight(0xffd07b,4,8);light.position.y=2.7;beacon.add(light);}
function buildWorld(){showNpc=[];const old=worldGroup;if(old){scene.remove(old);old.traverse(item=>{if(item.geometry)item.geometry.dispose();if(item.material?.map)item.material.map.dispose();});}
worldGroup=new THREE.Group();scene.add(worldGroup);worldGroup.add(new THREE.HemisphereLight(0xf6fff7,0x756556,2.8));const sun=new THREE.DirectionalLight(0xffefcf,3.4);sun.position.set(-35,55,24);worldGroup.add(sun);
if(GOALS[state.stage].map==='mina')minacamp();else makkahtown();
player=makePerson(worldGroup,state.avatar==='female'?0x608a75:0xf9f2e9,state.avatar==='female');
player.position.set(px,0,pz);
marker();refresh();}
function init(){renderer=new THREE.WebGLRenderer({canvas:$('world'),antialias:true,powerPreference:'high-performance'});renderer.setPixelRatio(Math.min(1.4,devicePixelRatio||1));renderer.outputColorSpace=THREE.SRGBColorSpace;renderer.toneMapping=THREE.ACESFilmicToneMapping;renderer.toneMappingExposure=1.4;scene=new THREE.Scene();camera=new THREE.PerspectiveCamera(64,1,.09,220);buildWorld();fit();window.addEventListener('resize',fit);controls();requestAnimationFrame(frame);}
function fit(){const w=Math.max(1,innerWidth),h=Math.max(1,innerHeight);camera.aspect=w/h;camera.updateProjectionMatrix();renderer.setSize(w,h,false);}
function save(){try{localStorage.setItem(KEY,JSON.stringify(state));}catch{}}
function load(){try{const p=JSON.parse(localStorage.getItem(KEY)||'null');if(!p||p.version!==1||!Number.isInteger(p.stage)||p.stage<0||p.stage>8||!['male','female'].includes(p.avatar))return;state.stage=p.stage;state.avatar=p.avatar;state.ticket=!!p.ticket;const target=GOALS[state.stage];if(state.stage<4){px=state.stage===0?-34:state.stage===1?-20:state.stage===2?-8:10;pz=state.stage===0?13:state.stage===1?5:state.stage===2?-6:6;}else{px=state.stage===4?-39:state.stage===5?-33:state.stage===6?-28:state.stage===7?15:21;pz=state.stage===4?10:state.stage===5?10:state.stage===6?-13:-14;}camYaw=state.stage<4?Math.PI/2:Math.PI*.48;}catch{}}
function say(line){$('caption').textContent=line;if(voice&&'speechSynthesis' in window){try{speechSynthesis.cancel();const u=new SpeechSynthesisUtterance(line);u.lang='id-ID';u.rate=.94;u.volume=.7;speechSynthesis.speak(u);}catch{}}}
function toast(message,sec=2){$('toast').textContent=message;$('toast').hidden=false;toastUntil=performance.now()+sec*1000;}
function refresh(){const mission=GOALS[state.stage];$('title').textContent=mission.label;$('hint').textContent=mission.hint;$('phase').textContent=state.stage<4?'MAKKAH · 8 DZULHIJJAH':'MINA · TARWIYAH';$('progress').textContent=Math.min(8,state.stage)+'/8';$('fill').style.width=Math.min(100,state.stage*12.5)+'%';$('targetName').textContent=mission.label.toUpperCase();const near=Math.hypot(px-mission.x,pz-mission.z)<3.5;$('action').hidden=!active||!near||state.stage>=8;$('action').textContent=mission.action;if(beacon)beacon.visible=state.stage<8;}
function nextStage(){if(state.stage>=8)return;state.stage++;save();refresh();}
function begin(){$('intro').hidden=true;$('menuPanel').hidden=true;$('helpPanel').hidden=true;active=state.stage<8;refresh();say(GOALS[state.stage].hint);if(state.stage===8){$('finishPanel').hidden=false;active=false;}}
function pause(){if(transfer||state.stage>=8)return;active=false;$('menuPanel').hidden=false;$('checkpoint').textContent='Checkpoint misi '+Math.min(8,state.stage)+'/8 • '+GOALS[state.stage].map.toUpperCase();refresh();}
function reset(){if(!confirm('Mulai ulang Level 06 dari awal?'))return;state.stage=0;state.ticket=false;px=-34;pz=13;camYaw=Math.PI*.65;save();active=false;$('finishPanel').hidden=true;$('menuPanel').hidden=true;$('intro').hidden=false;buildWorld();}
function busTravel(){active=false;transfer=true;$('travel').hidden=false;$('travelText').textContent='Rombongan A07 berangkat dari Makkah menuju Mina.';nextStage();setTimeout(()=>{px=-39;pz=10;camYaw=Math.PI/2;buildWorld();transfer=false;$('travel').hidden=true;active=true;toast('TIBA DI MINA',3);say('Kamu tiba di kawasan tenda Mina. Cari petugas rombongan.');refresh();},3600);}
function action(){if(!active||transfer||state.stage>=8)return;const m=GOALS[state.stage];if(Math.hypot(px-m.x,pz-m.z)>=3.5)return;const s=state.stage;
if(s===0){nextStage();toast('PANDUAN DIDAPAT');say('Pada hari Tarwiyah jemaah tamattu menyiapkan ihram haji di tempat tinggal di Makkah. Ikuti panduan penyelenggara.');}
else if(s===1){active=false;$('ihramPanel').hidden=false;refresh();}
else if(s===2){active=false;$('groupPanel').hidden=false;refresh();}
else if(s===3){busTravel();}
else if(s===4){nextStage();toast('CARI SEKTOR A07');say('Periksa peta lokasi. Tenda rombongan berada di sektor A07, baris ketiga.');}
else if(s===5){active=false;$('sectorPanel').hidden=false;refresh();}
else if(s===6){nextStage();toast('TENDA A07 DITEMUKAN');say('Tenda A07 sudah ditemukan. Sekarang lapor kepada pembimbing tenda.');}
else if(s===7){nextStage();active=false;$('finishPanel').hidden=false;toast('LEVEL 06 TUNTAS',3);say('Rombongan dan tenda ditemukan. Sekarang beristirahat dan ikuti arahan pembimbing menuju Arafah.');}refresh();}
function ihramDone(){if(state.stage!==1)return;$('ihramPanel').hidden=true;nextStage();active=true;toast('PERSIAPAN TERCATAT');say('Temukan koordinator rombongan A07 untuk menuju bus.');refresh();}
function chooseGroup(code){if(state.stage!==2)return;if(code!=='A07'){toast('COBA CARI ROMBONGAN A07');return;}state.ticket=true;$('groupPanel').hidden=true;nextStage();active=true;toast('ROMBONGAN A07');say('Bus hijau rombongan A07 siap. Datangi pintu bus.');refresh();}
function chooseSector(code){if(state.stage!==5)return;if(code!=='A07'){toast('BUKAN SEKTOR A07');return;}$('sectorPanel').hidden=true;nextStage();active=true;toast('PETUNJUK SEKTOR A07');say('Cari tenda bertanda A07 di baris ketiga. Ikuti penanda emas.');refresh();}
function motion(dt,now){if(!active)return;const f=Number(keys.has('KeyW')||keys.has('ArrowUp'))-Number(keys.has('KeyS')||keys.has('ArrowDown'))-joy.y,side=Number(keys.has('KeyD')||keys.has('ArrowRight'))-Number(keys.has('KeyA')||keys.has('ArrowLeft'))+joy.x,len=Math.hypot(f,side);if(len<.09)return;const speed=keys.has('ShiftLeft')||keys.has('ShiftRight')?8.1:5.8;const dx=(Math.sin(camYaw)*f+Math.cos(camYaw)*side)/Math.max(1,len),dz=(Math.cos(camYaw)*f-Math.sin(camYaw)*side)/Math.max(1,len);
const minacamp=GOALS[state.stage].map==='mina';let x=Math.max(minacamp?-42:-38,Math.min(minacamp?41:37,px+dx*speed*dt)),z=Math.max(minacamp?-31:-22,Math.min(minacamp?30:24,pz+dz*speed*dt));
if(minacamp){for(const tx of [-21,-9,3,15,27])for(const tz of [-20,-8,4,16]){const bx=4.5,bz=3.7,vx=x-tx,vz=z-tz;if(Math.abs(vx)<bx&&Math.abs(vz)<bz){const penX=bx-Math.abs(vx),penZ=bz-Math.abs(vz);if(penX<penZ)x=tx+Math.sign(vx||1)*bx;else z=tz+Math.sign(vz||1)*bz;}}}
else{if(x>22&&x<28&&z>-1&&z<9&&state.stage<3){x=22;}}
for(const item of showNpc){const ddx=x-item.mesh.position.x,ddz=z-item.mesh.position.z,d=Math.hypot(ddx,ddz);if(d>.005&&d<.79){x+=ddx/d*(.79-d)*.6;z+=ddz/d*(.79-d)*.6;}}
px=x;pz=z;heading=Math.atan2(dx,dz);player.rotation.y+=Math.atan2(Math.sin(heading-player.rotation.y),Math.cos(heading-player.rotation.y))*Math.min(1,dt*11);player.position.set(px,Math.sin(now*.013)*.047,pz);refresh();}
function frame(now){const dt=Math.min(.05,(now-(last||now))/1000);last=now;if(renderer&&!document.hidden){motion(dt,now);for(const v of showNpc){const speed=v.speed||.18;v.mesh.position.z+=Math.sin(v.seed*13)*speed*dt;if(v.mesh.position.z>27)v.mesh.position.z=-27;if(v.mesh.position.z< -27)v.mesh.position.z=27;v.mesh.rotation.y=Math.sin(v.seed*3)*.5;}const m=GOALS[state.stage];beacon.position.set(m.x,.12+Math.sin(now*.003)*.18,m.z);beacon.rotation.y=now*.0008;cameraGoal.set(px-Math.sin(camYaw)*9.1,6.1,pz-Math.cos(camYaw)*9.1);camera.position.lerp(cameraGoal,Math.min(1,dt*5));lookAt.set(px,1.4,pz);camera.lookAt(lookAt);avatars.update({player,sex:state.avatar,active,dt,now,npcs:showNpc});feel.update({scene,renderer,camera,player,dt,now,active,aiming:false});visuals.update({scene,root:worldGroup,player,mode:GOALS[state.stage].map,now});renderer.render(scene,camera);if(!$('toast').hidden&&now>toastUntil)$('toast').hidden=true;
const bound=GOALS[state.stage].map==='mina'?43:40;$('minPlayer').setAttribute('cx',String(100+px/bound*81));$('minPlayer').setAttribute('cy',String(100-pz/35*81));$('minTarget').setAttribute('cx',String(100+m.x/bound*81));$('minTarget').setAttribute('cy',String(100-m.z/35*81));if(active&&state.stage<8)refresh();}raf=requestAnimationFrame(frame);}
function controls(){const el=$('joystick'),knob=$('knob'),canvas=$('world');function jmove(e){if(e.pointerId!==joy.pointer)return;const rect=el.getBoundingClientRect(),r=rect.width*.36;let x=(e.clientX-(rect.left+rect.width/2))/r,y=(e.clientY-(rect.top+rect.height/2))/r;const mag=Math.hypot(x,y);if(mag>1){x/=mag;y/=mag;}joy.x=x;joy.y=y;knob.style.left=(50+x*35)+'%';knob.style.top=(50+y*35)+'%';}el.addEventListener('pointerdown',e=>{if(joy.pointer!==null)return;joy.pointer=e.pointerId;el.setPointerCapture(e.pointerId);jmove(e);});el.addEventListener('pointermove',jmove);function jend(e){if(e.pointerId!==joy.pointer)return;joy.pointer=null;joy.x=joy.y=0;knob.style.left='50%';knob.style.top='50%';}for(const ev of ['pointerup','pointercancel','lostpointercapture'])el.addEventListener(ev,jend);
canvas.addEventListener('pointerdown',e=>{if(look.pointer!==null)return;look.pointer=e.pointerId;look.x=e.clientX;canvas.setPointerCapture(e.pointerId);});canvas.addEventListener('pointermove',e=>{if(e.pointerId!==look.pointer)return;camYaw-=(e.clientX-look.x)*.004;look.x=e.clientX;});for(const ev of ['pointerup','pointercancel','lostpointercapture'])canvas.addEventListener(ev,e=>{if(e.pointerId===look.pointer)look.pointer=null;});
addEventListener('keydown',e=>{if(['ArrowUp','ArrowDown','ArrowLeft','ArrowRight','Space'].includes(e.code))e.preventDefault();if(e.code==='KeyE'&&!e.repeat)action();if(e.code==='Escape'&&active)pause();keys.add(e.code);});addEventListener('keyup',e=>keys.delete(e.code));addEventListener('blur',()=>{keys.clear();joy.x=joy.y=0;});document.addEventListener('visibilitychange',()=>{if(document.hidden){active=false;keys.clear();}else if(!transfer&&['intro','menuPanel','helpPanel','ihramPanel','groupPanel','sectorPanel','finishPanel'].every(id=>$(id).hidden))active=true;});}
$('start').onclick=begin;$('resume').onclick=begin;$('menu').onclick=pause;$('action').onclick=action;$('reset').onclick=reset;$('replay').onclick=reset;$('guide').onclick=()=>{active=false;$('helpPanel').hidden=false;};$('closeGuide').onclick=begin;$('camera').onclick=()=>{camYaw=heading;};
$('ihramDone').onclick=ihramDone;$('groupA').onclick=()=>chooseGroup('A07');$('groupB').onclick=()=>chooseGroup('B02');$('groupC').onclick=()=>chooseGroup('C04');$('sectorA').onclick=()=>chooseSector('A07');$('sectorB').onclick=()=>chooseSector('B01');$('sectorC').onclick=()=>chooseSector('C03');$('closeGroup').onclick=()=>{$('groupPanel').hidden=true;begin();};$('closeSector').onclick=()=>{$('sectorPanel').hidden=true;begin();};$('closeIhram').onclick=()=>{$('ihramPanel').hidden=true;begin();};
$('avatar').onchange=e=>{if(state.stage!==0)return;state.avatar=e.target.value;save();if(player&&worldGroup){worldGroup.remove(player);player=makePerson(worldGroup,state.avatar==='female'?0x608a75:0xf9f2e9,state.avatar==='female');player.position.set(px,0,pz);}};
$('voice').onclick=()=>{voice=!voice;$('voice').textContent=voice?'Suara ON':'Suara OFF';say(GOALS[state.stage].hint);};
load();state.avatar=journeyAvatar(state.avatar);$('avatar').value=state.avatar;refresh();try{init();if(state.stage===8){$('intro').hidden=true;$('finishPanel').hidden=false;}}catch(err){const block=document.createElement('div');block.className='error';block.textContent='Dunia 3D tidak bisa dibuka. Coba browser dengan WebGL aktif.';document.body.append(block);console.error(err);}

let characterWasActive=false;mountCharacterMenu($('menu'),{getAvatar:()=>state.avatar,program:'hajj',canOpen:()=>active,onOpen:()=>{characterWasActive=active;active=false;},onClose:()=>{active=characterWasActive;}});
