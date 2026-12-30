import {guide,steps} from './memberGuidance.ts';
import {createMissionVoice} from './memberMissionVoice.ts';
import type {MissionSnapshot} from './memberMissionState.ts';

type Options={
 activate:(codes:boolean)=>void;
 retry:()=>void;
 visit:(view:'affiliate'|'promosi'|'commission',title:string)=>void;
};

export function narration(s:MissionSnapshot){
 switch(s.stage){
  case 'checking':return '';
  case 'codes':return 'Selamat datang di Autojualan. Yuk, atur kode dan kupon. Gunakan dua kode berbeda, lalu pilih kupon induk. Periksa link dan diskonnya sebelum memilih Simpan dan lanjutkan.';
  case 'choose':return 'Kode jualanmu siap. Pilih satu tempat promosi. Bisa Status WhatsApp, Threads, atau Instagram Reels. Lalu hubungkan akun milikmu.';
  case 'connect':return guide(s).title+'. '+guide(s).text;
  case 'activate':return guide(s).title+'. Periksa jadwal, jumlah konten, dan akun tujuan. Beri izin hanya kalau sudah sesuai.';
  case 'active':return 'Jadwal promosi sudah aktif. '+guide(s).text;
  case 'complete':return 'Semua kontenmu sudah terbit. Buka Komisi untuk melihat hasil penjualanmu.';
  case 'recover':return guide(s).text;
  case 'unavailable':return guide(s).text;
 }
}

