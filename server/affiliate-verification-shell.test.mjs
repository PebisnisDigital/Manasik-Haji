import test from 'node:test';import assert from 'node:assert/strict';import {readFileSync} from 'node:fs';import {runInNewContext} from 'node:vm';
const file=readFileSync(new URL('../public/lp3-media/member-access.js',import.meta.url),'utf8');
const free={memberAreaAccess:'affiliate_only',registration:{status:'affiliate_only',program:'affiliate_only',access_suspended:false}};
const paid={registration:{status:'approved',program:'hajj',access_suspended:false}};
function setup(hash,payload={},search='?verify=affiliate'){
 const historyCalls=[],requests=[],redirects=[],elements={},events=[];
 const location={search,pathname:'/member-area',hash,origin:'https://autojualan.biz.id',replace:url=>redirects.push(url)};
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
 assert.equal(c.requests[0].options.credentials,'same-origin');assert.deepEqual(c.redirects,['/member-area']);
});
test('missing or invalid stale token cannot redeem; shows safe recovery',async()=>{
 for(const hash of ['', '#affiliate_token=invalid', '#token='+'b'.repeat(64)]){
  const c=setup(hash);await wait();
  assert.equal(c.requests.length,1);assert.equal(c.requests[0].url,'/api/registration');assert.equal(c.requests[0].options.method,'GET');
  assert.equal(c.requests[0].options.body,undefined);assert.deepEqual(c.redirects,[]);
  assert.match(c.elements.accessStatus.textContent,/Magic Link pribadi atau browser saat mendaftar/);
  assert.equal(c.elements.accessRetry.hidden,false);assert.equal(c.elements.accessBack.hidden,false);
 }
});
test('ordinary paid member Magic Link still redeems on the original route',async()=>{
 const token='c'.repeat(64),c=setup('#token='+token,paid,'?access=1');await wait();
 assert.deepEqual(c.events,['scrub','fetch']);assert.equal(c.requests.length,1);
 assert.equal(c.requests[0].url,'/api/registration/redeem');assert.equal(c.requests[0].options.method,'POST');
 assert.equal(c.requests[0].options.body,JSON.stringify({token}));assert.deepEqual(c.redirects,['/member-area']);
});

test('new contest magic link is scrubbed before explicit redemption and uses its own endpoint',async()=>{
 const token='d'.repeat(64),c=setup('#token='+token,{ok:true,next:'/member-area'},'?access=1&affiliate=1');await wait();
 assert.deepEqual(c.events,['scrub']);assert.equal(c.requests.length,0);assert.equal(c.elements.accessRetry.hidden,false);
 c.elements.accessRetry.onclick();await wait();assert.equal(c.requests[0].url,'/api/registration/affiliate-magic-redeem');assert.equal(c.requests[0].options.body,JSON.stringify({token}));assert.deepEqual(c.redirects,['/member-area']);
});
test('invalid contest link never makes a network request',async()=>{
 const c=setup('#token=bad',{},'?access=1&affiliate=1');await wait();assert.equal(c.requests.length,0);assert.equal(c.elements.accessRetry.hidden,true);
});
