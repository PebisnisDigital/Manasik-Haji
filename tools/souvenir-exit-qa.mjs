import assert from 'node:assert/strict';
import {chromium} from 'playwright';
import {mkdir,writeFile} from 'node:fs/promises';
const BASE='http://127.0.0.1:4173',report=[],errors=[];
await mkdir('qa-output',{recursive:true});
const browser=await chromium.launch({executablePath:process.env.ADVENTURE_QA_EXECUTABLE||(process.platform==='win32'?'C:/Program Files/Google/Chrome/Application/chrome.exe':undefined),headless:true,args:['--enable-unsafe-swiftshader','--use-angle=swiftshader']});
let ctx,page;
const core=(id,step)=>({version:1,id:'qa-'+id,program:'hajj',avatar:'male',name:'QA Local',step});
const full=Object.fromEntries([['miqat',1],['arrival',1],['ihram',6],['arafah',7],['muzdalifah',8],['aqabah',10],['ifadah',12],['mina',17],['wada',18]].map(([id,step])=>['manasik-hajj-'+id+'-v1',core(id,step)]));
Object.assign(full,{'manasik-tawaf-quest-v1':{version:1,stage:3,laps:7},'manasik-sai-quest-v1':{version:1,stage:3,legs:7},'manasik-tahallul-quest-v1':{version:1,stage:4,avatar:'male',method:'trim',cuts:3},'manasik-city-stars-v1':Array.from({length:12},(_,i)=>i+1)});
async function open(seed={},visit=false){
 ctx=await browser.newContext({viewport:{width:844,height:390},hasTouch:true,isMobile:true,deviceScaleFactor:.65,serviceWorkers:'block'});
 await ctx.route('**/*',route=>new URL(route.request().url()).origin===BASE?route.continue():route.abort());
 await ctx.addInitScript(({seed,visit})=>{if(sessionStorage.getItem('qa-seed'))return;sessionStorage.setItem('qa-seed','1');localStorage.setItem('umroh-graphics-v1','low');for(const [k,v] of Object.entries(seed))localStorage.setItem(k,JSON.stringify(v));if(visit){sessionStorage.setItem('hajji-district-return','demo');sessionStorage.setItem('manasik-city-visit-v1','13');}},{seed,visit});
 page=await ctx.newPage();page.on('pageerror',e=>errors.push(e.message));page.setDefaultTimeout(60000);
}
try{
 await open();await page.goto(BASE+'/oleh-oleh.html?city=1');await page.locator('.roomFallback').waitFor();assert.match(await page.locator('.roomFallback').innerText(),/terkunci/);await ctx.close();report.push('Locked reward room without completion or visit');
 await open();await page.route('**/assets/*.js',r=>r.abort());await page.goto(BASE+'/oleh-oleh.html');await page.locator('#souvenirBootRecovery a').waitFor();assert.match(await page.locator('#souvenirBootRecovery a').getAttribute('href'),/district.html/);await ctx.close();report.push('Static exit remains visible if game module fails');
 await open(full,true);await page.goto(BASE+'/oleh-oleh.html?city=1');await page.locator('#souvenirRoom[data-ready=true]').waitFor();await page.locator('#souvenirExit').waitFor({state:'visible'});assert.equal(await page.locator('#giftDialog').evaluate(e=>e.open),false);
 await page.screenshot({path:'qa-output/souvenir-exit-ready.png'});
 await page.locator('#souvenirExit').click();await page.waitForURL(u=>u.pathname.endsWith('/district.html')&&u.searchParams.get('board')==='demo',{timeout:40000});
 assert.deepEqual(await page.evaluate(()=>JSON.parse(localStorage.getItem('manasik-city-stars-v1'))),full['manasik-city-stars-v1']);
 assert.deepEqual(await page.evaluate(()=>JSON.parse(localStorage.getItem('manasik-hajj-wada-v1'))),full['manasik-hajj-wada-v1']);
 await ctx.close();report.push('Completed local fixture can exit reward dialog to District within 40 seconds, preserving stars and Wada checkpoint');
 assert.deepEqual(errors,[]);await writeFile('qa-output/souvenir-exit-qa.json',JSON.stringify({passed:true,report,scope:'Isolated local fixture; no live member or payments.'},null,2));console.log(report);
}catch(error){if(page&&!page.isClosed())await page.screenshot({path:'qa-output/souvenir-exit-failure.png'}).catch(()=>{});await writeFile('qa-output/souvenir-exit-qa.json',JSON.stringify({passed:false,report,errors,error:String(error)},null,2));throw error;}finally{await browser.close();}
