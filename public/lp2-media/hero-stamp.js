// Independent hero controller: no dependence on checkout, gallery or network.
(() => {
 const word=document.getElementById('stamp-word'),stage=document.getElementById('stamp-stage'),toggle=document.getElementById('stamp-toggle');
 if(!word||!stage||!toggle)return;
 const words=['IBADAHNYA.','AI-NYA.','CUANNYA.'];
 const reduce=window.matchMedia('(prefers-reduced-motion: reduce)');
 let index=0,timer=null,paused=reduce.matches;
 function hit(){
  word.classList.remove('is-stamping');stage.classList.remove('is-hit');
  word.textContent=words[index];
  void word.offsetWidth;
  word.classList.add('is-stamping');stage.classList.add('is-hit');
 }
 function stop(){clearTimeout(timer);timer=null;word.classList.remove('is-stamping');stage.classList.remove('is-hit');}
 function schedule(){clearTimeout(timer);if(paused||document.hidden)return;timer=setTimeout(()=>{index=(index+1)%words.length;hit();schedule();},1700);}
 function start(){hit();schedule();}
 function sync(){toggle.textContent=paused?'Putar animasi':'Jeda animasi';toggle.setAttribute('aria-label',toggle.textContent+' headline');}
 toggle.hidden=false;sync();
 toggle.addEventListener('click',()=>{paused=!paused;sync();if(paused)stop();else start();});
 reduce.addEventListener('change',e=>{if(e.matches){paused=true;stop();sync();}});
 document.addEventListener('visibilitychange',()=>{if(document.hidden)stop();else if(!paused)start();});
 if(!paused)start();
})();
