/* Published testimonials only. Videos fetch media only on deliberate play. */
(function(){
 'use strict';
 function node(tag,cls,text){var e=document.createElement(tag);if(cls)e.className=cls;if(text)e.textContent=text;return e;}
 function mediaUrl(id,kind){return '/api/social-proof?id='+encodeURIComponent(id)+'&media='+kind;}
 function card(row){
  var article=node('article','proof-card'),visual=node('div','proof-media'),copy=node('div','proof-copy');
  if(row.media_type==='video'){
   if(row.poster_path){var img=node('img');img.src=mediaUrl(row.id,'poster');img.alt='';img.loading='lazy';img.decoding='async';visual.appendChild(img);}
   var play=node('button');play.type='button';play.setAttribute('aria-label','Putar video '+row.title);play.appendChild(node('span','proof-play','▶'));play.appendChild(node('span','','Putar video'));visual.appendChild(play);
   play.addEventListener('click',function(){var v=node('video');v.controls=true;v.preload='none';v.playsInline=true;v.setAttribute('playsinline','');v.src=mediaUrl(row.id,'main');visual.replaceChildren(v);var promise=v.play();if(promise&&promise.catch)promise.catch(function(){});v.addEventListener('error',function(){visual.replaceChildren(node('span','','Video belum dapat diputar. Muat ulang halaman.'));});});
  }else{
   var a=node('a','proof-media');a.href=mediaUrl(row.id,'main');a.target='_blank';a.rel='noopener noreferrer';var photo=node('img');photo.src=a.href;photo.alt=row.title;photo.loading='lazy';photo.decoding='async';a.appendChild(photo);visual=a;
  }
  copy.appendChild(node('strong','',row.title));if(row.display_name)copy.appendChild(node('span','',row.display_name));if(row.caption)copy.appendChild(node('p','',row.caption));article.append(visual,copy);return article;
 }
 fetch('/api/social-proof',{credentials:'same-origin',cache:'no-store'}).then(function(r){if(!r.ok)throw Error('proof unavailable');return r.json();}).then(function(data){
  if(!Array.isArray(data.items))return;
  document.querySelectorAll('[data-proof-slot]').forEach(function(section){
   var rows=data.items.filter(function(r){return r.placement===section.dataset.proofSlot;});if(!rows.length)return;
   var list=section.querySelector('[data-proof-items]');rows.forEach(function(r){list.appendChild(card(r));});section.hidden=false;
  });
 }).catch(function(){/* Marketing page stays usable; never show invented proof. */});
})();
