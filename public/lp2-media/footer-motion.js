/* Standalone footer CTA; starts immediately and never depends on pricing controls. */
(function(){
'use strict';
var footer=document.getElementById('sticky');
var button=footer&&footer.querySelector('.lp2-menu-register');
if(!button)return;
var media=window.matchMedia?window.matchMedia('(prefers-reduced-motion: reduce)'):null;
var animation=null;
function start(){
 if(animation){animation.cancel();animation=null;}
 footer.classList.remove('footer-motion-native');
 if(typeof button.animate!=='function')return; // CSS fallback is already running.
 var gentle=!!(media&&media.matches),mobile=window.matchMedia&&window.matchMedia('(max-width: 600px)').matches;
 var peak=mobile?'scale(1.20)':'scale(1.24)';
 var low='0 3px 0 #a87d37,0 2px 6px #a87d3730',high='0 3px 0 #a87d37,0 0 22px #d7a44099';
 var frames=gentle?[{transform:'scale(1)',boxShadow:low},{transform:'scale(1.05)',boxShadow:'0 3px 0 #a87d37,0 0 12px #d7a44077'},{transform:'scale(1)',boxShadow:low}]:[
 {transform:'scale(1)',boxShadow:low,offset:0},
 {transform:peak,boxShadow:high,offset:.36},
 {transform:peak,boxShadow:high,offset:.48},
 {transform:'scale(1.04)',boxShadow:low,offset:.8},
 {transform:'scale(1)',boxShadow:low,offset:1}];
 try{animation=button.animate(frames,{duration:gentle?1500:600,iterations:Infinity,easing:gentle?'ease-in-out':'cubic-bezier(.25,.7,.35,1)'});footer.classList.add('footer-motion-native');animation.play();}catch(e){if(animation)animation.cancel();animation=null;footer.classList.remove('footer-motion-native');}
}
if(media){if(media.addEventListener)media.addEventListener('change',start);else if(media.addListener)media.addListener(start);}
var mobileQuery=window.matchMedia?window.matchMedia('(max-width: 600px)'):null;
if(mobileQuery){if(mobileQuery.addEventListener)mobileQuery.addEventListener('change',start);else if(mobileQuery.addListener)mobileQuery.addListener(start);}
document.addEventListener('visibilitychange',function(){if(!document.hidden&&animation&&animation.playState!=='running')animation.play();});
window.addEventListener('pageshow',function(){if(animation&&animation.playState!=='running')animation.play();});
start();
})();
