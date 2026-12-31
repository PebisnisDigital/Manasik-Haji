import './contestPassiveCarousel.css';

// Lemo Opuscar Mid-century Cartoon: one sentence per scene, geometric flat cels,
// held bodies and animated hands/eyes/props. Retain the Autojualan brand palette.
const person=(x:number,y:number,shirt:string,hijab:string,pose='work')=>`<g transform="translate(${x} ${y})">
 <ellipse cx="0" cy="116" rx="35" ry="5" fill="#000" opacity=".12"/>
 <path d="M-24 56Q0 42 24 56L31 109H-31Z" fill="${shirt}" stroke="#111" stroke-width="2.5" stroke-linejoin="round"/>
 <path d="M-21 18Q-17-8 1-8Q26-8 25 20L33 56Q10 70-31 55Z" fill="${hijab}" stroke="#111" stroke-width="2.5"/>
 <ellipse cx="1" cy="25" rx="19" ry="24" fill="#f5bf98"/>
 <path d="M-19 19Q-14-5 5-7Q24-3 24 16Q6 9-10 14Z" fill="${hijab}"/>
 <g class="toonEyes" fill="#111"><circle cx="-6" cy="24" r="2"/><circle cx="8" cy="24" r="2"/></g>
 <path d="${pose==='busy'?'M-3 36Q2 32 7 36':'M-5 34Q2 40 9 33'}" fill="none" stroke="#643b2e" stroke-width="2" stroke-linecap="round"/>
 <circle cx="-12" cy="31" r="3" fill="#e99a82"/><circle cx="14" cy="31" r="3" fill="#e99a82"/>
 <g class="toonArm"><path d="M-22 62Q-39 68-34 83L-15 92" fill="none" stroke="${shirt}" stroke-width="15" stroke-linecap="round"/><path d="M-16 91l10 2" fill="none" stroke="#f5bf98" stroke-width="11" stroke-linecap="round"/></g>
 <g class="toonArm is-other"><path d="M22 61Q37 65 37 80L18 90" fill="none" stroke="${shirt}" stroke-width="15" stroke-linecap="round"/><path d="M18 90l-10 2" fill="none" stroke="#f5bf98" stroke-width="11" stroke-linecap="round"/></g>
 </g>`;
