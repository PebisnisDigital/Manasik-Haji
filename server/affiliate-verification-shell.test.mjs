import test from 'node:test';import assert from 'node:assert/strict';import {readFileSync} from 'node:fs';import {runInNewContext} from 'node:vm';
const file=readFileSync(new URL('../public/lp3-media/member-access.js',import.meta.url),'utf8');
const free={memberAreaAccess:'affiliate_only',registration:{status:'affiliate_only',program:'affiliate_only',access_suspended:false}};
const paid={registration:{status:'approved',program:'hajj',access_suspended:false}};
function setup(hash,payload={},search='?verify=affiliate',pathname='/member-area'){
 const historyCalls=[],requests=[],redirects=[],elements={},events=[];
 const location={search,pathname,hash,origin:'https://autojualan.biz.id',replace:url=>redirects.push(url)};
 runInNewContext(file,{document:{getElementById:id=>elements[id]??(elements[id]={hidden:true})},URLSearchParams,location,history:{replaceState:(...x)=>{historyCalls.push(x);events.push('scrub');}},fetch:async (url,options)=>{requests.push({url,options});events.push('fetch');return {ok:true,json:async()=>payload};},AbortController,setTimeout,clearTimeout,Error,TypeError});
 return {historyCalls,requests,redirects,elements,events};
}
const wait=()=>new Promise(resolve=>setImmediate(resolve));
test('obsolete affiliate link scrubs token and checks only existing session',async()=>{
 const token='a'.repeat(64),c=setup('#affiliate_token='+token,free);await wait();
 assert.equal(c.historyCalls[0][2],'/member-area');
 assert.deepEqual(c.events,['scrub','fetch']);
 assert.equal(c.requests.length,1);assert.equal(c.requests[0].url,'/api/registration');
 assert.equal(c.requests[0].options.method,'GET');assert.equal(c.requests[0].options.body,undefined);
 assert.equal(c.requests[0].options.credentials,'same-origin');assert.deepEqual(c.redirects,['/affiliasi']);
});
test('missing or invalid stale token cannot redeem; shows safe recovery',async()=>{
 for(const hash of ['', '#affiliate_token=invalid', '#token='+'b'.repeat(64)]){
  const c=setup(hash);await wait();
  assert.equal(c.requests.length,1);assert.equal(c.requests[0].url,'/api/registration');assert.equal(c.requests[0].options.method,'GET');
  assert.equal(c.requests[0].options.body,undefined);assert.deepEqual(c.redirects,[]);
  assert.match(c.elements.accessStatus.textContent,/Gunakan Magic Link pribadi yang dikirim admin/);
  assert.equal(c.elements.accessRetry.hidden,false);assert.equal(c.elements.accessBack.hidden,false);
 }
});
test('ordinary paid member Magic Link still redeems on the original route',async()=>{
 const token='c'.repeat(64),c=setup('#token='+token,paid,'?access=1');await wait();
 assert.deepEqual(c.events,['scrub','fetch']);assert.equal(c.requests.length,1);
 assert.equal(c.requests[0].url,'/api/registration/redeem');assert.equal(c.requests[0].options.method,'POST');
 assert.equal(c.requests[0].options.body,JSON.stringify({token}));assert.deepEqual(c.redirects,['/member-area']);
});

test('retired contest Magic Link scrubs token and checks only session',async()=>{
 const c=setup('#token='+'d'.repeat(64),free,'?access=1&affiliate=1');await wait();
 assert.deepEqual(c.events,['scrub','fetch']);assert.equal(c.requests[0].url,'/api/registration');assert.equal(c.requests[0].options.method,'GET');assert.equal(c.requests[0].options.body,undefined);assert.deepEqual(c.redirects,['/affiliasi']);
});
test('contest entry opens automatically with a verified free session without token',async()=>{
 const c=setup('',free,'?access=1&kontes=1');await wait();
 assert.deepEqual(c.events,['fetch']);assert.equal(c.requests[0].url,'/api/registration');assert.equal(c.requests[0].options.method,'GET');assert.deepEqual(c.redirects,['/affiliasi']);
});
test('contest entry without current session never authenticates from token or contact data',async()=>{
 const c=setup('#token=bad',{},'?access=1&kontes=1');await wait();
 assert.equal(c.requests.length,1);assert.equal(c.requests[0].url,'/api/registration');assert.equal(c.requests[0].options.method,'GET');assert.equal(c.requests[0].options.body,undefined);assert.deepEqual(c.redirects,[]);assert.match(c.elements.accessStatus.textContent,/Gunakan Magic Link pribadi/);assert.equal(c.elements.accessBack.href,'/50juta');
});

