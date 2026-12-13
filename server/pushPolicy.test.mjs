import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import {pushEligibility as eligible} from './pushPolicy.mjs';
const sub={enabled:true,permission:'granted',accountId:'a',marketingConsent:true,transactionConsent:true,memberConsent:true,affiliateConsent:true};
const account={id:'a',verified:true,status:'pending',affiliateActive:false};
test('marketing is blocked on paid membership even with consent',()=>{
 assert.equal(eligible(sub,account,'membership-marketing'),true);
 assert.equal(eligible(sub,{...account,status:'approved'},'membership-marketing'),false);
 assert.equal(eligible(sub,{...account,status:'approved'},'checkout-followup'),false);
 assert.equal(eligible(sub,{...account,status:'reported'},'checkout-followup'),false);
});
test('consent, ownership, status and role fail closed',()=>{
 assert.equal(eligible({...sub,marketingConsent:false},account,'membership-marketing'),false);
 assert.equal(eligible({...sub,enabled:false},account,'transaction'),false);
 assert.equal(eligible({...sub,permission:'denied'},account,'transaction'),false);
 assert.equal(eligible(sub,{...account,id:'b'},'transaction'),false);
 assert.equal(eligible(sub,{...account,verified:false},'transaction'),false);
 assert.equal(eligible(sub,account,'affiliate'),false);
 assert.equal(eligible(sub,{...account,affiliateActive:true},'affiliate'),true);
 assert.equal(eligible(sub,{...account,status:'approved'},'member'),true);
 assert.equal(eligible(sub,account,'member'),false);
 assert.equal(eligible(sub,account,'unknown'),false);
});
test('visitor may receive marketing but never private notifications',()=>{
 const visitor={id:null,status:'visitor'};
 const anonymous={...sub,accountId:null};
 assert.equal(eligible(anonymous,visitor,'membership-marketing'),true);
 for(const category of ['transaction','member','affiliate','checkout-followup'])assert.equal(eligible(anonymous,visitor,category),false);
});
function workerHarness(){
 const handlers={},notifications=[],opened=[];
 const scope='https://hajji.digital/';
 const source=fs.readFileSync(new URL('../tools/pwa-worker.js',import.meta.url),'utf8').replace('__CACHE_NAME__','"test"').replace('__STATIC_ASSETS__','[]').replace('__SHELL_FILES__','[]').replace('__PUBLIC_GAME_PAGES__','[]');
 vm.runInNewContext(source,{URL,Set,self:{registration:{scope,showNotification:async(title,opts)=>notifications.push({title,...opts})},addEventListener:(name,fn)=>handlers[name]=fn,clients:{matchAll:async()=>[],openWindow:async url=>opened.push(url)}}});
 return {handlers,notifications,opened};
}
test('worker renders versioned payload and validates click destination',async()=>{
 const {handlers,notifications,opened}=workerHarness();
 let pending;
 handlers.push({data:{json:()=>({version:1,title:'Akun aktif',body:'Cek akun Anda',url:'/account.html'})},waitUntil:p=>pending=p});
 await pending;
 assert.equal(notifications[0].data.url,'https://hajji.digital/account.html');
 handlers.notificationclick({notification:{close(){},data:{url:'https://evil.example/'}},waitUntil:p=>pending=p});
 await pending;
 assert.equal(opened[0],'https://hajji.digital/');
});
test('worker rejects unsupported payloads and strips unsafe destinations',async()=>{
 const {handlers,notifications}=workerHarness();
 let pending;
 handlers.push({data:{json:()=>({version:9,title:'A',body:'B'})},waitUntil:p=>pending=p});
 assert.equal(notifications.length,0);
 handlers.push({data:{json:()=>({version:1,title:'A',body:'B',url:'/account.html?token=secret'})},waitUntil:p=>pending=p});
 await pending;
 assert.equal(notifications[0].data.url,'https://hajji.digital/');
});
