import type {MissionSnapshot} from './memberMissionState.ts';
import './memberMissionUI.css';

export type MemberMissionAction='codes'|'choose'|'connect'|'activate'|'recover'|'monitor'|'refresh'|'haji'|'network'|'commission'|'bank'|'support';
export type MemberMissionGuide='wa'|'threads'|'haji';
type Hooks={
 onAction:(action:MemberMissionAction)=>void;
 onGuide:(platform:MemberMissionGuide)=>void;
 onSpeak:(text:string)=>void;
 onSoundToggle:()=>boolean;
 isSoundOn:()=>boolean;
 isVoiceAvailable?:()=>boolean;
};
type MissionCopy={title:string;description:string;step:number;action?:MemberMissionAction;button?:string};
const missionNames=['Siapkan kode affiliate & kupon','Pilih kolam promosi','Hubungkan akun','Aktifkan jadwal konten','Pantau konten pertama'] as const;
const initial:MissionSnapshot={stage:'checking',codesReady:false,connected:false,campaignApproved:false,published:0,total:0};
const make=<K extends keyof HTMLElementTagNameMap>(name:K,className?:string,content?:string)=>{
 const el=document.createElement(name);if(className)el.className=className;if(content!==undefined)el.textContent=content;return el;
};
function button(label:string,className=''){const el=make('button',className,label);el.type='button';return el;}
function put(el:HTMLElement,content:string){if(el.textContent!==content)el.textContent=content;}
const idFormat=new Intl.NumberFormat('id-ID');
function channel(s:MissionSnapshot){return s.platform==='whatsapp'?'WhatsApp':s.platform==='threads'?'Threads':'WhatsApp atau Threads';}
function guidance(s:MissionSnapshot):MissionCopy{
 switch(s.stage){
  case 'checking':return {title:'Selamat datang, Kak!',description:'Sebentar, progres misi Kakak sedang diperiksa.',step:0};
  case 'codes':return {title:'Siapkan kode pribadi',description:'Yuk, buat kode affiliate dan kupon agar link promosi Kakak siap.',step:1,action:'codes',button:'Mulai: Atur kode'};
  case 'choose':return {title:'Pilih kolam promosi',description:'Pilih Status WhatsApp atau Threads. Cukup satu akun untuk memulai.',step:2,action:'choose',button:'Pilih kolam'};
  case 'connect':return {title:'Hubungkan akun '+channel(s),description:s.platform==='whatsapp'?'Ikuti petunjuk QR untuk menautkan WhatsApp Kakak.':'Lanjutkan proses sambung akun dan ikuti petunjuk izin Threads.',step:3,action:'connect',button:'Lanjutkan koneksi'};
  case 'activate':return {title:'Aktifkan jadwal konten',description:'Akun sudah terhubung. Periksa jadwal dan beri izin publikasi saat siap.',step:4,action:'activate',button:'Periksa & aktifkan'};
  case 'active':return {title:'Autojualan sudah aktif',description:s.published>0?'Kakak bisa melihat konten yang telah terbit, jaringan, dan komisi di sini.':'Saatnya pantau konten pertama. Jadwal sudah aktif, konten akan terbit sesuai jadwal.',step:5,action:'monitor',button:'Pantau konten'};
  case 'complete':return {title:'Paket konten selesai',description:'Seluruh konten di paket ini telah terbit. Kakak dapat melihat riwayat dan hasilnya.',step:5,action:'monitor',button:'Lihat riwayat konten'};
  case 'recover':return {title:'Autojualan perlu diperiksa',description:'Cek kondisi akun dan jadwal agar Kakak tahu tindakan selanjutnya.',step:s.codesReady?(s.platform?(s.connected?4:3):2):1,action:'recover',button:'Periksa Autojualan'};
  case 'unavailable':return {title:'Status belum tersedia',description:'Coba periksa lagi. Jika sesi berakhir, masuk menggunakan Magic Link pribadi.',step:0,action:'refresh',button:'Cek kembali'};
 }
}

