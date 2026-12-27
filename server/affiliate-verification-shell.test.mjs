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
  assert.match(c.elements.accessStatus.textContent,/Gunakan browser saat mendaftar atau hubungi admin/);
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
 assert.equal(c.requests.length,1);assert.equal(c.requests[0].url,'/api/registration');assert.equal(c.requests[0].options.method,'GET');assert.equal(c.requests[0].options.body,undefined);assert.deepEqual(c.redirects,[]);assert.match(c.elements.accessStatus.textContent,/Gunakan browser saat mendaftar/);assert.equal(c.elements.accessBack.href,'/50juta');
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
test('standard login checks send only active paid sessions into the member area',async()=>{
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