test('affiliate entry rechecks a Strict session, ignores fragments and never redeems',async()=>{
 for(const [data,expected] of [[free,['/affiliasi']],[paid,['/member-area']],[{},[]]]){
  const c=setup('#token='+'a'.repeat(64),data,'?access=1','/affiliasi');await wait();
  assert.deepEqual(c.events,['scrub','fetch']);
  assert.equal(c.requests[0].url,'/api/registration');
  assert.equal(c.requests[0].options.method,'GET');
  assert.deepEqual(c.redirects,expected);
  if(!expected.length)assert.equal(c.elements.accessBack.href,'/50juta');
 }
});
test('standard login routes free sessions to affiliate and paid to the city',async()=>{
 for(const [data,expected] of [[free,['/affiliasi']],[paid,['/member-area']],[{},[]]]){
  const c=setup('',data,'?access=1');await wait();
  assert.deepEqual(c.redirects,expected);
 }
});

test('registered pending contest enters affiliate only; unregistered invoice stays locked',async()=>{
 const registered={memberAreaAccess:'affiliate_only',registration:{status:'pending',program:'hajj',access_suspended:false},contestRegistration:{status:'registered',product:'contest_50juta'}};
 const c=setup('',registered,'','/affiliasi');await wait();assert.deepEqual(c.redirects,['/affiliasi']);
 const denied=setup('',{...registered,contestRegistration:undefined},'','/affiliasi');await wait();assert.deepEqual(denied.redirects,[]);
});

test('admin-issued invoice recovery with affiliate destination restores registered pending contest session only',async()=>{
 const token='e'.repeat(64),registered={memberAreaAccess:'affiliate_only',registration:{status:'pending',program:'hajj',access_suspended:false},contestRegistration:{status:'registered',product:'contest_50juta'}};
 const c=setup('#token='+token,registered,'?access=resume&tujuan=affiliasi','/akses-member.html');await wait();
 assert.equal(c.requests[0].url,'/api/registration/resume');assert.equal(c.requests[0].options.method,'POST');assert.deepEqual(c.redirects,['/affiliasi']);
 const ordinary=setup('#token='+token,registered,'?access=resume','/akses-member.html');await wait();assert.deepEqual(ordinary.redirects,['/?resume-payment=1']);
 const denied=setup('#token='+token,{registration:registered.registration},'?access=resume&tujuan=affiliasi','/akses-member.html');await wait();assert.deepEqual(denied.redirects,[]);
});

test('admin-issued contest link uses dedicated redemption before existing session',async()=>{
 const token='a'.repeat(64),c=setup('#token='+token,{ok:true,next:'/affiliasi',memberAreaAccess:'affiliate_only'},'?access=contest','/akses-member.html');await wait();
 assert.deepEqual(c.events,['scrub','fetch']);assert.equal(c.historyCalls[0][2],'/akses-member.html?access=contest');
 assert.equal(c.requests[0].url,'/api/registration/contest-redeem');assert.equal(c.requests[0].options.method,'POST');assert.equal(c.requests[0].options.body,JSON.stringify({token}));
 assert.deepEqual(c.redirects,['/affiliasi']);
});
test('approved contest link and legacy paid link open member area',async()=>{
 const token='b'.repeat(64);
 const c=setup('#token='+token,{ok:true,next:'/member-area',memberAreaAccess:'paid'},'?access=contest','/akses-member.html');
 const legacy=setup('#token='+token,paid,'?access=1','/akses-member.html');
 await wait();
 assert.equal(c.requests[0].url,'/api/registration/contest-redeem');
 assert.equal(legacy.requests[0].url,'/api/registration/redeem');
 for(const x of [c,legacy]){assert.deepEqual(x.events,['scrub','fetch']);assert.deepEqual(x.redirects,['/member-area']);}
});
test('invalid contest link cannot redeem or open a paid route',async()=>{
 const c=setup('#token='+'a'.repeat(64),{ok:true,next:'/affiliasi',memberAreaAccess:'paid'},'?access=contest','/akses-member.html');await wait();
 assert.deepEqual(c.redirects,[]);assert.match(c.elements.accessStatus.textContent,/Magic Link Kontes tidak aktif/);assert.equal(c.elements.accessHelp.hidden,false);
 const bad=setup('#token=bad',{},'?access=contest','/akses-member.html');await wait();
 assert.equal(bad.requests.length,0);assert.deepEqual(bad.redirects,[]);assert.match(bad.elements.accessStatus.textContent,/tidak valid/);
});
test('signup offers direct access and private self-service recovery without an admin handoff',()=>{
 const html=readFileSync(new URL('../kontes.html',import.meta.url),'utf8'),script=readFileSync(new URL('../src/kontesRegistration.ts',import.meta.url),'utf8');
 assert.match(html,/id="contest-entry"[^>]+href="https:\/\/autojualan\.biz\.id\/affiliasi"/);
 assert.match(html,/id="contest-group-link"[^>]+href="https:\/\/autojualan\.biz\.id\/api\/registration\/contest-group-open"/);
 assert.match(html,/type="password" id="contest-link"/);
 assert.doesNotMatch(html+script,/contest-report-admin|wa\.me|adminDelivery|Konfirmasi ke Admin/);
 assert.ok(script.includes("location.replace('/member-area')"));
 assert.ok(script.includes("location.replace('/affiliasi')"));
});

