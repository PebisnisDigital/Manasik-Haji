import './contestWorkMotion.css';

const routes=[
 'M267 52 C318 58 347 83 350 111',
 'M356 259 C344 298 319 320 267 329',
 'M153 329 C101 316 78 297 65 259',
 'M70 111 C73 83 102 58 153 52'
];
const arrows=routes.map((d,i)=>{
 const begin=(i*2.2).toFixed(1)+'s';
 return '<g class="ajCycleArrow" style="--phase:'+i+'"><path class="ajCycleTrack" d="'+d+'" marker-end="url(#ajCycleHead)"/><path class="ajCycleFlow" d="'+d+'"/><g class="ajCycleTracer" opacity="0"><circle r="9" fill="#ffea00" stroke="#171717" stroke-width="3"/><circle r="3" fill="#171717"/><animateMotion path="'+d+'" begin="'+begin+'" dur="8.8s" keyPoints="0;1;1" keyTimes="0;0.25;1" calcMode="linear" repeatCount="indefinite"/><animate attributeName="opacity" begin="'+begin+'" dur="8.8s" values="0;1;1;0;0" keyTimes="0;0.015;0.23;0.25;1" repeatCount="indefinite"/></g></g>';
}).join('');
const badge=(x:number,y:number,n:number)=>'<g class="ajCycleStep" transform="translate('+x+' '+y+')"><rect class="ajCycleBadge" x="-47" y="-11" width="94" height="22" rx="10" fill="#ffea00" stroke="#171717" stroke-width="1.3"/><text class="ajCycleStepText" text-anchor="middle" y="5">Langkah '+n+'</text></g>';
const svg=`<svg class="ajCycleSvg" viewBox="0 0 420 390" xmlns="http://www.w3.org/2000/svg" role="group" aria-labelledby="ajCycleTitle ajCycleDescription">
 <title id="ajCycleTitle">Siklus penjualan AUTOJUALAN</title><desc id="ajCycleDescription">Salin link afiliasi, promosikan AUTOJUALAN, pembeli melunasi pembayaran, terima komisi, lalu ulangi promosi.</desc>
 <defs><marker id="ajCycleHead" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="3.1" markerHeight="3.1" orient="auto-start-reverse"><path d="M0 0L10 5L0 10Z" fill="#171717"/></marker></defs>
 ${arrows}
 <g aria-hidden="true">
  <rect x="133" y="157" width="154" height="73" rx="16" fill="#171717"/>
  <text x="210" y="185" text-anchor="middle" fill="#ffea00" font-size="19" font-weight="900">AUTOJUALAN</text>
  <text x="210" y="207" text-anchor="middle" fill="#fff" font-size="13" font-weight="700">Ulangi setiap hari</text>
 </g>
 <a href="#link" class="ajCycleNode" aria-label="Salin link afiliasi" style="--phase:0">
  ${badge(210,14,1)}
  <g transform="translate(210 58)">
   <g class="ajCycleIcon">
    <rect x="-38" y="-32" width="76" height="50" rx="5" fill="#171717"/>
    <rect x="-33" y="-27" width="66" height="40" rx="2" fill="#fff"/>
    <rect x="-24" y="-16" width="48" height="17" rx="5" fill="#ffea00"/>
    <g fill="none" stroke="#171717" stroke-width="2.8" stroke-linecap="round"><path d="M-8 -8l6-6a5 5 0 0 1 7 7l-4 4M8 -8l-6 6a5 5 0 0 1-7-7l4-4"/></g>
    <path d="M-41 20H41L49 29H-49Z" fill="#ffea00" stroke="#171717" stroke-width="2.5" stroke-linejoin="round"/>
    <path d="M-12 24h24" stroke="#171717" stroke-width="2" stroke-linecap="round"/>
   </g>
  </g>
  <text class="ajCycleLabel" x="210" y="111">Salin link</text>
  <text class="ajCycleLabel" x="210" y="131">afiliasi</text>
 </a>
 <a href="#ajMaterials" id="ajCyclePromo" class="ajCycleNode" aria-label="Promosikan AUTOJUALAN, lihat contoh konten" style="--phase:1">
  ${badge(350,131,2)}
  <g transform="translate(350 175)">
   <g class="ajCycleIcon">
    <path d="M-29 -13l37-11v48L-29 13Z" fill="#ffea00" stroke="#171717" stroke-width="3" stroke-linejoin="round"/>
    <path d="M-29 -13h-7a8 8 0 0 0 0 26h7Z" fill="#171717"/>
    <path d="M-17 14l7 20h15l-8-21" fill="#171717" stroke="#171717" stroke-width="2" stroke-linejoin="round"/>
    <ellipse cx="9" cy="0" rx="10" ry="24" fill="#fff" stroke="#171717" stroke-width="3"/>
    <path d="M24 -14l12-8M26 0h15M24 14l12 8" fill="none" stroke="#171717" stroke-width="3" stroke-linecap="round"/>
   </g>
  </g>
  <text class="ajCycleLabel" x="350" y="227">Promosikan</text>
  <text class="ajCycleLabel ajCycleSmallLabel" x="350" y="247">AUTOJUALAN</text>
 </a>
 <a href="#jaringan" class="ajCycleNode" aria-label="Pembeli mendaftar dan melunasi pembayaran, cek Jaringan" style="--phase:2">
  ${badge(210,258,3)}
  <g transform="translate(210 307)">
   <g class="ajCycleIcon">
    <rect x="-43" y="-32" width="86" height="50" rx="5" fill="#171717"/>
    <rect x="-38" y="-27" width="76" height="40" rx="2" fill="#fff"/>
    <rect x="-29" y="-16" width="58" height="22" rx="4" fill="#ffea00"/>
    <text x="0" y="0" font-size="13" font-weight="900" text-anchor="middle" fill="#171717">BELI</text>
    <path d="M-46 20h92l7 9h-106z" fill="#ffea00" stroke="#171717" stroke-width="2.5" stroke-linejoin="round"/>
    <g transform="translate(40 -28)"><circle r="14" fill="#ffea00" stroke="#171717" stroke-width="2.5"/><path d="M-6 0l4 5 9-10" stroke="#171717" stroke-width="3" fill="none" stroke-linecap="round" stroke-linejoin="round"/></g>
   </g>
  </g>
  <text class="ajCycleLabel" x="210" y="357">Orang membeli</text>
  <text class="ajCycleLabel" x="210" y="377">dan lunas</text>
 </a>
 <a href="#komisi" class="ajCycleNode" aria-label="Terima komisi, cek Komisi" style="--phase:3" id="ajCycleCommissionLink">
  ${badge(70,131,4)}
  <g transform="translate(70 174)">
   <g class="ajCycleIcon">
    <rect x="-36" y="-23" width="66" height="38" rx="4" fill="#ffea00" stroke="#171717" stroke-width="3"/>
    <rect x="-30" y="-17" width="54" height="26" rx="3" fill="#fff" stroke="#171717" stroke-width="1.5"/>
    <circle cx="-3" cy="-4" r="10" fill="#ffea00" stroke="#171717" stroke-width="2"/>
    <text x="-3" y="0" text-anchor="middle" font-size="11" font-weight="900" fill="#171717">Rp</text>
    <g fill="#ffea00" stroke="#171717" stroke-width="2.6"><circle cx="24" cy="17" r="13"/><circle cx="9" cy="25" r="13"/></g>
    <path d="M24 10v14M9 18v14" stroke="#171717" stroke-width="2.5" stroke-linecap="round"/>
   </g>
  </g>
  <text class="ajCycleLabel" x="70" y="227">Dapat komisi</text>
  <text class="ajCycleRate" id="ajCycleRate" x="70" y="253">—</text>
 </a>
</svg>`;

