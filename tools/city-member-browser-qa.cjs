// Synthetic browser smoke for the integrated city (isolated QA branch only).
// Run with local static build server: BASE=http://127.0.0.1:4209 CHROMIUM_PATH=/path/to/headless_shell node tools/city-member-browser-qa.cjs
// Never point at production. All API calls are intercepted; no actual account/session/action.
const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const base=process.env.BASE||'http://127.0.0.1:4209';
assert(['127.0.0.1','localhost'].includes(new URL(base).hostname),'Local synthetic server only');
const paid={id:'HJ-AAAAAAAAAAAA',name:'Synthetic Alice',email:'alice@example.invalid',program:'hajj',avatar:'female',status:'approved',access_suspended:false};
const menus=['Profil','Affiliate','Jaringan','Komisi','Kamera','Grafis','Volume','Bank Konten'];
const out=(...v)=>console.log(new Date().toISOString(),...v);
async function attach(browser,fixture,opt={}) {
 const c=await browser.newContext({viewport:opt.viewport||{width:390,height:844},deviceScaleFactor:1,hasTouch:!!opt.touch,isMobile:!!opt.touch,timezoneId:'Asia/Jakarta',serviceWorkers:'block'});
 if(opt.noGL)await c.addInitScript(()=>{const o=HTMLCanvasElement.prototype.getContext;HTMLCanvasElement.prototype.getContext=function(type,...a){return /webgl/.test(type)?null:o.call(this,type,...a)}});
 const p=await c.newPage();const seen=[],unknown=[],errors=[],external=[],mutations=[];
 p.on('pageerror',e=>errors.push(String(e)));p.on('request',r=>seen.push(r.url()));
 await p.route('**/*',async r=>{
 const req=r.request(),u=new URL(req.url());if(u.origin!==base){external.push(u.origin+u.pathname);return r.abort();}
 const json=(obj,status=200)=>r.fulfill({status,contentType:'application/json',body:JSON.stringify(obj)});
 if(u.pathname==='/api/registration') return json({registration:fixture.reg},fixture.status||200);
 if(u.pathname==='/api/threads'){
 const action=u.searchParams.get('action');
 if(action==='auto-status')return json({affiliate_ready:true,code_ready:true,coupon_ready:true,parent_ready:true,enabled:true,packages:fixture.active?[{destination:'wa_status',dispatch_state:'approved',total:120,published:2,cancelled:0,issues:0,id:'synthetic',target_id:'synthetic-target',duration:30,start_date:'2026-12-26',accepted:120,queued:118}]:[]});
 if(action==='status')return json(fixture.active?{status:'connected',platform:fixture.platform||'whatsapp',accountId:'synthetic-wa',username:'synthetic'}:{status:'none'});
 mutations.push(action);return json({error:'blocked in QA'},403);
 }
 if(u.pathname==='/api/registration/progress-get')return json({progress:null});
 // Business frame wiring uses fixtures. Actual endpoint authorization is separate Node QA.
 if(opt.stubFrames&&(/\/affiliate\.html$/.test(u.pathname)||u.pathname==='/bankkonten'))return r.fulfill({contentType:'text/html',body:'<!doctype html><h1>Local synthetic frame '+u.searchParams.get('view')+'</h1>'});
 if(u.pathname.startsWith('/api/')){unknown.push(u.pathname);return json({error:'unmodeled QA endpoint'},403);}
 return r.continue();
 });
 return {p,c,seen,unknown,errors,external,mutations};
}
async function showMenu(p){await p.locator('[data-menu=MENU]').click();await p.locator('#dialog-title').filter({hasText:'MENU'}).waitFor();assert.deepEqual(await p.locator('[data-submenu]').allTextContents(),menus);}
async function close(p){await p.locator('#dialog-close').click();await p.locator('#city-dialog').waitFor({state:'hidden'});}
async function layout(p){return p.evaluate(()=>({width:innerWidth,scroll:document.documentElement.scrollWidth,menu:document.querySelector('[data-menu=MENU]').getBoundingClientRect().toJSON(),canvas:document.querySelector('#city-canvas').getBoundingClientRect().toJSON(),footer:document.querySelector('footer')!==null}))}
async function snapshot(p,name){if(!process.env.QA_SCREENSHOTS)return;await p.evaluate(()=>Object.defineProperty(document,'hidden',{configurable:true,value:true}));try{await p.screenshot({path:process.env.QA_SCREENSHOTS+'/'+name+'.png',timeout:90000});}finally{await p.evaluate(()=>delete document.hidden)}}
(async()=>{
 const browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_PATH||undefined,args:['--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
 try{
 for(const [name,reg,status] of [['anon',null,200],['pending',{...paid,status:'pending'},200],['suspended',{...paid,access_suspended:true},200],['malformed',{...paid,id:'incorrect'},200],['unavailable',null,503]]){
  const q=await attach(browser,{reg,status},{noGL:true});await q.p.goto(base+'/member-city.html');
  await q.p.locator('#city-access-retry').waitFor({state:'visible'});assert.equal(await q.p.locator('#city-app').isVisible(),false);
  assert.equal(q.seen.some(url=>url.includes('approved-engine')),false);assert.equal(q.seen.some(url=>url.includes('/api/threads')),false);
  assert.deepEqual(q.errors,[]);assert.deepEqual(q.external,[]);out(name,await q.p.locator('#city-access-title').textContent());await q.c.close();
 }
 if(!process.env.QA_SKIP_WEBGL)for(const [size,name] of [[{width:1366,height:768},'desktop'],[{width:390,height:844},'390'],[{width:320,height:568},'320']]){
  const q=await attach(browser,{reg:paid},{viewport:size,touch:name!=='desktop',stubFrames:true});const p=q.p;
  await p.goto(base+'/member-city.html');await p.locator('#city-app').waitFor({state:'visible'});await p.waitForFunction(()=>document.querySelector('#city-canvas').dataset.sceneMode==='continuous',null,{timeout:90000});
  const l=await layout(p);assert.equal(l.width,l.scroll);assert.equal(l.footer,false);assert(l.menu.x>=0&&l.menu.right<=l.width);assert(l.canvas.width>=l.width-1);
  out(name,'WEBGL',JSON.stringify(l),await p.locator('#city-canvas').evaluate(e=>({...e.dataset})));
  await snapshot(p,name+'-city');await showMenu(p);await snapshot(p,name+'-menu');
  if(name==='390'){
   await p.locator('#menu-profil').click();await p.getByText('Synthetic Alice',{exact:true}).waitFor();assert(await p.getByText('HJ-AAAAAAAAAAAA',{exact:true}).isVisible());
   await p.locator('#character-button').click();assert.equal(await p.locator('[data-character]').count(),2);await p.locator('[data-character=male]').click();
   await showMenu(p);await p.locator('#menu-profil').click();await p.locator('#missions-button').click();assert.equal(await p.locator('#dialog-body [data-room]').count(),11);assert.equal(await p.locator('#dialog-body [data-room=manasik]').getAttribute('data-house-state'),'locked');await close(p);
   for(const [sel,path] of [['affiliate','view=affiliate'],['jaringan','view=jaringan'],['komisi','view=commission'],['bank-konten','/bankkonten?embedded=1']]){
     await showMenu(p);await p.locator('#menu-'+sel).click();await p.locator('.city-business-frame').waitFor();assert((await p.locator('.city-business-frame').getAttribute('src')).includes(path));assert.equal(await p.locator('.city-business-frame').getAttribute('referrerpolicy'),'no-referrer');await close(p);
   }
   await showMenu(p);await p.locator('#menu-kamera').click();await p.locator('#camera-zoom').fill('1.25');await close(p);
   await showMenu(p);await p.locator('#menu-grafis').click();await p.locator('#graphics-quality').selectOption('hemat');await close(p);await p.waitForFunction(()=>document.querySelector('#city-canvas').dataset.graphicsQuality==='hemat');assert.equal(await p.locator('#city-canvas').getAttribute('data-pixel-ratio'),'0.75');
   await showMenu(p);await p.locator('#menu-volume').click();await p.locator('#volume-level').fill('35');assert((await p.locator('#dialog-info').textContent()).includes('Audio belum tersedia'));await close(p);
   const before=await p.locator('#city-canvas').getAttribute('data-player-z');await p.locator('#city-canvas').focus();await p.keyboard.down('w');await p.waitForTimeout(1400);await p.keyboard.up('w');await p.waitForTimeout(200);const after=await p.locator('#city-canvas').getAttribute('data-player-z');assert.notEqual(before,after);out('390 movement',before,after);
  }else await close(p);
  assert.deepEqual(q.errors,[]);assert.deepEqual(q.external,[]);assert.deepEqual(q.mutations,[]);out(name,'network safe',q.seen.length);await q.c.close();
 }
 if(!process.env.QA_WEBGL_ONLY)for(const [name,active,platform] of [['inactive',false],['active',true,'whatsapp'],['mismatch',true,'threads']]){
  const q=await attach(browser,{reg:{...paid,name:'Synthetic Bob',id:'HJ-BBBBBBBBBBBB'},active,platform},{noGL:true,stubFrames:true});const p=q.p;
  await p.goto(base+'/member-city.html');await p.locator('#practical').waitFor({state:'visible',timeout:60000});await p.waitForTimeout(500);
  await showMenu(p);await p.locator('#menu-profil').click();await p.getByText('Synthetic Bob',{exact:true}).waitFor();assert.equal(await p.getByText('Synthetic Alice',{exact:true}).count(),0);
  await p.locator('#missions-button').click();const state=await p.locator('#dialog-body [data-room=manasik]').getAttribute('data-house-state');assert.equal(state,name==='active'?'available':'locked');out(name,'Manasik',state);await p.locator('#dialog-body [data-room=manasik]').click();
  if(name==='active'){await p.locator('#practical [data-desk=lesson]').click();await p.getByRole('link',{name:'Masuk Game Manasik 3D'}).waitFor();assert.equal(await p.getByRole('link',{name:'Masuk Game Manasik 3D'}).getAttribute('href'),'/district.html?board=magic');await p.getByText('Bintang latihan tersimpan di server: 0 / 12.',{exact:false}).waitFor();await close(p);await p.locator('#practical [data-desk=exit]').click();}
  else{await p.getByText('Aktifkan AUTOJUALAN di WhatsApp Status atau Threads untuk membuka bonus game.',{exact:true}).waitFor();assert.equal(await p.getByRole('link',{name:'Masuk Game Manasik 3D'}).count(),0);await close(p);}
  await p.locator('#practical [data-room=ai01]').click();await p.locator('#practical [data-desk=lesson]').click();await p.locator('#dialog-body').getByText('Materi belum tersedia',{exact:true}).waitFor();await close(p);await p.locator('#practical [data-desk=exit]').click();
  await p.locator('#practical [data-room=library]').click();await p.locator('#practical [data-desk=lesson]').click();await p.waitForFunction(()=>document.querySelectorAll('#dialog-body .city-bonus article').length===2,null,{timeout:10000});out('library previews',await p.locator('#dialog-body .city-bonus article').allTextContents());await close(p);await p.locator('#practical [data-desk=exit]').click();
  await p.locator('#practical [data-room=office]').click();await p.locator('#practical [data-desk=instagram]').click();await p.locator('#dialog-body').getByText('Segera hadir',{exact:true}).waitFor();await close(p);await p.locator('#practical [data-desk=wa]').click();await p.locator('.city-activation h2').filter({hasText:'Bu Salma'}).waitFor();await p.waitForTimeout(700);await close(p);await p.locator('#practical [data-desk=threads]').click();await p.locator('.city-activation h2').filter({hasText:'Pak Hasan'}).waitFor();await p.waitForTimeout(700);await close(p);
  assert.deepEqual(q.mutations,[]);assert.deepEqual(q.external,[]);assert.deepEqual(q.errors,[]);out(name,'all practical paths OK, no mutations',q.seen.length);await q.c.close();
 }
 out('ALL SMOKE PASS');
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1});

