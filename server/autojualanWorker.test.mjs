import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {autoWorker,instagramTemplateConfig} from './autojualanWorker.js';
import {migrateLead} from './leadFactoryMigration.js';
const account='a'.repeat(24),schedule='b'.repeat(24),id='12345678-1234-1234-1234-123456789012',ticket='c'.repeat(64);
const plan={id,kind:'submit',account_id:account,platform:'threads',target_id:'feed',schedule_at:new Date(Date.now()+86400000).toISOString(),body:'Test fixture only',media_url:null,media_type:null};
async function scenario(p,verify=true,providerFailure=false,wrongAccount=false,savedTopic='',providerPlatform='threads',templateMode='normal'){
 const original=globalThis.fetch,keys=['VITE_SUPABASE_URL','VITE_SUPABASE_PUBLISHABLE_KEY','HAJJI_TICKET_GATEWAY','REPLIZ_ACCESS_KEY','REPLIZ_SECRET_KEY'],old=keys.map(k=>process.env[k]);keys.forEach(k=>process.env[k]='fixture');process.env.VITE_SUPABASE_URL='https://db.test';
 let next=0,finish,posted=0,deleted=0,providerReads=0,templateConfig,templateCreates=0,templateSearches=0;const templateId='d'.repeat(24);
 if(['existing','wrongConfig','duplicate'].includes(templateMode)){templateConfig=instagramTemplateConfig(p.ig_keyword,p.ig_dm);if(templateMode==='wrongConfig')templateConfig.message.keyword.values[0].text='different';}
 globalThis.fetch=async(u,o)=>{const path=String(u);if(path.startsWith('https://db.test')){const r=JSON.parse(o.body);assert.equal(r.data.ticket,ticket);if(r.op==='open'||r.op==='release')return Response.json({ok:true});if(r.op==='next')return Response.json(next++?{empty:true}:p);if(r.op==='lead-next')return Response.json({empty:true});if(r.op==='verify')return Response.json({ok:verify});if(r.op==='finish'||r.op==='disconnect-result'){finish=r.data;return Response.json({ok:true});}throw Error('Unexpected DB call');}
 assert.ok(path.startsWith('https://api.repliz.com/public/'));
 if(path.endsWith('/account/'+account)){if(o.method==='DELETE'){deleted++;if(providerFailure)throw Error('simulated timeout');return new Response(null,{status:204});}providerReads++;if(p.kind==='disconnect'&&deleted)return new Response(null,{status:404});return Response.json({id:p.kind==='disconnect'&&wrongAccount?'wrong':account,type:providerPlatform,isConnected:true,generatedId:'fixture-ig'});}
 if(path.includes('/schedule?')&&o.method==='GET')return Response.json({docs:[],hasNextPage:false});
 if(path.includes('/template?')&&o.method==='GET'){templateSearches++;const name='AJ IG '+p.id;assert.equal(new URL(path).searchParams.get('search'),name);const docs=templateConfig?[{_id:templateId,name}]:[];if(templateMode==='duplicate')docs.push({_id:'e'.repeat(24),name});return Response.json({docs,hasNextPage:false,totalPages:1});}
 if(path.endsWith('/template')&&o.method==='POST'){templateCreates++;templateConfig=JSON.parse(o.body).config;if(templateMode==='timeout')throw Error('timeout after create');return Response.json(templateMode==='unknownResponse'?{}:{_id:templateId});}
 if(path.endsWith('/template/'+templateId))return Response.json({_id:templateId,name:'AJ IG '+p.id,config:templateConfig});
 if(path.endsWith('/schedule')&&o.method==='POST'){posted++;const b=JSON.parse(o.body);assert.equal(b.accountId,account);assert.equal(b.scheduleAt,p.schedule_at);assert.equal(b.topic,'');if(p.platform==='instagram'){assert.equal(b.templateId,templateId);assert.equal(b.type,'video');assert.equal(b.medias[0].url,p.media_url);}if(providerFailure)throw Error('simulated timeout');return Response.json({scheduleId:schedule});}
 if(path.endsWith('/schedule/'+schedule)){if(o.method==='DELETE'){deleted++;return new Response(null,{status:204});}return Response.json({id:schedule,status:'pending',accountId:wrongAccount?'wrong':account,scheduleAt:p.schedule_at,description:p.body,topic:savedTopic,...(p.platform==='instagram'?{type:'video',medias:[{url:p.media_url}],automation:templateConfig}:{})});}
 throw Error('Unexpected provider call');};
 const res={code:0,data:null,status(n){this.code=n;return this;},json(d){this.data=d;return this;}};
 try{await autoWorker({method:'POST',headers:{host:'autojualan.biz.id'},body:{ticket}},res);return {code:res.code,finish,posted,deleted,providerReads,templateCreates,templateSearches};}finally{globalThis.fetch=original;keys.forEach((k,i)=>old[i]===undefined?delete process.env[k]:process.env[k]=old[i]);}
}
test('automatic dispatcher schedules only after verify, records provider ID',async()=>{const r=await scenario(plan);assert.equal(r.code,200);assert.equal(r.posted,1);assert.equal(r.finish.state,'scheduled');assert.equal(r.finish.schedule_id,schedule);});
test('withdrawn consent prevents provider request',async()=>{const r=await scenario(plan,false);assert.equal(r.posted,0);assert.equal(r.finish.state,'cancelled');});
test('uncertain provider response is never retried',async()=>{const r=await scenario(plan,true,true);assert.equal(r.posted,1);assert.equal(r.finish.state,'uncertain');});
test('cancels only known pending schedule',async()=>{const r=await scenario({...plan,kind:'cancel',schedule_id:schedule});assert.equal(r.deleted,1);assert.equal(r.finish.state,'cancelled');});

