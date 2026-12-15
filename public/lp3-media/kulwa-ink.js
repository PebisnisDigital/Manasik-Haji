(function(){
'use strict';
var stage=document.getElementById('kulwaInkStage'), svg=document.getElementById('kulwaInkSvg'),
 trail=document.getElementById('kulwaInkTrail'), ring=document.getElementById('kulwaInkRing');
if(!stage||!svg||!trail||!ring||!window.PointerEvent)return;
var preference=window.matchMedia('(prefers-reduced-motion: reduce)'), points=[], frame=0, timer=0, last=null, press=null;
var create=function(){return document.createElementNS('http://www.w3.org/2000/svg','circle');};
function kick(){
 if(timer){clearTimeout(timer);timer=0;}
 if(!frame)frame=requestAnimationFrame(draw);
}
function draw(now){
 frame=0;var active=false,next=Infinity;
 for(var i=points.length-1;i>=0;i--){
  var p=points[i],age=Math.max(0,now-p.start),r;
  if(age>=4600){p.node.remove();points.splice(i,1);continue;}
  if(age<290){r=p.radius*(1-Math.pow(1-age/290,3));active=true;}
  else if(age<4000){r=p.radius;next=Math.min(next,4000-age);}
  else{var t=(age-4000)/600;r=p.radius*(1-t*t*(3-2*t));active=true;}
  var value=r.toFixed(1);if(value!==p.previous){p.node.setAttribute('r',value);p.previous=value;}
 }
 if(active)frame=requestAnimationFrame(draw);
 else if(Number.isFinite(next))timer=setTimeout(kick,Math.max(12,next+2));
}
function add(x,y,r,now){
 if(points.length>=62){points.shift().node.remove();}
 var n=create();n.setAttribute('cx',x.toFixed(1));n.setAttribute('cy',y.toFixed(1));n.setAttribute('r','0');
 trail.appendChild(n);points.push({node:n,start:now,radius:r,previous:'0'});
}
function local(e){
 var matrix=svg.getScreenCTM();if(!matrix)return null;
 var p=svg.createSVGPoint();p.x=e.clientX;p.y=e.clientY;
 try{p=p.matrixTransform(matrix.inverse());}catch(_){return null;}
 return p.x>=0&&p.x<=600&&p.y>=0&&p.y<=508?p:null;
}
function paint(e){
 if(preference.matches)return;
 if(e.pointerType!=='mouse'&&e.pointerId!==press)return;
 var p=local(e);if(!p){hide();return;}
 if(e.pointerType==='mouse'){ring.setAttribute('cx',p.x);ring.setAttribute('cy',p.y);ring.setAttribute('opacity','.9');}
 var now=performance.now();
 if(!last){add(p.x,p.y,44,now);last={x:p.x,y:p.y};kick();return;}
 var dx=p.x-last.x,dy=p.y-last.y,d=Math.sqrt(dx*dx+dy*dy);
 if(d<13)return;
 var steps=Math.min(7,Math.floor(d/13)),sx=last.x,sy=last.y;
 for(var i=1;i<=steps;i++){var t=i/steps;add(sx+dx*t,sy+dy*t,36+(i%3)*4,now);}
 last={x:p.x,y:p.y};kick();
}
function hide(){last=null;ring.setAttribute('opacity','0');}
function release(e){if(press===e.pointerId){press=null;hide();}}
function clear(){
 press=null;hide();if(frame)cancelAnimationFrame(frame);if(timer)clearTimeout(timer);frame=timer=0;
 points.forEach(function(p){p.node.remove();});points=[];
}
stage.addEventListener('pointermove',paint,{passive:true});
stage.addEventListener('pointerdown',function(e){if(preference.matches||e.pointerType==='mouse')return;press=e.pointerId;last=null;paint(e);},{passive:true});
stage.addEventListener('pointerleave',function(e){release(e);hide();},{passive:true});
window.addEventListener('pointerup',release,{passive:true});
window.addEventListener('pointercancel',release,{passive:true});
window.addEventListener('blur',hide);
document.addEventListener('visibilitychange',function(){if(document.hidden)clear();});
if(preference.addEventListener)preference.addEventListener('change',clear);else if(preference.addListener)preference.addListener(clear);
})();
