import {chromium} from 'playwright';import assert from 'node:assert/strict';
const base=process.env.QA_BASE||'http://127.0.0.1:5181';
assert.equal(new URL(base).hostname,'127.0.0.1');
const browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_BIN,args:['--no-sandbox','--disable-dev-shm-usage']});
const titles=['Daftar Jadi Affiliate','Buat link affiliasi','Jual dan promosikan Link','Ngonten Setiap Hari Di sosmed','Terima Komisi 30% dan Cairkan'];
try{
 for(const width of [320,390,1366]){
  const page=await browser.newPage({viewport:{width,height:844},permissions:['clipboard-read','clipboard-write']});
  const errors=[];page.on('pageerror',e=>errors.push(e.message));
  await page.goto(base+'/kontes50juta.html');
  await page.getByRole('tab',{name:'Langkah 1: '+titles[0]}).waitFor();
  assert.equal(await page.getByRole('tab').count(),5);
  assert.equal(await page.locator('.stepPanel:not([hidden])').count(),1);
  await page.getByRole('button',{name:'Ulangi animasi'}).click();assert.equal(await page.locator('#motion-flow li').count(),4);
  for(let i=0;i<5;i++){
   const panel=page.locator('#langkah-'+(i+1));
   await page.getByRole('tab',{name:'Langkah '+(i+1)+': '+titles[i]}).click();
   assert.equal(await panel.isVisible(),true);
   assert.equal(await page.locator('.stepPanel:not([hidden])').count(),1);
   assert.match(await panel.locator('h1').innerText(),new RegExp(titles[i],'i'));
   assert.equal(await page.getByRole('progressbar').getAttribute('aria-valuenow'),String(i+1));
   assert.equal(await page.getByRole('tab',{name:'Langkah '+(i+1)+': '+titles[i]}).getAttribute('aria-selected'),'true');
   assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
   assert.ok(await page.locator('.appTabs').evaluate(e=>{const r=e.getBoundingClientRect();return r.bottom<=innerHeight+1&&r.top>0&&r.left>=-1&&r.right<=innerWidth+1}));
   if(process.env.QA_SCREENSHOTS)await page.screenshot({path:process.env.QA_SCREENSHOTS+'/tab'+(i+1)+'-'+width+'.png'});
  }
  await page.getByRole('tab',{name:'Langkah 3: '+titles[2]}).click();
  await page.getByRole('button',{name:'Salin contoh teks'}).click();
  assert.match(await page.evaluate(()=>navigator.clipboard.readText()),/PASTE LINK JUALAN KAMU/);
  await page.getByRole('button',{name:'Lanjut ke langkah 4'}).click();assert.ok(await page.locator('#langkah-4').isVisible());
  await page.getByRole('button',{name:'Kembali'}).click();assert.ok(await page.locator('#langkah-3').isVisible());
  await page.goto(base+'/kontes50juta.html#langkah-5');assert.ok(await page.locator('#langkah-5').isVisible());assert.match(await page.locator('#langkah-5').innerText(),/Rp30\.000/);
  assert.deepEqual(errors,[]);await page.close();console.log('PASS',width,'five tabs, navigation, demo copy, deep link, no overflow');
 }
 const page=await browser.newPage({reducedMotion:'reduce'});await page.goto(base+'/kontes50juta.html');assert.equal(await page.locator('#replay').isVisible(),false);await page.close();
}finally{await browser.close()}