test('first schedule readback verifies account/time/content',async()=>{const r=await scenario({...plan,first_for_target:true});assert.equal(r.finish.state,'scheduled');assert.equal(r.posted,1);});
test('first schedule mismatch retains ID and stops retry',async()=>{const r=await scenario({...plan,first_for_target:true},true,false,true);assert.equal(r.finish.state,'uncertain');assert.equal(r.finish.schedule_id,schedule);assert.equal(r.posted,1);});
test('never deletes a schedule belonging to a different account',async()=>{const r=await scenario({...plan,kind:'cancel',schedule_id:schedule},true,false,true);assert.equal(r.deleted,0);assert.equal(r.finish.state,'uncertain');});

const removal={kind:'disconnect',registration_id:'fixture-member',account_id:account,platform:'threads'};
test('disconnect deletes only verified account and requires readback 404',async()=>{const r=await scenario(removal);assert.equal(r.deleted,1);assert.equal(r.finish.removed,true);assert.equal(r.finish.account_id,account);});
test('disconnect never deletes mismatched provider account',async()=>{const r=await scenario(removal,true,false,true);assert.equal(r.deleted,0);assert.equal(r.finish.removed,false);});
test('disconnect timeout does not release local account',async()=>{const r=await scenario(removal,true,true);assert.equal(r.finish.removed,false);});

test('unexpected public topic on first Threads schedule is flagged without retry',async()=>{const r=await scenario({...plan,first_for_target:true},true,false,false,'HAJJI AUTO '+id);assert.equal(r.finish.state,'uncertain');assert.equal(r.finish.schedule_id,schedule);assert.equal(r.posted,1);});

test('retired WhatsApp group cannot create a provider schedule',async()=>{const r=await scenario({...plan,platform:'whatsapp',target_id:'123@g.us'});assert.equal(r.posted,0);assert.equal(r.finish.state,'cancelled');});

const leadPlan={id,account_id:account,schedule_id:schedule,platform:'threads',schedule_at:new Date(Date.now()+86400000).toISOString(),old_body:'old',new_body:'new'};
async function leadScenario({initial='old',consent=true,wrong=false,channel=false,timeout=false,custom=false}={}){
 let body=initial,puts=0,final;
 const db=async(op,d)=>{if(op==='lead-verify')return {ok:consent};if(op==='lead-finish'){final=d;return {ok:true};}throw Error('Unexpected operation');};
 const provider=async(path,method='GET',payload)=>{assert.equal(path,'/schedule/'+schedule);if(method==='PUT'){puts++;assert.equal(payload.scheduleAt,leadPlan.schedule_at);assert.equal(payload.topic,'');body=payload.description;if(timeout)throw Error('timeout after edit');return {};}assert.equal(method,'GET');return {id:schedule,accountId:wrong?'wrong':account,scheduleAt:leadPlan.schedule_at,status:'pending',type:'text',description:body,topic:'',medias:[],replies:[],additionalInfo:channel?{channel:{id:'123@g.us'}}:custom?{textAttachment:{text:'custom'}}:{isDraft:false}};};
 await migrateLead({db,provider,nonce:'d'.repeat(64),p:leadPlan});
 return {puts,final,body};
}
test('lead migration edits only existing pending schedule and verifies result',async()=>{const r=await leadScenario();assert.equal(r.puts,1);assert.equal(r.final.state,'verified');assert.equal(r.body,'new');});
test('lead migration resumes after provider success without duplicate edit',async()=>{const r=await leadScenario({initial:'new'});assert.equal(r.puts,0);assert.equal(r.final.state,'verified');});
test('lead migration never edits revoked or mismatched target',async()=>{for(const opts of [{consent:false},{wrong:true},{channel:true},{custom:true},{initial:'changed manually'}]){const r=await leadScenario(opts);assert.equal(r.puts,0);assert.equal(r.final.state,'review');}});
test('lead migration timeout uses retry and does not create a schedule',async()=>{const r=await leadScenario({timeout:true});assert.equal(r.puts,1);assert.equal(r.final.state,'retry');});

