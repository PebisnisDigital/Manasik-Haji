/* One explicit motion opt-in for visitors whose OS requests reduced motion. */
(function(){
 'use strict';
 var root=document.documentElement,button=document.getElementById('motion-preference');
 var system=window.matchMedia?window.matchMedia('(prefers-reduced-motion: reduce)'):{matches:false};
 var enabled=false,listeners=[];
 try{enabled=window.localStorage.getItem('hajji-lp-motion')==='enabled';}catch(e){}
 function update(){
  root.classList.toggle('motion-enabled',enabled);
  if(button){button.hidden=!system.matches&&!enabled;button.setAttribute('aria-pressed',String(enabled));button.textContent=enabled?'Ikuti pengaturan perangkat':'Aktifkan animasi';}
  listeners.slice().forEach(function(fn){fn();});
 }
 window.hajjiMotion={get matches(){return system.matches&&!enabled;},addEventListener:function(type,fn){if(type==='change')listeners.push(fn);},addListener:function(fn){listeners.push(fn);}};
 if(button)button.addEventListener('click',function(){
  enabled=!enabled;try{if(enabled)window.localStorage.setItem('hajji-lp-motion','enabled');else window.localStorage.removeItem('hajji-lp-motion');}catch(e){}
  update();
 });
 if(system.addEventListener)system.addEventListener('change',update);else if(system.addListener)system.addListener(update);
 update();
})();
