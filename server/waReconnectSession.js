import {createCipheriv,createDecipheriv,hkdfSync,randomBytes} from 'node:crypto';

const name='__Secure-hajji-wa-reconnect';
const ttl=240;
const context=Buffer.from('hajji/wa-reconnect/v1');
const key=()=>hkdfSync('sha256',Buffer.from(process.env.HAJJI_TICKET_GATEWAY,'hex'),Buffer.alloc(0),context,32);
function sessionBinding(secret){
 if(!/^[a-f0-9]{64}$/.test(secret)||!/^[a-f0-9]{64}$/.test(process.env.HAJJI_TICKET_GATEWAY??''))throw Error('Reconnect session unavailable');
 return Buffer.from(secret,'hex');
}
function cookie(res,value,maxAge){
 res.setHeader('Set-Cookie',name+'='+value+'; Path=/api/threads; Max-Age='+maxAge+'; HttpOnly; Secure; SameSite=Strict');
}
export function clearWaReconnect(res){cookie(res,'',0);}
export function saveWaReconnect(res,secret,{token,accountId,identity}){
 const aad=sessionBinding(secret);
 const iv=randomBytes(12),cipher=createCipheriv('aes-256-gcm',key(),iv);
 cipher.setAAD(aad);
 const state=Buffer.from(JSON.stringify({token,accountId,identity,until:Date.now()+ttl*1000}));
 const ciphertext=Buffer.concat([cipher.update(state),cipher.final()]);
 cookie(res,Buffer.concat([iv,cipher.getAuthTag(),ciphertext]).toString('base64url'),ttl);
}
export function readWaReconnect(req,secret){
 const raw=String(req.headers.cookie??'').split(';').map(x=>x.trim()).find(x=>x.startsWith(name+'='))?.slice(name.length+1);
 if(!raw||raw.length<39||raw.length>3600||!/^[A-Za-z0-9_-]+$/.test(raw))return null;
 try{
  const b=Buffer.from(raw,'base64url'),aad=sessionBinding(secret);
  const decipher=createDecipheriv('aes-256-gcm',key(),b.subarray(0,12));
  decipher.setAAD(aad);decipher.setAuthTag(b.subarray(12,28));
  const data=JSON.parse(Buffer.concat([decipher.update(b.subarray(28)),decipher.final()]));
  return Number.isSafeInteger(data.until)&&data.until>Date.now()?data:null;
 }catch{return null;}
}
