/* CSS drives continuous orbit on the compositor; JS only controls visibility and pause. */
(function(){
 'use strict';
 var gallery=document.getElementById('level-gallery');
 if(!gallery||!window.matchMedia||gallery.children.length!==12)return;
 var reduced=window.matchMedia('(prefers-reduced-motion: reduce)');
 var visible=!window.IntersectionObserver,paused=false;
 function sync(){
  if(visible&&!document.hidden&&!paused&&!reduced.matches)gallery.classList.add('is-running');
  else gallery.classList.remove('is-running');
 }
 function mode(){
  if(reduced.matches)gallery.classList.remove('is-coverflow');
  else gallery.classList.add('is-coverflow');
  gallery.setAttribute('aria-label',reduced.matches?'Galeri 12 level game haji':'Galeri 12 level game haji berputar otomatis. Tekan spasi untuk jeda atau lanjut.');
  sync();
 }
 function toggle(){if(reduced.matches)return;paused=!paused;sync();}
 gallery.addEventListener('keydown',function(e){if(e.key===' '||e.key==='Spacebar'){e.preventDefault();toggle();}});
 // No visible controls; tapping the gallery or pressing Space can pause for reading.
 gallery.addEventListener('click',toggle);
 document.addEventListener('visibilitychange',sync);
 if(reduced.addEventListener)reduced.addEventListener('change',mode);else if(reduced.addListener)reduced.addListener(mode);
 if(window.IntersectionObserver){
  var observer=new window.IntersectionObserver(function(entries){visible=entries[0].isIntersecting;sync();},{threshold:.05});
  observer.observe(gallery);
 }
 mode();
})();
