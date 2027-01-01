import {guide,steps} from './memberGuidance.ts';
import {createMissionVoice} from './memberMissionVoice.ts';
import type {MissionSnapshot} from './memberMissionState.ts';

type Options={
 memberId:string;
 activate:(codes:boolean)=>void;
 retry:()=>void;
 visit:(view:'affiliate'|'promosi'|'commission',title:string)=>void;
};

// Browsing these tips never updates the server-backed mission or authorizes posting.
const tips=[
 'Bedakan kode link dan kupon.',
 'Pilih satu tempat promosi.',
 'Hubungkan akun milikmu.',
 'Cek jadwal sebelum menyetujui.',
 'Pantau posting yang terbit.'
];
function currentStep(s:MissionSnapshot){
 switch(s.stage){
  case 'choose':return 1;
  case 'connect':return 2;
  case 'activate':return 3;
  case 'active':case 'complete':return 4;
  case 'recover':return s.connected?3:2;
  default:return 0;
 }
}
function caption(s:MissionSnapshot){
 switch(s.stage){
  case 'checking':case 'recover':case 'unavailable':case 'connect':case 'activate':return guide(s).title;
  case 'active':return s.message?.includes('perlu diperiksa')?'Ada posting yang perlu dicek.':s.published+' dari '+s.total+' posting terbit.';
  case 'complete':return s.renewable?'Paket selesai. Aktifkan ulang untuk 30 hari selanjutnya.':'Semua posting sudah terbit.';
  default:return tips[currentStep(s)];
 }
}
export function narration(s:MissionSnapshot){
 switch(s.stage){
  case 'checking':return '';
  case 'codes':return 'Selamat datang! Bedakan kode link dan kode kupon.';
  case 'choose':return 'Pilih satu tempat promosi. WhatsApp, Threads, atau Instagram.';
  case 'activate':return caption(s)+'. Cek jadwal sebelum menyetujui.';
  case 'connect':return s.platform==='whatsapp'&&s.message?.includes('QR')?'Pindai kode QR dengan WhatsApp milikmu.':guide(s).text;
  case 'complete':return s.renewable?'Paket selesai. Kamu bisa aktifkan ulang jadwal.':'Semua posting terbit. Yuk, cek komisi.';
  case 'recover':return 'Cek akun dan jadwal promosi terlebih dahulu.';
  case 'unavailable':return 'Progres belum tersedia. Coba lagi.';
  default:return caption(s);
 }
}

