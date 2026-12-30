import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import {spawn} from 'node:child_process';
const origin='http://127.0.0.1:4188';
const server=spawn(process.execPath,['node_modules/vite/bin/vite.js','--host','127.0.0.1','--port','4188','--strictPort'],{stdio:'pipe'});
let browser;
try{
 await new Promise((resolve,reject)=>{const t=setTimeout(()=>reject(Error('Vite timeout')),30000);server.stdout.on('data',c=>{if(String(c).includes('Local:')){clearTimeout(t);resolve()}});server.once('exit',()=>reject(Error('Vite exited')));});
 browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||'/usr/bin/chromium',headless:true,args:['--no-sandbox']});
 for(const width of [360,1366]){
  const page=await browser.newPage({viewport:{width,height:820}});
  let platform='whatsapp',status='connected',calls=0,confirmations=0,accept=false;
  await page.route('**/api/**',async route=>{
   const url=new URL(route.request().url()),a=url.searchParams.get('action');
   if(url.pathname==='/api/registration')return route.fulfill({json:{memberAreaAccess:'paid',registration:{id:'HJ-123456789ABC',status:'approved',program:'hajj',avatar:'female',access_suspended:false}}});
   if(url.pathname==='/api/registration/affiliate')return route.fulfill({json:{affiliate:{member_id:'HJ-123456789ABC',member_name:'Uji',eligible:true,enabled:true,code:'TEST',coupon_code:'TEST',parent_coupon_code:'PROMO',parent_coupons:[{code:'PROMO'}]}}});
   if(a==='status')return route.fulfill({json:{platform,status,accountId:status==='connected'?'fake-wa':undefined}});
   if(a==='auto-status')return route.fulfill({json:{affiliate_ready:true,enabled:true,packages:[{id:'test',destination:'wa_status',target_id:'status',dispatch_state:'approved',published:0,total:120,cancelled:0,issues:0,accepted:120,queued:0}] }});
   if(a==='disconnect'){calls++;assert.deepEqual(route.request().postDataJSON(),{confirm:true,confirm_remove:true,platform:'whatsapp'});status='disconnecting';return route.fulfill({json:{status}});}
   return route.fulfill({status:404,json:{}});
  });
  page.on('dialog',async d=>{confirmations++;assert.match(d.message(),/WhatsApp.*dihapus permanen/);if(accept)await d.accept();else await d.dismiss();});
  await page.goto(origin+'/member-city.html');const btn=page.locator('#mhDisconnectWa');
  await btn.waitFor({state:'visible'});assert.equal(await btn.textContent(),'Putuskan koneksi WhatsApp');assert.equal(await btn.evaluate(e=>e.getBoundingClientRect().bottom<innerHeight),true);
  await btn.click();await page.waitForFunction(()=>document.querySelector('#mhPanel')?.open);await page.waitForTimeout(700);assert.equal(confirmations,1);assert.equal(calls,0);
  await page.locator('#mhClose').click();await btn.waitFor({state:'visible'});
  // Fresh server status must prevent touching a different platform.
  platform='threads'; await btn.click();await page.waitForTimeout(700);assert.equal(confirmations,1);assert.equal(calls,0);await page.locator('#mhClose').click();await btn.waitFor({state:'hidden'});
  // Only WhatsApp with a fresh verified connection displays the shortcut.
  platform='whatsapp'; await page.reload();await btn.waitFor({state:'visible'});
  accept=true;await btn.click();await page.waitForTimeout(900);assert.equal(confirmations,2);assert.equal(calls,1);
  await page.locator('#mhClose').click();await btn.waitFor({state:'hidden'});
  await page.close(); console.log('PASS '+width+'px: visible, cancel, platform changed, confirmed, hidden after disconnect');
 }
}finally{await browser?.close();server.kill();}
