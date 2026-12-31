import { chromium } from 'playwright';
import assert from 'node:assert/strict';
// Isolated mock API; never touches real member records.
const base=process.env.QA_URL||'http://127.0.0.1:5179/admin.html#tickets?product=autojualan';
assert.equal(new URL(base).hostname,'127.0.0.1','QA only on local admin with mock backend');
const browser=await chromium.launch({executablePath:process.env.CHROME_BIN||undefined,headless:true,args:['--no-sandbox']});
try {
 for(const width of [1366,390]){
  const page=await browser.newPage({viewport:{width,height:844}});
  const calls=[];
  const account={id:'qa-admin',email:'qa@example.test',app_metadata:{manasik_superadmin:true}};
  const entry={id:'HJ-QA-LATE',name:'QA Transfer',phone:'6280000000000',email:'qa@example.test',program:'hajj',avatar:'male',status:'pending',checkout_expired:true,amount:109000,access_suspended:false,created:'2026-12-31T00:18:58Z',updated_at:'2026-12-31T00:18:58Z',checkout_expires_at:'2026-12-31T00:48:58Z',approved:null,payment_method:'transfer'};
  const qris={...entry,id:'HJ-QA-QRIS',name:'QA QRIS',payment_method:'qris'};
  const pending={...entry,id:'HJ-QA-NORMAL',name:'QA Pending',checkout_expired:false};
  await page.addInitScript(account=>sessionStorage.setItem('manasik-auth-v3',JSON.stringify({user:account,access_token:'mock',refresh_token:'mock',expires_at:Math.floor(Date.now()/1000)+3600})),account);
  const reply=(route,body,status=200)=>route.fulfill({status,headers:{'Access-Control-Allow-Origin':'*','Access-Control-Allow-Methods':'GET,POST,OPTIONS','Access-Control-Allow-Headers':'authorization,apikey,content-type,x-client-info'},json:body});
  await page.route('https://qa-test.supabase.co/**',async route=>{
   if(route.request().method()==='OPTIONS')return reply(route,{});
   const path=new URL(route.request().url()).pathname;
   if(path.endsWith('/auth/v1/user'))return reply(route,account);
   const body=route.request().postDataJSON()||{};
   if(path.endsWith('/hajji_admin_crm')&&body.op==='queue'||path.endsWith('/hajji_ticket_admin')&&body.op==='member-list'){
    return reply(route,{crm_counts:{pending_new:1,pending_stale:0,due:0,reported:0,kulwa:0},rows:[entry,qris,pending],total:3,summary:{total:3,pending:entry.status==='pending'?1:1,reported:0,approved:entry.status==='approved'?1:0,revenue:entry.status==='approved'?109000:0},settings:{enabled:true,bank:'BNI',account:'1234',holder:'QA',extra_banks:[]}});
   }
   if(path.endsWith('/hajji_ticket_admin')&&body.op==='approve'){
    calls.push(body);entry.status='approved';entry.checkout_expired=false;entry.approved=new Date().toISOString();return reply(route,{ok:true});
   }
   if(path.endsWith('/hajji_ticket_admin')&&body.op==='issue'){calls.push(body);return reply(route,{href:'./index.html?access=1#token=aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa'});}
   if(path.endsWith('/hajji_ticket_admin')&&body.op==='support-group-get')return reply(route,{url:''});
   return reply(route,{});
  });
  await page.goto(base);
  await page.getByRole('button',{name:'Kelola QA QRIS',exact:true}).click();
  assert.equal(await page.getByRole('dialog').getByRole('button',{name:'Lunas / ACC pembayaran'}).count(),0);
  await page.getByRole('dialog').getByRole('button',{name:'Tutup',exact:true}).click();
  await page.getByRole('button',{name:'Kelola QA Transfer',exact:true}).click();
  await page.getByRole('dialog').getByRole('button',{name:'Lunas / ACC pembayaran'}).click();
  await page.getByRole('button',{name:'ACC PEMBAYARAN',exact:true}).click();
  assert.equal(calls.length,0,'cannot approve without verification and bank reference');
  await page.getByLabel('Referensi transaksi di mutasi bank').fill('QA-REFERENCE');
  await page.getByLabel('Saya sudah mencocokkan transfer masuk dengan nominal tagihan ini.').check();
  assert.ok(await page.getByRole('dialog').evaluate(el=>el.scrollWidth<=el.clientWidth+1));
  await page.getByRole('button',{name:'ACC PEMBAYARAN',exact:true}).click();
  await page.waitForFunction(()=>document.body.innerText.includes('Member aktif · Magic Link Autojualan'));
  assert.equal(calls.length,2);
  assert.deepEqual(calls[0].data,{id:entry.id,amount:109000,bank_reference:'QA-REFERENCE',confirmed:true,late_payment_confirmed:true,updated_at:entry.updated_at,single_link:true});
  assert.equal(calls[1].op,'issue');
  await page.getByRole('dialog').getByRole('button',{name:'Tutup',exact:true}).click();
  assert.ok(await page.locator('.ticketTableRow').filter({hasText:'QA Transfer'}).getByText('LUNAS',{exact:true}).isVisible());
  await page.getByRole('button',{name:'Kelola QA Pending',exact:true}).click();
  assert.ok(await page.getByRole('dialog').getByRole('button',{name:'Lunas / ACC pembayaran'}).isVisible());
  await page.close();
  console.log('PASS',width,'late transfer, confirmation, QRIS blocked, paid link and standard pending');
 }
} finally {await browser.close();}
