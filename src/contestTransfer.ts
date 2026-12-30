import './contestTransfer.css';
import {timeoutSignal} from './requestTimeout.ts';

// Never copy the browser cookie or include a credential in a campaign URL.
export function mountContestTransfer(host:HTMLElement){
 const box=document.createElement('details');
 box.className='contestTransfer';
 box.innerHTML=`<summary>Akses pribadi · Pindah browser atau HP</summary>
  <p>Link masuk pribadi ini berlaku sekali selama 15 menit. Jangan bagikan ke siapa pun.</p>
  <button type="button">Salin link masuk pribadi</button>
  <p role="status" hidden></p>`;
 const button=box.querySelector('button')!,status=box.querySelector<HTMLElement>('[role=status]')!;
 let fallback='';
 button.onclick=async()=>{
  button.disabled=true;status.hidden=false;status.textContent='Menyiapkan link…';
  try{
   if(!fallback){
    const response=await fetch('/api/registration/contest-transfer',{method:'POST',credentials:'same-origin',
     cache:'no-store',headers:{'Content-Type':'application/json'},body:'{}',signal:timeoutSignal(12000)});
    const result=await response.json();
    if(!response.ok||typeof result.token!=='string'||!/^[a-f0-9]{64}$/.test(result.token)){
     status.textContent=result.error||'Link belum tersedia. Coba lagi.';return;
    }
    fallback=location.origin+'/50juta#pindah='+result.token;
   }
   try{
    await navigator.clipboard.writeText(fallback);
    fallback='';status.textContent='Link tersalin. Tempel di kolom alamat browser tujuan, lalu pilih Masuk.';
   }catch{
    status.textContent='Tekan Salin lagi atau salin link pribadi di bawah ini.';
    const input=document.createElement('input');
    input.readOnly=true;input.value=fallback;input.setAttribute('aria-label','Link masuk pribadi');
    input.onclick=()=>input.select();status.append(input);
   }
  }catch{status.textContent='Koneksi terputus. Coba lagi.';}
  finally{button.disabled=false;}
 };
 box.ontoggle=()=>{if(!box.open){fallback='';status.replaceChildren();status.hidden=true;}};
 host.append(box);
}
