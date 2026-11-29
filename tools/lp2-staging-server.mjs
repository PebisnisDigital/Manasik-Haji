// Railway staging only. No production API, credentials, game files or database.
import http from 'node:http';
import {readFile,stat} from 'node:fs/promises';
import {createReadStream} from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
const root=fileURLToPath(new URL('../public/',import.meta.url));
const mock=fileURLToPath(new URL('./lp2-staging-checkout.js',import.meta.url));
const types={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.svg':'image/svg+xml','.png':'image/png','.jpg':'image/jpeg','.jpeg':'image/jpeg','.webp':'image/webp','.woff2':'font/woff2','.mp4':'video/mp4','.ico':'image/x-icon'};
const base={'Cache-Control':'no-store','X-Robots-Tag':'noindex, nofollow','X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer'};
const server=http.createServer(async(req,res)=>{
 try{
 const url=new URL(req.url||'/','http://localhost');
 const pathname=decodeURIComponent(url.pathname);
 if(!['GET','HEAD'].includes(req.method)){res.writeHead(405,{...base,Allow:'GET, HEAD'}).end();return;}
 if(pathname==='/health'){res.writeHead(200,{...base,'Content-Type':'text/plain'}).end('ok');return;}
 if(pathname==='/lp2/'){res.writeHead(307,{...base,Location:'/lp2'+url.search}).end();return;}
 if(pathname==='/'||pathname.toLowerCase()==='/lp2'||pathname==='/landing-v2.html'){
 const page=(await readFile(path.join(root,'landing-v2.html'),'utf8')).replace('<body>','<body><div class="staging-banner" role="note">STAGING RAILWAY · PREVIEW · BUKAN PEMBAYARAN ASLI</div>').replace('</head>','<link rel="stylesheet" href="/lp2-media/staging.css"></head>');
 res.writeHead(200,{...base,'Content-Type':types['.html']});res.end(req.method==='HEAD'?undefined:page);return;
 }
 if(pathname==='/lp2-media/staging.css'){res.writeHead(200,{...base,'Content-Type':types['.css']});res.end(req.method==='HEAD'?undefined:'.staging-banner{background:#24231e;color:#fff;text-align:center;font:700 11px/1.4 system-ui;padding:7px 12px;letter-spacing:.06em}');return;}
 if(pathname==='/lp2-media/checkout.js'){res.writeHead(200,{...base,'Content-Type':types['.js']});res.end(req.method==='HEAD'?undefined:await readFile(mock));return;}
 if(!pathname.startsWith('/lp2-media/')){res.writeHead(404,base).end('Not found');return;}
 const file=path.resolve(root,'.'+pathname),media=path.resolve(root,'lp2-media')+path.sep;
 if(!file.startsWith(media)||!types[path.extname(file)]){res.writeHead(404,base).end();return;}
 const info=await stat(file);if(!info.isFile()){res.writeHead(404,base).end();return;}
 const headers={...base,'Content-Type':types[path.extname(file)],'Accept-Ranges':'bytes'};
 const range=req.headers.range?.match(/^bytes=(\d+)-(\d*)$/);
 if(range){const start=Number(range[1]),end=range[2]?Math.min(Number(range[2]),info.size-1):info.size-1;if(start>end||start>=info.size){res.writeHead(416,{...base,'Content-Range':'bytes */'+info.size}).end();return;}res.writeHead(206,{...headers,'Content-Length':end-start+1,'Content-Range':'bytes '+start+'-'+end+'/'+info.size});if(req.method==='HEAD')res.end();else createReadStream(file,{start,end}).pipe(res);return;}
 res.writeHead(200,{...headers,'Content-Length':info.size});if(req.method==='HEAD')res.end();else createReadStream(file).pipe(res);
 }catch{if(!res.headersSent)res.writeHead(404,base);res.end();}
});
server.listen(Number(process.env.PORT||8080),'0.0.0.0',()=>console.log('HAJJI LP2 staging server ready'));