export function mountContestWorkMotion(host:HTMLElement){
 host.innerHTML=`<div class="ajCycleCard" role="region" aria-label="Cara kerja afiliasi berulang">
  <div class="ajCycleDrawing">${svg}</div>
  <div class="ajCycleCaption"><p>Promosikan link AUTOJUALAN. Komisi tercatat setelah pembayaran pembeli terverifikasi.</p><p id="ajCycleExample" hidden></p></div>
  <div class="ajCycleControls"><button type="button" id="ajCycleToggle" aria-pressed="false">Jeda animasi</button></div>
 </div>`;
 const reduced=window.matchMedia('(prefers-reduced-motion: reduce)');
 const toggle=host.querySelector<HTMLButtonElement>('#ajCycleToggle')!;
 const canvas=host.querySelector<SVGSVGElement>('.ajCycleSvg')!;
 const rateLabel=host.querySelector<SVGTextElement>('#ajCycleRate')!;
 const example=host.querySelector<HTMLElement>('#ajCycleExample')!;
 const desc=host.querySelector<SVGDescElement>('#ajCycleDescription')!;
 let visible=false,inView=true,paused=false;
 function sync(){
  const active=visible&&inView&&!document.hidden&&!paused&&!reduced.matches;
  host.classList.toggle('ajCyclePlaying',active);
  if(active)canvas.unpauseAnimations?.();else canvas.pauseAnimations?.();
  toggle.hidden=reduced.matches;
  toggle.textContent=paused?'Putar animasi':'Jeda animasi';
  toggle.setAttribute('aria-pressed',String(paused));
 }
 toggle.onclick=()=>{paused=!paused;sync();};
 host.querySelector('#ajCyclePromo')?.addEventListener('click',e=>{e.preventDefault();document.getElementById('ajMaterials')?.scrollIntoView({block:'start',behavior:reduced.matches?'instant':'smooth'});});
 document.addEventListener('visibilitychange',sync);
 reduced.addEventListener?.('change',sync);
 const observer=typeof IntersectionObserver==='undefined'?null:new IntersectionObserver(entries=>{inView=entries[0]?.isIntersecting??true;sync();},{threshold:.1});
 observer?.observe(host);
 sync();
 return {
  setVisible(v:boolean){visible=v;sync();},
  setRate(value:number|null){
   const rate=typeof value==='number'&&Number.isFinite(value)&&value>=0&&value<=100?value:null;
   rateLabel.textContent=rate===null?'—':rate.toLocaleString('id-ID')+'%';
   desc.textContent='Salin link afiliasi, promosikan AUTOJUALAN, pembeli melunasi pembayaran, terima komisi'+(rate!==null?' '+rate.toLocaleString('id-ID')+'%':'')+', lalu ulangi promosi.';
   host.querySelector('#ajCycleCommissionLink')?.setAttribute('aria-label','Terima komisi'+(rate!==null?' '+rate.toLocaleString('id-ID')+'%':'')+', cek Komisi');
   example.hidden=rate===null||rate===0;
   if(rate!==null&&rate>0)example.textContent='Contoh: Rp100.000 × '+rate.toLocaleString('id-ID')+'% = Rp'+(100000*rate/100).toLocaleString('id-ID',{maximumFractionDigits:0});
  }
 };
}
