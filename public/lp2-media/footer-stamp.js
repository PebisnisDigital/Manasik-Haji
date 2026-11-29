/* Same restart-on-impact pattern as hero-stamp.js. No user control, no pulse. */
(function(){
 'use strict';
 var stage=document.getElementById('footer-stamp-stage'),footer=document.getElementById('sticky');
 if(!stage||!footer)return;
 var timer=null;
 function stop(){clearTimeout(timer);timer=null;stage.classList.remove('is-stamping');}
 function hit(){
  stop();
  if(document.hidden||footer.hidden)return;
  void stage.offsetWidth;
  stage.classList.add('is-stamping');
  timer=setTimeout(hit,1250);
 }
 document.addEventListener('visibilitychange',function(){if(document.hidden)stop();else hit();});
 if(typeof MutationObserver==='function')new MutationObserver(function(){if(footer.hidden)stop();else hit();}).observe(footer,{attributes:true,attributeFilter:['hidden']});
 window.addEventListener('pageshow',hit);
 hit();
})();
