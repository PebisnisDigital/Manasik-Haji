import {chromium} from 'playwright';import assert from 'node:assert/strict';
const base=process.env.QA_BASE||'http://127.0.0.1:5181';
assert.equal(new URL(base).hostname,'127.0.0.1');
const browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_BIN,args:['--no-sandbox','--disable-dev-shm-usage']});
try{
 for(const width of [320,390,1366]){
  const page=await browser.newPage({viewport:{width,height:844},permissions:['clipboard-read','clipboard-write']});
  const errors=[];page.on('pageerror',e=>errors.push(e.message));
  await page.goto(base+'/kontes50juta.html');await page.getByRole('heading',{name:'KONTES 50 JUTA'}).waitFor();
  assert.equal(await page.locator('#motion-flow li').count(),4);
  await page.getByRole('button',{name:'Ulangi animasi'}).click();assert.ok(await page.locator('#motion-flow').evaluate(e=>e.classList.contains('play')));
  for(const heading of ['01 Buat link affiliate','02 Cara jualannya','03 Berapa benefitnya?','04 Cek dan cairkan komisi'])assert.equal(await page.getByRole('heading',{name:heading}).count(),1);
  assert.ok(await page.locator('body').evaluate(e=>e.scrollWidth<=innerWidth+1));
  assert.ok(await page.getByText('30%',{exact:true}).isVisible());assert.ok(await page.getByText('50%',{exact:true}).isVisible());
  await page.getByRole('button',{name:'Salin contoh teks'}).click();assert.match(await page.evaluate(()=>navigator.clipboard.readText()),/PASTE LINK JUALAN KAMU/);
  assert.equal(await page.getByRole('link',{name:'Buka halaman Afiliasi'}).getAttribute('href'),'https://autojualan.biz.id/affiliasi');
  assert.deepEqual(errors,[]);if(process.env.QA_SCREENSHOTS)await page.screenshot({path:process.env.QA_SCREENSHOTS+'/guide-'+width+'.png',fullPage:true});await page.close();console.log('PASS',width,'visible guide, motion, copy example, no horizontal overflow');
 }
 const reduced=await browser.newPage({reducedMotion:'reduce'});await reduced.goto(base+'/kontes50juta.html');assert.equal(await reduced.locator('#replay').isVisible(),false);await reduced.close();
}finally{await browser.close()}
