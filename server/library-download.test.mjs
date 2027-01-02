import {test} from 'node:test';import assert from 'node:assert/strict';import {libraryDownload} from './library-download.mjs';
const env={VITE_SUPABASE_URL:'https://test.invalid',VITE_SUPABASE_PUBLISHABLE_KEY:'test',HAJJI_TICKET_GATEWAY:'cap'};
function rec(){return {code:0,headers:{},body:null,setHeader(key,value){this.headers[key]=value;return this;},status(code){this.code=code;return this;},json(body){this.body=body;return this;},send(body){this.body=body;return this;},end(){return this;}}}
const req=(book,cookie='manasik_registration='+ 'a'.repeat(64))=>({method:'GET',url:'/api/registration/library-download?book='+book,headers:{cookie}});
test('rejects invalid and missing sessions or other book IDs without fetching',async()=>{for(const r of [req('bogus'),req('ref-10',''),req('ref-10','manasik_registration='+ 'a'.repeat(64)+'; manasik_registration='+ 'b'.repeat(64))]){let calls=0;const res=rec();await libraryDownload(r,res,{env,fetcher:()=>{calls++;throw Error('unexpected');},ip:'test'});assert.ok([403,404].includes(res.code));assert.equal(calls,0);}});
test('free member or revoked session rejected by database',async()=>{const res=rec();await libraryDownload(req('ref-10'),res,{env,ip:'test',fetcher:async(url,options)=>{assert.equal(url,'https://test.invalid/rest/v1/rpc/autojualan_library_pdf');assert.equal(JSON.parse(options.body).book,'ref-10');return Response.json(null);}});assert.equal(res.code,403);});
test('paid-scoped API serves exact attachment, private and no cache',async()=>{for(const [book,size] of [['passive-income',921774],['ref-10',3786988]]){const bytes=Buffer.alloc(size);bytes.write('%PDF-');const res=rec();await libraryDownload(req(book),res,{env,ip:'test',fetcher:async()=>Response.json({size,data:bytes.toString('base64')})});assert.equal(res.code,200);assert.equal(res.headers['Content-Type'],'application/pdf');assert.match(res.headers['Content-Disposition'],/^attachment;/);assert.match(res.headers['Cache-Control'],/private, no-store/);assert.deepEqual(res.body,bytes);}});

test('Vercel route metadata does not interfere with a valid download selector',async()=>{for(const r of [{...req('ref-10',''),url:'/api/registration/library-download?action=library-download&book=ref-10'},{...req('ref-10',''),url:'/api/registration/library-download?action=library-download',query:{action:'library-download',book:'ref-10'}}]){const res=rec();await libraryDownload(r,res,{env});assert.equal(res.code,403);}});

test('private storage redirects only to the exact signed object after gateway authorization',async()=>{const res=rec();const signed='https://test.invalid/storage/v1/object/sign/autojualan-library-private/ref-21.pdf?token=private-token&download=Book.pdf';await libraryDownload(req('ref-21'),res,{env,ip:'test',fetcher:async(url,options)=>{assert.equal(url,'https://test.invalid/functions/v1/autojualan-library-private');assert.equal(JSON.parse(options.body).book,'ref-21');return Response.json({url:signed});}});assert.equal(res.code,302);assert.equal(res.headers.Location,signed);assert.match(res.headers['Cache-Control'],/no-store/);});
test('storage refuses unpaid access and untrusted download redirects',async()=>{for(const fixture of [{status:403,url:null},{status:200,url:'https://evil.invalid/storage/v1/object/sign/autojualan-library-private/ref-21.pdf?token=x&download=x'},{status:200,url:'https://test.invalid/storage/v1/object/sign/autojualan-library-private/ref-20.pdf?token=x&download=x'}]){const res=rec();await libraryDownload(req('ref-21'),res,{env,ip:'test',fetcher:async()=>Response.json({url:fixture.url},{status:fixture.status})});assert.ok([403,503].includes(res.code));assert.equal(res.headers.Location,undefined);}});

import {paidLibraryDownloads} from './library-drive-links.mjs';
import handler from '../api/registration/index.js';
const bookKeys=['whatsapp','passive-income',...Array.from({length:25},(_,i)=>'ref-'+String(i+1).padStart(2,'0'))];
const syntheticLinks=Object.fromEntries(bookKeys.map((id,i)=>[id,'https://drive.google.com/uc?export=download&id=SYNTHETIC_BOOK_'+i]));
const paid={memberAreaAccess:'paid',registration:{status:'approved',access_suspended:false,program:'hajj'}};
const session=['manasik_registration='+'a'.repeat(64)];
test('paid session gets each unique direct Drive download, nonpaid or ambiguous sessions never do',()=>{
 const e={LIBRARY_DRIVE_DOWNLOADS:JSON.stringify(syntheticLinks)};
 assert.deepEqual(paidLibraryDownloads(paid,session,e),syntheticLinks);
 assert.deepEqual(paidLibraryDownloads({...paid,registration:{...paid.registration,program:'umrah'}},session,e),syntheticLinks);
 for(const result of [{registration:null},{memberAreaAccess:'admin',registration:null},{...paid,memberAreaAccess:'affiliate_only'},{...paid,registration:{...paid.registration,status:'pending'}},{...paid,registration:{...paid.registration,status:'reported'}},{...paid,registration:{...paid.registration,program:'affiliate_only'}},{...paid,registration:{...paid.registration,access_suspended:true}}])
   assert.equal(paidLibraryDownloads(result,session,e),null);
 for(const cookies of [[],['manasik_registration=invalid'],[...session,...session]])assert.equal(paidLibraryDownloads(paid,cookies,e),null);
 for(const invalid of [{...syntheticLinks,whatsapp:syntheticLinks['ref-01']},{...syntheticLinks,whatsapp:'https://evil.test/uc?export=download&id=SYNTHETIC_BOOK'},{...syntheticLinks,extra:syntheticLinks.whatsapp},{...syntheticLinks,whatsapp:undefined}])
   assert.equal(paidLibraryDownloads(paid,session,{LIBRARY_DRIVE_DOWNLOADS:JSON.stringify(invalid)}),null);
});
test('actual GET registration response exposes links only with verified paid session and no-cache',async()=>{
 const prev=globalThis.fetch,prior={...process.env};
 Object.assign(process.env,env,{LIBRARY_DRIVE_DOWNLOADS:JSON.stringify(syntheticLinks)});
 try{
  for(const [fixture,cookie,expectLinks] of [[paid,session[0],true],[{...paid,memberAreaAccess:'affiliate_only'},session[0],false],[{...paid,registration:{...paid.registration,access_suspended:true}},session[0],false],[paid,'',false],[paid,session[0]+'; '+session[0],false]]){
   globalThis.fetch=async()=>Response.json({...fixture,libraryDownloads:{bad:'do not leak'}});
   const res=rec();await handler({method:'GET',url:'/api/registration',headers:{cookie,host:'autojualan.biz.id'}},res);
   assert.equal(res.code,200);
   assert.equal(res.headers['Cache-Control'],'no-store');
   assert.deepEqual(res.body.libraryDownloads,expectLinks?syntheticLinks:undefined);
  }
 }finally{globalThis.fetch=prev;for(const k of Object.keys(process.env))if(!(k in prior))delete process.env[k];Object.assign(process.env,prior);}
});
