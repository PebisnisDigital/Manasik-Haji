// Automatically rotate one headline stamp; no visible controls or clicks required.
(() => {
 const word=document.getElementById('stamp-word'),stage=document.getElementById('stamp-stage');
 if(!word||!stage)return;
 const words=['IBADAHNYA.','AI-NYA.','CUANNYA.'];
 let index=0,timer=null;
 function hit(){
  word.classList.remove('is-stamping');stage.classList.remove('is-hit');
  word.textContent=words[index];
  void word.offsetWidth;
  word.classList.add('is-stamping');stage.classList.add('is-hit');
 }
 function stop(){clearTimeout(timer);timer=null;word.classList.remove('is-stamping');stage.classList.remove('is-hit');}
 function schedule(){clearTimeout(timer);if(document.hidden)return;timer=setTimeout(()=>{index=(index+1)%words.length;hit();schedule();},1700);}
 function start(){hit();schedule();}
 document.addEventListener('visibilitychange',()=>{if(document.hidden)stop();else start();});
 if(!document.hidden)start();
})();
