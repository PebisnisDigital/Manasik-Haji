// Mobile checkout regression test. All network requests are intercepted locally.
const {chromium}=require('playwright');
const fs=require('node:fs'),assert=require('node:assert/strict');
const origin='https://autojualan.biz.id';
const id='HJ-AAAAAAAAAAAA',other='HJ-BBBBBBBBBBBB';
const ticket={amount:506000,enabled:true,manual_enabled:true,checkout_minutes:30,
 bank_options:[{id:'primary',bank:'Bank',holder:'Test',account:'1234'}]};
const profile={id,name:'Test User',email:'test@example.invalid',phone:'08123456789'};
const role={registration:{id,program:'affiliate_only',status:'affiliate_only',access_suspended:false},memberAreaAccess:'affiliate_only'};
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,headless:true});
 try{
  for(const scenario of ['public','guest-existing','guest-old-link','guest-conflict','normal','own','old-link','manual','other','changed']){
   const page=await browser.newPage({viewport:{width:360,height:760}});
   page.setDefaultTimeout(8000);
   const orders=[],errors=[];
   let publicReads=0,quotes=0;
   page.on('pageerror',e=>errors.push(e.message));
   if(!['public','guest-existing','guest-old-link','guest-conflict'].includes(scenario))await page.context().addCookies([{name:'manasik_registration',value:'b'.repeat(64),url:origin,httpOnly:true,secure:true}]);
   await page.route('**/*',async route=>{
    const req=route.request(),url=new URL(req.url()),path=url.pathname;
    if(url.origin!==origin)return route.abort();
    if(path.startsWith('/api/')){
     const data=req.postDataJSON()||{};
     const session=await req.headerValue('cookie');
     if(path==='/api/registration'&&req.method()==='GET'){
      if(!session)publicReads++;
      return route.fulfill({json:session?role:{ticket,registration:null}});
     }
     if(path.endsWith('/affiliate')){
      assert.equal(data.view,'checkout-profile');assert.ok(session);
      return route.fulfill({json:{registration:profile,coupon:'OWN'}});
     }
     if(path.endsWith('/lookup')&&scenario.startsWith('guest-'))return route.fulfill({json:{lookup:'review',registration:null}});
     if(path.endsWith('/coupon')){
      const code=data.code||data.reward_ref||'MAUCUAN';
      if(code==='OLD-LINK')return route.fulfill({status:400,json:{error:'Link affiliate tidak aktif atau tidak valid.'}});
      const owner=code==='OWN'?id:code==='OTHER'?other:null;
      const discount=scenario==='changed'&&quotes++>0?350000:400000;
      return route.fulfill({json:{ticket,coupon:{code,referrer_id:owner,amount:ticket.amount-discount,discount,commission:owner?40000:0}}});
     }
     if(path.endsWith('/contest-guest-checkout')){
      orders.push(data);
      if(scenario==='guest-conflict')return route.fulfill({status:409,json:{error:'Data belum dapat dicocokkan.'}});
      const registration={id,name:'Test User',program:'hajj',status:'pending',amount:data.expected_amount,payment_method:'transfer',access_suspended:false};
      return route.fulfill({json:{guestInvoice:true,registration,ticket:{...ticket,...ticket.bank_options[0]}}});
     }
     if(path.endsWith('/contest-checkout')){
      orders.push(data);
      const registration={...data,id,status:'pending',amount:data.expected_amount,payment_method:'transfer',access_suspended:false};
      return route.fulfill({json:{registration,ticket:{...ticket,...ticket.bank_options[0]}}});
     }
     if(path.startsWith('/api/registration'))errors.push(path);
     return route.fulfill({json:{}});
    }
    const file='dist'+(req.isNavigationRequest()?'/autojualan-lp.html':path);
    if(fs.existsSync(file)&&fs.statSync(file).isFile())return route.fulfill({path:file});
    return route.abort();
   });
   await page.goto(origin+(['own','other','old-link'].includes(scenario)?'/'+scenario:scenario==='guest-old-link'?'/old-link':'/'),{waitUntil:'domcontentloaded'});
   await page.waitForSelector('#submit-order:enabled');
   if(scenario==='manual'){
    await page.fill('#coupon','OWN');await page.click('#apply-coupon');
    await page.waitForSelector('#submit-order:enabled');
   }
   assert.equal(await page.inputValue('#coupon'),scenario==='other'?'OTHER':['own','manual','old-link'].includes(scenario)?'OWN':'MAUCUAN');
   assert.equal(await page.textContent('#total'),'Rp106.000');
   assert.equal(await page.isVisible('#payment-methods'),true);
   assert.ok(publicReads>0);
   if(['own','manual','old-link'].includes(scenario)){
    assert.equal(await page.isVisible('#coupon-feedback'),true);
    assert.match(await page.textContent('#coupon-feedback'),/Komisi pembelian sendiri Rp31\.800.*setelah lunas/);
   }
   if(scenario.startsWith('guest-')){
    await page.fill('#full-name','Test User');await page.fill('#email','test@example.invalid');await page.fill('#whatsapp','08123456789');
    await page.click('#submit-order');
    if(scenario==='guest-conflict'){
     await page.waitForFunction(()=>document.querySelector('#checkout-status').textContent.includes('Data belum dapat dicocokkan'));
     assert.equal(await page.isVisible('#invoice'),false);
    }else{
     await page.waitForSelector('#invoice:visible');
     assert.match(page.url(),/guest-invoice=1/);
     assert.equal(orders[0].contest_id,undefined);
     if(scenario==='guest-old-link')assert.equal(orders[0].recover_ref,'OLD-LINK');
    }
    assert.equal(orders.length,1);
   }else if(scenario!=='public'){
    assert.equal(await page.inputValue('#full-name'),profile.name);
    assert.equal(await page.inputValue('#email'),profile.email);
    assert.equal(await page.inputValue('#whatsapp'),profile.phone);
    assert.equal(await page.locator('#full-name').evaluate(e=>e.readOnly),true);
    // Even if browser autofill changes a rendered field, use the canonical snapshot.
    await page.locator('#full-name').evaluate(e=>{e.value='Wrong Name';});

    await page.click('#submit-order');
    if(scenario==='changed'){
     await page.waitForFunction(()=>document.querySelector('#checkout-status').textContent.includes('Pengaturan berubah'));
     assert.equal(orders.length,0);
    }else{
     await page.waitForSelector('#invoice:visible');
     assert.equal(orders.length,1);
     assert.equal(orders[0].coupon,scenario==='other'?'OTHER':['own','manual','old-link'].includes(scenario)?'OWN':'MAUCUAN');
     assert.equal(orders[0].contest_id,id);assert.equal(orders[0].expected_amount,106000);
     assert.equal(orders[0].name,profile.name);assert.equal(orders[0].email,profile.email);assert.equal(orders[0].phone,profile.phone);
    }
   }
   assert.deepEqual(errors,[]);console.log('PASS',scenario);await page.close();
  }
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1});