test('free dashboard exposes only the Autojualan sales link and workflow',()=>{
 const dashboard=readFileSync(new URL('../src/contestDashboard.ts',import.meta.url),'utf8');
 const help=readFileSync(new URL('../src/memberHelp.ts',import.meta.url),'utf8');
 assert.match(dashboard,/Link jualan Autojualan/);
 assert.doesNotMatch(dashboard,/promoTexts|ajMaterials|ajSalesText|ajCopy|Contoh konten siap pakai/);
 assert.doesNotMatch(dashboard,/Undang ikut kontes gratis|Salin link kontes|id="ajInvite"|id="ajPoster"|tutorial\('contest'\)/);
 assert.match(dashboard,/id="ajUpgrade"><a href="https:\/\/autojualan\.biz\.id\/" target="_top">UPGRADE<\/a>/);
 assert.match(dashboard,/<span>KONTES<\/span><strong>50 JUTA<\/strong>/);
 assert.doesNotMatch(dashboard,/mountContestGroupAccess|>Grup WA</);
 assert.match(dashboard,/mountDirectReferrals/);
 assert.match(dashboard,/mountContestTransfer/);
 assert.match(help,/Bagikan hanya link jualan AUTOJUALAN/);
});



test('Cara Kerja shows a continuously repeating sales cycle without content samples',()=>{
 const dashboard=readFileSync(new URL('../src/contestDashboard.ts',import.meta.url),'utf8');
 const motion=readFileSync(new URL('../src/contestWorkMotion.ts',import.meta.url),'utf8');
 const css=readFileSync(new URL('../src/contestWorkMotion.css',import.meta.url),'utf8');
 const page=readFileSync(new URL('../src/affiliatePage.ts',import.meta.url),'utf8');
 for(const label of ['Salin link afiliasi','Promosikan AUTOJUALAN','Orang membeli','Dapat komisi','Ulangi setiap hari'])assert.ok(motion.includes(label),label);
 assert.match(motion,/viewBox="0 0 420 390"/);
 assert.match(motion,/href="#link"/);
 assert.match(motion,/href="#jaringan"/);
 assert.match(motion,/href="#komisi"/);
 assert.match(dashboard,/id="ajLink"/);
 assert.doesNotMatch(motion,/href="#ajMaterials"|lihat contoh konten/i);
 assert.match(dashboard,/motion\.setRate\(a\.commission_percent\)/);
 assert.match(page,/commission_percent:a\.commission_percent/);
 assert.match(motion,/pembayaran pembeli terverifikasi/);
 assert.match(motion,/requestAnimationFrame\(tick\)/);
 assert.match(motion,/arcPoint\(step,phase\)/);
 assert.match(motion,/reduced\.matches\?3000:2000/);
 assert.match(motion,/id="ajCycleTraveler"/);
 assert.match(css,/ajCycleCurrent/);
 assert.doesNotMatch(motion,/pauseAnimations|IntersectionObserver|toggle\.hidden=reduced/);
 assert.match(motion,/Langkah /);
 assert.match(motion,/badge\(210,14,1\)/);
 assert.match(motion,/badge\(350,131,2\)/);
 assert.match(motion,/badge\(210,258,3\)/);
 assert.match(motion,/badge\(70,131,4\)/);
 assert.doesNotMatch(motion,/data-motion-step/);
});


