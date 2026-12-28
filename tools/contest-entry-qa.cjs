// Run after npm run build. All requests are intercepted locally, including login and signup.
const {chromium}=require('playwright');
const fs=require('fs'),assert=require('assert/strict');
(async()=>{
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,headless:true});
try{
for(const scenario of ['paid','paid-register','paid-form','kulwa','kulwa-login','contest','contest-register','link','buyer-login','invalid','duplicate']){
 const page=await browser.newPage({viewport:{width:390,height:840}});
 page.setDefaultTimeout(5000);
 const posts=[];
 await page.route('**/*',async route=>{
  const req=route.request(),u=new URL(req.url()),path=u.pathname;
  if(u.host!=='autojualan.biz.id')return route.abort();
  if(path.startsWith('/api/')){
   const data=req.postDataJSON()||{};
   const registration={id:'HJ-123456789ABC',name:'Uji Contoh',email:'uji@example.invalid',phone:'6281234567890',program:'hajj',status:'approved',access_suspended:false};
   if(path.endsWith('affiliate-signup')){
    posts.push(data);
    if(scenario==='duplicate'||(['link','buyer-login','invalid','kulwa','kulwa-login','paid-form'].includes(scenario)&&posts.length===1))return route.fulfill({status:409,json:{error:'login'}});
    return route.fulfill({json:{ok:true,existing:!scenario.startsWith('kulwa'),next:['kulwa','kulwa-login','contest','contest-register'].includes(scenario)?'/affiliasi':'/member-area'}});
   }
   if(path.endsWith('/redeem'))return route.fulfill({json:{registration}});
   if(path.endsWith('/lookup'))return route.fulfill({json:{registration,lookup:'verified'}});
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
 }else if(['paid-form','kulwa','kulwa-login','duplicate'].includes(scenario)){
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
  assert.equal(await page.isVisible('#contest-link'),false);
  await page.click('#contest-private summary');
  await page.fill('#contest-link','https://'+(scenario==='link'?'autojualan.biz.id':'bad.invalid')+'/member-area?access=1#token='+'a'.repeat(64));
  await page.click('#contest-recovery button[type=submit]');
 }
 if(scenario==='duplicate'){
  await page.waitForSelector('#contest-copy');
  assert.equal(await page.isVisible('#contest-link'),false);
  assert.equal(posts.length,2);
  await page.context().grantPermissions(['clipboard-read','clipboard-write']);
  await page.click('#contest-copy');
  await page.waitForSelector('#copy-status:not([hidden])');
  assert.equal(await page.evaluate(()=>navigator.clipboard.readText()),'https://autojualan.biz.id/50juta/ABC');
 }else if(scenario==='invalid'){await page.waitForSelector('#recovery-status:not([hidden])');assert.equal(posts.length,1);}
 else await page.waitForURL('**/'+(['contest','kulwa','kulwa-login','contest-register'].includes(scenario)?'affiliasi':'member-area'));
 assert.equal(posts.at(-1).referral_code,'ABC');
 if(scenario.endsWith('-register'))assert.deepEqual(posts,[{use_session:true,referral_code:'ABC'}]);
 if(scenario==='buyer-login')assert.equal(posts.length,2);
 console.log('PASS',scenario);await page.close();
}
}finally{await browser.close();}
})().catch(e=>{console.error(e.message);process.exitCode=1});
