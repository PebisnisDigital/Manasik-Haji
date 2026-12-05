/* Visible scroll and pointer parallax; no per-frame loop or third-party library. */
(function () {
  'use strict';
  var art = document.querySelector('.hero-art'), hero = document.querySelector('.hero');
  if (!art || !hero || !window.requestAnimationFrame || !window.matchMedia) return;
  var reduced = window.hajjiMotion || window.matchMedia('(prefers-reduced-motion: reduce)');
  var mobile = window.matchMedia('(max-width: 620px)');
  var pointer = window.matchMedia('(hover: hover) and (pointer: fine)');
  var frame = 0, lastX = null, lastY = null, visible = true, px = 0, py = 0;
  var nav = window.navigator || {};
  function lowPower() { return (nav.deviceMemory && nav.deviceMemory <= 3) || (nav.hardwareConcurrency && nav.hardwareConcurrency <= 2); }
  function eligible() { return !reduced.matches && !(nav.connection && nav.connection.saveData); }
  function clamp(v, min, max) { return Math.max(min, Math.min(max, v)); }
  function syncAmbient() {
    art.classList.toggle('is-ambient', eligible() && visible && !document.hidden && !mobile.matches && pointer.matches && !lowPower());
  }
  function update() {
    frame = 0;
    syncAmbient();
    if (!eligible()) {
      art.classList.remove('is-parallax');
      art.style.removeProperty('--hero-parallax-x');
      art.style.removeProperty('--hero-parallax-y');
      lastX = lastY = null;
      return;
    }
    if (!visible || document.hidden) return;
    var rect = art.getBoundingClientRect();
    if (rect.bottom <= 0 || rect.top >= window.innerHeight || rect.height <= 0) return;
    var pageY = Math.max(0, window.scrollY || window.pageYOffset || 0);
    var travel = Math.max(0, pageY - Math.max(0, rect.top + pageY - window.innerHeight * .18));
    var small = mobile.matches, pointerOn = !small && pointer.matches && !lowPower();
    var limit = Math.min(small ? 48 : 120, rect.height * (small ? .095 : .16));
    var y = Math.round(clamp(travel * (small ? .20 : .42) + (pointerOn ? py * 14 : 0), -limit, limit) * 10) / 10;
    var x = pointerOn ? Math.round(px * Math.min(28, (rect.width || window.innerWidth || 0) * .06) * 10) / 10 : 0;
    art.classList.add('is-parallax');
    if (lastX !== x) { art.style.setProperty('--hero-parallax-x', x + 'px'); lastX = x; }
    if (lastY !== y) { art.style.setProperty('--hero-parallax-y', y + 'px'); lastY = y; }
  }
  function schedule() { if (!frame && visible && !document.hidden) frame = window.requestAnimationFrame(update); }
  function settingsChanged() { syncAmbient(); if (!frame) frame = window.requestAnimationFrame(update); }
  function resetPointer() { px = py = 0; schedule(); }
  hero.addEventListener('mousemove', function(e) {
    if (!pointer.matches || mobile.matches || lowPower() || !eligible()) return;
    var r = hero.getBoundingClientRect();
    if (!r.width || !r.height) return;
    px = clamp((e.clientX-r.left)/r.width*2-1,-1,1);
    py = clamp((e.clientY-r.top)/r.height*2-1,-1,1);
    schedule();
  }, {passive:true});
  hero.addEventListener('mouseleave',resetPointer);
  window.addEventListener('scroll',schedule,{passive:true});
  window.addEventListener('resize',settingsChanged,{passive:true});
  document.addEventListener('visibilitychange',settingsChanged);
  [reduced,mobile,pointer].forEach(function(query){
    if(query.addEventListener)query.addEventListener('change',settingsChanged);
    else if(query.addListener)query.addListener(settingsChanged);
  });
  if(nav.connection && nav.connection.addEventListener)nav.connection.addEventListener('change',settingsChanged);
  if(window.IntersectionObserver){
    var observer=new window.IntersectionObserver(function(entries){
      visible=entries[0].isIntersecting;
      syncAmbient();
      if(visible)schedule();
    });
    observer.observe(art);
  }
  settingsChanged();
})();

/* Add scroll depth to the other existing photo scenes, and avoid animating
   offscreen backgrounds. No permanent JavaScript frame loop. */
(function(){
 'use strict';
 if(!document.querySelectorAll||!window.requestAnimationFrame)return;
 var scenes=Array.prototype.slice.call(document.querySelectorAll('.hero-art,.solution-art,.souvenir-scene'));
 if(!scenes.length)return;
 var frame=0,nav=window.navigator||{},small=window.matchMedia?window.matchMedia('(max-width: 620px)'):{matches:false};
 var reduced=window.hajjiMotion||(window.matchMedia?window.matchMedia('(prefers-reduced-motion: reduce)'):{matches:false});
 function update(){
  frame=0;
  var save=!!(nav.connection&&nav.connection.saveData),vh=window.innerHeight||1;
  scenes.forEach(function(scene){
   var r=scene.getBoundingClientRect(),visible=!document.hidden&&r.bottom>0&&r.top<vh&&r.height>0;
   scene.classList.toggle('is-background-offscreen',!visible);
   scene.classList.toggle('is-background-limited',save);
   if(scene.classList.contains('hero-art'))return;
   if(save||reduced.matches){scene.style.removeProperty('--scene-parallax-y');return;}
   if(!visible)return;
   var limit=Math.min(small.matches?30:60,r.height*(small.matches ? .065 : .09));
   var y=Math.round(Math.max(-limit,Math.min(limit,(vh/2-r.top-r.height/2)*.18))*10)/10;
   scene.style.setProperty('--scene-parallax-y',y+'px');
  });
 }
 function schedule(){if(!frame)frame=window.requestAnimationFrame(update);}
 window.addEventListener('scroll',schedule,{passive:true});
 window.addEventListener('resize',schedule,{passive:true});
 document.addEventListener('visibilitychange',schedule);
 [small,reduced].forEach(function(q){if(q.addEventListener)q.addEventListener('change',schedule);else if(q.addListener)q.addListener(schedule);});
 if(nav.connection&&nav.connection.addEventListener)nav.connection.addEventListener('change',schedule);
 schedule();
})();