const spark=(x:number,y:number)=>`<g transform="translate(${x} ${y})"><path class="toonSpark" d="M0-8 2-2 8 0 2 2 0 8-2 2-8 0-2-2Z" fill="#ffea00" stroke="#111" stroke-width="1.2"/></g>`;
const scene=(n:number)=>`<svg class="toonScene" viewBox="0 0 320 160" aria-hidden="true">${[
 `<rect x="2" y="7" width="316" height="145" rx="18" fill="#fff8b8"/><path d="M2 131H318V152H2" fill="#f4d900"/>
 ${person(95,30,'#fff','#171717')}
 <g class="toonDesk"><path d="M35 116h124v10H35z" fill="#111"/><path d="M48 126h7v26h-7zM139 126h7v26h-7z" fill="#111"/><rect x="74" y="92" width="69" height="29" rx="4" fill="#fff" stroke="#111" stroke-width="2.5"/><path d="M109 103v10m-5-5h10" stroke="#111" stroke-width="2"/></g>
 <g transform="translate(177 25)"><rect width="118" height="110" rx="11" fill="#fff" stroke="#111" stroke-width="3"/><path d="M0 26h118" stroke="#111" stroke-width="3"/><path d="M22-3v13M94-3v13" stroke="#111" stroke-width="4" stroke-linecap="round"/>${[0,1,2,3,4,5].map((k)=>`<g transform="translate(${13+(k%3)*33} ${40+Math.floor(k/3)*32})"><rect width="25" height="24" rx="3" fill="#ffea00" stroke="#111" stroke-width="2"/><path class="toonCheck" style="--delay:${k*.34}s" d="m5 12 5 5 10-12" fill="none" stroke="#111" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/></g>`).join('')}</g>${spark(161,29)}`,
 `<rect x="2" y="7" width="316" height="145" rx="18" fill="#262626"/><path d="M2 130H318V152H2" fill="#373737"/>${person(102,27,'#fff','#e5e5e5','busy')}
 <g transform="translate(38 92)"><path d="M-25 4h40l-5 43h-31Z" fill="#ffea00" stroke="#111" stroke-width="3"/><path d="M-15 5q0-19 10-19T5 5" fill="none" stroke="#111" stroke-width="3" /></g>
 <g transform="translate(239 45)"><circle r="35" fill="#fff" stroke="#ffea00" stroke-width="4"/><path d="M0-27v5M27 0h-5M0 27v-5M-27 0h5" stroke="#111" stroke-width="3"/><g class="toonClock"><path d="M0 0V-22M0 0l15 9" stroke="#111" stroke-width="4" stroke-linecap="round"/></g></g>
 <g transform="translate(185 89)"><rect width="65" height="55" rx="9" fill="#fff" stroke="#111" stroke-width="3"/><g class="toonPause"><circle cx="32.5" cy="27.5" r="20" fill="#ffea00"/><path d="M25 15h6v25h-6zm10 0h6v25h-6z" fill="#111"/></g></g>`,
 `<rect x="2" y="7" width="316" height="145" rx="18" fill="#f2f3f2"/><path d="M2 132H318V152H2" fill="#ddd"/>${person(71,27,'#ffea00','#171717')}
 <g transform="translate(119 24)"><rect width="63" height="114" rx="9" fill="#111"/><rect x="5" y="10" width="53" height="89" rx="3" fill="#fff"/><g class="toonTap"><circle cx="31" cy="57" r="15" fill="#ffea00"/><path d="m23 57 6 6 12-13" fill="none" stroke="#111" stroke-width="3.5" stroke-linecap="round"/></g><circle cx="32" cy="106" r="3" fill="#fff"/></g>
 <g transform="translate(188 26)"><path class="toonConnect" d="M-4 18H16M-4 52H16M-4 86H16" stroke="#111" stroke-width="3" stroke-dasharray="5 4" fill="none"/>${['WA','@','IG'].map((v,k)=>`<g transform="translate(21 ${k*35})"><g class="toonBadge" style="--delay:${k*.45}s"><rect width="48" height="31" rx="8" fill="${k===1?'#ffea00':'#111'}"/><text x="24" y="21" font-family="Arial" font-size="16" font-weight="900" fill="${k===1?'#111':'#fff'}" text-anchor="middle">${v}</text></g></g>`).join('')}</g>${spark(184,17)}`,
 `<rect x="2" y="7" width="316" height="145" rx="18" fill="#fff8b8"/><path d="M2 133H318V152H2" fill="#f4d900"/>
 <g transform="translate(6 9) scale(.8)">${person(58,15,'#fff','#171717')}${person(126,15,'#f2e5ca','#171717')}</g>
 <path d="M10 113h150v10H10z" fill="#111"/><rect x="33" y="89" width="56" height="25" rx="5" fill="#fff" stroke="#111" stroke-width="2"/><rect x="91" y="89" width="56" height="25" rx="5" fill="#fff" stroke="#111" stroke-width="2"/>
 <g transform="translate(232 24)"><rect width="65" height="116" rx="10" fill="#111"/><rect x="5" y="10" width="55" height="91" rx="4" fill="#fff"/><g class="toonTap"><rect x="14" y="22" width="37" height="27" rx="4" fill="#ffea00"/><path d="m23 35 6 6 11-14" stroke="#111" stroke-width="3" stroke-linecap="round" fill="none"/><path d="M14 61h36M14 71h27" stroke="#111" stroke-width="3" stroke-linecap="round"/></g></g>
 <g transform="translate(160 72)"><g class="toonFly"><rect width="40" height="28" rx="4" fill="#fff" stroke="#111" stroke-width="2"/><rect x="5" y="5" width="10" height="10" fill="#ffea00"/><path d="M19 8h16M19 14h12M5 22h30" stroke="#111" stroke-width="2" stroke-linecap="round"/></g></g>${spark(210,27)}`,
 `<rect x="2" y="7" width="316" height="145" rx="18" fill="#262626"/><path d="M2 132H318V152H2" fill="#373737"/>${person(78,25,'#ffea00','#f5f5f5')}
 <g transform="translate(119 79)"><rect width="54" height="70" rx="8" fill="#fff" stroke="#111" stroke-width="2"/><path d="M7 12h40v33H7" fill="#ffea00"/><path d="m14 30 9 9 17-19" stroke="#111" stroke-width="3.5" fill="none" stroke-linecap="round"/><circle cx="27" cy="59" r="3" fill="#111"/></g>
 <g transform="translate(232 68)"><g class="toonCoin"><circle r="48" fill="#ffea00" stroke="#fff" stroke-width="3"/><circle r="41" fill="none" stroke="#111" stroke-width="1.5" stroke-dasharray="3 4"/><text x="0" y="8" fill="#111" text-anchor="middle" font-size="36" font-weight="900" font-family="Arial">50%</text><path d="m-13 23 9 9 17-17" stroke="#111" stroke-width="3" fill="none" stroke-linecap="round"/></g></g>${spark(178,17)}${spark(292,115)}`
 ][n]}</svg>`;

