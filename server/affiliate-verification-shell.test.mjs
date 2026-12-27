import test from 'node:test';import assert from 'node:assert/strict';import {readFileSync} from 'node:fs';import {runInNewContext} from 'node:vm';
const file=readFileSync(new URL('../public/lp3-media/member-access.js',import.meta.url),'utf8');
function setup(hash){
 const historyCalls=[],requests=[],redirects=[],elements={};
 const location={search:'?verify=affiliate',pathname:'/member-area',hash,origin:'https://autojualan.biz.id',replace:url=>redirects.push(url)};
 runInNewContext(file,{document:{getElementById:id=>elements[id]??(elements[id]={hidden:true})},URLSearchParams,location,history:{replaceState:(...x)=>historyCalls.push(x)},fetch:async (url,options)=>{requests.push({url,options});return {ok:true,json:async()=>({ok:true})};},AbortController,setTimeout,clearTimeout,Error,TypeError});
 return {historyCalls,requests,redirects,elements};
}
test('wait screen does not send network or auto-redeem',()=>{let c=setup('');assert.equal(c.requests.length,0);assert.match(c.elements.accessStatus.textContent,/email/);assert.equal(c.elements.accessRetry.hidden,true);});
test('token removed from URL before deliberate POST; then only same-origin verification',async()=>{
 let token='a'.repeat(64),c=setup('#affiliate_token='+token);
 assert.equal(c.requests.length,0);assert.equal(c.historyCalls[0][2],'/member-area?verify=affiliate');
 c.elements.accessRetry.onclick();await new Promise(resolve=>setTimeout(resolve,15));
 assert.equal(c.requests.length,1);assert.equal(c.requests[0].url,'/api/registration/affiliate-verify');assert.equal(c.requests[0].options.body,JSON.stringify({token}));assert.deepEqual(c.redirects,['/member-area']);
});
test('invalid fragment not redeemed',()=>{let c=setup('#affiliate_token=invalid');assert.equal(c.requests.length,0);assert.equal(c.elements.accessRetry.hidden,true);assert.match(c.elements.accessTitle.textContent,/tidak valid/);});
