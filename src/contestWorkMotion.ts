import './contestWorkMotion.css';

const frame=(inside:string)=>'<svg viewBox="0 0 360 210" role="presentation" aria-hidden="true" focusable="false" xmlns="http://www.w3.org/2000/svg">'+inside+'</svg>';
const phone=(x:number,y:number,inside:string)=>'<g transform="translate('+x+' '+y+')"><rect width="108" height="178" rx="13" fill="#171717"/><rect x="6" y="6" width="96" height="166" rx="9" fill="#fff"/><rect x="37" y="12" width="34" height="4" rx="2" fill="#171717"/>'+inside+'</g>';
const label=(x:number,y:number,value:string,size=12,fill='#171717',weight=800)=>'<text x="'+x+'" y="'+y+'" fill="'+fill+'" font-size="'+size+'" font-weight="'+weight+'" text-anchor="middle">'+value+'</text>';
const path=(d:string,cls='')=>'<path class="'+cls+'" d="'+d+'" fill="none" stroke="#171717" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>';
const check=(x:number,y:number)=>'<g transform="translate('+x+' '+y+')"><circle r="17" fill="#ffea00" stroke="#171717" stroke-width="2"/>'+path('M-7 0l5 5 9-10')+'</g>';
const person=(x:number,y:number)=>'<g transform="translate('+x+' '+y+')"><circle cy="-29" r="14" fill="#ffea00" stroke="#171717" stroke-width="3"/><path d="M-27 25V12A27 27 0 0 1 27 12V25Z" fill="#171717"/><path d="M-20 25v17m40-17v17" stroke="#171717" stroke-width="5" stroke-linecap="round"/></g>';
const scenes=[
 {title:'Salin link jualan',desc:'Ambil link afiliasi AUTOJUALAN milikmu. Link inilah yang akan kamu promosikan.',link:'#link',action:'Buka Link saya →',art:frame(
 phone(35,15,label(54,39,'AUTOJUALAN',10)+label(54,63,'LINK SAYA',11)+'<rect x="14" y="75" width="80" height="23" rx="5" fill="#eeeeea"/>'+label(54,90,'https://…',11)+'<rect x="14" y="108" width="80" height="29" rx="6" fill="#ffea00"/>'+label(54,127,'SALIN LINK',11))+
 '<g class="ajMotionMove" transform="translate(0 0)">'+path('M150 113h42m-10-10 10 10-10 10','ajMotionTrace')+'</g><g class="ajMotionPop"><rect x="202" y="64" width="123" height="76" rx="9" fill="#ffea00" stroke="#171717" stroke-width="2"/>'+path('M228 91l12-12a9 9 0 0 1 13 13l-7 7m-4-4-12 12a9 9 0 0 1-13-13l7-7')+label(264,124,'LINK DISALIN',11)+'</g>')},
 {title:'Salin contoh konten jualan',desc:'Pilih contoh konten AUTOJUALAN di bawah. Link dan kupon milikmu sudah tercantum.',link:'#ajMaterials',action:'Lihat contoh konten ↓',art:frame(
 '<g class="ajMotionRise"><rect x="42" y="24" width="160" height="158" rx="8" fill="#fff" stroke="#171717" stroke-width="3"/><rect x="53" y="37" width="138" height="41" rx="3" fill="#ffea00"/>'+label(122,54,'MAU JUALAN?',12)+label(122,69,'AUTOJUALAN',11)+'<path d="M58 92h124M58 105h114M58 118h90M58 132h124" stroke="#171717" stroke-width="3" stroke-linecap="round"/><rect x="53" y="146" width="138" height="22" rx="4" fill="#171717"/>'+label(122,161,'LINK AFFILIASI',11,'#fff')+'</g><g class="ajMotionPop">'+path('M214 105h33m-10-10 10 10-10 10','ajMotionTrace')+'<rect x="253" y="77" width="76" height="60" rx="8" fill="#ffea00" stroke="#171717" stroke-width="2"/><rect x="278" y="85" width="23" height="23" rx="3" fill="#fff" stroke="#171717" stroke-width="2"/><rect x="272" y="91" width="23" height="23" rx="3" fill="#ffea00" stroke="#171717" stroke-width="2"/>'+label(291,128,'SALIN',12)+'</g>')},
 {title:'Posting ke sosmed',desc:'Bagikan konten beserta link di Status WA, grup yang mengizinkan promosi, atau Threads.',link:'#ajMaterials',action:'Pilih contoh posting ↓',art:frame(
 phone(126,16,label(54,38,'POSTING',12)+'<rect x="13" y="50" width="82" height="58" rx="5" fill="#ffea00"/>'+label(54,74,'AUTOJUALAN',10)+label(54,89,'LINK SAYA',11)+'<rect x="13" y="118" width="82" height="29" rx="5" fill="#171717"/>'+label(54,137,'KIRIM',11,'#fff'))+
 '<g class="ajMotionPop"><rect x="13" y="39" width="96" height="43" rx="8" fill="#fff" stroke="#171717" stroke-width="2"/>'+label(61,65,'STATUS WA',11)+path('M109 62h14')+'</g><g class="ajMotionPop ajDelay1"><rect x="251" y="39" width="96" height="43" rx="8" fill="#fff" stroke="#171717" stroke-width="2"/>'+label(299,65,'THREADS',11)+path('M237 62h14')+'</g><g class="ajMotionPop ajDelay2"><rect x="13" y="122" width="96" height="43" rx="8" fill="#fff" stroke="#171717" stroke-width="2"/>'+label(61,149,'GRUP WA',11)+path('M109 145h14')+'</g>')},
 {title:'Ada orang beli AUTOJUALAN',desc:'Calon pembeli klik link kamu, membaca penawaran, mendaftar dan membayar. Statusnya bisa dilihat di Jaringan.',link:'#jaringan',action:'Cek Jaringan →',art:frame(
 '<g class="ajMotionRise">'+person(65,104)+label(65,169,'PEMBELI',11)+'</g>'+path('M103 105h45m-11-11 11 11-11 11','ajMotionTrace')+
 phone(155,16,label(54,36,'AUTOJUALAN',10)+'<rect x="14" y="51" width="80" height="35" rx="4" fill="#ffea00"/>'+label(54,72,'DAFTAR',12)+'<path d="M19 101h70M19 112h52" stroke="#171717" stroke-width="2.5"/><rect x="14" y="125" width="80" height="26" rx="5" fill="#171717"/>'+label(54,143,'BAYAR',12,'#fff'))+
 '<g class="ajMotionPop ajDelay2">'+check(291,114)+label(291,146,'LUNAS',12)+'</g>')},
 {title:'Terima komisi',desc:'Komisi dihitung dari harga setelah diskon ketika pembayaran pembeli terverifikasi.',link:'#komisi',action:'Cek Komisi →',art:frame(
 '<g class="ajMotionRise"><rect x="35" y="29" width="290" height="150" rx="12" fill="#171717"/>'+label(180,56,'KOMISI KAMU',13,'#fff')+'<rect x="49" y="70" width="262" height="73" rx="7" fill="#ffea00"/><text id="ajMotionRateArt" x="180" y="115" text-anchor="middle" font-weight="900" font-size="36" fill="#171717">KOMISI</text>'+label(180,163,'PEMBAYARAN TERVERIFIKASI',12,'#fff')+'</g><g class="ajMotionPop ajDelay1">'+check(306,33)+'</g>')}
];

