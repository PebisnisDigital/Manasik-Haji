/* Measure existing navigation, not the viewport itself, to prevent mobile toolbar jumps. */
(function(){
 'use strict';
 var hero=document.querySelector('.hero'),header=document.querySelector('.site-header'),footer=document.querySelector('.sticky-actions');
 if(!hero||!header||!footer)return;
 function measure(){
  var h=Math.ceil(header.getBoundingClientRect().height),f=Math.ceil(footer.getBoundingClientRect().height);
  if(h>0)hero.style.setProperty('--hero-header-height',h+'px');
  if(f>0)hero.style.setProperty('--hero-footer-height',f+'px');
 }
 measure();
 window.addEventListener('resize',measure,{passive:true});
 if(window.ResizeObserver){var observer=new window.ResizeObserver(measure);observer.observe(header);observer.observe(footer);}
})();
