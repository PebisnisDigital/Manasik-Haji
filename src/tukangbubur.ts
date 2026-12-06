// Free lead game: reuse the original 3D lobby without the ticket entry or member setup.
import './gameFront.css';
import './travelEntrance.css';
const root=document.documentElement,lobby=document.getElementById('lobby')!;
document.getElementById('gameFront')?.remove();
root.classList.add('entranceMode','gatePreparing','buburLeadMode');
root.classList.remove('frontMode','gameBoot');
lobby.hidden=false;lobby.inert=true;
void import('./lobby.ts').catch(()=>{
 root.classList.remove('gatePreparing');
 lobby.hidden=true;
 const panel=document.createElement('main');panel.className='buburError';
 const title=document.createElement('h1');title.textContent='Game belum dapat dimuat';
 const p=document.createElement('p');p.textContent='Coba muat ulang atau gunakan browser dengan WebGL. Progres jualan tersimpan di perangkat ini.';
 const retry=document.createElement('button');retry.textContent='Coba lagi';retry.onclick=()=>location.reload();
 const back=document.createElement('a');back.href='/';back.textContent='Kembali ke HAJJI.DIGITAL';
 panel.append(title,p,retry,back);document.body.append(panel);
});
