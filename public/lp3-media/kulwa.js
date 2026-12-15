(function(){
'use strict';
var code=(location.pathname.match(/^\/kulwa\/([a-z0-9][a-z0-9-]{2,29})\/?$/i)||[])[1]||(new URLSearchParams(location.search).get('ref')||''),
 form=document.getElementById('kulwaForm'),status=document.getElementById('status'),group=document.getElementById('group'),
 button=document.getElementById('submit'),label=document.getElementById('eventLabel'),fields=document.getElementById('kulwaFields'),
 popup=document.getElementById('kulwaPopup'),join=document.getElementById('kulwaPopupJoin'),close=document.getElementById('kulwaPopupClose'),
 dialog=document.getElementById('kulwaSignupDialog'),launcher=document.getElementById('openKulwaSignup'),
 panel=document.getElementById('daftar'),heading=document.getElementById('judul-daftar'),done=false;
if(dialog&&launcher&&close){
 launcher.addEventListener('click',function(){
  if(done&&group.href){window.open(group.href,'_blank','noopener,noreferrer');return;}
  if(!dialog.open){dialog.showModal();document.body.classList.add('kulwa-modal-open');heading.focus();}
 });
 close.addEventListener('click',function(){dialog.close();});
 dialog.addEventListener('close',function(){
  if(!dialog.open){document.body.classList.remove('kulwa-modal-open');launcher.focus();}
 });
 dialog.addEventListener('click',function(e){
  if(e.target!==dialog)return;
  var r=dialog.getBoundingClientRect();
  if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)dialog.close();
 });
}
if(code&&!/^[a-z0-9][a-z0-9-]{2,29}$/i.test(code)){status.textContent='Link affiliate tidak valid. Minta tautan yang benar.';return;}
function read(r){return r.json().then(function(d){if(!r.ok)throw Error(d.error||'Layanan belum tersedia.');return d;});}
fetch('/api/kulwa?code='+encodeURIComponent(code),{cache:'no-store'}).then(read).then(function(d){
 if(d.event_label){label.textContent=d.event_label;label.hidden=false;}
 status.textContent=d.open?'':'Pendaftaran Kuliah Whatsapp belum dibuka atau link belum aktif.';
 if(fields)fields.disabled=!d.open;else form.hidden=!d.open;
}).catch(function(e){status.textContent=e.message;});
form.addEventListener('submit',function(e){
 e.preventDefault();if(done||button.disabled||(fields&&fields.disabled))return;
 button.disabled=true;status.textContent='Menyimpan pendaftaran…';var d=new FormData(form);
 fetch('/api/kulwa',{method:'POST',credentials:'same-origin',headers:{'Content-Type':'application/json'},body:JSON.stringify({
  op:'register',code:code,name:String(d.get('name')).trim(),email:String(d.get('email')).trim(),phone:String(d.get('phone')).trim(),
  consent:d.get('consent')==='on',affiliate_contact_consent:d.get('affiliate_contact_consent')==='on'
 })}).then(read).then(function(r){
  if(!r.ok||!/^https:\/\/chat\.whatsapp\.com\/[A-Za-z0-9_-]{10,100}$/.test(r.group_url))throw Error('Link grup belum tersedia.');
  done=true;group.href=r.group_url;join.href=r.group_url;
  panel.hidden=true;popup.hidden=false;
  dialog.setAttribute('aria-labelledby','kulwaPopupTitle');dialog.setAttribute('aria-describedby','kulwaPopupDesc');
  launcher.textContent='Masuk Grup WhatsApp →';launcher.removeAttribute('aria-haspopup');launcher.removeAttribute('aria-controls');
  if(dialog.open)join.focus();
 }).catch(function(err){status.textContent=err.message;if(dialog.open)status.focus();}).then(function(){button.disabled=false;});
});
})();