export function mountContestWorkMotion(host:HTMLElement){
 host.innerHTML=`<div class="ajMotionCard" role="region" aria-label="Ilustrasi cara kerja afiliasi AUTOJUALAN">
  <div class="ajMotionHeader"><strong>Jual AUTOJUALAN</strong><span id="ajMotionNumber">1 / 5</span></div>
  <div class="ajMotionStage">${scenes.map((s,i)=>'<div class="ajMotionScene" data-motion-scene="'+i+'"'+(i?' hidden':'')+'>'+s.art+'</div>').join('')}</div>
  <div class="ajMotionCopy"><h2 id="ajMotionTitle">${scenes[0].title}</h2><p id="ajMotionDesc">${scenes[0].desc}</p><p id="ajMotionExample" hidden></p><a id="ajMotionAction" href="#link">Buka Link saya →</a></div>
  <div class="ajMotionControls"><div class="ajMotionSteps" aria-label="Pilih langkah">${scenes.map((s,i)=>'<button type="button" aria-label="Langkah '+(i+1)+': '+s.title+'" data-motion-step="'+i+'">'+(i+1)+'</button>').join('')}</div><button type="button" id="ajMotionPlay">Jeda</button></div>
 </div>`;
 const $=(id:string)=>host.querySelector<HTMLElement>('#'+id)!;
 const slides=[...host.querySelectorAll<HTMLElement>('.ajMotionScene')],steps=[...host.querySelectorAll<HTMLButtonElement>('[data-motion-step]')],play=$('ajMotionPlay') as HTMLButtonElement,action=$('ajMotionAction') as HTMLAnchorElement;
 const reduced=window.matchMedia('(prefers-reduced-motion: reduce)');
 let index=0,visible=false,inView=true,playing=!reduced.matches,finished=false,timer:number|undefined,rate:number|null=null;
 const clear=()=>{if(timer!==undefined)window.clearTimeout(timer);timer=undefined;};
 function sync(){
  clear();
  const animate=visible&&inView&&playing&&!document.hidden&&!reduced.matches;
  host.classList.toggle('ajMotionPlaying',animate);
  play.textContent=reduced.matches?'Lanjut':finished?'Ulangi':playing?'Jeda':'Putar';
  play.setAttribute('aria-label',reduced.matches?'Langkah berikutnya':finished?'Ulangi ilustrasi':playing?'Jeda ilustrasi':'Putar ilustrasi');
  if(animate)timer=window.setTimeout(()=>{
   if(index===scenes.length-1){playing=false;finished=true;sync();return;}
   show(index+1);sync();
  },5600);
 }
 function show(next:number){
  index=next;
  const scene=scenes[index];
  slides.forEach((slide,i)=>slide.hidden=i!==index);
  steps.forEach((step,i)=>{if(i===index)step.setAttribute('aria-current','step');else step.removeAttribute('aria-current');});
  $('ajMotionNumber').textContent=(index+1)+' / '+scenes.length;
  $('ajMotionTitle').textContent=index===4&&rate!==null?'Terima komisi '+rate.toLocaleString('id-ID')+'%':scene.title;
  $('ajMotionDesc').textContent=scene.desc;
  $('ajMotionExample').hidden=index!==4||rate===null||rate===0;
  if(rate!==null&&rate>0)$('ajMotionExample').textContent='Contoh: Rp100.000 × '+rate.toLocaleString('id-ID')+'% = Rp'+(100000*rate/100).toLocaleString('id-ID',{maximumFractionDigits:0});
  const art=host.querySelector('#ajMotionRateArt');if(art)art.textContent=rate!==null?rate.toLocaleString('id-ID')+'%':'KOMISI';
  action.href=scene.link;action.textContent=scene.action;
 }
 steps.forEach((step,i)=>step.onclick=()=>{playing=false;finished=false;show(i);sync();});
 play.onclick=()=>{
  if(reduced.matches){show((index+1)%scenes.length);return;}
  if(finished){show(0);finished=false;playing=true;}
  else playing=!playing;
  sync();
 };
 if(reduced.matches){play.textContent='Lanjut';play.setAttribute('aria-label','Langkah berikutnya');}
 action.onclick=e=>{if(index===1||index===2){e.preventDefault();document.getElementById('ajMaterials')?.scrollIntoView({block:'start',behavior:reduced.matches?'instant':'smooth'});}};
 document.addEventListener('visibilitychange',sync);
 const observer=typeof IntersectionObserver==='undefined'?null:new IntersectionObserver(entries=>{inView=entries[0]?.isIntersecting??true;sync();},{threshold:.1});
 observer?.observe(host);
 show(0);sync();
 return {
  setVisible(v:boolean){if(v===visible)return;visible=v;if(v){finished=false;playing=!reduced.matches;show(0);}sync();},
  setRate(value:number|null){rate=typeof value==='number'&&Number.isFinite(value)&&value>=0&&value<=100?value:null;show(index);}
 };
}
