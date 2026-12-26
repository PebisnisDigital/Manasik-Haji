/**
 * Deterministic visual-engine extraction from Teh Vini's approved review.
 * Usage: node tools/recover-city-engine.mjs /path/to/recovered-logomenu/assets
 * Never publish the old demo shell; real entitlement and activation live in the
 * typed member application outside this static renderer.
 */
import { readFileSync, writeFileSync, copyFileSync, readdirSync, mkdirSync } from 'node:fs';
import { resolve, join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHash } from 'node:crypto';
import { spawnSync } from 'node:child_process';
const root=resolve(dirname(fileURLToPath(import.meta.url)),'..');
const input=process.argv[2];if(!input)throw new Error('Supply approved bundle assets directory');
const dir=resolve(input),src=join(dir,'city-flat-logomenu-preview-8a3425045588.js');
const whole=readFileSync(src);
const sha=(bytes)=>createHash('sha256').update(bytes).digest('hex');
if(sha(whole)!=='20979548057b40faa6d841f64b3ecdd7292cc84890236a7f07fb1e8d386bb4a2')throw new Error('Approved source hash mismatch');
const source=whole.toString('utf8');
const one=(marker)=>{const i=source.indexOf(marker);if(i<0||source.indexOf(marker,i+marker.length)>=0)throw new Error('Missing/ambiguous source boundary: '+marker);return i;};
const rd=one('var rd=[{id:`office`,number:`01`');
const od=one('function od(e,t,n,i)');
const shell=one('var cd=rd,ld=ad()');
if(!(rd<od&&od<shell))throw new Error('Unexpected recovered module order');
const removed=source.slice(rd,od);
if(!removed.includes('function ad()')||!removed.includes('advance:i')||!removed.includes('function id(e)'))throw new Error('Unexpected demo progression boundary');
let visual=source.slice(0,rd)+source.slice(od,shell);
const substitutions = [
  ['PILIH PETUGAS  •  MODE DEMO','PILIH PETUGAS',1],
  ['Pratinjau ruang`','Daftar bonus`',1],
  ['Demo Perpustakaan','Perpustakaan',1],
  ['Pratinjau gerbang','Panduan pelatihan',1],
  ['Demo Manasik 3D','Manasik 3D',1],
  ['Pratinjau ruangan','Panduan belajar',2],
  ['Materi belum terhubung','Buka daftar materi',1],
  ['Demo Rumah ','Materi Rumah ',1],
  ['PRATINJAU • MATERI BELUM TERHUBUNG','BUKA DAFTAR MATERI',1],
  ['Pratinjau akses permainan','Akses permainan',1],
  ['Mulai Game Manasik Haji (demo)','Mulai Game Manasik Haji',1],
  ['Demo Studio ','Materi Studio ',1],
];
for(const [from,to,count] of substitutions){const actual=visual.split(from).length-1;if(actual!==count)throw new Error('Unexpected visual label count '+from+' '+actual);visual=visual.split(from).join(to);}
if(visual.includes('localStorage')||visual.includes('function ad()')||visual.includes('ld.advance')||visual.includes('var cd=rd'))throw new Error('Demo shell or progress was not removed');
const exportsLine='\nexport {Bu as createCityWorld,Vu as createClockTower,Yu as createLocalTime,nd as createCityPlayer,sd as createCityInterior,ed as makeAvatar,An as Scene,Du as WebGLRenderer,zo as PerspectiveCamera,q as Vector3,Gn as Box3,Do as HemisphereLight,Ho as DirectionalLight,St as MathUtils,Pe as SRGBColorSpace};\n';
const output='/* AUTOJUALAN approved visual engine recovery. Original reviewed bundle SHA-256: '+sha(whole)+'. three.js MIT notice: THREE-LICENSE.txt. No member authorization or demo progress. */\n'+visual+exportsLine;
const check=spawnSync(process.execPath,['--check','--input-type=module'],{input:output,encoding:'utf8'});if(check.status!==0)throw new Error(check.stderr);
const out=join(root,'public/member-city-assets');mkdirSync(out,{recursive:true});
writeFileSync(join(out,'approved-engine.mjs'),output);
const assetNames=readdirSync(dir).filter(n=>/^(?:kelas-ai-0[1-8]-.*\.webp|autojualan-.*\.webp|favicon-.*\.png)$/.test(n));
if(assetNames.length!==10||assetNames.filter(n=>n.startsWith('kelas-ai-')).length!==8)throw new Error('Approved artwork set is incomplete');
for(const name of assetNames)copyFileSync(join(dir,name),join(out,name));
copyFileSync(join(root,'node_modules/three/LICENSE'),join(out,'THREE-LICENSE.txt'));
copyFileSync(join(root,'LICENSE'),join(out,'PROJECT-LICENSE.txt'));
const css=readdirSync(dir).filter(n=>n.endsWith('.css'));if(css.length!==1)throw new Error('Ambiguous review stylesheet');
copyFileSync(join(dir,css[0]),join(out,'city.css'));
const evidence={approvedSha256:sha(whole),engineSha256:sha(output),assets:[...assetNames,'city.css'].map(name=>({name,sha256:sha(readFileSync(join(out,name)))})),removedDemoBytes:Buffer.byteLength(removed),removedDemoShellBytes:whole.byteLength-Buffer.byteLength(source.slice(0,shell)),substitutions:substitutions.map(([from,to,count])=>({from,to,count}))};
writeFileSync(join(out,'recovery-evidence.json'),JSON.stringify(evidence,null,2)+'\n');
console.log(JSON.stringify(evidence,null,2));
