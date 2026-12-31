import { chromium } from 'playwright';
import assert from 'node:assert/strict';

const base=process.env.QA_BASE||'http://127.0.0.1:5181';
assert.equal(new URL(base).hostname,'127.0.0.1','Use only isolated local mocks');
const browser=await chromium.launch({executablePath:process.env.CHROME_BIN||undefined,headless:true,args:['--no-sandbox','--disable-dev-shm-usage']});
const bank={bank:'QA BANK',holder:'QA NAME',account:'01234567890',updated_at:'2026-12-31T08:00:00+00:00'};
const w={earned:50000,paid:0,reserved:0,available:50000,shortfall:0};
const member={id:'HJ-QA-BANK',name:'QA Member',affiliate_type:'paid',code:'QABANK',active:true,requested_at:'2026-12-25T00:00:00Z',referrals:1,paid_referrals:1,earned:50000,wallet:w};
const baseConfig={members:[member],withdrawals:[],enabled:true,discount:0,commission_percent:50,free_commission_percent:30,paid_referrals:1,earned:50000,payout_enabled:true,payout_minimum:10000,parent_coupons:[]};
const cors={'Access-Control-Allow-Origin':'*','Access-Control-Allow-Methods':'GET,POST,OPTIONS','Access-Control-Allow-Headers':'authorization,apikey,content-type,x-client-info'};
try{
 for(const width of [390,1366]){
  // Member can save a bank even if their balance is zero; only masked account returns to member.
  const page=await browser.newPage({viewport:{width,height:800}});let profile=null,bankSaves=0;page.on('dialog',d=>d.accept());
  const referral={eligible:true,enabled:true,requested:true,code:'QABANK',coupon_code:'QABANK',commission_percent:50,discount:0,referrals:0,paid_referrals:0,earned:0,wallet:{earned:0,paid:0,reserved:0,available:0,shortfall:0},can_withdraw:true,payout_enabled:false,payout_minimum:10000,withdrawals:[],member_name:'QA Member',member_id:member.id};
  await page.route('**/api/registration/**',async route=>{
   const op=new URL(route.request().url()).pathname.split('/').at(-1);
   if(op==='affiliate-bank-save'){assert.deepEqual(route.request().postDataJSON(),{bank:bank.bank,holder:bank.holder,account:bank.account});bankSaves++;profile={bank:bank.bank,holder:bank.holder,masked_account:'•••• 7890',updated_at:bank.updated_at};}
   if(op==='affiliate'||op==='affiliate-bank-save')return route.fulfill({json:{affiliate:{...referral,bank_profile:profile}}});
   return route.fulfill({json:{}});
  });
  await page.route('**/api/threads?*',r=>r.fulfill({json:{}}));
  await page.goto(base+'/affiliate.html?view=commission');
  const box=page.locator('.walletBankProfile');await box.getByRole('button',{name:'Isi rekening'}).click();
  await box.getByLabel('Nama bank',{exact:true}).fill(bank.bank);
  await box.getByLabel('Nama pemilik rekening',{exact:true}).fill(bank.holder);
  await box.getByLabel('Nomor rekening',{exact:true}).fill(bank.account);
  assert.ok(await box.evaluate(el=>el.scrollWidth<=el.clientWidth+1));
  await box.getByRole('button',{name:'Simpan rekening',exact:true}).click();
  await box.getByText('Rekening tersimpan.',{exact:true}).waitFor();
  assert.equal(bankSaves,1);assert.ok(await box.getByText('QA BANK · QA NAME · •••• 7890').isVisible());assert.equal(await box.getByText(bank.account,{exact:true}).count(),0);
  await page.reload();await box.getByRole('button',{name:'Ubah rekening'}).waitFor();assert.ok(await box.getByText('QA BANK · QA NAME · •••• 7890').isVisible());await page.close();

  // Admin opens the existing button; the full destination is requested only on demand.
  const admin=await browser.newPage({viewport:{width,height:800}});let lookup=0,records=0,bankAvailable=false,lastConfig=baseConfig;admin.on('dialog',d=>d.accept());
  const account={id:'qa-admin',email:'qa@example.test',app_metadata:{manasik_superadmin:true}};
  await admin.addInitScript(a=>sessionStorage.setItem('manasik-auth-v3',JSON.stringify({user:a,access_token:'mock',refresh_token:'mock',expires_at:Math.floor(Date.now()/1000)+3600})),account);
  await admin.route('https://qa-test.supabase.co/**',async r=>{
   const reply=json=>r.fulfill({status:200,headers:cors,json});
   if(r.request().method()==='OPTIONS')return reply({});
   const path=new URL(r.request().url()).pathname,body=r.request().postDataJSON()||{};
   if(path.endsWith('/auth/v1/user'))return reply(account);
   if(path.endsWith('/hajji_referral_admin')){
    if(body.op==='get')return reply(lastConfig);
    if(body.op==='payout-bank-get'){lookup++;assert.equal(body.data.id,member.id);return reply({name:member.name,available:50000,shortfall:0,bank_profile:bankAvailable?bank:null});}
    if(body.op==='payout-record-quick'){records++;assert.equal(body.data.id,member.id);assert.equal(body.data.amount,40000);assert.equal(body.data.confirmed,true);assert.equal(body.data.bank_version,bank.updated_at);assert.equal('account' in body.data,false);lastConfig={...baseConfig,members:[{...member,wallet:{...w,available:10000,paid:40000}}],withdrawals:[{id:body.data.request_id,registration_id:member.id,name:member.name,amount:40000,status:'paid',bank:bank.bank,holder:bank.holder,account:bank.account,created_at:bank.updated_at}]};return reply(lastConfig);}
   }
   return reply({});
  });
  await admin.goto(base+'/admin.html#referrals?tab=members');
  await admin.getByRole('button',{name:'Cairkan komisi',exact:true}).click();
  const modal=admin.locator('dialog.manualPayoutDialog');await modal.getByText('Member belum mengisi rekening pencairan.',{exact:false}).waitFor();
  assert.equal(await modal.getByRole('button',{name:'Catat sudah ditransfer'}).count(),0);await modal.getByRole('button',{name:'Tutup'}).click();
  bankAvailable=true;await admin.getByRole('button',{name:'Cairkan komisi',exact:true}).click();await modal.getByText(bank.account,{exact:true}).waitFor();
  assert.ok(await modal.getByText('QA BANK · QA NAME',{exact:true}).isVisible());assert.ok(await modal.getByText('Total dicairkan: Rp50.000',{exact:true}).isVisible());
  assert.ok(await modal.evaluate(el=>el.scrollWidth<=el.clientWidth+1));await modal.getByLabel('Nominal dicairkan (Rp)').fill('40000');
  await modal.getByRole('button',{name:'Catat sudah ditransfer'}).click();assert.equal(records,0);
  await modal.getByLabel('Saya sudah transfer ke rekening di atas dan memeriksa nama pemilik.').check();await modal.getByRole('button',{name:'Catat sudah ditransfer'}).click();
  await admin.getByText('Pencairan berhasil dicatat',{exact:true}).waitFor();assert.equal(lookup,2);assert.equal(records,1);await admin.close();
  console.log('PASS',width,'member zero balance saved, masked/reload, admin missing account blocked, correct destination, amount and confirmation');
 }
}finally{await browser.close();}