/** This board only presents read-only server facts; its actions use the existing authenticated screens. */
export function mountMemberMissionUI(host:HTMLElement,hooks:Hooks){
 let current=initial,copy=guidance(current),compact=true,minimized=false,voiceFailure=false,voiceAvailable=true;
 const root=make('section','memberMissionBoard');root.setAttribute('aria-label','Panduan misi Autojualan');root.dataset.compact='true';root.dataset.minimized='false';
 const head=make('div','memberMissionHead'),progressText=make('span','memberMissionProgress'),toggle=button('Lihat misi','memberMissionToggle');
 const minimize=button('','memberMissionMinimize');
 minimize.innerHTML='<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg>';
 const title=make('h2','memberMissionTitle'),desc=make('p','memberMissionDesc'),notice=make('p','memberMissionNotice');
 const live=make('div','memberMissionLive');
 live.setAttribute('aria-live','polite');live.setAttribute('aria-atomic','true');live.append(title,desc,notice);
 const primary=button('','memberMissionPrimary');
 const meter=make('progress','memberMissionMeter');meter.max=5;meter.setAttribute('aria-label','Progres misi Autojualan');
 const quick=make('div','memberMissionQuick'),network=button('Jaringan'),commission=button('Komisi');
 quick.append(network,commission);
 const details=make('div','memberMissionDetails');details.id='member-mission-details';
 const checklist=make('ol','memberMissionChecklist');
 const steps=missionNames.map((label,index)=>{
  const row=make('li'),marker=make('span','memberMissionMarker',String(index+1)),name=make('span','memberMissionStepName',label),status=make('span','memberMissionStepStatus','Menunggu');
  marker.setAttribute('aria-hidden','true');row.append(marker,name,status);checklist.append(row);return {row,marker,status};
 });
 const routes=make('div','memberMissionRoutes'),routeTitle=make('p','memberMissionRouteTitle','Tandai tujuan di arena');
 const guideButtons=([['wa','Bu Salma · WhatsApp'],['threads','Pak Husen · Threads'],['haji','Pak Haji · Manasik 3D']] as const).map(([id,label])=>{
  const b=button(label,'memberMissionGuide');b.onclick=()=>{setCompact(true);setMinimized(true);if(hooks.isSoundOn())hooks.onSpeak('Ikuti penanda menuju '+label.replace(' · ',', ')+'.');hooks.onGuide(id);};
  routes.append(b);return {id,b};
 });
 routes.prepend(routeTitle);
 const more=make('div','memberMissionMore'),bank=button('Bank Konten'),haji=button('Bonus Manasik 3D'),support=button('Bantuan Grup WA');
 more.append(bank,haji,support);details.append(checklist,routes,more);
 const controls=make('div','memberMissionAudio'),sound=button('Nyalakan suara'),replay=button('Ulangi panduan'),audioNote=make('p','memberMissionAudioNote');
 audioNote.setAttribute('role','status');audioNote.id='member-mission-voice-note';
 sound.setAttribute('aria-describedby',audioNote.id);replay.setAttribute('aria-describedby',audioNote.id);controls.append(sound,replay);
 head.append(progressText,toggle,minimize);root.append(head,meter,live,primary,quick,details,controls,audioNote);host.append(root);
 toggle.setAttribute('aria-controls',details.id);
 function setMinimized(next:boolean){
  minimized=next;root.dataset.minimized=String(next);
  minimize.setAttribute('aria-label',next?'Buka panduan':'Perkecil panduan');minimize.title=next?'Buka panduan':'Perkecil panduan';
  minimize.setAttribute('aria-expanded',String(!next));
 }
 function setCompact(next:boolean){
  compact=next;root.dataset.compact=String(next);details.hidden=next;
  toggle.setAttribute('aria-expanded',String(!next));put(toggle,next?'Lihat 5 misi':'Ringkas');
 }
 function spoken(){return (current.stage==='codes'?'Selamat datang, Kak! ':'')+copy.title+'. '+copy.description;}
 function updateVoice(){
  const available=hooks.isVoiceAvailable?.()??true,on=hooks.isSoundOn()&&available;voiceAvailable=available;
  sound.setAttribute('aria-pressed',String(on));
  put(sound,!available?'Cek suara':on?'Matikan suara':'Nyalakan suara');
  replay.hidden=!on;
  const message=(!available||voiceFailure)?'Suara tidak tersedia di perangkat ini. Ikuti teks.':'';
  put(audioNote,message);audioNote.hidden=!message;
 }
 sound.onclick=()=>{
  if(!voiceAvailable){
   updateVoice();if(voiceAvailable){const on=hooks.isSoundOn()||hooks.onSoundToggle();updateVoice();if(on)hooks.onSpeak(spoken());}
   return;
  }
  const before=hooks.isSoundOn(),on=hooks.onSoundToggle();voiceFailure=!on&&!before;
  updateVoice();if(on)hooks.onSpeak(spoken());
 };
 replay.onclick=()=>{if(hooks.isSoundOn())hooks.onSpeak(spoken());updateVoice();};
 function run(action:MemberMissionAction){
  // No button starts publication or grants access on its own.
  hooks.onAction(action);
 }
 primary.onclick=()=>{if(copy.action)run(copy.action);};
 toggle.onclick=()=>{setMinimized(false);setCompact(!compact);};
 minimize.onclick=()=>{const next=!minimized;if(next)setCompact(true);setMinimized(next);};
 network.onclick=()=>run('network');commission.onclick=()=>run('commission');
 bank.onclick=()=>run('bank');haji.onclick=()=>run('haji');support.onclick=()=>run('support');
 function update(snapshot:MissionSnapshot){
  current=snapshot;copy=guidance(snapshot);root.dataset.stage=snapshot.stage;
  const unknown=snapshot.stage==='checking'||snapshot.stage==='unavailable';
  // Five checkmarks = actual readiness and first publication, never sales or visits.
  const done=[snapshot.codesReady,Boolean(snapshot.platform),snapshot.connected,snapshot.campaignApproved,snapshot.connected&&snapshot.campaignApproved&&snapshot.published>0];
  const count=done.filter(Boolean).length;
  put(progressText,unknown?'Panduan Autojualan':count===5?'5/5 misi awal selesai':`Misi ${copy.step} dari 5 · ${count}/5 selesai`);
  meter.hidden=unknown;meter.value=count;
  put(title,copy.title);put(desc,copy.description);
  const progress=snapshot.total>0?`${idFormat.format(snapshot.published)} dari ${idFormat.format(snapshot.total)} konten terbit.`:'';
  const detailMessage=['connect','recover','unavailable'].includes(snapshot.stage)||snapshot.stage==='active'&&snapshot.message?.includes('perlu diperiksa')?snapshot.message:undefined;
  const note=[detailMessage,progress].filter(Boolean).join(' ');put(notice,note);notice.hidden=!note;
  primary.hidden=!copy.action;primary.disabled=!copy.action;put(primary,copy.button??'');
  const ready=snapshot.connected&&snapshot.campaignApproved&&(snapshot.stage==='active'||snapshot.stage==='complete');
  quick.hidden=!ready;haji.hidden=!ready;bank.hidden=unknown;
  checklist.hidden=unknown;
  steps.forEach(({row,marker,status},index)=>{
   const finished=done[index],now=!finished&&copy.step===index+1&&!unknown;
   row.dataset.done=String(finished);row.dataset.current=String(now);
   if(now)row.setAttribute('aria-current','step');else row.removeAttribute('aria-current');
   put(marker,finished?'✓':String(index+1));
   put(status,finished?'Selesai':now?'Sekarang':'Menunggu');
  });
  const canGuide=['choose','connect','activate','recover'].includes(snapshot.stage);
  for(const {id,b} of guideButtons)b.hidden=id==='haji'?!ready:!canGuide||(!!snapshot.platform&&id!==(snapshot.platform==='whatsapp'?'wa':'threads'));
  routes.hidden=guideButtons.every(({b})=>b.hidden);
  if(hooks.isVoiceAvailable?.())voiceFailure=false;
  updateVoice();
 }
 setCompact(true);setMinimized(false);update(initial);
 // Voice providers may resolve after the first render without changing a mission.
 const voiceChanged=()=>{voiceFailure=false;updateVoice();};
 if(typeof window!=='undefined'&&'speechSynthesis' in window)window.speechSynthesis?.addEventListener?.('voiceschanged',voiceChanged);
 return {update,setCompact,destroy(){if(typeof window!=='undefined'&&'speechSynthesis' in window)window.speechSynthesis?.removeEventListener?.('voiceschanged',voiceChanged);root.remove();}};
}