test('Instagram without explicit media and DM snapshot cannot publish',async()=>{
 for(const media of [{media_url:null,media_type:null},{media_url:'https://example.test/ig.jpg',media_type:'image'}]){
  const r=await scenario({...plan,platform:'instagram',...media},true,false,false,'','instagram');
  assert.equal(r.posted,0);assert.equal(r.providerReads,0);assert.equal(r.finish.state,'cancelled');
 }
});
test('Instagram disconnect only removes type-verified account and confirms 404',async()=>{
 const r=await scenario({...removal,platform:'instagram'},true,false,false,'','instagram');
 assert.equal(r.deleted,1);assert.equal(r.finish.removed,true);assert.equal(r.providerReads,2);
 const wrong=await scenario({...removal,platform:'instagram'},true,false,false,'','threads');
 assert.equal(wrong.deleted,0);assert.equal(wrong.finish.removed,false);
});

test('Instagram keyword config is only an exact-match response with own affiliate URL and one DM per person',()=>{const c=instagramTemplateConfig('MAU','Info\n\nDaftar gratis Kontes 50 Juta: https://autojualan.biz.id/50juta/ABC\n\nLink affiliate');assert.equal(c.message.keyword.values[0].keyword,'MAU');assert.equal(c.message.keyword.isExactMatch,true);assert.equal(c.message.condition.isExactMatch,true);assert.equal(c.message.limit.count,1);assert.equal(c.message.limit.value,2592000);assert.equal(c.reply.isActive,false);assert.equal(c.chat.isActive,false);assert.throws(()=>instagramTemplateConfig('MAU','https://example.com'));});

test('Instagram sends one video with verified exact DM template only after consent',async()=>{const p={...plan,platform:'instagram',target_id:'reels',body:'Komentar MAU',media_type:'video',media_url:'https://example.test/ig.mp4',ig_keyword:'MAU',ig_dm:'Daftar gratis Kontes 50 Juta: https://autojualan.biz.id/50juta/ABC',ig_identity_snapshot:'instagram:'+createHash('sha256').update('fixture-ig').digest('hex')};const r=await scenario(p,true,false,false,'','instagram');assert.equal(r.finish.state,'scheduled');assert.equal(r.posted,1);const denied=await scenario(p,false,false,false,'','instagram');assert.equal(denied.posted,0);assert.equal(denied.finish.state,'cancelled');});

const igPlan={...plan,platform:'instagram',target_id:'reels',body:'Komentar MAU',media_type:'video',media_url:'https://example.test/ig.mp4',ig_keyword:'MAU',ig_dm:'Daftar gratis Kontes 50 Juta: https://autojualan.biz.id/50juta/ABC',ig_identity_snapshot:'instagram:'+createHash('sha256').update('fixture-ig').digest('hex')};
test('Instagram reuses exact previously created template without creating another',async()=>{const r=await scenario(igPlan,true,false,false,'','instagram','existing');assert.equal(r.finish.state,'scheduled');assert.equal(r.posted,1);assert.equal(r.templateCreates,0);});
test('Instagram recovers a saved template from timeout or unknown response without repeating create',async()=>{for(const mode of ['timeout','unknownResponse']){const r=await scenario(igPlan,true,false,false,'','instagram',mode);assert.equal(r.finish.state,'scheduled');assert.equal(r.posted,1);assert.equal(r.templateCreates,1);assert.equal(r.templateSearches,2);}});
test('Instagram blocks duplicate or mismatched templates before scheduling',async()=>{for(const mode of ['duplicate','wrongConfig']){const r=await scenario(igPlan,true,false,false,'','instagram',mode);assert.equal(r.finish.state,'failed');assert.equal(r.posted,0);assert.equal(r.templateCreates,0);assert.match(r.finish.note,/template DM/);}});
