import './kontesGameHero.css';

/**
 * Decorative public scene only: no member-area engine, auth or game controls.
 * The artwork is built from SVG shapes so it remains legible and low-cost on phones.
 */
const scene = `<svg class="kontes-town" viewBox="0 0 960 460" xmlns="http://www.w3.org/2000/svg" role="img" aria-labelledby="kontes-town-title">
<title id="kontes-town-title">Karakter berjalan di kawasan digital AUTOJUALAN</title>
<defs>
 <linearGradient id="kt-sky" x2="0" y2="1"><stop stop-color="#d9eef9"/><stop offset="1" stop-color="#f3f8f4"/></linearGradient>
 <linearGradient id="kt-office" x2="0" y2="1"><stop stop-color="#fff"/><stop offset="1" stop-color="#e7e9e4"/></linearGradient>
 <pattern id="kt-asphalt" width="25" height="25" patternUnits="userSpaceOnUse"><circle cx="5" cy="8" r="1" fill="#ffffff" opacity=".07"/><circle cx="19" cy="19" r=".7" fill="#fff" opacity=".09"/></pattern>
 <filter id="kt-soft"><feGaussianBlur stdDeviation="2"/></filter>
 <g id="kt-tree"><ellipse cy="16" rx="24" ry="9" fill="#193524" opacity=".18"/><path d="M-3 18L-2-11H4L4 18" fill="#795746" stroke="#3e362f" stroke-width="2"/><path d="M-21-20Q-25-39-7-45Q2-55 14-45Q31-40 25-22Q36-10 20-3Q6 6-4-4Q-26 2-21-20Z" fill="#57844e" stroke="#294335" stroke-width="2"/><path d="M-14-31Q-8-44 5-40M9-25Q19-28 20-12" fill="none" stroke="#96bd73" stroke-width="4" stroke-linecap="round"/></g>
 <g id="kt-lamp"><path d="M0 4V-58Q0-69 10-69H20" fill="none" stroke="#222a27" stroke-width="4" stroke-linecap="round"/><rect x="13" y="-73" width="18" height="8" rx="3" fill="#fbe494" stroke="#222a27" stroke-width="2"/><ellipse cy="6" rx="8" ry="3" fill="#222a27" opacity=".75"/></g>
 <g id="kt-window"><rect width="34" height="38" rx="1" fill="#658b98" stroke="#333a3e" stroke-width="2"/><path d="M3 31L31 5M3 18L18 3" stroke="#b8d1dc" stroke-width="3" opacity=".6"/><path d="M17 1V37M1 19H33" stroke="#e6f3f2" stroke-width="2"/></g>
 <g id="kt-house"><path d="M0 0L98-19V61L0 79Z" fill="#fdfaf0" stroke="#3c433e" stroke-width="2.5"/><path d="M98-19L142-3V75L98 61Z" fill="#babfb2" stroke="#3c433e" stroke-width="2.5"/><path d="M-5-2L39-39L103-22L111-16L3 6Z" fill="#434c49" stroke="#303935" stroke-width="2.5"/><path d="M39-39L112-54L153-14L103-22Z" fill="#69716c" stroke="#303935" stroke-width="2.5"/><path d="M31 73V27L62 21V67Z" fill="#b6a48e" stroke="#3c433e" stroke-width="2"/><circle cx="54" cy="49" r="2" fill="#3c433e"/><path d="M9 13L25 10V36L9 39ZM70 0L88-3V25L70 29Z" fill="#83a7ad" stroke="#3c433e" stroke-width="2"/><path d="M110 1L132 9V37L110 29Z" fill="#83a7ad" stroke="#3c433e" stroke-width="2"/><path d="M0 80L98 62L142 76L45 96Z" fill="#c9c8bc" stroke="#9ea59f" stroke-width="1.5"/></g>
</defs>
<rect width="960" height="460" fill="url(#kt-sky)"/>
<circle cx="780" cy="79" r="42" fill="#fff6bb" opacity=".92"/>
<g class="kt-cloud" fill="#fff" opacity=".85"><path d="M44 62Q35 38 66 42Q79 19 103 42Q131 32 144 55Q162 57 154 73H42Q30 68 44 62Z"/><path d="M580 41Q577 26 597 26Q615 8 638 27Q663 15 676 38Q695 34 704 52L574 52Z"/></g>
<g class="kt-world">
<!-- buildings in the distance -->
<path d="M0 174L0 129L38 126L38 91L84 90L84 149L124 143L124 105L162 98L162 141L196 131L196 91L232 83L232 153L276 141L276 117L319 112L319 137L352 129L352 99L391 95L391 152L460 131L460 170L0 220Z" fill="#a6c7c6" stroke="#9ebabb" stroke-width="1"/>
<path d="M589 119L615 110V87L657 81V114L679 107V73L718 64V118L745 113V87L773 92V135L816 129V97L856 91V138L902 124V108L960 95V203Z" fill="#b0cccc"/>
<!-- sloping grass and paved road -->
<path d="M0 187L960 30V460H0Z" fill="#a4bf80"/>
<path d="M0 253L960 101V129L0 282Z" fill="#d5d7cc" stroke="#819577" stroke-width="1.5"/>
<path d="M0 282L960 129V324L101 460H0Z" fill="#414947"/>
<path d="M0 282L960 129V324L101 460H0Z" fill="url(#kt-asphalt)"/>
<path d="M0 372L960 218" stroke="#f2e8cb" stroke-width="5" stroke-dasharray="54 30" opacity=".9"/>
<path d="M0 291L960 138M0 451L960 299" fill="none" stroke="#eff1e9" stroke-width="3"/>
<path d="M0 430L960 277V317L64 460H0Z" fill="#bcbfb7" stroke="#7a8678" stroke-width="2"/>
<path d="M0 436L960 283M30 450L960 302" stroke="#e2e3dc" stroke-width="1.8"/>
<path d="M100 460L960 324V460Z" fill="#8ba96e"/>
<!-- office site -->
<path d="M234 211L493 170L565 200L311 243Z" fill="#d3d6ce" stroke="#8e948b" stroke-width="2"/>
<path d="M246 203L246 89L486 50L486 164Z" fill="url(#kt-office)" stroke="#2d3230" stroke-width="3"/>
<path d="M486 50L550 83V198L486 164Z" fill="#aeb8b5" stroke="#2d3230" stroke-width="3"/>
<path d="M234 83L483 43L561 77L313 118Z" fill="#2f3937" stroke="#272e2d" stroke-width="3"/>
<path d="M234 83L313 118L561 77V90L313 132L234 96Z" fill="#111818" stroke="#272e2d" stroke-width="2"/>
<path d="M246 96L313 124L486 96V118L313 146L246 118Z" fill="#ffea00" stroke="#242a29" stroke-width="2"/>
<path d="M321 140L481 114V157L321 183Z" fill="#171b1a"/>
<g transform="translate(331 155) skewY(-9)"><text x="0" y="15" fill="#ffea00" font-family="system-ui,Arial,sans-serif" font-size="24" font-weight="900" letter-spacing="-1.5">AUTOJUALAN</text></g>
<path d="M322 186L480 161V182L322 206Z" fill="#f6f7f3" stroke="#7e8981" stroke-width="1.5"/>
<path d="M350 202L350 174L385 169V197M395 195V167L430 161V189" fill="#557a85" stroke="#293634" stroke-width="2"/>
<path d="M367 200V172M412 193V164" stroke="#d5e5e8" stroke-width="2"/>
<path d="M502 97L536 115V150L502 133Z" fill="#6f909d" stroke="#344348" stroke-width="2"/>
<path d="M502 145L536 163V190L502 173Z" fill="#6f909d" stroke="#344348" stroke-width="2"/>
<path d="M272 139L298 148V191L272 182Z" fill="#73949b" stroke="#33403c" stroke-width="2"/>
<path d="M320 207L488 180L511 194L344 221Z" fill="#c3c8bf" stroke="#929b92" stroke-width="2"/>
<!-- neighborhood houses -->
<g transform="translate(38 174) scale(.98)"><use href="#kt-house"/><path d="M-4 86L28 80M32 93L140 74" stroke="#4c524d" stroke-width="3" stroke-dasharray="4 4"/></g>
<g transform="translate(623 95) scale(1.05)"><use href="#kt-house"/><path d="M-4 86L28 80M32 93L140 74" stroke="#4c524d" stroke-width="3" stroke-dasharray="4 4"/></g>
<g transform="translate(811 68) scale(.9)"><use href="#kt-house"/></g>
<!-- garden and lamp detail framing street -->
<use href="#kt-tree" x="187" y="237"/><use href="#kt-tree" x="585" y="176"/><use href="#kt-tree" x="775" y="147"/>
<use href="#kt-lamp" x="202" y="268"/><use href="#kt-lamp" x="592" y="206"/><use href="#kt-lamp" x="840" y="168"/>
<path d="M564 223L616 214V225L564 235Z" fill="#8b795d" stroke="#374233" stroke-width="2"/>
<path d="M568 237V242M610 229V234" stroke="#374233" stroke-width="3"/>
<!-- route markings and moving avatar -->
<g class="kt-walker" transform="translate(480 350)">
 <ellipse class="kt-shadow" cx="0" cy="2" rx="16" ry="6" fill="#111818" opacity=".24"/>
 <g class="kt-facing">
  <g class="kt-walk-bob">
   <path class="kt-leg kt-leg-back" d="M-4-32L-8-13L-5-3" fill="none" stroke="#333e3a" stroke-width="7" stroke-linecap="round"/>
   <path class="kt-leg kt-leg-front" d="M4-32L9-13L12-3" fill="none" stroke="#202b28" stroke-width="7" stroke-linecap="round"/>
   <path d="M-13-58Q-9-64 2-64Q14-63 17-51L13-30Q0-25-15-32Z" fill="#ffea00" stroke="#202b28" stroke-width="2"/>
   <path d="M-4-60Q-1-56 7-56L7-30" fill="none" stroke="#202b28" stroke-width="1.6"/>
   <path class="kt-arm" d="M12-54L17-43L12-35" fill="none" stroke="#1f2928" stroke-width="6" stroke-linecap="round"/>
   <path d="M-15-56Q-22-73-11-84Q0-95 14-84Q24-75 16-59Z" fill="#292d2b" stroke="#18201f" stroke-width="2"/>
   <path d="M-5-80Q8-84 15-75L14-67Q13-60 5-60Q-3-60-6-67Z" fill="#e9b98b" stroke="#493d35" stroke-width="1.5"/>
   <path d="M-7-79Q-10-69-4-57L10-54Q-6-53-14-59L-16-72Z" fill="#333b37" stroke="#18201f" stroke-width="1.5"/>
   <circle cx="11" cy="-72" r="1.4" fill="#2b2927"/>
  </g>
 </g>
</g>
<!-- foreground greenery -->
<g transform="translate(51 419) scale(1.12)"><use href="#kt-tree"/></g>
<g transform="translate(920 407) scale(1.25)"><use href="#kt-tree"/></g>
<path d="M0 453Q143 442 230 460H0ZM720 460Q872 430 960 441V460Z" fill="#76965c"/>
</g>
</svg>`;

