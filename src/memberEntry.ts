import './cityMember.css';

// The chooser and both modes share one server-backed access check.
void import('./cityMember.ts').catch(()=>{
 document.getElementById('city-access-title')!.textContent='Halaman belum bisa dimuat';
 const button=document.getElementById('city-access-retry')!;
 button.hidden=false;button.onclick=()=>location.reload();
});