export function mountCityGuide(host:HTMLElement,options:Options){
 const voice=createMissionVoice();
 const box=document.createElement('aside');
 box.id='city-guide';
 box.setAttribute('aria-label','Panduan Autojualan');
 box.innerHTML=`
 <button type="button" class="cg-launch" aria-expanded="false" aria-controls="cg-card" hidden>Panduan</button>
 <section id="cg-card">
  <div class="cg-top"><strong>PANDUAN AUTOJUALAN</strong><button type="button" class="cg-hide" aria-label="Kecilkan panduan">−</button></div>
  <div class="cg-steps" aria-hidden="true"></div>
  <div aria-live="polite"><h2></h2><p></p></div>
  <div class="cg-sound">
   <button type="button" class="cg-listen"><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 9h4l5-5v16l-5-5H3zM16 8q4 4 0 8M19 5q7 7 0 14"/></svg><span>Dengarkan panduan</span></button>
   <button type="button" class="cg-mute">Matikan</button>
   <small role="status"></small>
  </div>
  <button type="button" class="cg-go"></button>
  <details><summary>Langkah lengkap &amp; link jualan</summary>
   <ol></ol>
   <div class="cg-shortcuts"><button type="button">Link jualan</button><button type="button">Bahan promosi</button><button type="button">Komisi</button></div>
  </details>
 </section>`;
 host.append(box);
 const get=<T extends HTMLElement=HTMLElement>(selector:string)=>box.querySelector<T>(selector)!;
 const card=get('#cg-card'),launch=get<HTMLButtonElement>('.cg-launch'),hide=get<HTMLButtonElement>('.cg-hide');
 const sound=get('.cg-sound'),listen=get<HTMLButtonElement>('.cg-listen'),mute=get<HTMLButtonElement>('.cg-mute');
 const label=get('.cg-listen span'),notice=get('small'),go=get<HTMLButtonElement>('.cg-go');
 const bars=get('.cg-steps'),list=get('ol');
 for(const step of steps){
  bars.append(document.createElement('i'));
  const row=document.createElement('li');row.textContent=step;list.append(row);
 }
 const shortcuts=box.querySelectorAll<HTMLButtonElement>('.cg-shortcuts button');
 for(const [i,view] of (['affiliate','promosi','commission'] as const).entries()){
  shortcuts[i].onclick=()=>options.visit(view,shortcuts[i].textContent!);
 }
 let state:MissionSnapshot|undefined,stageKey='',dialog=false,inActivation=false,started=false,disposed=false;
 function stopped(){
  voice.stop();
  mute.hidden=!started||!voice.isOn();
 }
 function speak(){
  if(!state||state.stage==='checking'||document.hidden||disposed||!voice.isOn())return;
  stopped();
  if(!voice.available()){
   notice.textContent='Suara bahasa Indonesia belum tersedia di perangkat ini. Ikuti petunjuk tertulis di layar.';
   return;
  }
  started=true;
  notice.textContent='';
  label.textContent='Ulangi panduan';
  mute.hidden=false;
  voice.speak(narration(state),()=>{notice.textContent='Suara belum bisa diputar. Coba lagi atau ikuti petunjuk tertulis.';});
 }
 listen.onclick=()=>{if(!voice.isOn())voice.toggle();speak();};
 mute.onclick=()=>{if(voice.isOn())voice.toggle();stopped();label.textContent='Nyalakan suara';};
 function collapse(value:boolean){
  card.hidden=value;launch.hidden=!value;
  launch.setAttribute('aria-expanded',String(!value));
  if(value){stopped();launch.focus({preventScroll:true});}else hide.focus({preventScroll:true});
 }
 hide.onclick=()=>collapse(true);
 launch.onclick=()=>{collapse(false);speak();};
 go.onclick=()=>{
  if(!state||state.stage==='checking')return;
  if(state.stage==='unavailable'){go.disabled=true;options.retry();return;}
  if(state.stage==='complete'){options.visit('commission','Komisi');return;}
  options.activate(state.stage==='codes');
  if(!started)speak();
 };
 function update(s:MissionSnapshot,indoors:boolean){
  box.hidden=indoors;
  if(indoors&&!inActivation)stopped();
  if(state===s)return;
  state=s;
  const g=guide(s);
  const key=s.stage+'-'+(s.platform??'');
  get('h2').textContent=g.title;
  get('p').textContent=s.stage==='codes'?'Selamat datang! Buat kode untuk link jualanmu dan kode lain untuk diskon pembeli.':g.text;
  go.textContent=s.stage==='complete'?'Lihat komisi':g.action;
  go.hidden=!g.action;go.disabled=false;
  listen.disabled=!g.action;
  for(const [i,done] of g.done.entries()){
   bars.children[i].classList.toggle('done',done);
   list.children[i].textContent=steps[i]+(done?' ✓':'');
  }
  const next=g.done.indexOf(false);
  for(const [i,bar] of Array.from(bars.children).entries()){
   bar.classList.toggle('current',i===next&&!!g.action&&s.stage!=='unavailable');
  }
  if(key===stageKey)return;
  stageKey=key;
  stopped();
  notice.textContent='';
  label.textContent=voice.isOn()?'Dengarkan panduan':'Nyalakan suara';
  if(started&&(inActivation||(!indoors&&!card.hidden&&!dialog)))speak();
 }
 function panel(open:boolean,activationHost?:HTMLElement){
  dialog=open;
  inActivation=!!activationHost;
  if(activationHost){activationHost.append(sound);}
  else {stopped();card.insertBefore(sound,go);}
 }
 // The first tap on the city unlocks local speech on mobile browsers.
 // Taps on Menu, minimize or other controls keep their own behavior.
 const firstTap=(event:Event)=>{
  if(!event.isTrusted||started||dialog||box.hidden||card.hidden||!voice.isOn())return;
  if(event.target instanceof Element&&event.target.closest('#city-world')&&!event.target.closest('button'))speak();
 };
 host.addEventListener('pointerup',firstTap,true);
 const onHidden=()=>{if(document.hidden)stopped();};
 document.addEventListener('visibilitychange',onHidden);
 mute.hidden=true;
 return {update,panel,destroy(){
  disposed=true;host.removeEventListener('pointerup',firstTap,true);document.removeEventListener('visibilitychange',onHidden);
  stopped();voice.destroy();sound.remove();box.remove();
 }};
}
