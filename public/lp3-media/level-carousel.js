/* CSS drives continuous orbit on the compositor; JS only controls visibility and pause. */
(function(){
 'use strict';
 var gallery=document.getElementById('level-gallery');
 if(!gallery||gallery.children.length!==12)return;
 var reduced=window.hajjiMotion|| (window.matchMedia?window.matchMedia('(prefers-reduced-motion: reduce)'):{matches:false});
 var visible=true,paused=false;
 function sync(){
  if(visible&&!document.hidden&&!paused&&!reduced.matches){gallery.classList.add('is-running');gallery.classList.remove('is-paused');}
  else{gallery.classList.remove('is-running');gallery.classList.add('is-paused');}
 }
 function mode(){
  if(reduced.matches)gallery.classList.remove('is-coverflow');
  else gallery.classList.add('is-coverflow');
  gallery.setAttribute('aria-label',reduced.matches?'Galeri 12 level game haji':'Galeri 12 level game haji berputar otomatis. Tekan spasi untuk jeda atau lanjut.');
  sync();
 }
 function toggle(){if(reduced.matches)return;paused=!paused;sync();}
 gallery.addEventListener('keydown',function(e){if(e.key===' '||e.key==='Spacebar'){e.preventDefault();toggle();}});
 // Keyboard pause only: incidental taps must not freeze autoplay.
 document.addEventListener('visibilitychange',sync);
 if(reduced.addEventListener)reduced.addEventListener('change',mode);else if(reduced.addListener)reduced.addListener(mode);
 if(window.IntersectionObserver){try{
  var observer=new window.IntersectionObserver(function(entries){if(entries.length){visible=entries[0].isIntersecting;sync();}},{threshold:0});
  observer.observe(gallery);
 }catch(e){visible=true;}}
 mode();
})();
