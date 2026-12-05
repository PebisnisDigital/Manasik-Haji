/* A duplicated equal-width track makes the rightward loop seamless. */
(function(){
 'use strict';
 var viewport=document.getElementById('koleksi');
 if(!viewport||!window.matchMedia)return;
 var track=viewport.querySelector('.souvenir-track'),group=viewport.querySelector('.souvenir-group');
 if(!track||!group||group.children.length!==23)return;
 var reduced=window.matchMedia('(prefers-reduced-motion: reduce)'),visible=!window.IntersectionObserver,paused=false,duplicate=null;
 function speed(){
  if(!duplicate)return;
  var width=group.getBoundingClientRect().width;
  if(width>0)viewport.style.setProperty('--gift-duration',Math.max(48,width/76)+'s');
 }
 function sync(){
  if(duplicate&&visible&&!paused&&!document.hidden&&!reduced.matches)viewport.classList.add('is-running');
  else viewport.classList.remove('is-running');
 }
 function mode(){
  if(reduced.matches){
   viewport.classList.remove('is-marquee');if(duplicate){track.removeChild(duplicate);duplicate=null;}
  }else if(!duplicate){
   duplicate=group.cloneNode(true);duplicate.setAttribute('aria-hidden','true');
   track.appendChild(duplicate);
   Array.prototype.forEach.call(track.querySelectorAll('img'),function(img){img.loading='eager';});
   viewport.classList.add('is-marquee');speed();
  }
  sync();
 }
 function toggle(){if(reduced.matches)return;paused=!paused;sync();}
 viewport.addEventListener('click',toggle);
 viewport.addEventListener('keydown',function(e){if(e.key===' '||e.key==='Spacebar'){e.preventDefault();toggle();}});
 document.addEventListener('visibilitychange',sync);
 window.addEventListener('resize',speed,{passive:true});
 if(reduced.addEventListener)reduced.addEventListener('change',mode);else if(reduced.addListener)reduced.addListener(mode);
 if(window.IntersectionObserver){var observer=new window.IntersectionObserver(function(entries){visible=entries[0].isIntersecting;sync();},{threshold:.05});observer.observe(viewport);}
 mode();
})();