export function mountPassiveCarousel(host:HTMLElement){
 host.innerHTML=`
  <div class="ajPassiveCarousel" role="region" aria-roledescription="carousel" aria-label="Cara kerja Passive Income" tabindex="0">
   <div class="ajPassiveViewport"><div class="ajPassiveTrack">
    <article class="ajPassiveCard" aria-label="Pesan 1 dari 5"><div class="ajPassiveCount">01 / 05</div><div class="ajPassiveVisual">${scene(0)}</div><div><h2>Jualan sendiri, harus ngonten setiap hari.</h2><p>Affiliate 30% menyiapkan konten dan posting sendiri.</p></div></article>
    <article class="ajPassiveCard is-dark" aria-label="Pesan 2 dari 5"><div class="ajPassiveCount">02 / 05</div><div class="ajPassiveVisual">${scene(1)}</div><div><h2>Lagi sibuk? <em>Promosi bisa ikut berhenti.</em></h2><p>Kalau semua dikerjakan sendiri, jualan bergantung pada waktumu.</p></div></article>
    <article class="ajPassiveCard is-light" aria-label="Pesan 3 dari 5"><div class="ajPassiveCount">03 / 05</div><div class="ajPassiveVisual">${scene(2)}</div><div><h2>Hubungkan kolam jualanmu.</h2><p>Aktifkan WhatsApp, Threads, atau Instagram di AUTOJUALAN.</p></div></article>
    <article class="ajPassiveCard" aria-label="Pesan 4 dari 5"><div class="ajPassiveCount">04 / 05</div><div class="ajPassiveVisual">${scene(3)}</div><div><h2>Tim bantu urus konten dan jadwal.</h2><p>Promosi bisa terus berjalan meski kamu sedang sibuk.</p></div></article>
    <article class="ajPassiveCard is-dark" aria-label="Pesan 5 dari 5"><div class="ajPassiveCount">05 / 05</div><div class="ajPassiveVisual">${scene(4)}</div><div><h2>Komisi masuk saat pembelian lunas.</h2><p>Hasil mengikuti penjualan yang memenuhi syarat, bukan penghasilan yang dijamin.</p></div></article>
   </div></div>
   <div class="ajPassiveProgress" aria-hidden="true"><b></b></div>
   <button class="ajPassiveSound" type="button" aria-pressed="false" data-sound>🔊 Nyalakan suara</button><div class="ajPassiveControls"><div class="ajPassiveDots" role="group" aria-label="Pilih kartu"></div><div class="ajPassiveNav"><button type="button" data-prev aria-label="Kartu sebelumnya">‹</button><button type="button" data-pause aria-label="Jeda carousel">Ⅱ</button><button type="button" data-next aria-label="Kartu selanjutnya">›</button></div></div>
  </div>
  <p class="ajPassiveCaption">Carousel berjalan otomatis · Geser atau pilih kartu untuk membaca</p>`;
 const carousel=host.querySelector<HTMLElement>('.ajPassiveCarousel')!;
 const track=host.querySelector<HTMLElement>('.ajPassiveTrack')!;
 const cards=Array.from(track.children) as HTMLElement[];
 const dots=host.querySelector<HTMLElement>('.ajPassiveDots')!;
 const bar=host.querySelector<HTMLElement>('.ajPassiveProgress b')!;
 const pause=host.querySelector<HTMLButtonElement>('[data-pause]')!;
 const reduced=matchMedia('(prefers-reduced-motion: reduce)');
 let i=0,visible=false,playing=true,elapsed=0,last=0,frame=0,wrapTimer=0,startX:number|null=null;
 const voiceLengths=[9024,9192,7488,8832,8304];
 const voice=new Audio();voice.preload='none';
 const sound=host.querySelector<HTMLButtonElement>('[data-sound]')!;
 let voiceEnabled=false,voiceIndex=-1,voiceEpoch=0;
 function syncSound(){sound.innerHTML='<svg aria-hidden="true" viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 9h4l5-4v14l-5-4H3z"/>'+(voiceEnabled?'<path d="M16 8a6 6 0 0 1 0 8m3-11a10 10 0 0 1 0 14"/>':'<path d="m16 9 5 6m0-6-5 6"/>')+'</svg> '+(voiceEnabled?'Matikan suara':'Nyalakan suara');sound.setAttribute('aria-pressed',String(voiceEnabled));}
 function stopVoice(){voiceEpoch++;voice.pause();}
 function playVoice(reset=false){
  if(!visible||!playing||!voiceEnabled||document.hidden){stopVoice();return;}
  if(reset||voiceIndex!==i){voice.pause();voiceIndex=i;voice.src='/passive-income/voice-'+(i+1)+'.mp3';}
  if(voice.ended)return;
  const epoch=++voiceEpoch;void voice.play().catch(()=>{if(epoch!==voiceEpoch)return;voiceEnabled=false;stopVoice();syncSound();});
 }
 voice.addEventListener('error',()=>{if(voiceEnabled){voiceEnabled=false;stopVoice();syncSound();}});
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
  if(voiceEnabled){voiceIndex=-1;playVoice(true);}
 }
 function sync(){pause.innerHTML='<svg aria-hidden="true" viewBox="0 0 24 24" width="19" height="19" fill="currentColor">'+(playing?'<path d="M6 4h4v16H6zM14 4h4v16h-4z"/>':'<path d="M8 4v16l12-8z"/>')+'</svg>';pause.setAttribute('aria-label',playing?'Jeda carousel':'Putar carousel');carousel.classList.toggle('is-playing',visible&&playing&&!document.hidden);}
 function tick(now:number){
  frame=0;if(!visible||!playing||document.hidden){last=0;return;}
  const dt=last?Math.min(100,now-last):0;last=now;
  const duration=voiceEnabled?voiceLengths[i]+800:5200;
  if(voiceEnabled&&!voice.ended){if(voiceIndex===i)elapsed=voice.currentTime*1000;}
  else elapsed+=dt;
  if(elapsed>=duration&&(!voiceEnabled||voice.ended))go(i+1);
  bar.style.width=(elapsed/duration*100)+'%';frame=requestAnimationFrame(tick);
 }
 function update(){if(frame){cancelAnimationFrame(frame);frame=0;}last=0;sync();if(visible&&playing&&!document.hidden){frame=requestAnimationFrame(tick);if(voiceEnabled)playVoice();}else stopVoice();}
 sound.onclick=()=>{voiceEnabled=!voiceEnabled;syncSound();if(voiceEnabled){playing=true;elapsed=0;voiceIndex=-1;update();}else{stopVoice();elapsed=0;update();}};
 pause.onclick=()=>{playing=!playing;sync();update();};
 host.querySelector<HTMLButtonElement>('[data-prev]')!.onclick=()=>go(i-1);
 host.querySelector<HTMLButtonElement>('[data-next]')!.onclick=()=>go(i+1);
 carousel.addEventListener('keydown',e=>{if(e.key==='ArrowLeft'){e.preventDefault();go(i-1);}else if(e.key==='ArrowRight'){e.preventDefault();go(i+1);}});
 track.addEventListener('pointerdown',e=>{startX=e.clientX;});
 track.addEventListener('pointerup',e=>{if(startX!==null&&Math.abs(e.clientX-startX)>45)go(i+(e.clientX<startX?1:-1));startX=null;});
 track.addEventListener('pointercancel',()=>{startX=null;});
 document.addEventListener('visibilitychange',update);
 settle();go(0);sync();syncSound();
 return {setVisible(value:boolean){visible=value;update();}};
}
