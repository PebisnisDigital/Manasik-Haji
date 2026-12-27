// Public contest invite only. Never return full admin settings or stale fallback links.
export function validContestGroupUrl(value){
 return typeof value==='string'&&value===value.trim()&&/^https:\/\/chat\.whatsapp\.com\/[A-Za-z0-9]{16,64}$/.test(value)?value:null;
}
export async function contestGroupRead(env=process.env,fetcher=fetch){
 const key=env.VITE_SUPABASE_PUBLISHABLE_KEY,url=env.VITE_SUPABASE_URL;
 if(!key||!url)return {status:503,body:{url:null}};
 try{
  const r=await fetcher(url.replace(/\/$/,'')+'/rest/v1/rpc/autojualan_contest_group',{method:'POST',headers:{apikey:key,'Content-Type':'application/json'},body:'{}',cache:'no-store',signal:AbortSignal.timeout(7000)});
  if(!r.ok)return {status:503,body:{url:null}};
  const d=await r.json();
  return {status:200,body:{url:validContestGroupUrl(d?.url)}};
 }catch{return {status:503,body:{url:null}};}
}