export function initContestGameHero(root:HTMLElement|null=document.getElementById('contest-game-scene')):()=>void{
 if(!root)return ()=>{};
 if(root.dataset.gameHeroReady==='true')return ()=>{};
 root.dataset.gameHeroReady='true';
 root.classList.add('contest-game-scene');
 root.innerHTML=scene;
 // Keep the fallback until the SVG has been inserted and the browser had a rendering turn.
 let disposed=false;
 const markReady=()=>{if(!disposed&&root.querySelector('.kontes-town'))root.dataset.gameReady='true';};
 if(typeof requestAnimationFrame==='function')requestAnimationFrame(()=>requestAnimationFrame(markReady));else markReady();
 let visible=typeof IntersectionObserver!=='function';
 const motion=window.matchMedia('(prefers-reduced-motion: reduce)');
 const update=()=>{root.classList.toggle('kt-animate',visible&&!document.hidden&&!motion.matches);};
 const onVisibility=()=>update();
 const observer=typeof IntersectionObserver==='function'?new IntersectionObserver(entries=>{visible=entries.some(e=>e.isIntersecting);update();},{threshold:.01}):null;
 observer?.observe(root);
 document.addEventListener('visibilitychange',onVisibility);
 if(motion.addEventListener)motion.addEventListener('change',update);else motion.addListener?.(update);
 update();
 return ()=>{disposed=true;observer?.disconnect();document.removeEventListener('visibilitychange',onVisibility);if(motion.removeEventListener)motion.removeEventListener('change',update);else motion.removeListener?.(update);root.classList.remove('kt-animate');delete root.dataset.gameHeroReady;delete root.dataset.gameReady;};
}

// Vite's module entry executes after document parsing; no external entry required.
initContestGameHero();
