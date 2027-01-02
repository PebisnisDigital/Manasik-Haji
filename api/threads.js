import {autoWorker} from '../server/autojualanWorker.js';
import {adminBridge} from '../server/autojualanBridge.js';
import {capacityAdmin,getCapacity} from '../server/autojualanCapacity.js';
import {clearWaReconnect,readWaReconnect,saveWaReconnect} from '../server/waReconnectSession.js';
import {randomBytes,createHash} from 'node:crypto';
import {APP_ORIGIN,appOrigin,isAppPost} from '../server/autojualanDomain.js';
const enabled=()=>Boolean(process.env.REPLIZ_ACCESS_KEY&&process.env.REPLIZ_SECRET_KEY);
class Err extends Error{constructor(status,message,stage){super(message);this.status=status;this.stage=stage;}}
async function rpc(secret,op,data={}){
 const url=process.env.VITE_SUPABASE_URL,key=process.env.VITE_SUPABASE_PUBLISHABLE_KEY,k=process.env.HAJJI_TICKET_GATEWAY;
 if(!url||!key||!k)throw new Err(503,'Database belum dikonfigurasi.');
 const r=await fetch(url+'/rest/v1/rpc/hajji_threads_gateway',{method:'POST',headers:{apikey:key,'Content-Type':'application/json'},body:JSON.stringify({k,op,secret,data}),signal:AbortSignal.timeout(7000)});
 if(!r.ok){console.warn('AUTOJUALAN DB',op,r.status);throw new Err(503,'Database AUTOJUALAN belum siap.','db-'+op);}const d=await r.json();if(d.error){console.warn('AUTOJUALAN DB rejected',op);throw new Err(403,d.error,'db-'+op);}return d;
}
async function repliz(path,method='GET',data,base='/account'){
 const access=process.env.REPLIZ_ACCESS_KEY,secret=process.env.REPLIZ_SECRET_KEY;
 if(!access||!secret)throw new Err(503,'Koneksi AUTOJUALAN belum siap. Silakan hubungi tim support.');
 const r=await fetch('https://api.repliz.com/public'+base+path,{method,headers:{Authorization:'Basic '+Buffer.from(access+':'+secret).toString('base64'),'Content-Type':'application/json'},...(method==='POST'||method==='PUT'?{body:JSON.stringify(data??{})}:{}),signal:AbortSignal.timeout(10000),redirect:'error'});
 if(!r.ok){const stage=path.startsWith('/whatsapp/session')?'wa-session':path==='/whatsapp/connect'?'wa-connect':base==='/addon'?'wa-groups':'account';console.warn('AUTOJUALAN provider',stage,method,r.status);throw new Err(r.status,r.status===402?'Kapasitas layanan AUTOJUALAN belum tersedia.':r.status===429?'Layanan sedang sibuk. Coba lagi sebentar.':'Repliz belum dapat memproses permintaan ('+stage+', HTTP '+r.status+').',stage);}
 return r.status===204?{}:r.json();
}
// A failed quota lookup must never be reported as free capacity.
async function capacityFull(secret,platform){
 let queued=false;
 try{queued=(await rpc(secret,'capacity-wait',{platform})).queued===true;}catch{console.warn('AUTOJUALAN capacity waitlist unavailable');}
 return new Err(402,queued?'Slot AUTOJUALAN sedang penuh. Kamu tercatat dalam daftar tunggu. Coba lagi setelah kapasitas ditambah.':'Slot AUTOJUALAN sedang penuh. Coba lagi setelah admin menambah kapasitas.','capacity-full');
}
async function requireCapacity(secret,platform){
 let c;try{c=await getCapacity();}catch{throw new Err(503,'Kapasitas AUTOJUALAN belum dapat diperiksa. Coba lagi nanti.','capacity-check');}
 if(c.remaining===0)throw await capacityFull(secret,platform);
}
// Accept only a PNG/JPEG image, never a provider URL or arbitrary markup.
export function normalizeWaQr(value){
 if(typeof value!=='string'||value.length>400000)return '';
 const b=value.replace(/^data:image\/(?:png|jpeg|jpg);base64,/i,'').replace(/\s/g,'');
 if(!b||!(/^[A-Za-z0-9+/]+={0,2}$/.test(b)))return '';
 try{const bytes=Buffer.from(b,'base64');if(bytes.length<16)return '';const png=bytes.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10]));const jpeg=bytes[0]===255&&bytes[1]===216&&bytes[2]===255;return png?'data:image/png;base64,'+b:jpeg?'data:image/jpeg;base64,'+b:'';}catch{return '';}
}
// Provider-issued user JIDs only. Device suffix is not account identity.
// LID and phone number namespaces must never be equated by their digits.
export function normalizeWaIdentity(value){
 if(typeof value!=='string'||value.length>128)return null;
 const m=value.trim().match(/^(\d{5,20})(?:_\d{1,3})?(?::\d{1,5})?@(s\.whatsapp\.net|c\.us|lid)$/i);
 return m?m[1]+'@'+(m[2].toLowerCase()==='lid'?'lid':'s.whatsapp.net'):null;
}
function identityShape(value){
 if(typeof value!=='string')return 'missing';
 if(!value.trim())return 'empty';
 const v=normalizeWaIdentity(value);
 return v?v.endsWith('@lid')?'lid':'phone': 'unsupported';
}
function callback(res){
 const nonce=randomBytes(18).toString('base64');res.setHeader('Content-Type','text/html; charset=utf-8');res.setHeader('Content-Security-Policy',"default-src 'none'; script-src 'nonce-"+nonce+"'; connect-src 'self'; base-uri 'none'; frame-ancestors 'none'; style-src 'unsafe-inline'");
 return res.status(200).send('<!doctype html><html lang="id"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>AUTOJUALAN</title><style>body{font:16px system-ui;max-width:480px;margin:12vh auto;padding:22px;color:#25211b;background:#fffdf8}a{display:inline-block;padding:12px 16px;border-radius:8px;background:#d6b46b;color:#25211b;font-weight:700;text-decoration:none}</style><h1>AUTOJUALAN</h1><p id="note" role="status">Menyelesaikan koneksi Threads…</p><a href="/district.html?board=magic&autojualan=1">Kembali ke AUTOJUALAN</a><script nonce="'+nonce+'">(function(){var q=new URLSearchParams(location.search),code=q.get("code"),state=q.get("flow"),note=document.getElementById("note");try{history.replaceState(null,"","/api/threads?action=callback");}catch(e){}function post(action,data){return fetch("/api/threads?action="+action,{method:"POST",credentials:"same-origin",cache:"no-store",headers:{"Content-Type":"application/json"},body:JSON.stringify(data)}).then(function(r){return r.json().then(function(d){if(!r.ok)throw Error(d.error||"Koneksi gagal.");return d;});});}var backPath="/district.html?board=magic&autojualan=1";try{if(state&&sessionStorage.getItem("hajji-lobby-threads-return")===state){sessionStorage.removeItem("hajji-lobby-threads-return");backPath="/member-area?aktivasi=1";}}catch(e){}document.querySelector("a").href=backPath;function back(){location.replace(backPath);}if(!state||!(/^[a-f0-9]{64}$/.test(state))){note.textContent="Sesi otorisasi tidak lengkap. Kembali ke game, lalu klik Coba Login Lagi.";}else if(!code||q.has("error")){post("threads-cancel-flow",{state:state}).then(function(){note.textContent="Login dibatalkan. Silakan kembali dan hubungkan ulang.";}).catch(function(e){note.textContent=e.message;});}else{post("connect",{code:code,state:state}).then(function(d){if(d.status!=="connected")throw Error("Koneksi belum terverifikasi. Periksa status dari game.");note.textContent="Threads berhasil terhubung. Membuka AUTOJUALAN…";back();}).catch(function(e){note.textContent=(e.message||"Koneksi belum terverifikasi.")+" Kembali ke AUTOJUALAN untuk memeriksa status. Jika sesi berbeda, buka Magic Link pribadi di browser yang sama.";});}})();</script></html>');
}
// Instagram OAuth is intentionally connection-only until a reviewed media bank
// and separate explicit publication consent are available. Same member/one platform.
const igState=v=>typeof v==='string'&&/^[a-f0-9]{64}$/.test(v);
const providerId=v=>typeof v==='string'&&/^[a-f0-9]{24}$/.test(v);
function igIdentity(a){
 const id=a?.generatedId;
 return typeof id==='string'&&id.length>0&&id.length<=128&&id.trim()===id?'instagram:'+createHash('sha256').update(id).digest('hex'):null;
}
function checkedIgAccount(a,aid){
 if(!providerId(aid)||a?.type!=='instagram'||(a.id??a._id)!==aid||typeof a.isConnected!=='boolean'||!igIdentity(a))throw new Err(409,'Identitas akun Instagram belum dapat dipastikan. Hubungi admin.','ig-account');
 return a;
}
async function igAuthorize(req,state,reconnect){
 const redirect=appOrigin(req.headers.host)+'/api/threads?action=ig-callback&flow='+state+(reconnect?'&reconnect=1':'');
 const auth=await repliz('/instagram/authorize?'+new URLSearchParams({redirect}));
 let url;try{url=new URL(auth.url);}catch{throw new Err(502,'URL login Instagram tidak valid.','ig-authorize-url');}
 if(url.protocol!=='https:'||url.port||url.username||url.password||!['instagram.com','www.instagram.com','api.instagram.com'].includes(url.hostname))throw new Err(502,'URL login Instagram tidak valid.','ig-authorize-url');
 return url.href;
}
function igCallback(res){
 const nonce=randomBytes(18).toString('base64');res.setHeader('Content-Type','text/html; charset=utf-8');res.setHeader('Content-Security-Policy',"default-src 'none'; script-src 'nonce-"+nonce+"'; connect-src 'self'; base-uri 'none'; frame-ancestors 'none'; style-src 'unsafe-inline'");
 return res.status(200).send('<!doctype html><html lang="id"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>AUTOJUALAN Instagram</title><style>body{font:16px system-ui;max-width:480px;margin:12vh auto;padding:22px;color:#25211b;background:#fffdf8}a{display:inline-block;padding:12px 16px;border-radius:8px;background:#ffea00;color:#25211b;font-weight:700;text-decoration:none}</style><h1>AUTOJUALAN</h1><p id="note" role="status">Menyelesaikan koneksi Instagram…</p><a href="/member-area?aktivasi=instagram">Kembali ke AUTOJUALAN</a><script nonce="'+nonce+'">(function(){var q=new URLSearchParams(location.search),code=q.get("code"),state=q.get("flow"),reconnect=q.get("reconnect")==="1",note=document.getElementById("note");try{history.replaceState(null,"","/api/threads?action=ig-callback");}catch(e){}function post(action,data){return fetch("/api/threads?action="+action,{method:"POST",credentials:"same-origin",cache:"no-store",headers:{"Content-Type":"application/json"},body:JSON.stringify(data)}).then(function(r){return r.json().then(function(d){if(!r.ok)throw Error(d.error||"Koneksi gagal.");return d;});});}var backPath="/member-area?aktivasi=instagram";if(!state||!(/^[a-f0-9]{64}$/.test(state))){note.textContent="Sesi otorisasi tidak lengkap. Kembali dan hubungkan ulang.";}else if(!code||q.has("error")){post(reconnect?"ig-reconnect-cancel":"ig-cancel-flow",{state:state}).then(function(){note.textContent="Login dibatalkan. Silakan kembali dan hubungkan ulang.";}).catch(function(e){note.textContent=e.message;});}else{post(reconnect?"ig-reconnect-connect":"ig-connect",{code:code,state:state}).then(function(d){if(d.status!=="connected"||d.platform!=="instagram")throw Error("Koneksi belum terverifikasi.");note.textContent="Instagram berhasil terhubung. Membuka AUTOJUALAN…";location.replace(backPath);}).catch(function(e){note.textContent=e.message+" Kembali ke AUTOJUALAN untuk memeriksa status. Jika sesi berbeda, buka Magic Link di browser yang sama.";});}})();</script></html>');
}
async function igFlow(req,secret,op,data){
 if(!igState(secret))throw new Err(403,'Sesi member tidak ditemukan. Buka Magic Link di browser yang sama.','ig-session');
 const ig=(action,payload={})=>rpc(secret,action,{...payload,platform:'instagram'});
 if(op==='ig-cancel-flow'||op==='ig-reconnect-cancel'){
  if(!igState(data.state))throw new Err(400,'Sesi tidak valid.');
  await ig(op==='ig-cancel-flow'?'cancel_unstarted':'ig-reconnect-cancel',{state:data.state});
  return {status:op==='ig-cancel-flow'?'none':'disconnected',platform:'instagram'};
 }
 if(op==='ig-start'){
  if(data.consent!==true)throw new Err(400,'Persetujuan koneksi diperlukan.');
  if((await rpc(secret,'auto-status')).affiliate_ready!==true)throw new Err(403,'Atur kode affiliate dan kupon pribadi terlebih dahulu.');
  await requireCapacity(secret,'instagram');
  if(data.retry===true){const prev=await rpc(secret,'status');if(prev.status==='pending'&&prev.platform==='instagram'&&prev.cancellable===true)await ig('cancel-pending',{confirm:true});else if(prev.status!=='none')throw new Err(409,'Koneksi sedang diproses atau sudah terhubung. Periksa status.');}
  const state=randomBytes(32).toString('hex');
  await ig('start',{state,consent:true});
  try{return {url:await igAuthorize(req,state,false),status:'pending',platform:'instagram',lobby_flow:state};}
  catch(e){await ig('cancel_unstarted',{state}).catch(()=>{});throw e;}
 }
 if(op==='ig-connect'){
  if(typeof data.code!=='string'||data.code.length<8||data.code.length>8000||!igState(data.state))throw new Err(400,'Otorisasi tidak lengkap. Hubungkan ulang.');
  await ig('claim',{state:data.state});
  const existing=new Set();
  try{
   await requireCapacity(secret,'instagram');
   for(let page=1;page<=10;page++){
    const listed=await repliz('?'+new URLSearchParams({page:String(page),limit:'100'}));
    if(!Array.isArray(listed.docs))throw new Err(502,'Daftar akun belum bisa diverifikasi.','ig-list');
    for(const account of listed.docs){const id=account.id??account._id;if(!providerId(id))throw new Err(502,'ID akun belum bisa diverifikasi.','ig-list');existing.add(id);}
    if(!listed.hasNextPage)break;if(page===10)throw new Err(503,'Daftar akun terlalu banyak.','ig-list');
   }
  }catch(e){await ig('abort').catch(()=>{});throw e;}
  let result;try{result=await repliz('/instagram/connect','POST',{code:data.code});}
  catch(e){
   if(e.status===402){const full=await capacityFull(secret,'instagram');await ig('abort').catch(()=>{});throw full;}
   if([400,401,403,404,409,422].includes(e.status)){await ig('abort').catch(()=>{});throw new Err(e.status===409?409:400,e.status===409?'Akun Instagram sudah terhubung. Pilih akun lain atau hubungi admin.':'Otorisasi Instagram ditolak atau kedaluwarsa. Gunakan akun Bisnis/Kreator dan beri izin kembali.','ig-connect');}
   // Ambiguous provider writes remain processing for admin reconciliation.
   throw e;
  }
  const aid=result.accountId??result.id??result._id;
  if(!providerId(aid))throw new Err(502,'Koneksi perlu diperiksa admin. Jangan mencoba ulang.','ig-account-id');
  if(existing.has(aid)){await ig('abort').catch(()=>{});throw new Err(409,'Akun Instagram sudah ada di workspace. Akun tidak diambil alih. Hubungi admin.','ig-existing-account');}
  const a=checkedIgAccount(await repliz('/'+aid),aid);
  if(a.isConnected!==true)throw new Err(502,'Repliz belum mengonfirmasi koneksi. Hubungi admin.','ig-verify');
  await ig('finish',{account_id:aid,username:typeof a.username==='string'?a.username:'',identity:igIdentity(a)});
  try{const tags=Array.isArray(a.tags)?a.tags.filter(t=>typeof t==='string'):[];if(!tags.some(t=>t.toLowerCase()==='autojualan.biz.id')&&tags.length<10)await repliz('/'+aid+'/tag','PUT',{tags:[...tags,'AUTOJUALAN.BIZ.ID']});}catch{console.warn('Instagram tag needs admin review');}
  return {status:'connected',platform:'instagram',username:typeof a.username==='string'?a.username:''};
 }
 if(op==='ig-reconnect-start'){
  if(data.consent!==true)throw new Err(400,'Persetujuan koneksi diperlukan.');
  const d=await rpc(secret,'status');
  if(d.platform!=='instagram'||d.status!=='connected'||d.disconnect_requested||!providerId(d.account_id)||(data.expected_account!==undefined&&data.expected_account!==d.account_id))throw new Err(409,'Akun Instagram lama tidak tersedia. Hubungi admin.','ig-reconnect-owner');
  const a=checkedIgAccount(await repliz('/'+d.account_id),d.account_id);
  if(igIdentity(a)!==d.provider_identity)throw new Err(409,'Identitas akun Instagram berubah. Hubungi admin.','ig-identity');
  if(a.isConnected)return {status:'connected',platform:'instagram'};
  const state=randomBytes(32).toString('hex');await ig('ig-reconnect-start',{state,consent:true,account_id:d.account_id,identity:igIdentity(a)});
  try{return {url:await igAuthorize(req,state,true),status:'pending',platform:'instagram',lobby_flow:state};}
  catch(e){await ig('ig-reconnect-cancel',{state}).catch(()=>{});throw e;}
 }
 if(op==='ig-reconnect-connect'){
  if(typeof data.code!=='string'||data.code.length<8||data.code.length>8000||!igState(data.state))throw new Err(400,'Otorisasi tidak lengkap. Hubungkan ulang.');
  const claim=await ig('ig-reconnect-claim',{state:data.state});const aid=claim.account_id;
  if(!providerId(aid)||typeof claim.identity!=='string'||!/^instagram:[a-f0-9]{64}$/.test(claim.identity))throw new Err(409,'Akun Instagram lama tidak tersedia. Hubungi admin.','ig-reconnect-owner');
  const check=async()=>{const a=checkedIgAccount(await repliz('/'+aid),aid);if(igIdentity(a)!==claim.identity)throw new Err(409,'Identitas akun Instagram berubah. Hubungi admin.','ig-identity');return a;};
  let a=await check();
  if(!a.isConnected){
   try{await repliz('/instagram/connect/'+aid,'POST',{code:data.code});}
   catch(e){if([400,401,403,404,409,422].includes(e.status)){await ig('ig-reconnect-finish',{state:data.state,account_id:aid,identity:claim.identity,success:false}).catch(()=>{});throw new Err(409,'Otorisasi ditolak. Masuk ke akun Instagram yang sama dan coba lagi.','ig-reconnect-provider');}throw e;}
   a=await check();
  }
  if(!a.isConnected)throw new Err(503,'Repliz belum mengonfirmasi koneksi. Periksa status.','ig-reconnect-verify');
  await ig('ig-reconnect-finish',{state:data.state,account_id:aid,identity:claim.identity,success:true,username:typeof a.username==='string'?a.username:''});
  return {status:'connected',platform:'instagram'};
 }
 throw new Err(405,'Operasi Instagram tidak tersedia.');
}
export default async function handler(req,res){
 res.setHeader('Cache-Control','no-store');res.setHeader('Referrer-Policy','no-referrer');res.setHeader('X-Content-Type-Options','nosniff');
 const op=new URL(req.url,APP_ORIGIN).searchParams.get('action'),reply=(s,d)=>res.status(s).json(d);
 if(op==='admin-bridge')return adminBridge(req,res);
 if(op==='admin-capacity')return capacityAdmin(req,res);
 if(op==='auto-worker')return autoWorker(req,res);
 if(req.method==='GET'&&op==='callback')return callback(res);
 if(req.method==='GET'&&op==='ig-callback')return igCallback(res);
 if(!isAppPost(req)){if(op?.startsWith('wa-'))console.warn('AUTOJUALAN rejected request',op,'origin/method/content-type');return reply(403,{error:'Buka langsung melalui autojualan.biz.id, lalu coba lagi.'});}
 const memberCookies=String(req.headers.cookie??'').split(';').map(s=>s.trim()).filter(s=>s.startsWith('manasik_registration='));
 const secret=memberCookies[0]?.slice(21)??'';
 let data;try{data=typeof req.body==='string'?JSON.parse(req.body):req.body??{};if(!data||typeof data!=='object'||Array.isArray(data)||JSON.stringify(data).length>10000)throw Error();}catch{return reply(400,{error:'Data tidak valid.'});}
 try{
  if((op?.startsWith('ig-')||(['disconnect','cancel-pending'].includes(op)&&data.platform==='instagram'))&&(memberCookies.length!==1||!igState(secret)))throw new Err(403,'Sesi member tidak valid. Buka Magic Link di browser yang sama.','ig-session');
  if(op==='bank-content')return reply(200,await rpc(secret,'bank-content'));
  if(op==='status'){
   const d=await rpc(secret,'status');let status=d.status,username=d.username,waReconnect=false,igReconnect=false;
   if(d.platform==='instagram'&&(memberCookies.length!==1||!igState(secret)))throw new Err(403,'Sesi member tidak valid. Buka Magic Link di browser yang sama.','ig-session');
   if(status==='connected'&&d.platform==='instagram'&&!enabled())status='disconnected';
   if(status==='connected'&&enabled()){
    try{
     const a=await repliz('/'+d.account_id);
     if(d.platform==='instagram'){checkedIgAccount(a,d.account_id);if(igIdentity(a)!==d.provider_identity)throw new Err(409,'Identitas akun Instagram berbeda.');if(a.isConnected===false){status='disconnected';igReconnect=!d.disconnect_requested;} }
     if(a.isConnected===false){status='disconnected';waReconnect=d.platform==='whatsapp'&&a.type==='whatsapp'&&(a.id??a._id)===d.account_id&&Boolean(normalizeWaIdentity(a.generatedId))&&!d.disconnect_requested;}
     username=a.username??username;
    }catch(e){if(e.status===404||d.platform==='instagram')status='disconnected';}
   }
   return reply(200,{enabled:enabled(),status,username,accountId:status==='connected'?d.account_id:undefined,platform:d.platform,targets:d.targets??[],resumable:d.resumable,cancellable:d.cancellable,disconnectRequested:d.disconnect_requested,disconnectNote:d.disconnect_note,waReconnect,igReconnect});
  }
  if(op==='threads-cancel-flow'){if(typeof data.state!=='string'||!/^[a-f0-9]{64}$/.test(data.state))return reply(400,{error:'Sesi tidak valid.'});await rpc(secret,'cancel_unstarted',{platform:'threads',state:data.state});return reply(200,{status:'none'});}
  if(op==='cancel-pending'){if(data.confirm!==true||!['threads','whatsapp','instagram'].includes(data.platform))return reply(400,{error:'Konfirmasi diperlukan.'});return reply(200,await rpc(secret,op,data));}
   if(['auto-status','auto-activate','auto-stop'].includes(op)){
    if(op==='auto-activate'){
     if(data.consent!==true)return reply(400,{error:'Persetujuan publikasi diperlukan.'});
     const d=await rpc(secret,'status');
     if(d.status!=='connected'||!d.account_id)throw new Err(409,'Hubungkan akun terlebih dahulu.');
     if(d.platform==='instagram'&&(memberCookies.length!==1||!igState(secret)||data.ig_publication_consent!==true||data.expected_account!==d.account_id||d.disconnect_requested))throw new Err(409,'Konfirmasi akun dan izin 30 Reels diperlukan.');
     if(data.expected_account!==undefined&&data.expected_account!==d.account_id)throw new Err(409,'Akun berubah. Muat ulang AUTOJUALAN dan konfirmasi kembali.');
     if(data.renewal===true&&(d.disconnect_requested||data.expected_account!==d.account_id||!Array.isArray(data.renewal_campaign_ids)||!data.renewal_campaign_ids.length||data.renewal_campaign_ids.length>20||data.renewal_campaign_ids.some(id=>typeof id!=='string'||!/^[a-f0-9-]{36}$/.test(id))))throw new Err(409,'Perbarui progres dan konfirmasi paket untuk mengaktifkan ulang.');
     if(!Array.isArray(data.target_ids)||data.target_ids.length!==1||data.target_ids[0]!==(d.platform==='instagram'?'reels':d.platform==='threads'?'feed':'status'))return reply(400,{error:'Tujuan publikasi belum sesuai.'});
     if(data.allow_status===true&&(d.platform!=='whatsapp'||data.expected_account!==d.account_id))return reply(400,{error:'Konfirmasi akun WhatsApp yang sedang terhubung diperlukan.'});
     const a=await repliz('/'+d.account_id);
     if(a.isConnected!==true||a.type!==d.platform||(a.id??a._id)!==d.account_id)throw new Err(409,'Akun belum aktif di Repliz. Periksa koneksi.');
     if(d.platform==='instagram'&&igIdentity(checkedIgAccount(a,d.account_id))!==d.provider_identity)throw new Err(409,'Identitas akun Instagram berbeda.');
     if(data.renewal===true){
      // Do not replace a completed package while the provider still has any pending or processing posts.
      const old=await Promise.all(['pending','process'].map(status=>repliz('?'+new URLSearchParams({page:'1',limit:'1','accountIds[]':d.account_id,status}),'GET',undefined,'/schedule')));
      if(old.some(r=>!Array.isArray(r.docs)||r.docs.length>0||r.hasNextPage===true||(typeof r.totalDocs==='number'&&r.totalDocs>0)))throw new Err(409,'Masih ada jadwal di Repliz atau status jadwal belum dapat dipastikan. Perbarui progres atau hubungi admin.');
     }
     // Explicit combined consent: restore Status permission before creating a fresh package.
     // Keep the existing database duplicate/affiliate checks and never resume old schedules.
     if(data.allow_status===true&&!(d.targets??[]).some(t=>t.id==='status'&&t.type==='status')){
      await rpc(secret,'targets',{platform:'whatsapp',scope:'status',expected_account:d.account_id,targets:[{id:'status',name:'Status WhatsApp',type:'status'}]});
      const current=await rpc(secret,'status');
      if(current.status!=='connected'||current.account_id!==d.account_id||current.platform!=='whatsapp'||!(current.targets??[]).some(t=>t.id==='status'&&t.type==='status'))throw new Err(409,'Akun atau izin berubah. Muat ulang AUTOJUALAN dan konfirmasi kembali.');
     }
    }
    const result=await rpc(secret,op,data);return reply(200,result);
   }
  if(!enabled())return reply(503,{error:'Koneksi AUTOJUALAN belum siap. Silakan hubungi tim support.'});
  if(['ig-start','ig-connect','ig-reconnect-start','ig-reconnect-connect','ig-cancel-flow','ig-reconnect-cancel'].includes(op))return reply(200,await igFlow(req,secret,op,data));
  if(op==='wa-reconnect-start'||op==='wa-reconnect-poll'||op==='wa-reconnect-cancel'){
   if(op==='wa-reconnect-start'&&data.consent!==true)return reply(400,{error:'Persetujuan diperlukan.'});
   // Resolve ownership from the authenticated member, never from a browser-supplied account ID.
   const owned=async(expected)=>{
    const d=await rpc(secret,'status');
    if(d.platform!=='whatsapp'||d.status!=='connected'||d.disconnect_requested||!/^[a-f0-9]{24}$/.test(d.account_id??'')||(expected&&expected!==d.account_id))throw new Err(409,'Akun WhatsApp lama tidak tersedia untuk disambungkan ulang. Hubungi admin.','wa-reconnect-owner');
    return d.account_id;
   };
   const aid=await owned();
   const pending=readWaReconnect(req,secret);
   if(op==='wa-reconnect-cancel'){clearWaReconnect(res);return reply(200,{status:'none'});}
   if(op==='wa-reconnect-poll'&&(!pending||pending.accountId!==aid)){clearWaReconnect(res);return reply(200,{status:'none',expired:true});}
   const account=async()=>{
    const a=await repliz('/'+aid),identity=normalizeWaIdentity(a.generatedId);
    if(a.type!=='whatsapp'||(a.id??a._id)!==aid||!identity||typeof a.isConnected!=='boolean')throw new Err(409,'Identitas akun WhatsApp lama belum dapat dipastikan. Hubungi admin.','wa-reconnect-account');
    return {connected:a.isConnected,identity};
   };
   const a=await account();
   if(pending?.accountId===aid&&a.identity!==pending.identity){clearWaReconnect(res);throw new Err(409,'Nomor di akun lama berubah. Hubungi admin.','wa-reconnect-identity');}
   if(a.connected){clearWaReconnect(res);return reply(200,{status:'connected',platform:'whatsapp'});}
   if(op==='wa-reconnect-start'){
    if(pending?.accountId===aid)return reply(200,{status:'pending',platform:'whatsapp'});
    const w=await repliz('/whatsapp/session','POST',{});
    if(typeof w.token!=='string'||w.token.length<16||w.token.length>2048)throw new Err(502,'Sesi QR belum tersedia. Coba lagi.','wa-reconnect-token');
    saveWaReconnect(res,secret,{token:w.token,accountId:aid,identity:a.identity});
    return reply(200,{status:'pending',platform:'whatsapp'});
   }
   let session;
   try{session=await repliz('/whatsapp/session?'+new URLSearchParams({token:pending.token}));}
   catch(e){if(e.status===404){clearWaReconnect(res);return reply(200,{status:'none',expired:true});}throw e;}
   if(session.isConnected!==true){const qr=normalizeWaQr(session.qrcode);return reply(200,{status:'pending',platform:'whatsapp',qrcode:qr,...(!qr?{qrPendingReason:session.qrcode?'unsupported_format':'not_ready'}:{})});}
   const scan=normalizeWaIdentity(session.generatedId);
   if(!scan&&['missing','empty'].includes(identityShape(session.generatedId)))return reply(200,{status:'pending',platform:'whatsapp',scanned:true,identityPending:true});
   if(scan!==a.identity){clearWaReconnect(res);throw new Err(409,'Nomor yang dipindai berbeda dari akun lama. Lepaskan perangkat yang baru dipindai, lalu gunakan nomor yang sama.','wa-reconnect-scan');}
   await owned(aid);
   if(pending.until<=Date.now()){clearWaReconnect(res);return reply(200,{status:'none',expired:true});}
   try{await repliz('/whatsapp/connect/'+aid,'POST',{token:pending.token});}
   catch(e){if(![400,403,404,409].includes(e.status))throw e;
    // If a second poll already completed the same reconnect, verify before reporting.
    const latest=await account();
    if(!latest.connected||latest.identity!==scan){clearWaReconnect(res);throw new Err(409,'Sesi QR ditolak Repliz. Coba buat QR baru dengan nomor yang sama.','wa-reconnect-provider');}
   }
   const done=await account();
   if(!done.connected||done.identity!==scan)throw new Err(503,'Repliz belum mengonfirmasi koneksi. Coba periksa lagi.','wa-reconnect-verify');
   clearWaReconnect(res);
   return reply(200,{status:'connected',platform:'whatsapp'});
  }
  if(op==='wa-start'){
   if(data.consent!==true)return reply(400,{error:'Persetujuan diperlukan.'});
   if((await rpc(secret,'auto-status')).affiliate_ready!==true)return reply(403,{error:'Atur kode affiliate dan kupon pribadi terlebih dahulu.'});
   await requireCapacity(secret,'whatsapp');
   const state=randomBytes(32).toString('hex');await rpc(secret,'start',{state,consent:true,platform:'whatsapp'});
   try{const session=await repliz('/whatsapp/session','POST',{});if(typeof session.token!=='string'||session.token.length<16||session.token.length>4096)throw new Err(502,'Sesi QR belum tersedia.','wa-session-token');await rpc(secret,'wa_store',{platform:'whatsapp',state,token:session.token});console.info('AUTOJUALAN WA session created');return reply(200,{status:'pending',platform:'whatsapp'});}
   catch(e){await rpc(secret,'cancel_unstarted',{platform:'whatsapp',state}).catch(()=>{});throw e;}
  }
  if(op==='wa-poll'){
   const pending=await rpc(secret,'wa_get',{platform:'whatsapp'});if(pending.status==='none')return reply(200,{status:'none',expired:true});const token=pending.token;
   let session;try{session=await repliz('/whatsapp/session?'+new URLSearchParams({token}));}catch(e){if(e.status===404){await rpc(secret,'wa_expire',{platform:'whatsapp',token});return reply(200,{status:'none',expired:true});}throw e;}
   if(pending.expired){if(session.isConnected===false){await rpc(secret,'wa_expire',{platform:'whatsapp',token});return reply(200,{status:'none',expired:true});}if(!pending.scan_grace)return reply(200,{status:'pending',expired:true,platform:'whatsapp',scanned:true});}
   if(session.isConnected!==true){const qr=normalizeWaQr(session.qrcode);if(session.qrcode&&!qr)console.warn('AUTOJUALAN WA QR invalid format');return reply(200,{status:'pending',platform:'whatsapp',qrcode:qr,...(!qr?{qrPendingReason:session.qrcode?'unsupported_format':'not_ready'}:{})});}
   const identity=normalizeWaIdentity(session.generatedId);
   if(!identity){const shape=identityShape(session.generatedId);console.warn('AUTOJUALAN WA identity not ready',shape);if(shape==='empty'||shape==='missing')return reply(200,{status:'pending',platform:'whatsapp',scanned:true,identityPending:true});throw new Err(502,'QR sudah dipindai, tetapi format identitas dari Repliz belum dikenali. Hubungi support.','wa-identity');}
   console.info('AUTOJUALAN WA scan verified',identityShape(session.generatedId));
   await requireCapacity(secret,'whatsapp');
   // Never adopt an account that existed before this connection, even if the
   // provider switches between phone and LID identifiers.
   const existingIds=new Set();
   for(let page=1;page<=10;page++){const listed=await repliz('?'+new URLSearchParams({page:String(page),limit:'100'}));if(!Array.isArray(listed.docs))throw new Err(502,'Daftar akun belum bisa diverifikasi.');for(const account of listed.docs){const id=account.id??account._id;if(typeof id!=='string'||!/^[a-f0-9]{24}$/.test(id))throw new Err(502,'ID akun workspace belum bisa diverifikasi.');existingIds.add(id);if(account.type==='whatsapp'&&normalizeWaIdentity(account.generatedId)===identity)throw new Err(409,'Akun WhatsApp ini sudah terhubung. Lepas perangkat baru di WhatsApp dan hubungi support.');}if(!listed.hasNextPage)break;if(page===10)throw new Err(503,'Daftar akun terlalu banyak. Hubungi support.');}
   await rpc(secret,'wa_claim',{platform:'whatsapp',token,identity});
   let connected;try{connected=await repliz('/whatsapp/connect','POST',{token});}catch(e){if(e.status===402){const full=await capacityFull(secret,'whatsapp');await rpc(secret,'abort',{platform:'whatsapp'}).catch(()=>{});throw full;}throw e;}const aid=connected.accountId??connected.id??connected._id;
   if(typeof aid!=='string'||!/^[a-f0-9]{24}$/.test(aid))throw new Err(502,'Koneksi perlu diperiksa tim support.');
   if(existingIds.has(aid))throw new Err(409,'Repliz mengembalikan akun yang sudah ada. Hubungi support; akun tidak diambil alih.','wa-existing-account');
   const a=await repliz('/'+aid);if(a.type!=='whatsapp'||a.isConnected!==true||(a.id??a._id)!==aid||normalizeWaIdentity(a.generatedId)!==identity){console.warn('AUTOJUALAN WA account identity mismatch',identityShape(a.generatedId));throw new Err(502,'Koneksi perlu diperiksa tim support.','wa-account-identity');}
   await rpc(secret,'finish',{platform:'whatsapp',account_id:aid,username:a.username??a.name??''});console.info('AUTOJUALAN WA connection verified');
   try{const tags=Array.isArray(a.tags)?a.tags.filter(t=>typeof t==='string'):[];if(!tags.some(t=>t.toLowerCase()==='autojualan.biz.id')&&tags.length<10)await repliz('/'+aid+'/tag','PUT',{tags:[...tags,'AUTOJUALAN.BIZ.ID']});}catch{console.warn('Autojualan tag needs review');}
   return reply(200,{status:'connected',platform:'whatsapp'});
  }
  if(op==='wa-targets'||op==='wa-save-targets'){
   const d=await rpc(secret,'status');if(d.platform!=='whatsapp'||d.status!=='connected'||!d.account_id)throw new Err(403,'Hubungkan akun WhatsApp terlebih dahulu.');
   const scope='status';if(data.scope!==undefined&&!['all','status'].includes(data.scope))throw new Err(400,'Grup WA tidak lagi tersedia di AUTOJUALAN.');
    const options=[{id:'status',name:'Status WhatsApp',type:'status'}];
    if(op==='wa-targets')return reply(200,{options,targets:d.targets??[]});
   if(data.consent!==true||!Array.isArray(data.ids)||data.ids.length>20||data.ids.some(id=>typeof id!=='string'||!options.some(x=>x.id===id)))throw new Err(400,'Pilih tujuan yang valid dan izinkan promosi.');
   const targets=options.filter(x=>data.ids.includes(x.id));const result=await rpc(secret,'targets',{platform:'whatsapp',scope,expected_account:d.account_id,targets});return reply(200,{targets:result.targets??targets});
  }
  if(op==='start'){
   if(data.consent!==true)return reply(400,{error:'Persetujuan diperlukan.'});
   if((await rpc(secret,'auto-status')).affiliate_ready!==true)return reply(403,{error:'Atur kode affiliate dan kupon pribadi terlebih dahulu.'});
   await requireCapacity(secret,'threads');
   if(data.retry===true){const previous=await rpc(secret,'status');if(previous.status==='pending'&&previous.platform==='threads'&&previous.cancellable===true){await rpc(secret,'cancel-pending',{confirm:true,platform:'threads'});}else if(previous.status!=='none')throw new Err(409,'Koneksi sedang diproses atau sudah terhubung. Periksa status terlebih dahulu.','threads-retry');}
   const state=randomBytes(32).toString('hex');await rpc(secret,'start',{state,consent:true,platform:'threads'});
   // OAuth must return to the same host as the pending browser session.
   const redirect=appOrigin(req.headers.host)+'/api/threads?action=callback&flow='+state;
   try{const auth=await repliz('/threads/authorize?'+new URLSearchParams({redirect}));const url=new URL(auth.url);if(url.protocol!=='https:'||!['threads.net','www.threads.net','threads.com','www.threads.com'].includes(url.hostname))throw new Err(502,'URL Threads tidak valid.','threads-authorize-url');console.info('AUTOJUALAN THREADS authorization issued');return reply(200,{url:url.href,status:'pending',platform:'threads',...(data.return_to==='autojualan'?{lobby_flow:state}:{})});}
   catch(e){await rpc(secret,'cancel_unstarted',{state,platform:'threads'}).catch(()=>{});throw e;}
  }
  if(op==='connect'){
   if(typeof data.code!=='string'||data.code.length<8||data.code.length>8000||typeof data.state!=='string'||!/^[a-f0-9]{64}$/.test(data.state)){console.warn('AUTOJUALAN THREADS callback invalid');return reply(400,{error:'Otorisasi tidak lengkap. Klik Coba Login Lagi.'});}
   console.info('AUTOJUALAN THREADS callback received');
   if(!/^[a-f0-9]{64}$/.test(secret))throw new Err(403,'Sesi member tidak ditemukan. Buka Magic Link di browser yang sama.','threads-session');
   await rpc(secret,'claim',{state:data.state,platform:'threads'});console.info('AUTOJUALAN THREADS state verified');
   // Never claim an account already present in the workspace. Read before connect.
   const existingIds=new Set();
   try{await requireCapacity(secret,'threads');for(let page=1;page<=10;page++){const listed=await repliz('?'+new URLSearchParams({page:String(page),limit:'100'}));if(!Array.isArray(listed.docs))throw new Err(502,'Daftar akun belum bisa diverifikasi.','threads-list');for(const account of listed.docs){const id=account.id??account._id;if(typeof id!=='string'||!/^[a-f0-9]{24}$/.test(id))throw new Err(502,'ID akun belum bisa diverifikasi.','threads-list');existingIds.add(id);}if(!listed.hasNextPage)break;if(page===10)throw new Err(503,'Daftar akun terlalu banyak.','threads-list');}}
   catch(e){await rpc(secret,'abort',{platform:'threads'}).catch(()=>{});throw e;}
   let connected;try{connected=await repliz('/threads/connect','POST',{code:data.code});}catch(e){if(e.status===402){const full=await capacityFull(secret,'threads');await rpc(secret,'abort',{platform:'threads'}).catch(()=>{});throw full;}if([400,401,403,404,409,422].includes(e.status)){await rpc(secret,'abort',{platform:'threads'}).catch(()=>{});throw new Err(e.status,e.status===409?'Akun Threads sudah terhubung. Pilih akun lain atau hubungi admin.':e.status===402?'Kapasitas layanan belum tersedia.':'Otorisasi Threads ditolak atau kedaluwarsa. Klik Coba Login Lagi dan beri izin kembali.','threads-connect');}throw e;}
   const aid=connected.accountId??connected.id??connected._id;
   if(typeof aid!=='string'||!/^[a-f0-9]{24}$/.test(aid))throw new Err(502,'Koneksi perlu diperiksa admin. Jangan mencoba ulang.','threads-account-id');
   if(existingIds.has(aid)){await rpc(secret,'abort',{platform:'threads'}).catch(()=>{});throw new Err(409,'Akun Threads ini sudah ada di workspace. Pilih akun lain atau hubungi admin.','threads-existing-account');}
   const account=await repliz('/'+aid);if(account.type!=='threads'||account.isConnected!==true||(account.id??account._id)!==aid)throw new Err(502,'Akun perlu diperiksa admin.','threads-account-verify');
   await rpc(secret,'finish',{platform:'threads',account_id:aid,username:account.username??''});console.info('AUTOJUALAN THREADS connected verified');
   try{const tags=Array.isArray(account.tags)?account.tags.filter(t=>typeof t==='string'):[];if(!tags.some(t=>t.toLowerCase()==='autojualan.biz.id')&&tags.length<10)await repliz('/'+aid+'/tag','PUT',{tags:[...tags,'AUTOJUALAN.BIZ.ID']});}catch{console.warn('Threads tag needs admin review');}
   return reply(200,{status:'connected',platform:'threads',username:account.username??''});
  }
  if(op==='disconnect'){if(data.confirm!==true||data.confirm_remove!==true||!['threads','whatsapp','instagram'].includes(data.platform))return reply(400,{error:'Konfirmasi penghapusan akun Repliz diperlukan.'});return reply(200,await rpc(secret,'disconnect_begin',{platform:data.platform,confirm_remove:true}));}
  return reply(405,{error:'Operasi tidak tersedia.'});
 }catch(e){const wa=op?.startsWith('wa-');if(wa)console.warn('AUTOJUALAN WA operation failed',op,e instanceof Err?e.stage??'validation':'network-or-runtime',e instanceof Err?e.status:503);else if(['start','connect','threads-cancel-flow'].includes(op))console.warn('AUTOJUALAN THREADS operation failed',op,e instanceof Err?e.stage??'validation':'network-or-runtime',e instanceof Err?e.status:503);return reply(e instanceof Err&&[400,402,403,409,429].includes(e.status)?e.status:503,{error:e instanceof Err?e.message:'Layanan AUTOJUALAN belum tersambung. Coba lagi atau hubungi admin.',...(wa?{stage:e instanceof Err?e.stage??op:op}:{})});}
}
