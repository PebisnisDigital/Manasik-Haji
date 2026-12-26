import test from 'node:test';
import assert from 'node:assert/strict';
import {adminBridge} from './autojualanBridge.js';
test('legacy manual bridge blocks Instagram before calling Repliz',async()=>{
 const keys=['VITE_SUPABASE_URL','VITE_SUPABASE_PUBLISHABLE_KEY','HAJJI_TICKET_GATEWAY','REPLIZ_ACCESS_KEY','REPLIZ_SECRET_KEY'],old=keys.map(k=>process.env[k]),original=globalThis.fetch;
 keys.forEach(k=>process.env[k]='fixture');process.env.VITE_SUPABASE_URL='https://db.test';
 let providerCalls=0,finished;
 globalThis.fetch=async(u,o)=>{if(!String(u).startsWith('https://db.test/')){providerCalls++;throw Error('unexpected provider request');}
  const req=JSON.parse(o.body);
  if(req.op==='claim')return Response.json({platform:'instagram',account_id:'a'.repeat(24),target_id:'feed',body:'Fixture',media_url:'https://example.test/fixture.jpg',media_type:'image',schedule_at:new Date(Date.now()+86400000).toISOString()});
  if(req.op==='finish'){finished=req.data;return Response.json({ok:true});}
  throw Error('unexpected db call');
 };
 const res={code:0,data:null,status(n){this.code=n;return this;},json(d){this.data=d;return this;}};
 try{
  await adminBridge({method:'POST',headers:{host:'autojualan.biz.id',origin:'https://autojualan.biz.id','content-type':'application/json',authorization:'Bearer fixture'},body:{id:'12345678-1234-1234-1234-123456789012',action:'submit',confirm:true}},res);
  assert.equal(res.code,409);assert.equal(providerCalls,0);assert.equal(finished.state,'failed');assert.match(finished.note,/belum mendukung publikasi otomatis/);
 }finally{globalThis.fetch=original;keys.forEach((k,i)=>old[i]===undefined?delete process.env[k]:process.env[k]=old[i]);}
});
