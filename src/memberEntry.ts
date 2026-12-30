import './cityMember.css';

// The official member area is the 3D city. Its server-backed access check
// still runs before any private content or scene is created.
void import('./cityMember.ts').catch(()=>{
 document.getElementById('city-access-title')!.textContent='Halaman belum bisa dimuat';
 const button=document.getElementById('city-access-retry')!;
 button.hidden=false;button.onclick=()=>location.reload();
});