test('free affiliate has a dedicated Passive Income tab and no mission checklist in Link',()=>{
 const dashboard=readFileSync(new URL('../src/contestDashboard.ts',import.meta.url),'utf8');
 const css=readFileSync(new URL('../src/contestDashboard.css',import.meta.url),'utf8');
 const link=dashboard.slice(dashboard.indexOf('<section id="aj-link"'),dashboard.indexOf('</section>',dashboard.indexOf('<section id="aj-link"')));
 const tasks=dashboard.slice(dashboard.indexOf('<section id="aj-tugas"'),dashboard.indexOf('<section id="aj-jaringan"'));
 const how=dashboard.slice(dashboard.indexOf('<section id="aj-promosi"'),dashboard.indexOf('</section>`;'));
 assert.doesNotMatch(dashboard,/mountContestDailyMission|ajDailyMission|Misi Hari Ini/);
 assert.doesNotMatch(link,/type="checkbox"/);
 assert.match(dashboard,/id:'link',label:'Link & Komisi'/);
 assert.match(link,/id="ajWallet"/);
 assert.doesNotMatch(dashboard,/id="aj-komisi"/);
 assert.match(dashboard,/return hash==='#komisi'\|\|pages.some/);
 assert.match(dashboard,/\$\('ajWallet'\)\.append\(wallet\)/);
 assert.match(dashboard,/id:'tugas',label:'Passive Income'/);
 assert.deepEqual([...dashboard.matchAll(/\{id:'(link|jaringan|komisi|promosi|tugas)',label:/g)].map(m=>m[1]),['link','jaringan','promosi','tugas']);
 assert.doesNotMatch(tasks,/Jualan setiap hari|Jadi affiliate bukan sekadar punya link|Pilih cara jualanmu/);
 assert.doesNotMatch(tasks,/ajDailyTasks|ajTaskList|Tugas hari ini/);
 const carousel=readFileSync(new URL('../src/contestPassiveCarousel.ts',import.meta.url),'utf8');
 assert.match(tasks,/id="ajPassiveCarousel"/);
 assert.ok(tasks.indexOf('id="ajPassiveCarousel"') < tasks.indexOf('class="ajCompare"'));
 assert.equal((carousel.match(/aria-label="Pesan [1-5] dari 5"/g)||[]).length,5);
 assert.match(carousel,/requestAnimationFrame\(tick\)/);
 assert.match(carousel,/new Audio\(\)/);
 assert.match(carousel,/voiceLengths/);
 assert.match(carousel,/Nyalakan suara/);
 assert.match(carousel,/voice\.currentTime/);
 assert.equal((carousel.match(/\$\{scene\([0-4]\)\}/g)||[]).length,5);
 assert.match(carousel,/Komisi masuk saat pembelian lunas/);
 assert.match(dashboard,/passiveCarousel\.setVisible\(current\.id==='tugas'\)/);
 assert.match(tasks,/role="columnheader">Fitur<\/div>/);
 assert.match(tasks,/role="columnheader">Affiliate<strong id="ajCompareFreeRate">30%/);
 assert.match(tasks,/role="columnheader">Affiliate<strong>50%/);
 assert.equal((tasks.match(/role="rowheader"/g)||[]).length,10);
 assert.equal((tasks.match(/class="ajCompareMark is-no"/g)||[]).length,7);
 assert.equal((tasks.match(/class="ajCompareMark is-yes"/g)||[]).length,13);
 assert.match(css,/grid-template-columns:minmax\(0,2fr\) repeat\(2,minmax\(0,1fr\)\)/);
 assert.match(tasks,/Kalau Mau Dijadikan Passive Income, Begini Caranya\?/);
 assert.match(tasks,/27 e-book bisnis/);
 assert.match(tasks,/Game Manasik Haji 3D/);
 assert.equal((tasks.match(/class="ajCompareClasses">([\s\S]*?)<\/ul>/)?.[1].match(/<li>/g)||[]).length,8);
 assert.ok(tasks.indexOf('class="ajUpgradePitch"') < tasks.indexOf('class="ajCompare"') && tasks.indexOf('class="ajCompare"') < tasks.indexOf('class="ajUpgradeCta"'));
 assert.match(tasks,/id="ajCompareFreeRate">30%/);
 assert.match(tasks,/<strong>50%<\/strong>/);
 assert.match(tasks,/href="https:\/\/autojualan\.biz\.id\/" target="_top">UPGRADE KE AUTOJUALAN/);
 assert.match(how,/id="ajWorkMotion"/);
 assert.match(how,/Cara Jualan Setiap Hari/);
 assert.ok(how.indexOf('id="ajWorkMotion"') < how.indexOf('id="ajDailySellingTitle"'));
 assert.equal((how.match(/class="ajTaskNum"/g)||[]).length,4);
 assert.doesNotMatch(how,/ajUpgradeOffer/);
 assert.match(css,/grid-template-columns:repeat\(4,minmax\(0,1fr\)\)/);
});
