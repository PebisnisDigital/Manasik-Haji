import assert from 'node:assert/strict';
import {chromium} from 'playwright';
import {createServer} from 'vite';

// Exercise account changes without a WebGL scene or live credentials.
const server=await createServer({server:{host:'127.0.0.1',port:4191,strictPort:true}});
let browser;
try{
 await server.listen();
 browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||'/usr/bin/chromium',args:['--no-sandbox']});
 const page=await browser.newPage({viewport:{width:320,height:568},hasTouch:true});
 await page.route('**/fixture',route=>route.fulfill({contentType:'text/html',body:'<!doctype html><main><div id="city-world">Kota</div></main><dialog id="city-dialog"></dialog>'}));
 await page.goto('http://127.0.0.1:4191/fixture');
 await page.evaluate(async()=>{
  const {mountCityGuide}=await import('/src/cityGuide.ts');
  await import('/src/cityMember.css');
  window.spoken=[];
  window.voices=[];
  Object.defineProperty(window,'speechSynthesis',{value:{
   getVoices:()=>window.voices,
   speak:u=>window.spoken.push(u.text),cancel:()=>{}
  }});
  window.SpeechSynthesisUtterance=class{constructor(text){this.text=text;}};
  window.panel=document.querySelector('dialog');
  window.mount=memberId=>mountCityGuide(document.querySelector('main'),{
   memberId,
   activate:()=>{window.guide.panel(true,window.panel);window.panel.showModal();},
   visit:view=>window.destination=view,
   retry:()=>window.retried=true
  });
  window.guide=window.mount('test-account');
  window.change=stage=>window.guide.update({stage,codesReady:stage!=='codes',connected:false,campaignApproved:false,published:0,total:0},false);
  window.change('codes');
 });
 const click=selector=>page.locator(selector).click({timeout:5000});
 const current=()=>page.locator('.cg-index').textContent();
 const session=await page.context().newCDPSession(page);
 const swipe=async direction=>{
  const b=await page.locator('.cg-go').boundingBox();
  const send=(type,x)=>session.send('Input.dispatchTouchEvent',{type,touchPoints:type==='touchEnd'?[]:[{x,y:b.y+b.height/2}]});
  const x=b.x+b.width/2;
  await send('touchStart',x+direction*44);
  await send('touchMove',x);
  await send('touchMove',x-direction*44);
  await send('touchEnd',0);
 };
 for(const width of [320,360,390,430,768]){
  await page.setViewportSize({width,height:width===320?568:740});
  const b=await page.locator('#cg-card').boundingBox();
  console.log('Card at '+width+'px',b);
  assert.ok(b.height<=165&&b.x+b.width<=width-94);
 }
 await page.setViewportSize({width:320,height:568});
 await swipe(1);
 assert.equal(await current(),'2 / 5');
 assert.equal(await page.locator('dialog').isVisible(),false);
 await page.evaluate(()=>window.change('codes'));
 assert.equal(await current(),'2 / 5');
 await swipe(-1);
 assert.equal(await current(),'1 / 5');
 for(let i=0;i<4;i++)await click('.cg-next');
 assert.equal(await current(),'5 / 5');
 assert.ok(await page.locator('.cg-next').isDisabled());
 await click('.cg-prev');
 await click('.cg-go');
 assert.equal(await current(),'1 / 5');
 assert.equal(await page.locator('dialog').isVisible(),false);
 await click('.cg-more');
 assert.equal(await page.locator('#cg-extra').isVisible(),true);
 await click('.cg-more');
 await click('.cg-hide');
 await page.evaluate(()=>{window.guide.destroy();window.guide=window.mount('test-account');window.change('codes');});
 assert.equal(await page.locator('#cg-card').isVisible(),false);
 await page.evaluate(()=>{window.guide.destroy();window.guide=window.mount('another-account');window.change('codes');});
 assert.equal(await page.locator('#cg-card').isVisible(),true);
 await click('.cg-hide');
 await click('.cg-launch');
 await click('.cg-listen');
 assert.match(await page.locator('.cg-sound small').textContent(),/belum tersedia/);
 assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth),320);
 await page.evaluate(()=>window.voices=[{localService:true,lang:'in-ID'}]);
 await click('.cg-listen');
 await click('.cg-go');
 await page.evaluate(()=>{window.change('choose');window.change('choose');});
 assert.equal(await page.evaluate(()=>window.spoken.length),2);
 assert.match(await page.evaluate(()=>window.spoken[1]),/Pilih satu/);
 await click('#city-dialog .cg-mute');
 await page.evaluate(()=>{window.change('activate');window.guide.panel(false);window.panel.close();});
 assert.equal(await page.evaluate(()=>window.spoken.length),2);
 await page.evaluate(()=>window.change('complete'));
 await click('.cg-go');
 assert.equal(await page.evaluate(()=>window.destination),'commission');
 await page.evaluate(()=>window.change('unavailable'));
 await click('.cg-go');
 assert.equal(await page.evaluate(()=>window.retried),true);
 await page.evaluate(()=>window.guide.destroy());
 assert.equal(await page.locator('#city-guide').count(),0);
 console.log('PASS compact sizes, touch swipes, preview, skip per member, fallback, stage changes, no duplicate speech, mute, commission, retry and cleanup');
}finally{
 await browser?.close();await server.close();
}
