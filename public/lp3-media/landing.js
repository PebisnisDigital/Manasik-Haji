const base = document.querySelector('#commission-base');
const rate = document.querySelector('#commission-rate');
const results = document.querySelectorAll('[data-sales]');
const rupiah = new Intl.NumberFormat('id-ID');

function renderCommission() {
  const valid = base.value !== '' && rate.value !== '' && base.validity.valid && rate.validity.valid;
  const rateBasisPoints = Math.round(Number(rate.value) * 100);
  const commission = Math.floor(Number(base.value) * rateBasisPoints / 10000);
  for (const result of results) {
    result.textContent = valid ? 'Rp' + rupiah.format(commission * Number(result.dataset.sales)) : '—';
  }
}

if(base&&rate){base.addEventListener('input',renderCommission);rate.addEventListener('input',renderCommission);}

function mountFeatureLoop() {
  const nav = document.querySelector('.pillars');
  if (!nav) return;
  const links = Array.from(nav.querySelectorAll('a'));
  if (links.length < 2) return;
  const viewport = document.createElement('div');
  viewport.className = 'pillar-viewport';
  const track = document.createElement('div');
  track.className = 'pillar-track';
  const group = document.createElement('div');
  group.className = 'pillar-group';
  group.append(...links);
  const repeat = group.cloneNode(true);
  repeat.setAttribute('aria-hidden', 'true');
  repeat.querySelectorAll('a').forEach(a => a.tabIndex = -1);
  track.append(group, repeat);
  viewport.append(track);
  nav.append(viewport);
  nav.classList.add('is-looping');
  function sizeLoop() {
    const width = viewport.clientWidth;
    if (!width) return;
    const card = Math.max(window.matchMedia('(max-width: 620px)').matches ? 174 : 214, Math.ceil(width / links.length));
    nav.style.setProperty('--pillar-card', card + 'px');
    nav.style.setProperty('--pillar-duration', Math.max(11, (card + 11) * links.length / 76) + 's');
  }
  sizeLoop();
  if (typeof ResizeObserver === 'function') {
    const observer = new ResizeObserver(sizeLoop);
    observer.observe(viewport);
  } else window.addEventListener('resize', sizeLoop);
  viewport.addEventListener('pointerdown', () => nav.classList.add('is-pressed'));
  for (const event of ['pointerup', 'pointercancel', 'blur']) {
    window.addEventListener(event, () => nav.classList.remove('is-pressed'));
  }
  viewport.addEventListener('focusin', event => {
    if (event.target.matches('a:focus-visible') && !repeat.contains(event.target)) {
      nav.classList.add('is-keyboard');
      const target=event.target.getBoundingClientRect(), bounds=viewport.getBoundingClientRect();
      if(target.left<bounds.left) viewport.scrollLeft+=target.left-bounds.left;
      else if(target.right>bounds.right) viewport.scrollLeft+=target.right-bounds.right;
    }
  });
  viewport.addEventListener('focusout', event => {
    if (!viewport.contains(event.relatedTarget)) {
      nav.classList.remove('is-keyboard');
      viewport.scrollLeft = 0;
    }
  });
}
mountFeatureLoop();


/* Optional pause controls; the pre-rendered CSS marquee needs no JS to move. */
(function(){
 var viewport=document.querySelector('.audience-marquee-viewport');
 if(!viewport)return;
 var toggle=viewport.querySelector('.audience-motion-toggle');
 if(toggle){
  toggle.hidden=false;
  toggle.addEventListener('click',function(){
   var paused=viewport.classList.toggle('is-paused');
   toggle.setAttribute('aria-pressed',String(paused));
   toggle.textContent=paused?'Lanjutkan animasi kartu':'Jeda animasi kartu';
  });
 }
 if(typeof IntersectionObserver==='function'){
  var observer=new IntersectionObserver(function(entries){
   entries.forEach(function(entry){entry.target.classList.toggle('is-offscreen',!entry.isIntersecting);});
  },{rootMargin:'160px 0px'});
  observer.observe(viewport);
 }
})();
