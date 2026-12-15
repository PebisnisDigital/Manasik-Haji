// Edit in place only: never create, delete, retry-publish or move a schedule.
export async function migrateLead({db,provider,nonce,p,now=Date.now}){
 const finish=(state,note)=>db('lead-finish',{id:p.id,nonce,state,note});
 const validId=x=>typeof x==='string'&&/^[a-f0-9]{24}$/.test(x);
 const at=Date.parse(p.schedule_at);
 if(!validId(p.schedule_id)||!validId(p.account_id)||!['threads','whatsapp'].includes(p.platform)||!Number.isFinite(at)||at<now()+1800000||typeof p.new_body!=='string'||!p.new_body.trim()||p.new_body.includes('{{')||p.platform==='threads'&&p.new_body.length>500)return finish('review','Materi, tujuan, atau waktu tidak valid.');
 const path='/schedule/'+p.schedule_id;
 const same=s=>(s.id??s._id??s.scheduleId)===p.schedule_id&&(s.accountId??s.account?._id??s.account?.id)===p.account_id&&Date.parse(s.scheduleAt)===at&&s.status==='pending'&&s.type==='text'&&!s.medias?.length&&!s.replies?.length&&!s.additionalInfo?.channel?.id;
 try{
  const old=await provider(path);
  if(!same(old)||![p.old_body,p.new_body].includes(old.description))return finish('review','Jadwal provider berubah atau tidak cocok; tidak diedit.');
  const z=old.additionalInfo??{};
  const permitted=new Set(['isAiGenerated','isDraft','isAutoAddMusic','isCommentDisabled','isDuetDisabled','isStitchDisabled','firstComment','isShareToFeed','privacy','isMadeForKids','trialParams','collaborators','music','products','tags','mentions','targetCountries','channel','link','quotePost']);
  if(Object.keys(z).some(k=>!permitted.has(k))||z.isAiGenerated||z.isDraft||z.isAutoAddMusic||z.isCommentDisabled||z.isDuetDisabled||z.isStitchDisabled||z.firstComment||z.isShareToFeed||z.isMadeForKids||z.trialParams?.graduationStrategy||z.music?.id||z.channel?.id||z.link||z.quotePost||['collaborators','products','tags','mentions','targetCountries'].some(k=>z[k]?.length))return finish('review','Pengaturan khusus provider perlu diperiksa.');
  if(!(await db('lead-verify',{id:p.id,nonce})).ok||at<now()+1800000)return finish('review','Izin, waktu, atau status berubah sebelum perubahan.');
  if(old.description!==p.new_body){
   await provider(path,'PUT',{title:old.title??'',topic:old.topic??'',description:p.new_body,type:'text',medias:[],replies:[],meta:old.meta??{title:'',description:'',url:'',thumbnail:''},additionalInfo:{isDraft:false},scheduleAt:new Date(at).toISOString()});
  }
  const saved=await provider(path);
  if(!same(saved)||saved.description!==p.new_body||saved.topic!==old.topic)return finish('review','Hasil edit belum cocok; jangan buat jadwal baru.');
  return finish('verified','Provider dan database cocok.');
 }catch(e){return finish(e.status===404||e.status===400||e.status===403?'review':'retry','Respons provider belum pasti. Periksa ulang ID yang sama.');}
}
