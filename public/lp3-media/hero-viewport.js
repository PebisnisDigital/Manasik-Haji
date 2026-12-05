/* Measure existing navigation, not the viewport itself, to prevent mobile toolbar jumps. */
(function(){
 'use strict';
 var hero=document.querySelector('.hero'),opening=document.querySelector('.opening'),solution=document.querySelector('.solution-screen'),game=document.querySelector('#game'),gifts=document.querySelector('.souvenir-fullscreen'),affiliate=document.querySelector('.affiliate-screen'),autojualan=document.querySelector('.autojualan-screen'),komisi=document.querySelector('.komisi-screen'),audience=document.querySelector('.audience-expanded'),header=document.querySelector('.site-header'),footer=document.querySelector('.sticky-actions');
 if(!hero||!header)return;
 function measure(){
  var h=Math.ceil(header.getBoundingClientRect().height),f=footer?Math.ceil(footer.getBoundingClientRect().height):0;
  [hero,opening,solution,game,gifts,affiliate,autojualan,komisi,audience].forEach(function(section){
   if(!section)return;
   if(h>0)section.style.setProperty('--hero-header-height',h+'px');
   section.style.setProperty('--hero-footer-height',f+'px');
  });
 }
 measure();
 window.addEventListener('resize',measure,{passive:true});
 if(window.ResizeObserver){var observer=new window.ResizeObserver(measure);observer.observe(header);if(footer)observer.observe(footer);}
})();