export function mountCityGuide(host:HTMLElement,options:Options){
 const voice=createMissionVoice();
 const preference='autojualan:guide-minimized:'+options.memberId;
 const box=document.createElement('aside');
 box.id='city-guide';
 box.setAttribute('aria-label','Panduan Autojualan');
 box.innerHTML=`
 <button type="button" class="cg-launch" aria-expanded="true" aria-controls="cg-card" hidden>Panduan</button>
 <section id="cg-card">
  <div class="cg-top">
   <button type="button" class="cg-prev" aria-label="Panduan sebelumnya">‹</button>
   <strong class="cg-index"></strong>
   <button type="button" class="cg-next" aria-label="Panduan berikutnya">›</button>
   <div class="cg-sound">
    <button type="button" class="cg-listen"><svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 9h4l5-5v16l-5-5H3zM16 8q4 4 0 8M19 5q7 7 0 14"/></svg><span>Dengarkan panduan</span></button>
    <button type="button" class="cg-mute" aria-label="Matikan suara" title="Matikan suara"><svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 9h4l5-5v16l-5-5H3zM16 9l6 6m0-6-6 6"/></svg><span>Matikan</span></button>
    <small role="status"></small>
   </div>
   <button type="button" class="cg-hide" aria-label="Lewati panduan">Lewati</button>
  </div>
  <p aria-live="polite"></p>
  <div class="cg-actions">
   <button type="button" class="cg-go"></button>
   <button type="button" class="cg-more" aria-label="Semua langkah dan link jualan" aria-expanded="false" aria-controls="cg-extra">•••</button>
  </div>
  <div id="cg-extra" hidden>
   <ol></ol>
   <div class="cg-shortcuts"><button type="button">Link jualan</button><button type="button">Bahan promosi</button><button type="button">Komisi</button></div>
  </div>
 </section>`;
 host.append(box);
 const get=<T extends HTMLElement=HTMLElement>(selector:string)=>box.querySelector<T>(selector)!;
 const card=get('#cg-card'),launch=get<HTMLButtonElement>('.cg-launch'),hide=get<HTMLButtonElement>('.cg-hide');
 const sound=get('.cg-sound'),listen=get<HTMLButtonElement>('.cg-listen'),mute=get<HTMLButtonElement>('.cg-mute');
 const label=get('.cg-listen span'),notice=get('small'),go=get<HTMLButtonElement>('.cg-go');
 const prev=get<HTMLButtonElement>('.cg-prev'),next=get<HTMLButtonElement>('.cg-next'),index=get('.cg-index');
 const top=get('.cg-top'),extra=get('#cg-extra'),more=get('.cg-more'),list=get('ol');
 const text=get('p');
 for(const step of steps){
  const row=document.createElement('li');row.textContent=step;list.append(row);
 }
 const shortcuts=box.querySelectorAll<HTMLButtonElement>('.cg-shortcuts button');
 for(const [i,view] of (['affiliate','promosi','commission'] as const).entries()){
  shortcuts[i].onclick=()=>options.visit(view,shortcuts[i].textContent!);
 }
 let state:MissionSnapshot|undefined,stageKey='',dialog=false,inActivation=false,started=false,disposed=false;
 let page=0;
 function setMore(open:boolean){
  extra.hidden=!open;
  more.setAttribute('aria-expanded',String(open));
  if(!open)card.scrollTop=0;
 }
 more.onclick=()=>setMore(extra.hidden);
 function soundControls(){
  const enabled=started&&voice.isOn();
  mute.hidden=!enabled;
  listen.hidden=enabled&&!inActivation;
  label.textContent=listen.title=!voice.isOn()?'Nyalakan suara':enabled?'Ulangi panduan':'Dengarkan panduan';
 }
 function speak(){
  if(!state||state.stage==='checking'||document.hidden||disposed||!voice.isOn())return;
  if(!voice.available()){
   notice.textContent='Suara Indonesia belum tersedia.';
   return;
  }
  started=true;notice.textContent='';soundControls();
  voice.speak(inActivation||page===currentStep(state)?narration(state):tips[page],()=>{
   notice.textContent='Suara belum bisa diputar.';
  });
 }
 listen.onclick=()=>{if(!voice.isOn())voice.toggle();speak();};
 mute.onclick=()=>{if(voice.isOn())voice.toggle();soundControls();};
 function draw(){
  if(!state)return;
  const current=currentStep(state);
  const preview=page!==current;
  const g=guide(state);
  index.textContent=(page+1)+' / '+steps.length;
  index.setAttribute('aria-label','Panduan '+(page+1)+' dari '+steps.length);
  prev.disabled=page===0;
  next.disabled=page===steps.length-1||state.stage==='checking'||state.stage==='unavailable';
  text.textContent=preview?tips[page]:caption(state);
  go.textContent=preview?'Ke langkah '+(current+1):state.stage==='complete'&&!state.renewable?'Lihat komisi':g.action;
  go.hidden=!g.action;go.disabled=false;listen.disabled=!g.action;
 }
 function changePage(value:number){
  if(!state||value===page||value<0||value>=steps.length||state.stage==='checking'||state.stage==='unavailable')return;
  page=value;
  setMore(false);notice.textContent='';voice.stop();draw();
  if(started)speak();
 }
 prev.onclick=()=>changePage(page-1);
 next.onclick=()=>changePage(page+1);
 let drag:{id:number;x:number;y:number}|undefined;
 let swiped=false;
 card.addEventListener('pointerdown',event=>{
  swiped=false;
  if(!event.isPrimary||event.button!==0||!extra.hidden)return;
  drag={id:event.pointerId,x:event.clientX,y:event.clientY};
 });
 card.addEventListener('pointercancel',()=>{drag=undefined;});
 card.addEventListener('pointerup',event=>{
  if(!drag||event.pointerId!==drag.id)return;
  const dx=event.clientX-drag.x,dy=event.clientY-drag.y;
  drag=undefined;
  if(Math.abs(dx)<36||Math.abs(dx)<Math.abs(dy)*1.5)return;
  swiped=true;
  changePage(page+(dx<0?1:-1));
 });
 // Some touch browsers synthesize a click on the button where a swipe began.
 card.addEventListener('click',event=>{
  if(swiped&&event.detail){event.preventDefault();event.stopPropagation();}
  swiped=false;
 },true);
 function collapse(value:boolean,interacted=true){
  card.hidden=value;launch.hidden=!value;setMore(false);
  launch.setAttribute('aria-expanded',String(!value));
  voice.stop();notice.textContent='';
  if(!interacted)return;
  try{if(value)localStorage.setItem(preference,'1');else localStorage.removeItem(preference);}catch{/* Current session only. */}
  (value?launch:hide).focus({preventScroll:true});
 }
 hide.onclick=()=>collapse(true);
 launch.onclick=()=>{
  if(state)page=currentStep(state);
  collapse(false);draw();speak();
 };
 try{if(localStorage.getItem(preference)==='1')collapse(true,false);}catch{/* Storage may be blocked. */}
 go.onclick=()=>{
  if(!state||state.stage==='checking')return;
  if(page!==currentStep(state)){changePage(currentStep(state));return;}
  if(state.stage==='unavailable'){go.disabled=true;options.retry();return;}
  if(state.stage==='complete'&&!state.renewable){options.visit('commission','Komisi');return;}
  options.activate(state.stage==='codes');
  if(!started)speak();
 };
 function update(s:MissionSnapshot,indoors:boolean){
  box.hidden=indoors;
  if(indoors&&!inActivation)voice.stop();
  if(state===s)return;
  state=s;
  const key=s.stage+'-'+(s.platform??'');
  if(key!==stageKey)page=currentStep(s);
  for(const [i,done] of guide(s).done.entries())list.children[i].textContent=steps[i]+(done?' ✓':'');
  draw();
  if(key===stageKey)return;
  stageKey=key;voice.stop();notice.textContent='';soundControls();
  if(started&&!card.hidden&&(inActivation||(!indoors&&!dialog)))speak();
 }
 function panel(open:boolean,activationHost?:HTMLElement){
  dialog=open;inActivation=!!activationHost;
  if(activationHost){activationHost.append(sound);}
  else {voice.stop();top.insertBefore(sound,hide);}
  soundControls();
 }
 const firstTap=(event:Event)=>{
  if(!event.isTrusted||started||dialog||box.hidden||card.hidden||!voice.isOn())return;
  if(event.target instanceof Element&&event.target.closest('#city-world')&&!event.target.closest('button'))speak();
 };
 host.addEventListener('pointerup',firstTap,true);
 soundControls();
 return {update,panel,destroy(){
  disposed=true;host.removeEventListener('pointerup',firstTap,true);
  voice.destroy();sound.remove();box.remove();
 }};
}
