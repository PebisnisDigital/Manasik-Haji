// Run after the production build. No orders or API calls leave this browser.
const {chromium}=require('playwright');
const fs=require('node:fs'),assert=require('node:assert/strict');
const origin='https://autojualan.biz.id';
const ticket={amount:506000,enabled:true,manual_enabled:true,qris_enabled:true,checkout_minutes:30,
 bank_options:['BCA','Mandiri','BRI','BNI'].map((bank,i)=>({id:'bank'+i,bank,holder:'Demo',account:'1234'}))};

(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,headless:true});
 try{
  for(const [route,blockCss] of [['/',false],['/mitra-demo',true],['/lp2',true]]){
   const page=await browser.newPage({isMobile:true,hasTouch:true,viewport:{width:384,height:746}});
   page.setDefaultTimeout(12000);
   const errors=[],orders=[];
   page.on('pageerror',e=>errors.push(e.message));
   await page.route('**/*',async routeHandler=>{
    const req=routeHandler.request(),u=new URL(req.url()),path=u.pathname;
    if(u.origin!==origin||req.resourceType()==='media'||(blockCss&&req.resourceType()==='stylesheet'))return routeHandler.abort();
    if(path.startsWith('/api/')){
     if(path.endsWith('/coupon'))return routeHandler.fulfill({json:{ticket,coupon:{code:'MAUCUAN',discount:400000,amount:106000}}});
     if(path.endsWith('/lookup'))return routeHandler.fulfill({json:{lookup:'new',registration:null}});
     if(req.method()==='POST'&&path==='/api/registration'){
      const data=req.postDataJSON();orders.push(data);
      const registration={...data,id:'HJ-AAAAAAAAAAAA',status:'pending',amount:data.expected_amount,payment_method:data.method};
      return routeHandler.fulfill({json:{registration,ticket:{...ticket,...ticket.bank_options[0]}}});
     }
     if(req.method()==='POST'&&path.startsWith('/api/registration'))errors.push(path);
     return routeHandler.fulfill({json:{ticket,registration:null}});
    }
    const file='dist'+(req.isNavigationRequest()?(route==='/lp2'?'/autojualan-lp2.html':'/autojualan-lp.html'):path);
    return fs.existsSync(file)&&fs.statSync(file).isFile()?routeHandler.fulfill({path:file}):routeHandler.abort();
   });
   await page.goto(origin+route,{waitUntil:'domcontentloaded'});
   await page.waitForSelector('#submit-order:enabled');
   await page.waitForSelector('#payment-logos img');
   assert.equal(await page.textContent('#total'),'Rp106.000');
   await page.locator('#submit-order').click({trial:true});
   for(const width of [320,360,384,412,768,1366]){
    await page.setViewportSize({width,height:746});
    for(const theme of ['day','night']){
     await page.evaluate(value=>{document.documentElement.dataset.ajTheme=value},theme);
     const metrics=await page.evaluate(async()=>{
      await document.fonts.ready;
      const rect=el=>el.getBoundingClientRect(),footer=document.querySelector('footer');
      const chips=Array.from(footer.querySelectorAll('#payment-logos .aj-mark'));
      await Promise.all(chips.map(el=>el.querySelector('img').decode()));
      const positions=chips.map(rect),submit=rect(document.querySelector('#submit-order'));
      return {
       count:chips.length,oneRow:positions.every(box=>Math.abs(box.y-positions[0].y)<1),
       intact:chips.every((el,i)=>{
        const img=rect(el.querySelector('img')),box=positions[i];
        return getComputedStyle(el).backgroundColor==='rgb(255, 255, 255)'&&img.width>30&&img.height>12&&
         img.left>=box.left&&img.right<=box.right&&img.top>=box.top&&img.bottom<=box.bottom;
       }),
       text:getComputedStyle(footer.querySelector('p')).color,
       fits:rect(footer).left>=0&&rect(footer).right<=innerWidth&&footer.scrollWidth<=footer.clientWidth+1,
       button:submit.left>=0&&submit.right<=innerWidth&&submit.height>=44&&submit.bottom<rect(footer).top
      };
     });
     assert.deepEqual(metrics,{count:5,oneRow:true,intact:true,text:theme==='day'?'rgb(20, 20, 20)':'rgb(250, 249, 246)',fits:true,button:true},
      JSON.stringify({route,width,theme,metrics}));
    }
   }
   if(route==='/mitra-demo'){
    await page.setViewportSize({width:384,height:746});
    await page.fill('#full-name','Pengguna Uji');
    await page.fill('#whatsapp','081234567890');
    await page.fill('#email','uji@example.invalid');
    await page.tap('#submit-order');
    await page.waitForSelector('#invoice:visible');
    assert.equal(orders.length,1);
    assert.equal(orders[0].expected_amount,106000);
    assert.equal(orders[0].method,'transfer');
    console.log('PASS mobile tap, one simulated order and visible invoice');
   }
   assert.deepEqual(errors,[]);
   console.log('PASS',route,blockCss?'external CSS blocked':'normal loading','6 widths × 2 themes');
   await page.close();
  }
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1});
