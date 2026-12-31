import {chromium} from 'playwright';
import assert from 'node:assert/strict';
import fs from 'node:fs';
const base=process.env.QA_BASE||'http://127.0.0.1:5181';
assert.equal(new URL(base).hostname,'127.0.0.1');
const output=process.env.QA_SCREENSHOT_DIR;if(output)fs.mkdirSync(output,{recursive:true});
const browser=await chromium.launch({executablePath:process.env.CHROME_BIN||undefined,headless:true,args:['--no-sandbox','--disable-dev-shm-usage']});
const member={id:'HJ-ABCDEF123456',name:'Rina Contoh',avatar:'female',program:'affiliate_only',status:'affiliate_only',access_suspended:false};
const syntheticBank={bank:'BANK CONTOH',holder:'Rina Contoh',account:'0000012345'};
const bankProfile={bank:syntheticBank.bank,holder:syntheticBank.holder,masked_account:'•••• 2345',updated_at:'2026-12-31T08:00:00+00:00'};
try{
 for(const width of [320,390,1366]){
  let verified=false,saved=null,saves=0,withdrawals=0,available=0;
  const page=await browser.newPage({viewport:{width,height:800}});
  const errors=[];page.on('pageerror',e=>errors.push(e.message));page.on('dialog',d=>d.accept());
  await page.route('**/*',async route=>{
   const u=new URL(route.request().url());if(u.origin!==base)return route.abort();
   if(u.pathname==='/affiliasi'){const response=await route.fetch({url:base+'/affiliate.html'});return route.fulfill({response})}
   if(u.pathname==='/brand/autojualan.webp')return route.fulfill({status:200,contentType:'image/webp',body:fs.readFileSync('landing/autojualan/public/brand/autojualan.webp')});
   if(u.pathname.startsWith('/api/')){
    const op=u.pathname.split('/').at(-1), data=route.request().postDataJSON()||{};
    if(op==='registration')return route.fulfill({json:{registration:member,memberAreaAccess:'affiliate_only'}});
    if(op==='affiliate-bank-save'){assert.equal(verified,true);assert.deepEqual(data,syntheticBank);saved=bankProfile;saves++}
    if(op==='affiliate-withdraw'){assert.equal(verified,true);assert.equal(data.use_saved_bank,true);assert.equal(data.bank_version,bankProfile.updated_at);assert.equal(data.account,'');withdrawals++}
    if(op==='affiliate'||op==='affiliate-bank-save'||op==='affiliate-withdraw')return route.fulfill({json:{affiliate:{code:'RINACONTOH',coupon_code:'RINACONTOH',eligible:true,enabled:true,requested:true,discount:400000,commission_percent:30,referrals:2,paid_referrals:1,earned:available,member_id:member.id,member_name:member.name,contest_enabled:true,contest_code:'RINACONTOH',contest_identity_verified:verified,can_withdraw:verified,bank_profile:saved,wallet:{earned:available,paid:0,reserved:0,available,shortfall:0},payout_enabled:true,payout_minimum:10000,withdrawals:[],payout_inbox:{unread:0,items:[]},parent_coupon_code:'MAUCUAN',parent_coupons:[{code:'MAUCUAN',kind:'fixed',value:400000,discount:400000}]}}});
    return route.fulfill({json:{}})
   }
   return route.continue();
  });
  await page.goto(base+'/affiliasi#komisi');const box=page.locator('.walletBankProfile');
  await box.getByRole('button',{name:'Atur rekening',exact:true}).waitFor();
  assert.equal(await page.locator('#ajFunnel').count(),0);assert.equal(await page.locator('#ajWallet .payoutInbox').isVisible(),false);
  assert.ok(await page.getByRole('button',{name:'Cairkan komisi',exact:true}).isDisabled());
  await box.getByRole('button',{name:'Atur rekening',exact:true}).click();assert.ok(await box.getByText('Verifikasi identitas dulu sebelum menyimpan rekening.').isVisible());assert.ok(await box.getByRole('link',{name:'Hubungi admin'}).isVisible());assert.equal(await box.locator('form').isVisible(),false);assert.equal(saves,0);
  if(output)await page.screenshot({path:output+'/unverified-'+width+'.png',fullPage:true});
  verified=true;await page.getByRole('button',{name:'Muat ulang',exact:true}).click();await box.getByText('Belum diatur.',{exact:true}).waitFor();
  await box.getByRole('button',{name:'Atur rekening',exact:true}).click();await box.getByLabel('Nama bank',{exact:true}).fill(syntheticBank.bank);await box.getByLabel('Nama pemilik rekening',{exact:true}).fill(syntheticBank.holder);await box.getByLabel('Nomor rekening',{exact:true}).fill(syntheticBank.account);
  if(output)await page.screenshot({path:output+'/form-'+width+'.png',fullPage:true});
  await box.getByRole('button',{name:'Simpan rekening',exact:true}).click();await box.getByText('Rekening tersimpan.',{exact:true}).waitFor();assert.equal(saves,1);assert.ok(await box.getByText('BANK CONTOH · Rina Contoh · •••• 2345').isVisible());assert.equal(await box.getByText(syntheticBank.account,{exact:true}).count(),0);
  await page.reload();await box.getByText('BANK CONTOH · Rina Contoh · •••• 2345').waitFor();assert.ok(await page.getByRole('button',{name:'Cairkan komisi',exact:true}).isDisabled());
  available=30000;await page.getByRole('button',{name:'Muat ulang',exact:true}).click();await page.waitForFunction(()=>document.querySelector('#walletUnpaid').textContent==='Rp30.000');
  if(output)await page.screenshot({path:output+'/saved-'+width+'.png',fullPage:true});
  await page.getByRole('button',{name:'Cairkan komisi',exact:true}).click();assert.ok(await page.getByText(/Gunakan rekening tersimpan: BANK CONTOH/).isVisible());
  await page.locator('#withdrawForm input[name=amount]').fill('10000');await page.getByRole('button',{name:'Ajukan pencairan',exact:true}).click();await page.waitForTimeout(150);assert.equal(withdrawals,1);
  assert.equal(errors.length,0,errors.join(';'));assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth+1));
  console.log('PASS',width,'unverified gated, zero balance saved, masked reload, saved destination carries exact version, no overflow');await page.close();
 }
}finally{await browser.close()}
