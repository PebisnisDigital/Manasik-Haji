const providerBase = 'https://api.repliz.com/public'
const providerId = /^[a-f0-9]{24}$/
const threadId = /^[0-9]{10,30}$/

export async function collectViews(rows, provider, elapsed = () => 0) {
 const results=[]
 for(let i=0;i<rows.length&&elapsed()<32000;i+=3){
  const batch=await Promise.all(rows.slice(i,i+3).map(async row=>{
   const scheduleId=row.schedule_id, accountId=row.account_id
   if(!providerId.test(scheduleId??'')||!providerId.test(accountId??''))return null
   let postId=threadId.test(row.post_id??'')?row.post_id:null
   try{
    if(!postId){
     const s=await provider('/schedule/'+scheduleId)
     if((s.id??s._id??s.scheduleId)!==scheduleId||(s.accountId??s.account?.id??s.account?._id)!==accountId||
      s.status!=='success'||!threadId.test(typeof s.postId==='string'?s.postId:''))return {scheduleId}
     postId=s.postId
    }
    const stats=await provider('/content/'+postId+'/statistic?accountId='+accountId)
    const views=stats.views
    return !Number.isSafeInteger(views)||views<0||views>999999999999999?{scheduleId,postId}:{scheduleId,postId,views}
   }catch(error){return {scheduleId,postId,limited:error?.status===429}}
  }))
  results.push(...batch.filter(Boolean))
  if(batch.some(x=>x?.limited))break
 }
 return results
}

export default async function handler(req,res) {
 const base=(process.env.VITE_SUPABASE_URL??'').replace(/\/$/,'')
 const key=process.env.VITE_SUPABASE_PUBLISHABLE_KEY
 res.setHeader('Cache-Control','no-store')
 if(!/^https:\/\/[a-z0-9]+\.supabase\.co$/.test(base)||!key)return res.status(503).json({error:'Views unavailable'})
 const rpc=async (name,payload)=>{
  const r=await fetch(base+'/rest/v1/rpc/'+name,{method:'POST',headers:{apikey:key,...(key.startsWith('eyJ')?{Authorization:'Bearer '+key}:{}),'Content-Type':'application/json'},body:JSON.stringify(payload),signal:AbortSignal.timeout(5500),redirect:'error'})
  if(!r.ok)throw Object.assign(Error('RPC unavailable'),{status:r.status})
  return r.json()
 }
 if(req.method==='GET'){
  try{
   const data=await rpc('hajji_autojualan_public_views',{})
   res.setHeader('Vercel-CDN-Cache-Control','s-maxage=180')
   return res.status(200).json(data)
  }catch{return res.status(503).json({error:'Views unavailable'})}
 }
 if(req.method!=='POST')return res.status(405).json({error:'Method not allowed'})
 let ticket
 try{ticket=(typeof req.body==='string'?JSON.parse(req.body):req.body)?.ticket}catch{}
 if(typeof ticket!=='string'||!/^[a-f0-9]{64}$/.test(ticket))return res.status(403).json({error:'Forbidden'})
 const k=process.env.HAJJI_TICKET_GATEWAY,access=process.env.REPLIZ_ACCESS_KEY,secret=process.env.REPLIZ_SECRET_KEY
 if(!k||!access||!secret)return res.status(503).json({error:'Views unavailable'})
 const work=(op,data=[])=>rpc('hajji_autojualan_view_work',{k,t:ticket,op,data})
 let rows
 try{rows=await work('claim')}catch(e){return res.status([401,403].includes(e.status)?403:503).json({error:'Views unavailable'})}
 if(!Array.isArray(rows)||rows.length>18)return res.status(503).json({error:'Views unavailable'})
 const provider=async(path)=>{
  const r=await fetch(providerBase+path,{headers:{Authorization:'Basic '+Buffer.from(access+':'+secret).toString('base64')},signal:AbortSignal.timeout(4200),redirect:'error'})
  if(!r.ok)throw Object.assign(Error('Repliz unavailable'),{status:r.status})
  return r.json()
 }
 const start=Date.now(),data=await collectViews(rows,provider,()=>Date.now()-start)
 try{await work('save',data);return res.status(200).json({checked:data.length})}
 catch{return res.status(503).json({error:'Views unavailable'})}
}
