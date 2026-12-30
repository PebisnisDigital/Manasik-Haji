import assert from 'node:assert/strict';
import {chromium} from 'playwright';
import {createServer} from 'vite';

// Exercise account changes without a WebGL scene or live credentials.
const server=await createServer({server:{host:'127.0.0.1',port:4191,strictPort:true}});
let browser;
try{
 await server.listen();
 browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||'/usr/bin/chromium',args:['--no-sandbox']});
 const page=await browser.newPage({viewport:{width:320,height:568}});
 await page.route('**/fixture',route=>route.fulfill({contentType:'text/html',body:'<!doctype html><main><div id="city-world">Kota</div></main><aside id="panel"></aside>'}));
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
  window.guide=mountCityGuide(document.querySelector('main'),{
   activate:()=>window.guide.panel(true,document.querySelector('#panel')),
   visit:view=>window.destination=view,
   retry:()=>window.retried=true
  });
  window.change=stage=>window.guide.update({stage,codesReady:stage!=='codes',connected:false,campaignApproved:false,published:0,total:0},false);
  window.change('codes');
 });
 const click=selector=>page.locator(selector).click();
 await click('.cg-listen');
 assert.match(await page.locator('.cg-sound small').textContent(),/belum tersedia/);
 assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth),320);
 await page.evaluate(()=>window.voices=[{localService:true,lang:'in-ID'}]);
 await click('.cg-listen');
 await click('.cg-go');
 await page.evaluate(()=>{window.change('choose');window.change('choose');});
 assert.equal(await page.evaluate(()=>window.spoken.length),2);
 assert.match(await page.evaluate(()=>window.spoken[1]),/Pilih satu/);
 await click('#panel .cg-mute');
 await page.evaluate(()=>{window.change('activate');window.guide.panel(false);});
 assert.equal(await page.evaluate(()=>window.spoken.length),2);
 await page.evaluate(()=>window.change('complete'));
 await click('.cg-go');
 assert.equal(await page.evaluate(()=>window.destination),'commission');
 await page.evaluate(()=>window.change('unavailable'));
 await click('.cg-go');
 assert.equal(await page.evaluate(()=>window.retried),true);
 await page.evaluate(()=>window.guide.destroy());
 assert.equal(await page.locator('#city-guide').count(),0);
 console.log('PASS 320px: fallback, stage changes, no duplicate speech, mute, commission, retry and cleanup');
}finally{
 await browser?.close();await server.close();
}
