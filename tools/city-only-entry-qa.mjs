import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import { chromium } from 'playwright';
import {spawn} from 'node:child_process';
const origin='http://127.0.0.1:4189';
const server=spawn(process.execPath,['node_modules/vite/bin/vite.js','--host','127.0.0.1','--port','4189','--strictPort'],{stdio:'pipe'});
let browser;
const runtime=await import('@sparticuz/chromium').then(m=>m.default).catch(()=>null);
try{
 await new Promise((resolve,reject)=>{const t=setTimeout(()=>reject(Error('Vite timeout')),30000);server.stdout.on('data',c=>{if(String(c).includes('Local:')){clearTimeout(t);resolve()}});server.once('exit',()=>reject(Error('Vite exited')));});
 browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||'/usr/bin/chromium',headless:true,args:[...(runtime?.args??['--use-angle=swiftshader']),'--no-sandbox','--enable-unsafe-swiftshader']});
 for(const width of (process.env.QA_WIDTH?[Number(process.env.QA_WIDTH)]:[390,1366])){
  const page=await browser.newPage({viewport:{width,height:820}});
  await page.addInitScript(()=>{
   window.spoken=[];
   Object.defineProperty(window,'speechSynthesis',{value:{
    getVoices:()=>[{localService:true,lang:'id-ID'}],
    speak:utterance=>window.spoken.push(utterance.text),cancel:()=>{}
   }});
   window.SpeechSynthesisUtterance=class{constructor(text){this.text=text;}};
  });
  page.setDefaultTimeout(90000);
  page.on('pageerror',e=>console.log('PAGE ERROR',e.message));
  page.on('console',m=>{if(m.type()==='error')console.log('CONSOLE',m.text())});
  await page.route('**/member-city-assets/approved-engine.mjs*',route=>route.fulfill({contentType:'text/javascript',body:readFileSync('public/member-city-assets/approved-engine.mjs')}));
  await page.route('**/api/**',async route=>{
   const url=new URL(route.request().url()),a=url.searchParams.get('action');
   if(url.pathname==='/api/registration')return route.fulfill({json:{memberAreaAccess:'paid',registration:{id:'HJ-123456789ABC',status:'approved',program:'hajj',avatar:'female',access_suspended:false}}});
   if(url.pathname==='/api/registration/affiliate')return route.fulfill({json:{affiliate:{member_id:'HJ-123456789ABC',member_name:'Uji',eligible:true,enabled:true,code:'TEST',coupon_code:'TEST',parent_coupon_code:'PROMO',parent_coupons:[{code:'PROMO',kind:'percent',value:10,discount:10000}]}}});
   if(a==='status')return route.fulfill({json:width===390?{status:'none'}:{platform:'whatsapp',status:'connected',accountId:'fake-wa'}});
   if(a==='auto-status')return route.fulfill({json:{affiliate_ready:width!==390,enabled:true,packages:[]} });
   return route.fulfill({status:404,json:{}});
  });
  await page.goto(origin+'/member-city.html'+(width===390?'':'?mode=praktis'));
  await page.waitForFunction(()=>document.querySelector('#city-canvas')?.dataset.sceneMode==='continuous'||document.querySelector('#city-access-title')?.textContent==='Kota 3D belum bisa dimuat',{},{timeout:90000});
  assert.equal(await page.locator('#city-canvas').getAttribute('data-scene-mode'),'continuous');
  assert.equal(await page.locator('#city-app').isVisible(),true);
  assert.equal(await page.locator('#mh').count(),0);
  assert.equal(await page.locator('#practical').isHidden(),true);
  const guide=page.locator('#city-guide');
  await guide.locator('.cg-go').waitFor({state:'visible'});
  assert.equal(await guide.locator('.cg-go').textContent(),width===390?'Atur kode dan kupon':'Tinjau jadwal');
  const box=await guide.locator('#cg-card').boundingBox(),menu=await page.locator('#city-menu').boundingBox();
  assert.ok(box.height<=165&&box.x+box.width<menu.x&&box.y<menu.y+menu.height);
  console.log('Guide '+width+'px',box);
  if(process.env.QA_OUTPUT)await page.screenshot({path:process.env.QA_OUTPUT+'/'+width+'.png'});
  await guide.locator('.cg-listen').click();
  assert.match(await page.evaluate(()=>window.spoken[0]),width===390?/Selamat datang/:/WhatsApp terhubung/);
  await guide.locator('.cg-go').click();
  const panel=page.locator('#city-dialog');
  await panel.locator('.cg-mute').click();
  assert.equal(await page.evaluate(()=>localStorage.getItem('autojualan:mission-voice-muted')),'1');
  if(width===390){
   await panel.locator('.autoCodeForm').waitFor({state:'visible'});
   if(process.env.QA_OUTPUT)await page.screenshot({path:process.env.QA_OUTPUT+'/kode.png'});
  }else await panel.getByText('Jadwal Autojualan',{exact:true}).waitFor({state:'visible'});
  await page.locator('#dialog-close').click();
  await guide.locator('.cg-hide').click();
  assert.equal(await guide.locator('.cg-launch').isVisible(),true);
  if(width===390&&process.env.QA_OUTPUT)await page.screenshot({path:process.env.QA_OUTPUT+'/lewati.png'});
  await guide.locator('.cg-launch').click();
  assert.equal(await page.evaluate(()=>window.spoken.length),1);
  await page.locator('#city-menu').click();
  assert.equal(await page.locator('#home-link').count(),0);
  await page.locator('#menu-grafis').click();
  assert.equal(await page.locator('#graphics-quality').isVisible(),true);
  assert.equal(await page.locator('#mode-button').count(),0);
  assert.equal(await page.getByText('Member area ringan',{exact:true}).count(),0);
  await page.locator('#dialog-back').click();
  await page.locator('#menu-profil').click();
  assert.equal(await page.getByText('Buka tanpa 3D',{exact:true}).count(),0);
  await page.close(); console.log('PASS '+width+'px: direct 3D, guide, narration, activation, graphics and single entry');
 }
}finally{await browser?.close();server.kill();}
