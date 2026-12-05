/* The equal-width duplicate is in HTML so the loop works even before JS runs. */
(function(){
 'use strict';
 var viewport=document.getElementById('koleksi');
 if(!viewport)return;
 var track=viewport.querySelector('.souvenir-track'),group=viewport.querySelector('.souvenir-group');
 if(!track||!group||group.children.length!==23)return;
 var reduced=window.hajjiMotion||(window.matchMedia?window.matchMedia('(prefers-reduced-motion: reduce)'):{matches:false}),visible=true,paused=false;
 function speed(){
  var width=group.getBoundingClientRect().width;
  if(width>0)viewport.style.setProperty('--gift-duration',Math.max(48,width/76)+'s');
 }
 function sync(){
  if(visible&&!paused&&!document.hidden&&!reduced.matches)viewport.classList.remove('is-paused');
  else viewport.classList.add('is-paused');
 }
 function mode(){
  speed();sync();
 }
 function toggle(){if(reduced.matches)return;paused=!paused;sync();}
 viewport.addEventListener('keydown',function(e){if(e.key===' '||e.key==='Spacebar'){e.preventDefault();toggle();}});
 document.addEventListener('visibilitychange',sync);
 window.addEventListener('resize',speed,{passive:true});
 if(reduced.addEventListener)reduced.addEventListener('change',mode);else if(reduced.addListener)reduced.addListener(mode);
 if(window.IntersectionObserver){try{var observer=new window.IntersectionObserver(function(entries){if(entries.length){visible=entries[0].isIntersecting;sync();}},{threshold:0});observer.observe(viewport);}catch(e){visible=true;}}
 mode();
})();
