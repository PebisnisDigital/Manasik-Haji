// Run after npm run build. All requests are intercepted locally, including login and signup.
const {chromium}=require('playwright');
const fs=require('fs'),assert=require('assert/strict');
(async()=>{
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,headless:true});
try{
for(const scenario of ['paid','paid-register','paid-form','kulwa','kulwa-login','contest','contest-register','link','buyer-login','invalid','duplicate','return-buyer','return-invoice','return-mismatch']){
 const page=await browser.newPage({viewport:{width:390,height:840}});
 page.setDefaultTimeout(5000);
 const posts=[],lookups=[];
 const recovered=scenario.startsWith('return-');
 await page.route('**/*',async route=>{
  const req=route.request(),u=new URL(req.url()),path=u.pathname;
  if(u.host!=='autojualan.biz.id')return route.abort();
  if(path.startsWith('/api/')){
   const data=req.postDataJSON()||{};
   const registration={id:'HJ-123456789ABC',name:'Uji Contoh',email:'uji@example.invalid',phone:'6281234567890',program:'hajj',status:'approved',access_suspended:false};
   if(path.endsWith('affiliate-signup')){
    posts.push(data);
    if(scenario==='duplicate'||(recovered&&posts.length<=2)||(['link','buyer-login','invalid','kulwa','kulwa-login','paid-form'].includes(scenario)&&posts.length===1))return route.fulfill({status:409,json:{error:'login'}});
    return route.fulfill({json:{ok:true,existing:!scenario.startsWith('kulwa'),next:['kulwa','kulwa-login','contest','contest-register','return-invoice'].includes(scenario)?'/affiliasi':'/member-area'}});
   }
   if(path.endsWith('/redeem'))return route.fulfill({json:{registration}});
   if(path.endsWith('/lookup')){
    lookups.push(data);
    if(scenario==='duplicate')return route.fulfill({json:{registration:null,lookup:'review'}});
    if(scenario==='return-invoice')registration.status='pending';
    if(scenario==='return-mismatch')registration.email='someone-else@example.invalid';
    return route.fulfill({json:{registration,lookup:'verified'}});
   }
   return route.fulfill({json:{registration:null}});
  }
  if(['/affiliasi','/member-area'].includes(path))return route.fulfill({body:'ok'});
  const file='dist'+(path==='/50juta/ABC' ? '/kontes.html':path==='/'?'/autojualan-lp.html':path);
  if(fs.existsSync(file)&&fs.statSync(file).isFile())return route.fulfill({path:file});
  return route.abort();
 });
 page.on('pageerror',e=>console.error('page',e.message.slice(0,120)));
 await page.goto('https://autojualan.biz.id/50juta/ABC',{waitUntil:'domcontentloaded'});
 if(scenario.endsWith('-register')){
  await page.click('#contest-open');
 }else if(recovered||['paid-form','kulwa','kulwa-login','duplicate'].includes(scenario)){
  if(scenario==='kulwa-login'){
   await page.click('#contest-login');
   await page.click('#contest-back');
  }else await page.click('#contest-open');
  await page.fill('#contest-name','Uji Contoh');await page.fill('#contest-email','uji@example.invalid');await page.fill('#contest-phone','081234567890');await page.click('#contest-submit');
  if(scenario.startsWith('kulwa'))await page.click('#contest-entry');
 }else await page.click('#contest-login');
 if(scenario==='buyer-login'){
  await page.click('#contest-member');await page.fill('#member-name','Uji Contoh');await page.fill('#member-email','uji@example.invalid');await page.fill('#member-phone','081234567890');await page.click('#member-submit');
 }
 if(['link','invalid'].includes(scenario)){
  await page.waitForSelector('#contest-link');
  await page.fill('#contest-link','https://'+(scenario==='link'?'autojualan.biz.id':'bad.invalid')+'/member-area?access=1#token='+'a'.repeat(64));
  await page.click('#contest-recovery button[type=submit]');
 }
 if(recovered||scenario==='duplicate'){
  await page.waitForSelector('#contest-buyer');
  assert.equal(await page.isVisible('#contest-member'),false);
  assert.equal(await page.isVisible('#contest-link'),true);
  assert.equal(await page.locator('#contest-retry').count(),0);
  assert.equal(lookups.length,0);
  await page.click('#contest-buyer');
 }
 if(scenario==='duplicate'||scenario==='return-mismatch'){
  await page.waitForFunction(()=>document.querySelector('#recovery-status').textContent.includes('belum terverifikasi'));
  assert.match(await page.textContent('#recovery-help'),/tidak perlu daftar ulang/);
  assert.match(await page.textContent('#contest-back'),/Perbaiki data/);
  assert.equal(posts.length,2);
  await page.click('#contest-switch summary');
  await page.context().grantPermissions(['clipboard-read','clipboard-write']);
  await page.click('#contest-copy');
  await page.waitForSelector('#copy-status:not([hidden])');
  assert.equal(await page.evaluate(()=>navigator.clipboard.readText()),'https://autojualan.biz.id/50juta/ABC');
 }else if(scenario==='invalid'){await page.waitForSelector('#recovery-status:not([hidden])');assert.equal(posts.length,1);}
 else await page.waitForURL('**/'+(['contest','kulwa','kulwa-login','contest-register','return-invoice'].includes(scenario)?'affiliasi':'member-area'));
 if(recovered||scenario==='duplicate'){
  assert.deepEqual(lookups,[{name:'Uji Contoh',phone:'081234567890',email:'uji@example.invalid'}]);
  if(['return-buyer','return-invoice'].includes(scenario))assert.deepEqual(posts[2],{use_session:true,referral_code:'ABC'});
 }
 assert.equal(posts.at(-1).referral_code,'ABC');
 if(scenario.endsWith('-register'))assert.deepEqual(posts,[{use_session:true,referral_code:'ABC'}]);
 if(scenario==='buyer-login')assert.equal(posts.length,2);
 console.log('PASS',scenario);await page.close();
}
{
 const page=await browser.newPage({viewport:{width:360,height:740}});
 page.setDefaultTimeout(5000);
 const token='a'.repeat(64),origin='https://autojualan.biz.id',calls=[];
 await page.context().grantPermissions(['clipboard-read','clipboard-write']);
 await page.route('**/*',async route=>{
  const req=route.request(),url=new URL(req.url()),path=url.pathname;
  if(url.origin!==origin)return route.abort();
  if(path.startsWith('/api/')){
   calls.push(path);
   if(path.endsWith('contest-transfer'))return route.fulfill({json:{token}});
   if(path.endsWith('contest-accept')){
    assert.deepEqual(req.postDataJSON(),{token});
    return route.fulfill({json:{ok:true,next:'/affiliasi'}});
   }
   if(req.postDataJSON().use_session)return route.fulfill({status:409,json:{}});
   return route.fulfill({json:{ok:true,next:'/affiliasi'}});
  }
  if(path==='/affiliasi')return route.fulfill({body:'OK'});
  const file='dist'+(path==='/50juta'?'/kontes.html':path);
  if(fs.existsSync(file)&&fs.statSync(file).isFile())return route.fulfill({path:file});
  return route.abort();
 });
 await page.goto(origin+'/50juta',{waitUntil:'domcontentloaded'});
 await page.click('#contest-open');await page.fill('#contest-name','Uji Contoh');
 await page.fill('#contest-email','uji@example.invalid');await page.fill('#contest-phone','081234567890');
 await page.evaluate(()=>Object.defineProperty(document,'cookie',{get(){return ''},set(){},configurable:true}));
 await page.click('#contest-submit');await page.waitForSelector('#contest-status:not([hidden])');
 assert.match(await page.textContent('#contest-status'),/cookie/);assert.equal(calls.length,1);
 await page.evaluate(()=>{delete document.cookie;});
 await page.click('#contest-submit');
 await page.click('.contestTransfer summary');await page.click('.contestTransfer button');
 await page.waitForFunction(()=>document.querySelector('.contestTransfer [role=status]').textContent.includes('tersalin'));
 const url=await page.evaluate(()=>navigator.clipboard.readText());
 assert.equal(url,origin+'/50juta#pindah='+token);
 await page.goto(origin+'/affiliasi');await page.goto(url,{waitUntil:'domcontentloaded'});
 await page.waitForSelector('#accept-title');
 assert.equal(page.url(),origin+'/50juta');assert.equal(calls.length,3);
 await page.click('#accept-button');await page.waitForURL('**/affiliasi');
 assert.equal(calls.length,4);await page.close();
 console.log('PASS cookie check, transfer copy, fragment scrub and explicit acceptance');
}
}finally{await browser.close();}
})().catch(e=>{console.error(e.message);process.exitCode=1});
