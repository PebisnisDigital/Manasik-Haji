/* LP3 coverflow: one bounded timer, no animation library, no clones. */
(function(){
 'use strict';
 var gallery=document.getElementById('level-gallery');
 if(!gallery || !window.matchMedia) return;
 var cards=Array.prototype.slice.call(gallery.children);
 if(cards.length<3) return;
 var reduced=window.matchMedia('(prefers-reduced-motion: reduce)');
 var finePointer=window.matchMedia('(hover: hover) and (pointer: fine)');
 var active=1,timer=null,readyFrame=0,visible=!window.IntersectionObserver,hover=false,focused=false,paused=false,touchX=null,touchY=null;
 var duration=3000;
 function offset(index){var n=cards.length;var d=(index-active+n)%n;return d>Math.floor(n/2)?d-n:d;}
 function render(){
  cards.forEach(function(card,i){
   var d=offset(i);
   var slot=d===0?'center':d===-1?'left':d===1?'right':d===-2?'far-left':d===2?'far-right':'hidden';
   card.setAttribute('data-slot',slot);
  });
 }
 function stop(){if(timer!==null){window.clearTimeout(timer);timer=null;}}
 function allowed(){return !reduced.matches && visible && !document.hidden && !hover && !focused && !paused && touchX===null;}
 function schedule(){
  stop();
  if(allowed()) timer=window.setTimeout(function(){timer=null;if(!allowed())return;step(1);},duration);
 }
 function step(delta){if(reduced.matches)return;active=(active+delta+cards.length)%cards.length;render();schedule();}
 function mode(){
  stop();
  if(readyFrame && window.cancelAnimationFrame)window.cancelAnimationFrame(readyFrame);
  readyFrame=0;
  if(reduced.matches){
   gallery.classList.remove('is-coverflow','is-ready');
   cards.forEach(function(card){card.removeAttribute('data-slot');});
   gallery.setAttribute('aria-label','Galeri 12 level manasik');
   return;
  }
  gallery.classList.add('is-coverflow');
  gallery.setAttribute('aria-label','Galeri 12 level manasik. Gunakan tombol panah keyboard atau geser. Spasi untuk jeda atau lanjut.');
  render();
  if(window.requestAnimationFrame)readyFrame=window.requestAnimationFrame(function(){readyFrame=0;gallery.classList.add('is-ready');});
  else gallery.classList.add('is-ready');
  schedule();
 }
 gallery.addEventListener('mouseenter',function(){if(finePointer.matches){hover=true;stop();}});
 gallery.addEventListener('mouseleave',function(){hover=false;schedule();});
 gallery.addEventListener('focusin',function(){focused=true;stop();});
 gallery.addEventListener('focusout',function(){focused=false;schedule();});
 gallery.addEventListener('keydown',function(e){
  if(reduced.matches)return;
  if(e.key==='ArrowLeft'||e.key==='ArrowRight'){e.preventDefault();step(e.key==='ArrowLeft'?-1:1);}
  else if(e.key===' '){e.preventDefault();paused=!paused;focused=false;schedule();}
 });
 gallery.addEventListener('touchstart',function(e){
  if(reduced.matches||e.touches.length!==1)return;
  touchX=e.touches[0].clientX;touchY=e.touches[0].clientY;stop();
 },{passive:true});
 gallery.addEventListener('touchend',function(e){
  if(touchX===null)return;
  var t=e.changedTouches[0],dx=t?t.clientX-touchX:0,dy=t?t.clientY-touchY:0;
  touchX=null;touchY=null;
  if(Math.abs(dx)>35&&Math.abs(dx)>Math.abs(dy))step(dx<0?1:-1);else schedule();
 },{passive:true});
 gallery.addEventListener('touchcancel',function(){touchX=null;touchY=null;schedule();},{passive:true});
 gallery.addEventListener('click',function(e){
  if(reduced.matches||!e.target.closest)return;
  var card=e.target.closest('li[data-slot]');
  if(!card||!gallery.contains(card))return;
  var slot=card.getAttribute('data-slot');
  if(slot==='left')step(-1);else if(slot==='right')step(1);
 });
 document.addEventListener('visibilitychange',schedule);
 if(reduced.addEventListener)reduced.addEventListener('change',mode);else if(reduced.addListener)reduced.addListener(mode);
 if(window.IntersectionObserver){
  var observer=new window.IntersectionObserver(function(entries){visible=entries[0].isIntersecting;schedule();},{threshold:.1});
  observer.observe(gallery);
 }
 mode();
})();
