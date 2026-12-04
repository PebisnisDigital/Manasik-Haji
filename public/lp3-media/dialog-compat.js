/* Native dialog fallback for older Android WebViews; no external dependencies. */
(function(){
 function install(d){
  if(!d||typeof d.showModal==='function'&&typeof d.close==='function')return;
  var backdrop=document.createElement('div'),previous=null;
  backdrop.className='legacy-dialog-backdrop';backdrop.hidden=true;document.body.appendChild(backdrop);
  d.hidden=true;d.setAttribute('role','dialog');d.setAttribute('aria-modal','true');
  d.showModal=function(){if(d.open)return;previous=document.activeElement;d.open=true;d.hidden=false;d.setAttribute('open','');d.classList.add('legacy-dialog-open');backdrop.hidden=false;document.body.classList.add('legacy-modal-active');var focus=d.querySelector('input,button,select');if(focus)focus.focus();};
  d.close=function(){if(!d.open)return;d.open=false;d.removeAttribute('open');d.hidden=true;d.classList.remove('legacy-dialog-open');backdrop.hidden=true;document.body.classList.remove('legacy-modal-active');var e=document.createEvent('Event');e.initEvent('close',false,false);d.dispatchEvent(e);if(previous&&previous.focus)previous.focus();};
  d.addEventListener('keydown',function(e){if(e.key==='Escape'){e.preventDefault();d.close();}if(e.key==='Tab'){var nodes=Array.prototype.filter.call(d.querySelectorAll('a[href],button,input,select,textarea,[tabindex="0"]'),function(n){return !n.disabled&&n.offsetWidth>0&&n.offsetHeight>0;});if(!nodes.length)return;var first=nodes[0],last=nodes[nodes.length-1];if(e.shiftKey&&document.activeElement===first){e.preventDefault();last.focus();}else if(!e.shiftKey&&document.activeElement===last){e.preventDefault();first.focus();}}});
 }
 function sync(){var v=window.visualViewport;document.documentElement.style.setProperty('--checkout-height',Math.round(v?v.height:window.innerHeight)+'px');document.documentElement.style.setProperty('--checkout-top',Math.round(v?v.offsetTop:0)+'px');}
 install(document.getElementById('checkout'));install(document.getElementById('member-login'));sync();window.addEventListener('resize',sync);if(window.visualViewport){window.visualViewport.addEventListener('resize',sync);window.visualViewport.addEventListener('scroll',sync);}
})();