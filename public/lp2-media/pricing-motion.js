/* Independent automatic pricing animation. No network or dependency on checkout. */
(function(){
'use strict';
var stage=document.querySelector('#harga .pricing-cta-stage');
if(!stage)return;
var button=stage.querySelector('.pricing-cta'),hands=stage.querySelectorAll('.pricing-pointing-hands span'),toggle=document.getElementById('pricing-motion-toggle');
if(!button||!hands.length||!toggle)return;
var reduced=window.matchMedia?window.matchMedia('(prefers-reduced-motion: reduce)'):null;
var animations=[],paused=false;
function clear(){animations.forEach(function(a){a.cancel();});animations=[];stage.classList.remove('motion-native');}
function start(){
 clear();
 if(typeof button.animate!=='function'||typeof hands[0].animate!=='function')return;
 var gentle=!!(reduced&&reduced.matches),period=gentle?2100:1080;
 try{
  for(var i=0;i<hands.length;i++){
   var low=gentle?'translateY(4px)':'translateY(13px) scale(1)';
   var high=gentle?'translateY(-7px)':'translateY(-21px) scale(1.1)';
   animations.push(hands[i].animate([{transform:low,offset:0},{transform:high,offset:.45},{transform:high,offset:.55},{transform:low,offset:1}],{duration:period,delay:-i*period/3,iterations:Infinity,easing:'ease-in-out'}));
  }
  animations.push(button.animate([{transform:gentle?'scale(.995)':'scale(.98)'},{transform:gentle?'scale(1.008)':'scale(1.025)'},{transform:gentle?'scale(.995)':'scale(.98)'}],{duration:gentle?2500:1600,iterations:Infinity,easing:'ease-in-out'}));
  stage.classList.add('motion-native');
  if(paused)animations.forEach(function(a){a.pause();});
 }catch(e){clear();}
}
toggle.hidden=false;
toggle.addEventListener('click',function(){
 paused=!paused;
 stage.classList.toggle('motion-paused',paused);
 animations.forEach(function(a){if(paused)a.pause();else a.play();});
 var label=paused?'Lanjutkan animasi penawaran':'Jeda animasi penawaran';
 toggle.setAttribute('aria-label',label);toggle.title=label;toggle.setAttribute('aria-pressed',String(paused));toggle.firstElementChild.textContent=paused?'▶':'Ⅱ';
});
if(reduced){if(reduced.addEventListener)reduced.addEventListener('change',start);else if(reduced.addListener)reduced.addListener(start);}
start();
})();
