// Isolated Railway QA fixture: no production credentials, database, or payment endpoints.
import http from 'node:http';
import {readFile,stat} from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {createReadStream} from 'node:fs';
const root=fileURLToPath(new URL('../dist/',import.meta.url));
const valid='a'.repeat(64),revoked='b'.repeat(64);
const registration={id:'HJ-000000000001',name:'Peserta QA Sintetis',program:'hajj',avatar:'female',email:'qa@example.invalid',phone:'081234567890',status:'approved',access_suspended:false};
const headers={'Cache-Control':'no-store','X-Robots-Tag':'noindex, nofollow','Referrer-Policy':'no-referrer','X-Content-Type-Options':'nosniff'};
const types={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.json':'application/json','.webmanifest':'application/manifest+json','.svg':'image/svg+xml','.png':'image/png','.jpg':'image/jpeg','.jpeg':'image/jpeg','.webp':'image/webp','.woff2':'font/woff2','.mp4':'video/mp4','.mp3':'audio/mpeg','.ogg':'audio/ogg','.glb':'model/gltf-binary','.gltf':'model/gltf+json','.wasm':'application/wasm','.ico':'image/x-icon'};
const server=http.createServer(async(req,res)=>{
 const json=(code,data,more={})=>{res.writeHead(code,{...headers,'Content-Type':'application/json',...more});res.end(JSON.stringify(data));};
 try{
 const url=new URL(req.url,'http://localhost'),p=decodeURIComponent(url.pathname);
 // Public sandbox only: every visitor receives an isolated synthetic registration; no production access.
 const session=true;
 if(p==='/health')return json(200,{ok:true,mode:'lite-public'});
 if(p==='/qa-lite'||p==='/qa-game'){if(req.method!=='GET')return json(405,{error:'GET only'});res.writeHead(303,{...headers,Location:p==='/qa-lite'?'/member-lite.html':'/district.html?board=magic'});return res.end();}
 if(p.startsWith('/api/')){
  if(req.method==='GET'&&p==='/api/registration')return json(200,{registration:session?registration:null});
  if(req.method!=='POST')return json(405,{error:'Metode tidak tersedia pada preview.'});
  if(req.headers.origin!==('https://'+req.headers.host)||!String(req.headers['content-type']).startsWith('application/json'))return json(403,{error:'Asal permintaan tidak valid.'});
  let body='';for await(const chunk of req){body+=chunk;if(Buffer.byteLength(body)>4096)return json(413,{error:'Data terlalu besar.'});}
  let input;try{input=JSON.parse(body);}catch{return json(400,{error:'Data tidak valid.'});}
  if(p==='/api/registration/redeem'){
   if(input.token!==valid)return json(400,{error:input.token===revoked?'Magic link telah dicabut.':'Magic link tidak valid.'});
   return json(200,{registration},{'Set-Cookie':'magic_qa=approved; HttpOnly; Secure; SameSite=Strict; Path=/'});
  }
  if(session&&p==='/api/registration/progress-get')return json(200,{progress:null});
  if(session&&p==='/api/registration/progress-save')return json(200,{progress:{rank:Number(input.rank)||0,snapshot:input.snapshot&&typeof input.snapshot==='object'?input.snapshot:{}}});
  if(session&&p==='/api/threads'&&url.searchParams.get('action')==='status')return json(200,{status:'none',targets:[]});
  if(session&&p==='/api/threads'&&url.searchParams.get('action')==='auto-status')return json(200,{affiliate_ready:true,code_ready:true,coupon_ready:true,parent_ready:true,enabled:false,packages:[]});
  if(session&&p==='/api/threads'&&url.searchParams.get('action')==='bank-content')return json(200,{contents:[]});
  return json(403,{error:'Fitur ini tidak tersedia pada preview sintetis. Tidak ada transaksi asli.'});
 }
 if(!['GET','HEAD'].includes(req.method))return json(405,{error:'Metode tidak tersedia.'});
 if(p==='/'||p==='/district'||(p==='/district.html'&&!url.searchParams.has('board')&&!url.searchParams.has('transfer'))){res.writeHead(302,{...headers,Location:'/district.html?board=magic'});return res.end();}
 if(p==='/member-lite'){res.writeHead(302,{...headers,Location:'/member-lite.html'});return res.end();}
 if(p==='/preview-info'){
 const page='<!doctype html><html lang="id"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>HAJJI · Magic Link QA</title><style>body{max-width:660px;margin:40px auto;padding:20px;font:18px system-ui;background:#faf8f2;color:#24231e}a{display:block;margin:16px 0;padding:14px;background:#dbc080;color:#221b10;border-radius:9px}small{display:block}</style><h1>HAJJI.DIGITAL · Preview Publik LITE</h1><p>Uji mode ringan di HP jadul: game 3D dan member tanpa 3D. Tanpa login atau pembayaran. Hanya data sintetis. Jangan masukkan Magic Link pribadi. Progres lokal terpisah dari situs utama.</p><a href="/qa-lite">Buka member tanpa 3D (akun QA)</a><a href="/qa-game">Buka distrik 3D (akun QA)</a><a href="/index.html?access=1&legacy=1#token='+valid+'">Uji browser lama · tiket aktif</a><a href="/index.html?access=1#token='+valid+'">Uji browser modern · tiket aktif</a><a href="/index.html?access=1&legacy=1#token=invalid">Uji tiket tidak valid</a><a href="/index.html?access=1&legacy=1#token='+revoked+'">Uji tiket dicabut</a><small>Mode browser lama menghilangkan AbortSignal.timeout sebelum modul aplikasi dimuat. Ini bukan emulasi seluruh browser lama.</small></html>';
 res.writeHead(200,{...headers,'Content-Type':types['.html']});return res.end(req.method==='HEAD'?undefined:page);
 }
 // Public preview has no paid-member gate; all APIs are synthetic or blocked.
 if(p==='/bankkonten')return res.writeHead(303,{...headers,Location:'/bankkonten.html'}).end();
 if(p==='/sw.js'){res.writeHead(200,{...headers,'Content-Type':types['.js']});return res.end('self.addEventListener("install",()=>self.skipWaiting());self.addEventListener("activate",e=>e.waitUntil(self.registration.unregister()));');}
 const file=path.resolve(root,'.'+p);
 if(!file.startsWith(path.resolve(root)+path.sep))return json(404,{error:'Not found'});
 const info=await stat(file);if(!info.isFile())return json(404,{error:'Not found'});
 const ext=path.extname(file);
 if(ext==='.html'){let html=await readFile(file,'utf8');const injected='<script>try{if(new URLSearchParams(location.search).get("legacy")==="1"){sessionStorage.setItem("magic_qa_legacy","1");}else if(location.pathname==="/index.html"){sessionStorage.removeItem("magic_qa_legacy");}if(sessionStorage.getItem("magic_qa_legacy")==="1"){Object.defineProperty(AbortSignal,"timeout",{value:undefined,configurable:true});}}catch(e){}</script>';html=html.replace('<head>','<head>'+injected);res.writeHead(200,{...headers,'Content-Type':types[ext]});return res.end(req.method==='HEAD'?undefined:html);}
 res.writeHead(200,{...headers,'Content-Type':types[ext]||'application/octet-stream','Content-Length':info.size});if(req.method==='HEAD')return res.end();createReadStream(file).pipe(res);
 }catch{if(!res.headersSent)res.writeHead(404,headers);res.end();}
});
server.listen(Number(process.env.PORT||8080),'0.0.0.0',()=>console.log('Public LITE QA preview ready'));
