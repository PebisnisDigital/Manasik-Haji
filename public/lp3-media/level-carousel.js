/* LP3 coverflow: one bounded timer, no animation library, no clones. */
(function(){
 'use strict';
 var gallery=document.getElementById('level-gallery');
 var control=document.getElementById('level-motion-control');
 if(!gallery || !window.matchMedia) return;
 var cards=Array.prototype.slice.call(gallery.children);
 if(cards.length<3) return;
 var reduced=window.matchMedia('(prefers-reduced-motion: reduce)');
 var finePointer=window.matchMedia('(hover: hover) and (pointer: fine)');
 var active=1,timer=null,readyFrame=0,visible=!window.IntersectionObserver,hover=false,focused=false,paused=false,touchX=null,touchY=null;
 var duration=3200, optIn=false;
 function motionAllowed(){return !reduced.matches || optIn;}
 function offset(index){var n=cards.length;var d=(index-active+n)%n;return d>Math.floor(n/2)?d-n:d;}
 function render(){
  cards.forEach(function(card,i){
   var d=offset(i);
   var slot=d===0?'center':d===-1?'left':d===1?'right':d===-2?'far-left':d===2?'far-right':d===-3?'rear-left':d===3?'rear-right':'hidden';
   card.setAttribute('data-slot',slot);
  });
 }
 function stop(){if(timer!==null){window.clearTimeout(timer);timer=null;}}
 function allowed(){return motionAllowed() && visible && !document.hidden && !focused && !paused && touchX===null;}
 function schedule(){
  stop();
  if(allowed()) timer=window.setTimeout(function(){timer=null;if(!allowed())return;step(1);},duration);
 }
 function step(delta){active=(active+delta+cards.length)%cards.length;render();schedule();}
 function mode(){
  stop();
  if(readyFrame && window.cancelAnimationFrame)window.cancelAnimationFrame(readyFrame);
  readyFrame=0;
  gallery.classList.add('is-coverflow');
  if(optIn)gallery.classList.add('motion-opt-in');else gallery.classList.remove('motion-opt-in');
  if(control){control.hidden=!reduced.matches;control.textContent=optIn?'Hentikan animasi level':'Putar animasi level';}
  gallery.setAttribute('aria-label','Galeri 12 level manasik. Gunakan tombol panah keyboard atau geser. Spasi untuk jeda atau lanjut.');
  render();
  if(motionAllowed()){
   if(window.requestAnimationFrame)readyFrame=window.requestAnimationFrame(function(){readyFrame=0;gallery.classList.add('is-ready');});
   else gallery.classList.add('is-ready');
  }else gallery.classList.remove('is-ready');
  schedule();
 }
 gallery.addEventListener('mouseenter',function(){if(finePointer.matches){hover=true;}});
 gallery.addEventListener('mouseleave',function(){hover=false;schedule();});
 gallery.addEventListener('focusin',function(){focused=true;stop();});
 gallery.addEventListener('focusout',function(){focused=false;schedule();});
 gallery.addEventListener('keydown',function(e){
  if(e.key==='ArrowLeft'||e.key==='ArrowRight'){e.preventDefault();step(e.key==='ArrowLeft'?-1:1);}
  else if(e.key===' '){e.preventDefault();paused=!paused;focused=false;schedule();}
 });
 gallery.addEventListener('touchstart',function(e){
  if(e.touches.length!==1)return;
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
  if(!e.target.closest)return;
  var card=e.target.closest('li[data-slot]');
  if(!card||!gallery.contains(card))return;
  var slot=card.getAttribute('data-slot');
  if(slot==='left')step(-1);else if(slot==='right')step(1);
 });
 document.addEventListener('visibilitychange',schedule);
 function preferenceChanged(){optIn=false;mode();}
 if(reduced.addEventListener)reduced.addEventListener('change',preferenceChanged);else if(reduced.addListener)reduced.addListener(preferenceChanged);
 if(control)control.addEventListener('click',function(){optIn=!optIn;paused=false;mode();});
 if(window.IntersectionObserver){
  var observer=new window.IntersectionObserver(function(entries){visible=entries[0].isIntersecting;schedule();},{threshold:.1});
  observer.observe(gallery);
 }
 mode();
})();
