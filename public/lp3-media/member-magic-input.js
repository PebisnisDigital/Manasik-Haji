/** Only accept complete administrator-issued private links. Never navigate to user-supplied origins. */
export function parseMemberMagic(value) {
  try {
    const url = new URL(String(value).trim());
    if (!['https://autojualan.biz.id','https://hajji.digital'].includes(url.origin) ||
        url.username || url.password || !/^#token=[a-f0-9]{64}$/.test(url.hash) ||
        url.searchParams.getAll('access').length !== 1 ||
        url.searchParams.has('token')) return null;
    const mode = url.searchParams.get('access'), token = url.hash.slice(7);
    if (mode === 'contest' && url.pathname === '/akses-member.html')
      return {op:'contest-redeem',token,path:'/akses-member.html?access=contest'};
    if (mode === '1' && ['/member-area','/akses-member.html','/index.html'].includes(url.pathname))
      return {op:'redeem',token,path:'/member-area?access=1'};
    if (mode === 'resume' && ['/akses-member.html','/index.html'].includes(url.pathname)) {
      const contest = url.searchParams.get('tujuan') === 'affiliasi';
      return {op:'resume',token,path:'/akses-member.html?access=resume'+(contest?'&tujuan=affiliasi':''),contest};
    }
  } catch {}
  return null;
}

/** Do not navigate until the exact account just redeemed is confirmed by the server
 * using the installed app's own HttpOnly cookie. No token or session in browser storage. */
export function memberMagicRole(data) {
 const r=data?.registration;
 if(!r||r.access_suspended!==false||!/^HJ-[A-F0-9]{12}$/.test(r.id??''))return null;
 const paid=['hajj','umrah'].includes(r.program)&&r.status==='approved'&&(data.memberAreaAccess===undefined||data.memberAreaAccess==='paid');
 const pending=['hajj','umrah'].includes(r.program)&&['pending','reported'].includes(r.status);
 const free=data.memberAreaAccess==='affiliate_only'&&((r.program==='affiliate_only'&&r.status==='affiliate_only')||(pending&&data.contestRegistration?.status==='registered'&&data.contestRegistration?.product==='contest_50juta'));
 return {id:r.id,role:paid?'paid':free?'affiliate_only':pending?'pending':null};
}
export async function redeemMemberMagic(credential, fetcher=fetch, onStatus=()=>{}) {
 const network=async (path,body)=>{
  const controller=typeof AbortController==='function'?new AbortController():null,timer=controller?setTimeout(()=>controller.abort(),12000):null;
  try{
   const response=await fetcher('/api/registration'+path,{credentials:'same-origin',cache:'no-store',...(body?{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)}:{}),...(controller?{signal:controller.signal}:{})});
   const data=await response.json();
   return {ok:response.ok,data};
  }catch{throw Error('Koneksi belum tersambung. Periksa internet dan coba lagi.');}
  finally{if(timer!==null)clearTimeout(timer);}
 };
 onStatus('Memeriksa Magic Link…');
 const {ok,data}=await network('/'+credential.op,{token:credential.token});
 if(!ok||!data||data.error)throw Error('Magic Link belum bisa digunakan. Pastikan link terbaru dari admin atau coba lagi.');
 let expected;
 if(credential.op==='contest-redeem'){
  if(data.ok!==true||!/^HJ-[A-F0-9]{12}$/.test(data.memberId??'')||!((data.memberAreaAccess==='affiliate_only'&&data.next==='/affiliasi')||(data.memberAreaAccess==='paid'&&data.next==='/member-area')))throw Error('Magic Link Kontes tidak aktif. Minta link terbaru ke admin.');
  expected={id:data.memberId,role:data.memberAreaAccess};
 }else{
  expected=memberMagicRole(data);
  if(!expected?.role||expected.role==='pending'&&(credential.op!=='resume'||credential.contest))throw Error('Magic Link belum aktif. Minta link terbaru ke admin.');
 }
 onStatus('Magic Link diterima. Menyimpan sesi di aplikasi…');
 const session=await network('');
 const actual=session.ok&&!session.data?.error?memberMagicRole(session.data):null;
 if(!actual||actual.id!==expected.id||actual.role!==expected.role)throw Error('Magic Link benar, tetapi sesi belum tersimpan di aplikasi ini. Buka Chrome dalam mode biasa, izinkan cookie, lalu coba tempel link lagi.');
 return {role:actual.role,path:actual.role==='pending'?'/?resume-payment=1':'/member-area'};
}
