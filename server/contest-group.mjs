// The WhatsApp group invitation is explicitly public; the account session is not.
export function validContestGroupUrl(value){
 return typeof value==='string'&&value===value.trim()&&/^https:\/\/chat\.whatsapp\.com\/[A-Za-z0-9]{16,64}$/.test(value)?value:null;
}
export async function contestGroupRead({env=process.env,fetcher=fetch}={}){
 const key=env.VITE_SUPABASE_PUBLISHABLE_KEY,url=env.VITE_SUPABASE_URL,k=env.HAJJI_TICKET_GATEWAY;
 const fail={status:503,body:{url:null}};
 if(!key||!url||!k)return fail;
 try{
  const response=await fetcher(url.replace(/\/$/,'')+'/rest/v1/rpc/autojualan_contest_access',{method:'POST',headers:{apikey:key,'Content-Type':'application/json'},body:JSON.stringify({k,op:'group',secret:'',ip:'',token:null}),cache:'no-store',signal:AbortSignal.timeout(7000)});
  if(!response.ok)return fail;
  const data=await response.json();
  if(data?.status!=='ok')return fail;
  return {status:200,body:{url:validContestGroupUrl(data.url)}};
 }catch{return fail;}
}
