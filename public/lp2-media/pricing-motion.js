/* Independent automatic pricing animation. No network or dependency on checkout. */
(function(){
'use strict';
var stage=document.querySelector('#harga .pricing-cta-stage');
if(!stage)return;
var button=stage.querySelector('.pricing-cta'),hands=stage.querySelectorAll('.pricing-pointing-hands span'),toggle=document.getElementById('pricing-motion-toggle');
if(!button||!hands.length||!toggle)return;
var reduced=window.matchMedia?window.matchMedia('(prefers-reduced-motion: reduce)'):null;
var footer=document.getElementById('sticky'),footerButton=footer&&footer.querySelector('.lp2-menu-register');
var animations=[],footerAnimation=null,paused=false;
function clear(){animations.forEach(function(a){a.cancel();});animations=[];stage.classList.remove('motion-native');if(footerAnimation){footerAnimation.cancel();footerAnimation=null;}if(footer)footer.classList.remove('motion-native');}
function start(){
 clear();
 if(typeof button.animate!=='function'||typeof hands[0].animate!=='function')return;
 var gentle=!!(reduced&&reduced.matches),period=gentle?1400:600;
 try{
  for(var i=0;i<hands.length;i++){
   var low=gentle?'translateY(8px)':'translateY(17px) scale(.96)';
   var high=gentle?'translateY(-10px)':'translateY(-29px) scale(1.14)';
   animations.push(hands[i].animate(gentle?[{transform:low},{transform:high},{transform:low}]:[{transform:low,offset:0},{transform:high,offset:.28},{transform:high,offset:.42},{transform:'translateY(8px) scale(1)',offset:.68},{transform:low,offset:1}],{duration:period,delay:-i*(gentle?200:120),iterations:Infinity,easing:gentle?'ease-in-out':'linear'}));
  }
  animations.push(button.animate(gentle?[{transform:'scale(.985)'},{transform:'scale(1.015)'},{transform:'scale(.985)'}]:[{transform:'scale(.94)',offset:0},{transform:'scale(1.055)',offset:.22},{transform:'scale(.97)',offset:.44},{transform:'scale(1.04)',offset:.65},{transform:'scale(.97)',offset:.85},{transform:'scale(.94)',offset:1}],{duration:gentle?1800:1050,iterations:Infinity,easing:'ease-in-out'}));
  stage.classList.add('motion-native');
  if(!gentle&&footerButton&&typeof footerButton.animate==='function'){
   footerAnimation=footerButton.animate([{transform:'scale(.94)',offset:0},{transform:'scale(1.025)',boxShadow:'0 3px 0 #a87d37,0 0 14px #d7a44099',offset:.22},{transform:'scale(.96)',offset:.44},{transform:'scale(1.02)',boxShadow:'0 3px 0 #a87d37,0 0 12px #d7a44088',offset:.66},{transform:'scale(.97)',offset:.84},{transform:'scale(.94)',offset:1}],{duration:950,iterations:Infinity,easing:'ease-in-out'});
   footer.classList.add('motion-native');if(paused)footerAnimation.pause();
  }
  if(paused)animations.forEach(function(a){a.pause();});
 }catch(e){clear();}
}
toggle.hidden=false;
toggle.addEventListener('click',function(){
 paused=!paused;
 stage.classList.toggle('motion-paused',paused);
 if(footer)footer.classList.toggle('motion-paused',paused);
 if(footerAnimation){if(paused)footerAnimation.pause();else footerAnimation.play();}
 var offer=document.querySelector('#harga .offer');if(offer)offer.classList.toggle('motion-paused',paused);
 animations.forEach(function(a){if(paused)a.pause();else a.play();});
 var label=paused?'Lanjutkan animasi penawaran':'Jeda animasi penawaran';
 toggle.setAttribute('aria-label',label);toggle.title=label;toggle.setAttribute('aria-pressed',String(paused));toggle.firstElementChild.textContent=paused?'▶':'Ⅱ';
});
if(reduced){if(reduced.addEventListener)reduced.addEventListener('change',start);else if(reduced.addListener)reduced.addListener(start);}
start();
})();
