import './contestPassiveCarousel.css';

export function mountPassiveCarousel(host:HTMLElement){
 host.innerHTML=`
  <div class="ajPassiveCarousel" role="region" aria-roledescription="carousel" aria-label="Cara kerja Passive Income" tabindex="0">
   <div class="ajPassiveViewport"><div class="ajPassiveTrack">
    <article class="ajPassiveCard" aria-label="Pesan 1 dari 5"><div class="ajPassiveCount">01 / 05</div><div class="ajPassiveVisual"><svg viewBox="0 0 260 130" aria-hidden="true"><g fill="none" stroke="#111" stroke-width="4" stroke-linejoin="round"><rect x="56" y="7" width="147" height="116" rx="12" fill="#fff"/><path d="M56 35h147M88 1v20m81-20v20" stroke-linecap="round"/><path d="M76 51h27v26H76zM116 51h27v26h-27zM156 51h27v26h-27zM76 86h27v26H76zM116 86h27v26h-27zM156 86h27v26h-27z" fill="#ffea00"/><path d="m82 64 5 5 10-12m25 7 5 5 10-12m25 7 5 5 10-12m-94 43 5 5 10-12m25 7 5 5 10-12m25 7 5 5 10-12" stroke-width="3" stroke-linecap="round"/></g></svg></div><div><h2>Jualan sendiri, harus ngonten setiap hari.</h2><p>Affiliate 30% menyiapkan konten dan posting sendiri.</p></div></article>
    <article class="ajPassiveCard is-dark" aria-label="Pesan 2 dari 5"><div class="ajPassiveCount">02 / 05</div><div class="ajPassiveVisual"><svg viewBox="0 0 260 130" aria-hidden="true"><rect x="55" y="9" width="89" height="112" rx="14" fill="none" stroke="#fff" stroke-width="4"/><path d="M70 92h59m-59 10h46" stroke="#888" stroke-width="4" stroke-linecap="round"/><circle cx="167" cy="65" r="39" fill="#ffea00"/><path d="M155 45h9v40h-9zm17 0h9v40h-9z" fill="#111"/><path d="M90 20h19" stroke="#fff" stroke-width="4" stroke-linecap="round"/></svg></div><div><h2>Lagi sibuk? <em>Promosi bisa ikut berhenti.</em></h2><p>Kalau semua dikerjakan sendiri, jualan bergantung pada waktumu.</p></div></article>
    <article class="ajPassiveCard is-light" aria-label="Pesan 3 dari 5"><div class="ajPassiveCount">03 / 05</div><div class="ajPassiveVisual"><svg viewBox="0 0 260 130" aria-hidden="true"><g font-family="Arial" font-weight="900" text-anchor="middle"><rect x="10" y="20" width="72" height="72" rx="14" fill="#111"/><rect x="94" y="20" width="72" height="72" rx="14" fill="#ffea00" stroke="#111" stroke-width="2"/><rect x="178" y="20" width="72" height="72" rx="14" fill="#111"/><text x="46" y="62" font-size="29" fill="#fff">WA</text><text x="130" y="62" font-size="28" fill="#111">@</text><rect x="195" y="37" width="38" height="38" rx="10" fill="none" stroke="#fff" stroke-width="3"/><circle cx="214" cy="56" r="9" fill="none" stroke="#fff" stroke-width="3"/><circle cx="225" cy="45" r="2.5" fill="#fff"/><path d="M46 100v12h168v-12M130 92v20" fill="none" stroke="#111" stroke-width="3" stroke-linecap="round"/><circle cx="130" cy="112" r="5" fill="#ffea00" stroke="#111" stroke-width="2"/></g></svg></div><div><h2>Hubungkan kolam jualanmu.</h2><p>Aktifkan WhatsApp, Threads, atau Instagram di AUTOJUALAN.</p></div></article>
    <article class="ajPassiveCard" aria-label="Pesan 4 dari 5"><div class="ajPassiveCount">04 / 05</div><div class="ajPassiveVisual"><svg viewBox="0 0 260 130" aria-hidden="true"><g stroke="#111" stroke-width="3.5" stroke-linejoin="round"><rect x="21" y="20" width="125" height="94" rx="8" fill="#fff"/><path d="M21 42h125" fill="none"/><circle cx="34" cy="31" r="2.5" fill="#111"/><circle cx="44" cy="31" r="2.5" fill="#111"/><rect x="34" y="53" width="38" height="42" fill="#ffea00"/><path d="M82 58h49m-49 12h40m-40 12h45" stroke-linecap="round"/><path d="M154 67h24m-9-9 9 9-9 9" fill="none" stroke-linecap="round"/><rect x="187" y="20" width="52" height="94" rx="9" fill="#111"/><rect x="193" y="30" width="40" height="64" rx="3" fill="#fff"/><path d="M201 53l8 8 15-17" fill="none" stroke-width="4" stroke-linecap="round"/><circle cx="213" cy="103" r="3" fill="#ffea00" stroke="none"/></g></svg></div><div><h2>Tim bantu urus konten dan jadwal.</h2><p>Promosi bisa terus berjalan meski kamu sedang sibuk.</p></div></article>
    <article class="ajPassiveCard is-dark" aria-label="Pesan 5 dari 5"><div class="ajPassiveCount">05 / 05</div><div class="ajPassiveVisual"><div class="ajPassiveRateWrap"><div class="ajPassiveRate">50<small>%</small></div><span>Komisi affiliate AUTOJUALAN</span></div></div><div><h2>Komisi masuk saat pembelian lunas.</h2><p>Hasil mengikuti penjualan yang memenuhi syarat, bukan penghasilan yang dijamin.</p></div></article>
   </div></div>
   <div class="ajPassiveProgress" aria-hidden="true"><b></b></div>
   <div class="ajPassiveControls"><div class="ajPassiveDots" role="group" aria-label="Pilih kartu"></div><div class="ajPassiveNav"><button type="button" data-prev aria-label="Kartu sebelumnya">‹</button><button type="button" data-pause aria-label="Jeda carousel">Ⅱ</button><button type="button" data-next aria-label="Kartu selanjutnya">›</button></div></div>
  </div>
  <p class="ajPassiveCaption">Carousel berjalan otomatis · Geser atau pilih kartu untuk membaca</p>`;
 const carousel=host.querySelector<HTMLElement>('.ajPassiveCarousel')!;
 const track=host.querySelector<HTMLElement>('.ajPassiveTrack')!;
 const cards=Array.from(track.children) as HTMLElement[];
 const dots=host.querySelector<HTMLElement>('.ajPassiveDots')!;
 const bar=host.querySelector<HTMLElement>('.ajPassiveProgress b')!;
 const pause=host.querySelector<HTMLButtonElement>('[data-pause]')!;
 const reduced=matchMedia('(prefers-reduced-motion: reduce)');
 let i=0,visible=false,playing=!reduced.matches,elapsed=0,last=0,frame=0,wrapTimer=0,startX:number|null=null;
 const makeClone=(card:HTMLElement)=>{const clone=card.cloneNode(true) as HTMLElement;clone.setAttribute('aria-hidden','true');clone.removeAttribute('aria-label');clone.classList.add('is-clone');return clone;};
 track.prepend(makeClone(cards[cards.length-1]));track.append(makeClone(cards[0]));
 const buttons=cards.map((_,j)=>{const b=document.createElement('button');b.type='button';b.setAttribute('aria-label','Buka kartu '+(j+1));b.onclick=()=>go(j);dots.append(b);return b});
 function position(pos:number,animate:boolean){track.style.transition=animate&&!reduced.matches?'transform .55s cubic-bezier(.22,.8,.2,1)':'none';track.style.transform='translateX(-'+pos*100+'%)';}
 function settle(){if(wrapTimer){clearTimeout(wrapTimer);wrapTimer=0;}position(i+1,false);}
 function go(n:number){
  if(wrapTimer){settle();void track.offsetWidth;}
  const length=cards.length,old=i,next=(n+length)%length;let pos=next+1;
  if(old===length-1&&n===length)pos=length+1;
  else if(old===0&&n===-1)pos=0;
  i=next;elapsed=0;position(pos,true);
  if(pos===0||pos===length+1)wrapTimer=window.setTimeout(settle,reduced.matches?0:570);
  buttons.forEach((b,j)=>b.setAttribute('aria-current',String(i===j)));
  cards.forEach((c,j)=>c.setAttribute('aria-hidden',String(j!==i)));
  bar.style.width='0%';
 }
 function sync(){pause.textContent=playing?'Ⅱ':'▶︎';pause.setAttribute('aria-label',playing?'Jeda carousel':'Putar carousel');}
 function tick(now:number){
  frame=0;if(!visible||!playing||document.hidden){last=0;return;}
  const dt=last?Math.min(100,now-last):0;last=now;elapsed+=dt;
  const duration=3600;if(elapsed>=duration)go(i+1);
  bar.style.width=(elapsed/duration*100)+'%';frame=requestAnimationFrame(tick);
 }
 function update(){if(frame){cancelAnimationFrame(frame);frame=0;}last=0;if(visible&&playing&&!document.hidden)frame=requestAnimationFrame(tick);}
 pause.onclick=()=>{playing=!playing;sync();update();};
 host.querySelector<HTMLButtonElement>('[data-prev]')!.onclick=()=>go(i-1);
 host.querySelector<HTMLButtonElement>('[data-next]')!.onclick=()=>go(i+1);
 carousel.addEventListener('keydown',e=>{if(e.key==='ArrowLeft'){e.preventDefault();go(i-1);}else if(e.key==='ArrowRight'){e.preventDefault();go(i+1);}});
 track.addEventListener('pointerdown',e=>{startX=e.clientX;});
 track.addEventListener('pointerup',e=>{if(startX!==null&&Math.abs(e.clientX-startX)>45)go(i+(e.clientX<startX?1:-1));startX=null;});
 track.addEventListener('pointercancel',()=>{startX=null;});
 document.addEventListener('visibilitychange',update);
 settle();go(0);sync();
 return {setVisible(value:boolean){visible=value;update();}};
}
