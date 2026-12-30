import {checkCityAccess} from './cityMemberAccess.ts';
import './cityMember.css';

// Both experiences use the same protected shell. Load the 3D engine only on request.
async function enter(){
 const query=new URLSearchParams(location.search);
 if(query.get('mode')==='3d'){await import('./cityMember.ts');return;}
 const access=await checkCityAccess();
 if(access.status==='affiliate_only'){location.replace('/affiliasi');return;}
 if(access.status==='admin'){await import('./cityMember.ts');return;}
 if(access.status==='approved'){
  const {mountHome}=await import('./memberHome.ts');
  mountHome(access.member.id);
  return;
 }
 const denied=access.status==='denied';
 document.getElementById('city-access-title')!.textContent=denied?'Masuk kembali':'Koneksi belum stabil';
 document.getElementById('city-access-message')!.textContent=denied?'Gunakan link masuk pribadi di browser ini. Data lama tetap tersimpan.':'Periksa koneksi internet, lalu coba lagi.';
 document.getElementById('city-access-link')!.hidden=!denied;
 const retry=document.getElementById('city-access-retry')!;
 retry.hidden=false;retry.onclick=()=>location.reload();
}
void enter().catch(()=>{
 document.getElementById('city-access-title')!.textContent='Halaman belum bisa dimuat';
 const button=document.getElementById('city-access-retry')!;
 button.hidden=false;button.onclick=()=>location.reload();
 document.getElementById('city-access-lite')!.hidden=false;
});
