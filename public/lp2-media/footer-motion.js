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
 var gentle=!!(media&&media.matches);
 var low='0 3px 0 #a87d37,0 2px 6px #a87d3730',high='0 3px 0 #a87d37,0 0 19px #d7a44099';
 var frames=gentle?[{transform:'scale(.97)',boxShadow:low},{transform:'scale(1.01)',boxShadow:'0 3px 0 #a87d37,0 0 12px #d7a44077'},{transform:'scale(.97)',boxShadow:low}]:[
 {transform:'translateY(2px) scale(.88)',boxShadow:low,offset:0},
 {transform:'translateY(-5px) scale(1.025)',boxShadow:high,offset:.28},
 {transform:'translateY(1px) scale(.91)',boxShadow:low,offset:.5},
 {transform:'translateY(-4px) scale(1.02)',boxShadow:high,offset:.72},
 {transform:'translateY(2px) scale(.88)',boxShadow:low,offset:1}];
 try{animation=button.animate(frames,{duration:gentle?1500:780,iterations:Infinity,easing:'ease-in-out'});footer.classList.add('footer-motion-native');animation.play();}catch(e){if(animation)animation.cancel();animation=null;footer.classList.remove('footer-motion-native');}
}
if(media){if(media.addEventListener)media.addEventListener('change',start);else if(media.addListener)media.addListener(start);}
document.addEventListener('visibilitychange',function(){if(!document.hidden&&animation&&animation.playState!=='running')animation.play();});
window.addEventListener('pageshow',function(){if(animation&&animation.playState!=='running')animation.play();});
start();
})();
