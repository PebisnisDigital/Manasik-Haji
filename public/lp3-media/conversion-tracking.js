/* Anonymous first-party telemetry. Never transmit form values, tokens or full URLs. */
(function(){
 var root=window, storage;try{storage=root.sessionStorage;}catch(e){}
 function id(){try{var a=new Uint8Array(16);root.crypto.getRandomValues(a);return Array.prototype.map.call(a,function(x){return ('0'+x.toString(16)).slice(-2);}).join('');}catch(e){return null;}}
 function stored(store,key){try{var x=store&&store.getItem(key);if(!/^[a-f0-9]{32}$/.test(x||'')){x=id();if(x&&store)store.setItem(key,x);}return x;}catch(e){return id();}}
 var local;try{local=root.localStorage;}catch(e){}
 var visitor=stored(local,'hajji_visitor_v1'),session=stored(storage,'hajji_session_v1');
 var query=new URLSearchParams(location.search),ref=(query.get('ref')||'').toUpperCase(),utm=(query.get('utm_source')||'').toLowerCase();
 var sources=['threads','whatsapp_status','whatsapp_group','telegram','facebook','instagram','google'];var source=sources.indexOf(utm)>=0?utm:'direct_unknown';
 if(!/^[A-Z0-9][A-Z0-9-]{2,29}$/.test(ref))ref='';
 var seen={},once=['landing_viewed','form_started'];
 root.hajjiConversionContext={visitor_id:visitor,session_id:session};
 root.hajjiConversionTrack=function(event,detail){
  if(!visitor||!session||!root.fetch)return;
  if(once.indexOf(event)>=0&&seen[event])return;
  seen[event]=true;
  var eventId=id();if(!eventId)return;
  var data={event_id:eventId,visitor_id:visitor,session_id:session,event:event,source:source,ref:ref};
  if(detail&&typeof detail.cta==='string'&&/^[a-z0-9_-]{1,40}$/.test(detail.cta))data.cta=detail.cta;
  if(detail&&['qris','transfer'].indexOf(detail.method)>=0)data.method=detail.method;
  fetch('/api/conversion/event',{method:'POST',credentials:'same-origin',headers:{'Content-Type':'application/json'},body:JSON.stringify(data),keepalive:true}).catch(function(){});
 };
 root.hajjiConversionTrack('landing_viewed');
 var buttons=document.querySelectorAll('[data-checkout]');for(var i=0;i<buttons.length;i++)buttons[i].dataset.cta=['header','hero','solution','pricing','closing','sticky'][i]||'signup';
 var login=document.getElementById('open-member-login');if(login)login.addEventListener('click',function(){root.hajjiConversionTrack('member_login_clicked');});
})();