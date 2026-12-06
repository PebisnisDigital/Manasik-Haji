import {currentLandingCoupon,resolveLandingCoupon,claimLandingCoupon} from './landingReferral.ts';
import {cameraPrefs} from './gameplayCamera.ts';
import {mountGameplaySettings,gearIcon} from './gameplaySettings.ts';
import {humanBodies} from './characters/HumanActors.ts';
import {bodyClear,sweepGround} from './sim/GroundCollision.ts';
import {mountGateVideotron} from './gateVideotron.ts';
import {createBuburMarket,BUBUR_POINT,BUBUR_LEAD_POINT,BUBUR_COOK_POINT,BUBUR_COOK_YAW,marketWalkable,insideHijab,insideMarketShop,escortDestination,planEscortRoute,planMarketRoute,keepMarketCameraClear,loadSales,saveSales,salesDialog,salesResponse,salesNames,salesCommission,SALES_TARGET,type SalesJob} from './buburMarket.ts';
import {canWalkOnPlaza,LEGACY_PLAZA,legacyPlazaSolids,PLAZA,BUBUR_OFFICE_X} from './lobbyGround.ts';
import {insideAlfamart} from './alfamartStore.ts';
import {ALFAMART_PRODUCTS,alfamartOffers,alfamartResponse} from './alfamartProducts.ts';
import {humanActor,humanPlayer,updateHumanActors} from './characters/HumanActors.ts';
import * as THREE from 'three';
import {readSetup,saveSetup,journeyVoice,journeyVolume} from './frontSettings.ts';
import {Clip} from './sim/States.ts';
import {defaultSetup} from './frontModel.ts';
import {gateGuide} from './gateGuide.ts';
import {openSalmaWelcome} from './salmaWelcome.ts';
import {createRegistrationHall,createGrandOffice} from './registrationHall.ts';
import {buildGateSouvenirShowcase,gateSouvenirTitles} from './gateSouvenirShowcase.ts';
import {GATE_SOUVENIR_POINT} from './gateSouvenirLayout.ts';
import {mountCinematicIntro} from './cinematicIntro.ts';
import {mountPwa} from './pwa.ts';
import {graphicsTier,graphicsProfile,createRenderBudget,mountGraphics} from './graphicsQuality.ts';
import {ImmersiveSound} from './audio/ImmersiveSound.ts';
const lobbySound=new ImmersiveSound('lobby',document.querySelector('.menu nav'));
import {surfaceDetail} from './env/GraphicsDetail.ts';
import {getProgramSettings} from './adminApi.ts';
import {newSessionAllowed,type ProgramSetting} from './adminModel.ts';
import {accountId,syncRuns} from './playerCloud.ts';
import {newCore,readCore,writeCore,coreUrl,levelNumber,isComplete} from './coreProgress.ts';
import {mountComfort,walkFactor,lookFactor} from './comfortMode.ts';
import {installSmartTutorial} from './smartTutorial.ts';
import {installMissionMap} from './missionMap.ts';
import {bootTenant,slug,tenantUrl} from './tenant.ts';
type Avatar='male'|'female';type Program='hajj'|'umrah';
const $=<T extends HTMLElement=HTMLElement>(id:string)=>document.getElementById(id) as T;
const btn=(id:string)=>$<HTMLButtonElement>(id);
const buburLead=document.documentElement.classList.contains('buburLeadMode');
const gateMode=document.documentElement.classList.contains('ticketMode'),entranceMode=document.documentElement.classList.contains('entranceMode'),guideMode=entranceMode||new URLSearchParams(location.search).has('guide');
if(guideMode)document.documentElement.classList.add('guideMode');
let entranceFramePresented=false;
const touchMode=matchMedia('(pointer: coarse)').matches||matchMedia('(any-pointer: coarse)').matches||navigator.maxTouchPoints>0;document.documentElement.classList.toggle('touchMode',touchMode);let portraitBlocked=false;
const programs={hajj:{title:'Manasik Haji',desc:'11 level • Haji Tamattu’',levels:['Miqat & niat umroh','Tawaf umroh','Sa’i umroh','Tahallul umroh','Ihram & niat haji','Wukuf Arafah','Mabit Muzdalifah','Jumrah Aqabah & tahallul awal','Tawaf Ifadah & sa’i haji','Mabit Mina & jumrah','Tawaf Wada’']},umrah:{title:'Manasik Umroh',desc:'4 level • Umroh',levels:['Miqat, ihram, niat, talbiyah','Tawaf, salat sunah & Zamzam','Sa’i 7 lintasan','Tahallul']}};
let settings:ProgramSetting[]|null=null;let settingsTicket=0;let starting=false;
async function loadSettings(){const ticket=++settingsTicket;try{const rows=await getProgramSettings();if(ticket===settingsTicket)settings=rows;}catch{/* preview retains last known configuration */}return settings;}
let introPlaying=false;
let chosenProgram:Program='umrah';let avatar:Avatar='male',selected=false,modal=true,encounter=false,target:Program|null=null,dialogueTimer=0,sceneReady=false,paused=false;
type Actor={root:THREE.Group;legs:THREE.Group[];arms:THREE.Group[]};let budget:ReturnType<typeof createRenderBudget>;let r:THREE.WebGLRenderer,s:THREE.Scene,cam:THREE.PerspectiveCamera,hero:Actor;const guides={} as Record<Program,Actor>;const keys=new Set<string>();let joy=new THREE.Vector2(),last=0,walkPhase=0;const start=new THREE.Vector3(0,0,4.1);const placements={hajj:new THREE.Vector3(-2.5,0,-1.8),umrah:new THREE.Vector3(2.5,0,-1.8)};
let registrationHall:ReturnType<typeof createRegistrationHall>|undefined;
let buburMarket:ReturnType<typeof createBuburMarket>|undefined;
const sales=loadSales(buburLead?'bubur':undefined);if(buburLead){sales.job='bubur';/* Only completed payments persist; resume a new order after a reload. */sales.pending=null;sales.serving=null;sales.product=null;}const BUBUR_BATCH=3;let buburServingBatch=false;
let buburCookApproach:{id:number;route:THREE.Vector3[];retry:number;elapsed:number}|null=null;
let buburDelivery:{id:number;route:THREE.Vector3[];retry:number;elapsed:number;faceTime:number}|null=null;let buburDeliveryBlocked=false;let salesHold:THREE.Group|null=null;let escortRoute:THREE.Vector3[]|null=null,escortArrived=false,escortManual=false,escortStall=0,escortLastDistance=Infinity;
function resetEscortRoute(){escortRoute=null;escortArrived=false;escortManual=sales.job==='alfamart'&&sales.pending!==null;escortStall=0;escortLastDistance=Infinity;}
const ownerNames={bubur:'Pemilik Bubur Ayam',hijab:'Kasir KOKOSALAMA',alfamart:'Kasir Alfamart'} as const;
const salesDestination={bubur:'gerobak bubur',hijab:'kasir KOKOSALAMA',alfamart:'kasir Alfamart'} as const;
function inSalesShop(job:SalesJob,pos:THREE.Vector3){
 return job==='alfamart'?insideAlfamart(pos.x,pos.z):job==='hijab'?insideHijab(pos.x,pos.z):true;
}
function facePlayer(actor:THREE.Group){
 const dx=hero.root.position.x-actor.position.x,dz=hero.root.position.z-actor.position.z;
 if(Math.hypot(dx,dz)>.01)actor.rotation.y=Math.atan2(dx,dz);
}
function salesHud(){
 const job=sales.job;if(!job)return;
 if(buburLead){paintBuburLedger();const orders=buburMarket?.leadOrders()??[];const stage=orders.some(o=>o.stage==='cooking')?'cooking':orders.some(o=>o.stage==='ready-to-serve')?'ready-to-serve':orders.some(o=>o.stage==='pay-ready')?'pay-ready':orders.some(o=>o.stage==='seated')?'seated':orders.some(o=>o.stage==='eat')?'eat':'moving';
 const hint=!buburServingBatch?(buburMarket?.leadQueue().length?'Ada pembeli mengantre di gerobak · terima pesanan':orders.length?'Cari pelanggan lagi atau kembali ke gerobak untuk MULAI MELAYANI':'Cari calon pembeli · persilakan duduk'):buburCookApproach?'Menuju panci bubur…':stage==='cooking'?'Sedang membuat bubur…':stage==='ready-to-serve'?(buburDelivery?'Mengantar bubur ke pelanggan…':buburDeliveryBlocked?'Jalan terhalang · dekati pelanggan lalu serahkan bubur':'Bubur siap · tekan ANTAR BUBUR'):stage==='pay-ready'?'Pelanggan sudah selesai makan · dekati dan TERIMA BAYARAN':stage==='seated'?'Kembali ke gerobak · buat bubur untuk pelanggan yang duduk':stage==='eat'?'Pelanggan sedang makan · layani pesanan berikutnya':'Pelanggan menuju kursi atau tempat bayar';
 if($('instruction').textContent!==hint)$('instruction').textContent=hint;return;}
 $('instruction').textContent=sales.serving!==null?'Pembeli sedang dilayani · komisi segera masuk':
  sales.pending!==null?(escortManual?'Antar ':escortArrived?'Tiba · laporkan ':'Mengantar otomatis ')+(buburMarket?.prospects[sales.pending]?.name??'pembeli')+' ke '+salesDestination[job]+' · lalu lapor ke penjual':
  sales.claimed?'Hadiah '+(currentLandingCoupon()||'kupon')+' sudah diklaim · menuju loket':
  sales.accepted.length>=SALES_TARGET?'Target tercapai! Kembali ke '+ownerNames[job]:
  'Sales '+salesNames[job]+' · '+sales.accepted.length+'/'+SALES_TARGET+' pembeli · Komisi virtual Rp'+(sales.accepted.length*salesCommission[job]).toLocaleString('id-ID');
}
function paintBuburLedger(){const panel=$('buburLedger'),n=sales.totalPaid;panel.hidden=!selected;const money='Rp'+(sales.totalPortions*salesCommission.bubur).toLocaleString('id-ID'),count=n<SALES_TARGET?n+'/'+SALES_TARGET+' pembeli':n+' pembeli · target tercapai';if($('buburMoney').textContent!==money)$('buburMoney').textContent=money;if($('buburCount').textContent!==count)$('buburCount').textContent=count;$('buburReward').hidden=n<SALES_TARGET;const orders=buburMarket?.leadOrders()??[],waiting=orders.filter(o=>['seat-walk','seated','cooking','ready-to-serve'].includes(o.stage)).length,unpaid=orders.length;const text='Antre '+(buburMarket?.leadQueue().length??0)+' · Menunggu '+waiting+' · Belum bayar '+unpaid;if($('buburQueue').textContent!==text)$('buburQueue').textContent=text;btn('change').disabled=unpaid>0;}
function buburReward(){if(!buburLead||sales.totalPaid<SALES_TARGET)return;openSales('Hadiah Tukang Bubur Naik Haji',(say,button,close)=>{say('Alhamdulillah! '+sales.totalPaid+' pembeli berhasil dilayani. Tabungan haji virtual Rp'+(sales.totalPortions*salesCommission.bubur).toLocaleString('id-ID')+'.','system');say('Kejujuran, keramahan, dan konsisten berusaha adalah bekal perjalanan. Ini baru langkah awal menabung, bukan biaya haji sebenarnya.','system');say('Paket e-book bisnis, jualan, dan haji sedang disiapkan. Belum ada file yang bisa diunduh.','system');button('Kenali HAJJI.DIGITAL',()=>{close();location.assign('/');},true);button('Kembali bermain',close);});}
function openSales(title:string,build:Parameters<typeof salesDialog>[1],hold:THREE.Group|null=null){if(modal||encounter||queueJoining||queueAuthorized||departure)return;modal=true;target=null;stopMotion();dismissGuideCall();salesHold=hold;if(hold)facePlayer(hold);salesDialog(title,build,()=>{modal=false;salesHold=null;stopMotion();salesHud();},side=>{const actor=side==='player'?hero.root:hold;return actor?projectGatePoint(actor.position.clone().add(new THREE.Vector3(0,1.95,0))):{x:innerWidth/2,y:innerHeight*.43,visible:false};});}
let marketSpeech:HTMLElement|undefined;
let lastCustomerCall:object|undefined;
function voiceCustomerCall(m:NonNullable<ReturnType<NonNullable<typeof buburMarket>['speech']>>){if(!m.call||m===lastCustomerCall)return;lastCustomerCall=m;if(!buburLead||!journeyVoice()||journeyVolume()<=0||document.hidden||!('speechSynthesis' in window)||!('SpeechSynthesisUtterance' in window)||hero.root.position.distanceTo(m.actor.position)>13)return;try{const engine=window.speechSynthesis;if(engine.speaking||engine.pending)return;const voice=engine.getVoices().find(v=>/^id(?:[-_]|$)/i.test(v.lang));if(!voice)return;const u=new SpeechSynthesisUtterance(m.text);u.lang='id-ID';u.voice=voice;u.rate=1.05;u.pitch=1;u.volume=Math.min(1,journeyVolume());engine.speak(u);}catch{}}
function paintMarketSpeech(){
 const m=buburMarket?.speech();
 if(!m||modal||encounter||portraitBlocked){if(marketSpeech)marketSpeech.hidden=true;return;}
 if(!marketSpeech){marketSpeech=document.createElement('div');marketSpeech.className='gateWorldBubble';marketSpeech.style.cssText='position:fixed;z-index:12;pointer-events:none';marketSpeech.append(document.createElement('strong'),document.createElement('p'));document.body.append(marketSpeech);}
 voiceCustomerCall(m);
  const a=projectGatePoint(m.actor.position.clone().add(new THREE.Vector3(0,m.actor.userData.campPose?.clip===Clip.MARKET_EAT||m.actor.userData.campPose?.clip===Clip.MARKET_SEAT?1.50:1.95,0)));
 marketSpeech.hidden=!a.visible;if(!a.visible)return;
 marketSpeech.firstElementChild!.textContent=m.name;marketSpeech.lastElementChild!.textContent=m.text;
 const w=marketSpeech.offsetWidth,h=marketSpeech.offsetHeight,left=Math.max(12,Math.min(innerWidth-w-12,a.x-w/2)),top=Math.max(56,a.y-h-12);
 marketSpeech.style.left=left+'px';marketSpeech.style.top=top+'px';marketSpeech.style.setProperty('--gate-tail',Math.max(12,Math.min(w-12,a.x-left))+'px');
}
function settleMarketSales(){
 if(!buburMarket)return;
 for(const id of buburMarket.drainServed()){
  if(!sales.job||(!buburLead&&(sales.serving!==id||sales.accepted.includes(id))))continue;
  const job=sales.job;if(!sales.accepted.includes(id))sales.accepted.push(id);if(buburLead)sales.totalPaid++;const portions=buburLead?(buburMarket.leadStatus(id)?.portions??1):1;if(buburLead)sales.totalPortions+=portions;sales.serving=null;sales.product=null;if(buburLead&&!buburMarket.leadOrders().length)buburServingBatch=false;saveSales(sales);lobbySound.pickup();salesHud();
  const text=(buburLead?'Tabungan virtual +Rp':'Komisi virtual +Rp')+(salesCommission[job]*portions).toLocaleString('id-ID')+' · '+(buburLead?sales.totalPaid+' pembeli':sales.accepted.length+'/'+SALES_TARGET+' pembeli');
  const badge=document.createElement('div');badge.className='gateWorldBubble detached';badge.style.cssText='position:fixed;z-index:15;left:50%;top:55px;transform:translateX(-50%);pointer-events:none';badge.setAttribute('role','status');const title=document.createElement('strong');title.textContent=buburLead?'TABUNGAN BERTAMBAH':'KOMISI DITERIMA';const detail=document.createElement('p');detail.textContent=text;badge.append(title,detail);document.body.append(badge);setTimeout(()=>badge.remove(),3500);
  if(buburLead&&sales.totalPaid===SALES_TARGET){$('instruction').textContent='Target tercapai! Lihat hadiah atau lanjut jualan.';}else if(!buburLead&&sales.accepted.length>=SALES_TARGET){$('instruction').textContent='Target tercapai! Ambil kupon hadiah ke penjual.';}
 }
}
function talkOwner(job:SalesJob){
 if(buburLead)return;
 openSales(ownerNames[job],(say,button,close,clear)=>{
  if(sales.serving!==null){say('Pembelimu sedang dilayani, tunggu sebentar ya.');button('Baik',close,true);}
  else if(sales.pending!==null){
   if(sales.job!==job){say('Antar pembelimu ke penjual yang sesuai dulu.');}
   else{const id=sales.pending,customer=buburMarket?.prospects[id];
    say('Ada yang bisa saya bantu?');
    if(customer&&buburMarket?.escortReady(id,hero.root.position)&&inSalesShop(job,customer.actor.position)){
     button('Saya membawa pembeli',()=>{clear();say('Pak/Bu, saya membawa '+customer.name+'. Beliau ingin membeli '+(job==='alfamart'&&sales.product!==null?ALFAMART_PRODUCTS[sales.product]?.name:salesNames[job])+'.','player');say('Terima kasih! Silakan, kami layani pembelinya.');if(buburMarket?.handoff(id,job,hero.root.position,sales.product)){sales.serving=id;sales.pending=null;resetEscortRoute();saveSales(sales);say(job==='bubur'?'Silakan duduk dulu. Saya antar buburnya ke meja.':'Sebentar, saya siapkan tas belanjaannya.');close();}else{say('Pembeli belum sampai. Tunggu sebentar lalu laporkan lagi.');button('Kembali',close,true);}},true);
    }else{say('Tunggu pembeli sampai di dekatmu, lalu laporkan kepada saya.');}
    button('Batalkan antar pembeli',()=>{clear();say('Baik, saya batalkan dulu.','player');buburMarket?.cancelEscort();sales.pending=null;sales.product=null;resetEscortRoute();saveSales(sales);button('Kembali',close,true);});
   }
  }
  else if(sales.job===job&&(sales.claimed||sales.accepted.length>=SALES_TARGET)){
   say(sales.claimed?'Hadiah misi kamu sudah tersedia. Mari periksa kode kupon untuk landing page ini.':'Alhamdulillah! Kamu berhasil membawa '+SALES_TARGET+' pembeli. Ini hadiah kode diskon khusus untuk belajar manasik.');
   const reward=async()=>{clear();try{const code=await resolveLandingCoupon();const stored=claimLandingCoupon(code);sales.claimed=true;saveSales(sales);say('Terima kasih, Pak/Bu!','player');say('Kode kupon '+code+' · Gunakan saat daftar manasik. Besaran diskon dan tarif terbaru divalidasi di loket.','system');if(!stored)say('Catat kode ini dan masukkan secara manual di loket.','system');button('Ke loket pendaftaran',()=>{close();registrationAction();},true);button('Kembali',close);}catch(err){say(err instanceof Error?err.message:'Kupon belum dapat diperiksa.','system');button('Coba lagi',reward,true);button('Kembali',close);}};
   button(sales.claimed?'Lihat kode kupon':'Terima hadiah',reward,true);
  }
  else if(sales.job===job){say('Sudah '+sales.accepted.length+' dari '+SALES_TARGET+' pembeli. Terus tawarkan dengan sopan.');if(buburLead){if(sales.rejected.some(id=>id%4!==3))button('Coba tawarkan lagi',()=>{sales.rejected=sales.rejected.filter(id=>id%4===3);saveSales(sales);close();});button('Lanjut jualan',close,true);return;}if(sales.rejected.length>6||sales.rejected.filter(id=>id%4!==3).length>2)button('Coba misi dari awal',()=>{sales.accepted=[];sales.rejected=[];buburMarket?.resetPurchases();saveSales(sales);close();});}
  else if(sales.job){
   say('Misi '+salesNames[sales.job]+' masih tersimpan. Mau beralih ke '+salesNames[job]+'?');
   button('Beralih misi',()=>{
    clear();buburMarket?.resetPurchases();
    Object.assign(sales,loadSales(job),{job});
    for(const id of sales.accepted)buburMarket?.purchase(id,job,true);
    saveSales(sales);say('Siap! Sekarang kamu bisa mencari pembeli untuk '+salesNames[job]+'.');button('Mulai mencari pembeli',close,true);
   },true);
  }
  else{
   say(job==='alfamart'?'Selamat datang! Ada yang bisa saya bantu?':'Assalamualaikum! Ada yang bisa saya bantu?');
   if(job==='alfamart')button('Saya mau lihat-lihat.',()=>{clear();say('Silakan. Harga pada katalog adalah harga simulasi.');button('Kembali',close,true);});
   button('Boleh saya bantu jualan?',()=>{clear();say('Saya ingin menabung untuk persiapan haji. Boleh saya bantu menawarkan dagangan?','player');say(job==='alfamart'?'Boleh! Bantu tawarkan produk kami kepada pelanggan. Setiap pembeli yang berhasil kamu bawa, kamu akan mendapatkan komisi virtual Rp'+salesCommission[job].toLocaleString('id-ID')+'.':'Boleh! Komisi virtual Rp'+salesCommission[job].toLocaleString('id-ID')+' per pembeli. Bawa '+SALES_TARGET+' pembeli, nanti ada hadiah.');button(job==='alfamart'?'Siap, mulai jualan.':'Sepakat, siap jualan',()=>{clear();sales.job=job;saveSales(sales);say('Siap! Saya akan cari pembeli.','player');say('Semangat, ya! Tawarkan dengan sopan.');button('Mulai mencari pembeli',close,true);},true);button(job==='alfamart'?'Nanti dulu.':'Pikir-pikir dulu',close);},true);
  }
  button('Kembali',close);
 },buburMarket?.owners[job]??null);
}
function offerProspect(p:{id:number;name:string;actor:THREE.Group}){
 const job=sales.job;if(!job||sales.serving!==null||sales.pending!==null||(!buburLead&&(sales.accepted.length>=SALES_TARGET||sales.claimed||sales.accepted.includes(p.id)))||sales.rejected.includes(p.id))return;
 if(buburLead){const orders=buburMarket?.leadOrders()??[];if(buburServingBatch||orders.length>=BUBUR_BATCH||!buburMarket?.leadAvailable(p.id))return;}

 openSales(p.name,(say,button,close,clear)=>{
  say('Iya, ada apa ya?');
  if(job==='alfamart'){
   for(const product of alfamartOffers(p.id)){
    const item=ALFAMART_PRODUCTS[product]!;
    button(item.name+' · Rp'+item.price.toLocaleString('id-ID'),()=>{
     clear();say(item.pitch,'player');
     const result=alfamartResponse(p.id,product);say(result.line);
     if(result.ok){
      button('Ayo, saya antar.',()=>{
       clear();sales.pending=p.id;sales.product=product;resetEscortRoute();
       buburMarket?.startEscort(p.id,hero.root.position);saveSales(sales);
       say('Mari, ikuti saya ke kasir.','player');close();
      },true);
      button('Nanti saja.',close);
     }else{
      if(p.id%4===3){sales.rejected.push(p.id);saveSales(sales);}
      button('Baik, terima kasih.',close,true);
     }
    });
   }
   button('Kembali',close);
   return;
  }
  const pitches=job==='bubur'?['Permisi, mau bubur ayam hangat?','Sudah sarapan? Silakan coba bubur ayam saya.','Pokoknya harus beli bubur saya!']:['Permisi, sedang mencari hijab?','Boleh lihat koleksi hijab KOKOSALAMA?','Pokoknya harus beli hijab saya!'];
  let answered=false;
  pitches.forEach((pitch,i)=>button(pitch,()=>{if(answered)return;answered=true;clear();say(pitch,'player');const result=salesResponse(p.id,i,job);if(buburLead){if(result.ok){say('Boleh, satu porsi bubur ayam ya!');button('Silakan duduk',()=>{clear();if(buburMarket?.leadOrder(p.id)){if(buburMarket.leadOrders().length>=BUBUR_BATCH)buburServingBatch=true;saveSales(sales);say('Silakan duduk di kursi kosong, ya. Nanti saya antar buburnya.','player');close();}else{say('Pesanan belum dapat diterima. Silakan coba lagi.','system');button('Kembali',close,true);}},true);}else{sales.rejected.push(p.id);saveSales(sales);say(result.line);button('Baik, terima kasih',close,true);}return;}if(result.ok){sales.pending=p.id;resetEscortRoute();buburMarket?.startEscort(p.id,hero.root.position);}else sales.rejected.push(p.id);saveSales(sales);say(result.line);say(result.ok?'Antarkan pembeli ke penjual untuk mendapatkan komisi.':'Tetap semangat. Hormati keputusan calon pembeli.','system');button(result.ok?'Ayo, saya antar!':'Baik, terima kasih.',()=>{clear();say(result.ok?'Mari, ikuti saya.':'Baik, terima kasih waktunya.','player');close();},true);}));
  button('Batal',close);
 },p.actor);
}
let videotron:ReturnType<typeof mountGateVideotron>|undefined;
let closeGateDialogue:(()=>void)|undefined;
let gateEncounter:'guide'|'clerk'|null=null,guideIntroduced=false,guidePlayerName='';
let queueJoining=false,queueStage=0,queueAuthorized=false;
let queueTurnElapsed=0,queueTurnRetry=0,queueTurnRoute:THREE.Vector3[]=[];
let queueDeskCamera:THREE.Vector3|null=null;
function resetQueueApproach(){queueTurnElapsed=0;queueTurnRetry=0;queueTurnRoute=[];queueDeskCamera=null;}
// Only a FIFO ticket with no NPCs ahead can open the registration conversation.
function beginQueueService(){
 if(!registrationHall||!queueJoining||registrationHall.ahead(avatar==='female')!==0||modal||encounter||portraitBlocked||departure)return;
 const female=avatar==='female',desk=registrationHall.playerSlot(female),pos=hero.root.position;
 const bodies=humanBodies(s,hero.root);
 const offsets=[[0,0],[-.35,.08],[.35,.08],[-.5,.25],[.5,.25]] as const;
 const safe=offsets.map(([x,z])=>desk.clone().add(new THREE.Vector3(x,0,z))).find(p=>marketWalkable(p.x,p.z,.32)&&bodies.every(b=>Math.hypot(p.x-b.x,p.z-b.z)>=.32+(b.radius??.32)));
 // If a pedestrian blocks every desk position, use the clerk camera without teleporting into them.
 queueDeskCamera=safe??desk;
 if(safe)pos.copy(safe);
 queueJoining=false;queueAuthorized=true;registrationHall.setRegistrationBusy(true);stopMotion();
 $('instruction').textContent='Giliran Anda · sedang dilayani petugas';
 greet(gateGuide(avatar).slot);
}

let departure:{href:string;side:number;route:THREE.Vector3[];retry:number;stall:number;best:number;fade:number;overlay?:HTMLDivElement;navigated:boolean}|null=null;
function cancelDeparture(){departure?.overlay?.remove();departure=null;registrationHall?.leave(avatar==='female');registrationHall?.setRegistrationBusy(false);}
function startDeparture(href:string){closeGateDialogue=undefined;encounter=false;encounterProgram=null;gateEncounter=null;queueAuthorized=false;queueJoining=false;resetQueueApproach();target=null;stopMotion();dismissGuideCall();cameraPointer=null;resetCameraStick();registrationHall?.leave(avatar==='female');registrationHall?.setRegistrationBusy(false);departure={href,side:avatar==='female'?1:-1,route:[],retry:0,stall:0,best:Infinity,fade:0,navigated:false};$('instruction').textContent='Tiket aktif · berjalan menuju pintu keberangkatan';}
function leaveRegistrationQueue(){if(registrationHall&&(queueJoining||queueAuthorized)){registrationHall.leave(avatar==='female');registrationHall.setRegistrationBusy(false);}queueJoining=false;queueStage=0;queueAuthorized=false;resetQueueApproach();stopMotion();}
function registrationAction(){if(buburLead)return;if(!selected||modal||encounter||portraitBlocked||departure||sales.pending!==null||sales.serving!==null)return;if(queueJoining||queueAuthorized)return;if(!sceneReady||!registrationHall){$('instruction').textContent='Arena antrean belum tersedia. Muat ulang halaman.';return;}target=null;stopMotion();queueJoining=true;queueStage=0;resetQueueApproach();registrationHall.join(avatar==='female');dismissGuideCall();$('instruction').textContent='Menuju bagian belakang antrean';}
const guideRings:Partial<Record<Program,THREE.Mesh<THREE.RingGeometry,THREE.MeshBasicMaterial>>>= {};
const guideLines={
 male:['Assalamualaikum, Akhi! Mari ke sini.','Mau tahu tentang HAJJI.DIGITAL?','Silakan datang, saya jelaskan dulu.'],
 female:['Assalamualaikum, Ukhti! Mari ke sini.','Mau tahu tentang HAJJI.DIGITAL?','Silakan datang, saya jelaskan dulu.']
} as const;
let callClock=0,callCycle=-1,callVoiceCount=0,callUtterance:SpeechSynthesisUtterance|null=null;
const CALL_PERIOD=6.8,CALL_SHOW=3.8;
const reduceGuideMotion=matchMedia('(prefers-reduced-motion: reduce)');
function stopGuideVoice(){
 if(!callUtterance)return;
 callUtterance=null;
 try{window.speechSynthesis.cancel();}catch{}
 document.dispatchEvent(new CustomEvent('manasik-voice-active',{detail:false}));
}
function speakGuide(line:string){
 if(!journeyVoice()||journeyVolume()<=0||document.hidden||!('speechSynthesis' in window)||!('SpeechSynthesisUtterance' in window)||callVoiceCount>=3)return;
 const engine=window.speechSynthesis;if(engine.speaking||engine.pending)return;
 const voices=engine.getVoices().filter(v=>/^id(?:[-_]|$)/i.test(v.lang));
 if(!voices.length)return;
 const desired=avatar==='female'?/female|perempuan|wanita|gadis|siti|damayanti/i:/male|laki|pria|andika|ardi/i;
 const preferred=voices.find(v=>desired.test(v.name)&&!(avatar==='male'&&/female/i.test(v.name)))??voices[0];
 const u=new SpeechSynthesisUtterance(line);u.lang='id-ID';u.voice=preferred;u.rate=.94;u.pitch=avatar==='female'?1.10:.88;u.volume=Math.min(.85,journeyVolume());
 callUtterance=u;callVoiceCount++;
 const end=()=>{if(callUtterance===u){callUtterance=null;document.dispatchEvent(new CustomEvent('manasik-voice-active',{detail:false}));}};
 u.onstart=()=>{if(callUtterance===u)document.dispatchEvent(new CustomEvent('manasik-voice-active',{detail:true}));};
 u.onend=end;u.onerror=end;
 try{engine.speak(u);}catch{end();}
}
function resetGuideCall(allowVoice=false){
 stopGuideVoice();callClock=0;callCycle=0;callVoiceCount=0;
 $('bubble').hidden=true;
 if(allowVoice){speakGuide(guideLines[avatar][0]);}
}
function dismissGuideCall(){
 stopGuideVoice();$('bubble').hidden=true;
}

let cameraYaw=Math.PI,cameraPitch=cameraPrefs.pitch,cameraRadius=cameraPrefs.distance,heading=Math.PI,lookedAt=-1e8,encounterProgram:Program|null=null;
const velocity=new THREE.Vector2(),cameraFocus=new THREE.Vector3();let cameraInitialized=false;
const deltaAngle=(a:number,b:number)=>Math.atan2(Math.sin(b-a),Math.cos(b-a));
function resetCamera(){if(gateEncounter==='clerk')return;cameraYaw=heading;cameraPitch=cameraPrefs.pitch;cameraRadius=cameraPrefs.distance;cameraInitialized=false;}
btn('recenter').onclick=()=>{resetCamera();document.querySelector<HTMLDetailsElement>('.menu')!.open=false;};
function resetPosition(preserveOrbit=false){if(sceneReady){hero.root.position.copy(start);heading=Math.PI;hero.root.rotation.y=heading;velocity.set(0,0);if(preserveOrbit){cameraInitialized=false;}else resetCamera();}}
function stopMotion(){keys.clear();velocity.set(0,0);resetTouchControls();}

function applyProgramSetting(p:Program){const open=newSessionAllowed(settings,p);btn('startTraining').disabled=!open||starting;if(!open)$('payNotice').textContent='Sesi baru sedang dijeda. Latihan lama tetap bisa dilanjutkan.';}
function openRegistration(p:Program){chosenProgram=p;clearTimeout(dialogueTimer);encounter=false;encounterProgram=null;modal=true;target=null;stopMotion();$('bubble').hidden=true;$('programTitle').textContent=programs[p].title;$('programDesc').textContent=programs[p].desc;$('levelList').replaceChildren(...programs[p].levels.map((v,i)=>{const el=document.createElement('span');el.textContent=String(i+1).padStart(2,'0')+' · '+v;return el;}));$<HTMLFormElement>('registerForm').reset();const previous=readCore(p);btn('resumeTraining').hidden=!previous;btn('resumeTraining').textContent=previous?(isComplete(previous)?'Lihat sertifikat':'Lanjut level '+levelNumber(previous.step)):'Lanjutkan progress';btn('startTraining').textContent=previous?'Mulai ulang':'Mulai manasik';if(previous)$<HTMLInputElement>('fullName').value=previous.name;$('payNotice').textContent=accountId()?'Akses gratis • progress disinkronkan ke akun.':'Akses tamu • progress hanya di perangkat.';$('registerModal').hidden=false;$('instruction').textContent='Mulai manasik';applyProgramSetting(p);void loadSettings().then(()=>{if(chosenProgram===p&&!$('registerModal').hidden)applyProgramSetting(p);});if(!portraitBlocked)btn('closeRegister').focus({preventScroll:true});}
function projectGatePoint(point:THREE.Vector3){
 const view=point.clone().applyMatrix4(cam.matrixWorldInverse);point.project(cam);
 const rect=$<HTMLCanvasElement>('world').getBoundingClientRect();return {x:rect.left+(point.x*.5+.5)*rect.width,y:rect.top+(.5-point.y*.5)*rect.height,visible:view.z< -cam.near&&point.z>=-1&&point.z<=1&&Math.abs(point.x)<=1&&Math.abs(point.y)<=1};
}
function gateDeskPoint(){const clerk=registrationHall?.clerk(avatar==='female');return clerk?clerk.position.clone().add(new THREE.Vector3(.15,1.10,.54)):new THREE.Vector3(0,1.1,-3.52);}
function gateProject(p:Program,clerk:boolean,side:'guide'|'player'|'desk'){
 if(side==='desk')return projectGatePoint(clerk?gateDeskPoint():guides[p].root.position.clone().add(new THREE.Vector3(0,.65,.25)));
 const actor=side==='player'?hero.root:clerk?(registrationHall?.clerk(avatar==='female')??guides[p].root):guides[p].root;
 const point=actor.position.clone();point.y+=side==='guide'&&clerk?1.74:2.12;return projectGatePoint(point);
}
function greet(p:Program){
 if(buburLead)return;
 if(modal||encounter||!selected||portraitBlocked)return;
 if(guideMode&&p!==gateGuide(avatar).slot){target=null;$('instruction').textContent='Temui '+gateGuide(avatar).name+'.';return;}
 tutorial.event({type:'guide'});encounter=true;encounterProgram=p;target=null;stopMotion();
 if(guideMode){
  dismissGuideCall();
  if(queueAuthorized){
   queueAuthorized=false;gateEncounter='clerk';cameraPointer=null;resetCameraStick();registrationHall?.setRegistrationBusy(true);
   $('instruction').textContent='Sedang dilayani petugas pendaftaran';
   closeGateDialogue=openSalmaWelcome(()=>{closeGateDialogue=undefined;encounter=false;encounterProgram=null;gateEncounter=null;registrationHall?.leave(avatar==='female');registrationHall?.setRegistrationBusy(false);resetQueueApproach();resetPosition(true);cameraInitialized=true;guideIntroduced=true;$('instruction').textContent='Dekati papan MULAI ANTREAN jika ingin melanjutkan pendaftaran';},side=>gateProject(p,true,side),guidePlayerName,startDeparture);
  }else{
   gateEncounter='guide';$('instruction').textContent='Berbincang dengan '+gateGuide(avatar).name;
   closeGateDialogue=openSalmaWelcome(()=>{guideIntroduced=true;closeGateDialogue=undefined;encounter=false;encounterProgram=null;gateEncounter=null;$('instruction').textContent='Dekati pemandu atau papan MULAI ANTREAN';},side=>gateProject(p,false,side),guidePlayerName,startDeparture,name=>{guidePlayerName=name;registrationAction();});
  }
  return;
 }
 $('speaker').textContent=p==='hajj'?'Pemandu manasik haji':'Pemandu manasik umroh';$('speech').textContent=p==='hajj'?'Assalamualaikum! Mari belajar manasik haji.':'Assalamualaikum! Mari belajar manasik umroh.';$('bubble').hidden=false;$('instruction').textContent='Temui pemandu';dialogueTimer=window.setTimeout(()=>openRegistration(p),3600);
}
function go(p:Program){if(guideMode){const a=currentGateAction();if(a?.id==='guide'&&p===gateGuide(avatar).slot)a.run?.();return;}if(!selected||modal||encounter||portraitBlocked||queueJoining)return;if(!sceneReady){greet(p);return;}target=p;$('instruction').textContent=guideMode?'Menuju '+gateGuide(avatar).name:'Menuju '+programs[p].title;}
$<HTMLFormElement>('registerForm').onsubmit=async e=>{e.preventDefault();if(portraitBlocked||starting)return;starting=true;btn('startTraining').disabled=true;const requested=chosenProgram;await loadSettings();if(requested!==chosenProgram||$('registerModal').hidden||portraitBlocked||!newSessionAllowed(settings,requested)){starting=false;applyProgramSetting(chosenProgram);return;}const previous=readCore(chosenProgram);if(previous&&!confirm('Mulai ulang latihan program ini? Progress lama akan diganti.')){starting=false;applyProgramSetting(chosenProgram);return;}const j=newCore(chosenProgram,avatar,$<HTMLInputElement>('fullName').value||'Peserta Demo');if(!writeCore(j)){$('payNotice').textContent='Penyimpanan browser tidak tersedia.';starting=false;applyProgramSetting(chosenProgram);return;}btn('startTraining').disabled=true;if(accountId())await Promise.race([syncRuns(),new Promise(resolve=>setTimeout(resolve,1800))]);location.assign(coreUrl(j));};
btn('resumeTraining').onclick=()=>{const j=readCore(chosenProgram);if(j&&!portraitBlocked)location.assign(coreUrl(j));};
btn('closeRegister').onclick=()=>{$('registerModal').hidden=true;$<HTMLFormElement>('registerForm').reset();modal=false;encounter=false;resetPosition();$('instruction').textContent='Temui pemandu';};
function choose(a:Avatar){if(departure)cancelDeparture();if(queueJoining||queueAuthorized)leaveRegistrationQueue();guideIntroduced=false;guidePlayerName='';gateEncounter=null;avatar=a;selected=true;modal=false;encounter=false;target=null;$('avatarModal').hidden=true;$('instruction').textContent='Temui pemandu';if(sceneReady){s.remove(hero.root);hero.root.traverse(o=>{if(o instanceof THREE.Mesh){o.geometry.dispose();if(!Array.isArray(o.material))o.material.dispose();}});hero=person(avatar==='female',avatar==='female'?0x64867a:0xf4ead6,true);resetPosition();}tutorial.paint();}
function selectAtGate(a:Avatar){if(buburLead){choose(a);guideIntroduced=true;dismissGuideCall();if(sceneReady){const pos=escortDestination('bubur');if(marketWalkable(pos.x,pos.z)){hero.root.position.copy(pos);heading=Math.PI;hero.root.rotation.y=heading;resetCamera();}}saveSales(sales);salesHud();return;}if(guideMode&&!saveSetup({...readSetup()??defaultSetup(),avatar:a})){$('instruction').textContent='Pilihan belum tersimpan. Periksa penyimpanan browser.';return;}choose(a);if(guideMode){resetGuideCall(true);$('instruction').textContent='Dekati '+gateGuide(avatar).name+' untuk berbicara, atau papan antrean untuk mendaftar';}}
btn('male').onclick=()=>selectAtGate('male');btn('female').onclick=()=>selectAtGate('female');btn('goHajj').onclick=()=>go('hajj');btn('goUmrah').onclick=()=>go('umrah');btn('change').onclick=()=>{if(buburLead&&buburMarket?.leadOrders().length)return;if(entranceMode&&!entranceFramePresented)return;if(guideMode){closeGateDialogue?.();if(departure)cancelDeparture();leaveRegistrationQueue();dismissGuideCall();}clearTimeout(dialogueTimer);encounter=false;encounterProgram=null;target=null;modal=true;stopMotion();$('bubble').hidden=true;$('registerModal').hidden=true;$('avatarModal').hidden=false;btn(avatar).focus();};
const mat=(c:number)=>new THREE.MeshStandardMaterial({color:c,roughness:.78});
function mesh(g:THREE.BufferGeometry,m:THREE.Material,x:number,y:number,z:number,parent:THREE.Object3D){const o=new THREE.Mesh(g,m);o.position.set(x,y,z);o.castShadow=true;o.receiveShadow=true;parent.add(o);return o;}
function box(w:number,h:number,d:number,m:THREE.Material,x:number,y:number,z:number,parent:THREE.Object3D){return mesh(new THREE.BoxGeometry(w,h,d),m,x,y,z,parent);}
function ball(rad:number,m:THREE.Material,x:number,y:number,z:number,parent:THREE.Object3D){return mesh(new THREE.SphereGeometry(rad,24,16),m,x,y,z,parent);}
function person(female:boolean,color:number,isPlayer=false):Actor{const root=isPlayer?humanPlayer(s,female?'female':'male','casual'):humanActor(s,color,female,undefined,undefined,guideMode?{palette:female?9:8,build:1,brightness:1,registration:true}:undefined);if(!isPlayer){const hit=new THREE.Mesh(new THREE.CapsuleGeometry(.28,1.15,4,8),new THREE.MeshBasicMaterial());hit.name='guide-pick-area';hit.position.y=.88;hit.layers.set(1);root.add(hit);}return {root,legs:[new THREE.Group(),new THREE.Group()],arms:[new THREE.Group(),new THREE.Group()]};}
function placa(title:string,sub:string,x:number,z:number){const c=document.createElement('canvas');c.width=768;c.height=220;const g=c.getContext('2d')!;g.fillStyle='#1a4839';g.fillRect(0,0,c.width,c.height);g.strokeStyle='#cfb577';g.lineWidth=7;g.strokeRect(9,9,750,202);g.fillStyle='#f5dda4';g.textAlign='center';g.font='bold 55px sans-serif';g.fillText(title,384,93,715);g.font='28px sans-serif';g.fillStyle='#e4eee3';g.fillText(sub,384,165,710);const tex=new THREE.CanvasTexture(c);tex.colorSpace=THREE.SRGBColorSpace;box(3.45,.99,.06,new THREE.MeshBasicMaterial({map:tex}),x,2.95,z,s);}
function build(){const tier=graphicsTier(),profile=graphicsProfile();r=new THREE.WebGLRenderer({canvas:$<HTMLCanvasElement>('world'),antialias:!buburLead&&tier!=='low',powerPreference:buburLead||tier==='low'?'low-power':'high-performance'});budget=createRenderBudget(r);r.shadowMap.enabled=!buburLead&&profile.shadows>0;r.shadowMap.type=THREE.PCFSoftShadowMap;r.outputColorSpace=THREE.SRGBColorSpace;r.toneMapping=THREE.ACESFilmicToneMapping;r.toneMappingExposure=1.05;s=new THREE.Scene();s.background=new THREE.Color(0xbad5e3);s.fog=new THREE.Fog(0xbad5e3,25,70);cam=new THREE.PerspectiveCamera(51,1,.1,100);s.add(new THREE.HemisphereLight(0xe4f1ff,0xb1a790,1.75));const sun=new THREE.DirectionalLight(0xffefce,2.65);sun.position.set(-7,12,8);sun.castShadow=!buburLead&&profile.shadows>0;sun.shadow.mapSize.set(profile.shadows||256,profile.shadows||256);sun.shadow.normalBias=.025;sun.shadow.bias=-.00025;sun.shadow.radius=3;const shadowSpan=guideMode?17:12;sun.shadow.camera.left=-shadowSpan;sun.shadow.camera.right=shadowSpan;sun.shadow.camera.top=shadowSpan;sun.shadow.camera.bottom=-shadowSpan;s.add(sun);const limestone=mat(0xe0d6bc),sand=mat(0xc8bc9c),teal=mat(0x32634f),gold=mat(0xcaa765),dark=mat(0x244639);surfaceDetail(limestone,'stone',2,2);surfaceDetail(sand,'stone',3,3);gold.metalness=.35;gold.roughness=.48;
// A single textured stone surface replaces the checkerboard of individual tiles.
if(buburLead){box(PLAZA.width,.20,PLAZA.depth,new THREE.MeshStandardMaterial({color:0xd6cbb3,roughness:.9}),PLAZA.x,-.105,0,s);}else{
const tile=document.createElement('canvas');tile.width=1024;tile.height=1024;const tg=tile.getContext('2d')!;let seed=8341;const rand=()=>{seed=(seed*1664525+1013904223)>>>0;return seed/4294967296;};
tg.fillStyle='#afa592';tg.fillRect(0,0,1024,1024);for(let gy=0;gy<4;gy++)for(let gx=0;gx<4;gx++){const v=199+Math.floor(rand()*15);tg.fillStyle='rgb('+v+','+(v-8)+','+(v-22)+')';tg.fillRect(gx*256+2,gy*256+2,252,252);for(let k=0;k<24;k++){const px=gx*256+rand()*256,py=gy*256+rand()*256;tg.strokeStyle='rgba(120,109,88,'+(rand()*.047)+')';tg.lineWidth=rand()*2+.4;tg.beginPath();tg.moveTo(px,py);tg.lineTo(px+rand()*60-30,py+rand()*20-10);tg.stroke();}}for(let i=0;i<15000;i++){tg.fillStyle=rand()>.5?'#fff1d50c':'#544d3e0b';tg.fillRect(rand()*1024,rand()*1024,1+rand()*3,1+rand()*3);}
const stoneTex=new THREE.CanvasTexture(tile);stoneTex.colorSpace=THREE.SRGBColorSpace;stoneTex.wrapS=stoneTex.wrapT=THREE.RepeatWrapping;stoneTex.repeat.set(6,6);stoneTex.anisotropy=Math.min(8,r.capabilities.getMaxAnisotropy());const ground=new THREE.MeshStandardMaterial({map:stoneTex,roughness:.82});const floor=guideMode?PLAZA:LEGACY_PLAZA;box(floor.width,.20,floor.depth,ground,floor.x,-.105,0,s);}

if(buburLead){
 // Restore the original four-storey HQ as static scenery, without its registration simulation.
 const office=new THREE.Group();office.name='bubur-hajji-office';office.position.x=BUBUR_OFFICE_X;s.add(office);
 const facade=mat(0xf2e9d9);
 box(18,3.7,4.5,facade,0,1.85,-8.7,office);
 box(18,.2,.74,limestone,0,3.75,-6.3,office);box(18,.13,.7,gold,0,3.49,-6.24,office);
 for(const x of [-7.5,-4.5,-1.5,1.5,4.5,7.5]){box(.43,3.3,.5,limestone,x,1.65,-5.85,office);box(.65,.22,.68,gold,x,3.13,-5.85,office);box(.68,.20,.69,limestone,x,.11,-5.85,office);}
 for(const x of [-6,-3,0,3,6]){
  mesh(new THREE.TorusGeometry(1.24,.15,10,24,Math.PI),limestone,x,1.95,-6.02,office);
  box(2.53,1.9,.08,dark,x,.97,-6.10,office);
  mesh(new THREE.CircleGeometry(1.22,24,0,Math.PI),dark,x,1.95,-6.09,office);
 }
 createGrandOffice(office,false);
 office.traverse(o=>{if(o instanceof THREE.Mesh){o.castShadow=false;o.receiveShadow=false;}});
}
if(!buburLead){
if(guideMode){const facade=mat(0xf2e9d9);for(const [x,w] of [[-8.15,1.7],[0,9.5],[8.15,1.7]])box(w!,3.7,.4,facade,x!,1.85,-6.5,s);for(const x of [-6,6])box(2.6,3.4,.15,dark,x,1.7,-8.35,s);}else box(18,3.7,.4,sand,0,1.85,-6.5,s);box(18,.2,.74,limestone,0,3.75,-6.3,s);box(18,.13,.7,gold,0,3.49,-6.24,s);for(const x of [-7.5,-4.5,-1.5,1.5,4.5,7.5]){box(.43,3.3,.5,limestone,x,1.65,-5.85,s);box(.65,.22,.68,gold,x,3.13,-5.85,s);box(.68,.20,.69,limestone,x,.11,-5.85,s);}
for(const x of [-6,-3,0,3,6]){const arc=mesh(new THREE.TorusGeometry(1.24,.15,10,32,Math.PI),limestone,x,1.95,-6.02,s);arc.rotation.z=0;if(!guideMode||Math.abs(x)!==6){box(2.53,1.9,.08,dark,x,.97,-6.10,s);const inner=mesh(new THREE.CircleGeometry(1.22,32,0,Math.PI),dark,x,1.95,-6.09,s);inner.castShadow=false;}}
placa(guideMode?'PUSAT MANASIK':'UMROH.DIGITAL',guideMode?'PENDAFTARAN PESERTA':'',0,-5.67);
for(const p of ['hajj','umrah'] as const){const pos=placements[p];const ring=new THREE.Mesh(new THREE.RingGeometry(.79,.91,64).rotateX(-Math.PI/2),new THREE.MeshBasicMaterial({color:0xd4bb83,side:THREE.DoubleSide,transparent:true,opacity:.65,depthWrite:false}));ring.position.set(pos.x,.012,pos.z);s.add(ring);guideRings[p]=ring;const actor=person(p==='umrah',p==='umrah'?0x52796b:0xeae2cc);actor.root.position.copy(pos);actor.root.position.y=0;guides[p]=actor;if(!guideMode)placa(p==='hajj'?'MANASIK HAJI':'MANASIK UMROH','',pos.x,-3.65);}
for(const x of (guideMode?[-8.3,8.3]:[-6.5,6.5]))for(const z of [-2.6,3.5]){mesh(new THREE.CylinderGeometry(.55,.38,.49,12),sand,x,.245,z,s);box(.18,2,.18,mat(0x967c55),x,1.25,z,s);for(let k=0;k<9;k++){const o=ball(.3,teal,x+Math.cos(k*2.4)*.55,2.5+Math.sin(k)*.25,z+Math.sin(k*2.4)*.55,s);o.scale.set(1.4,.55,1.8);}}
}
if(guideMode){if(!buburLead){const souvenir=buildGateSouvenirShowcase(s);document.documentElement.dataset.gateSouvenirCount=String(souvenir.userData.rewardCount);registrationHall=createRegistrationHall(s,marketWalkable);}buburMarket=createBuburMarket(s,tier,cue=>lobbySound.market(cue),buburLead);if(sales.job){if(!buburLead)for(const id of sales.accepted)buburMarket.purchase(id,sales.job,true);if(sales.serving!==null){const customer=buburMarket.prospects[sales.serving];if(customer){customer.actor.position.copy(escortDestination(sales.job));buburMarket.purchase(sales.serving,sales.job,false,sales.product??0);}else{sales.serving=null;saveSales(sales);}}}if(!buburLead)videotron=mountGateVideotron($('lobby'),$<HTMLCanvasElement>('world'));}
hero=person(false,0xf4ead6,true);hero.root.position.copy(start);hero.root.rotation.y=Math.PI;heading=Math.PI;sceneReady=true;resize();requestAnimationFrame(frame);}
function resize(){if(!sceneReady)return;const el=$<HTMLCanvasElement>('world');const w=Math.max(1,el.clientWidth),h=Math.max(1,el.clientHeight);budget.resize(w,h);cam.aspect=w/h;cam.fov=guideMode?(touchMode?65:w/h<.85?69:64):(touchMode?57:w/h<.85?66:60);cam.updateProjectionMatrix();videotron?.resize();}
function syncOrientation(){const was=portraitBlocked;portraitBlocked=false;lobbySound.setPaused(portraitBlocked||introPlaying);const overlay=$('rotateScreen');overlay.hidden=!portraitBlocked;document.documentElement.classList.toggle('portraitBlocked',portraitBlocked);for(const id of ['avatarModal','registerModal'])$(id).inert=portraitBlocked;if(portraitBlocked!==was){if(portraitBlocked&&guideMode)dismissGuideCall();stopMotion();cameraPointer=null;pid=null;cameraInitialized=false;if(portraitBlocked)btn('rotateFullscreen').focus({preventScroll:true});else if(document.activeElement===btn('rotateFullscreen'))btn('fullscreen').focus({preventScroll:true});}resize();}
async function landscapeFullscreen(){if(!touchMode)return;try{if(!document.fullscreenElement){const el=document.documentElement;if(typeof el.requestFullscreen==='function')await el.requestFullscreen();else throw Error('Fullscreen unsupported');}const o=screen.orientation as ScreenOrientation&{lock?:(orientation:'landscape')=>Promise<void>};if(o?.lock)await o.lock('landscape');}catch{if(portraitBlocked)$('rotateHint').textContent='Putar HP secara manual. Aktifkan rotasi otomatis.';}finally{syncOrientation();}}
btn('fullscreen').onclick=()=>{if(document.fullscreenElement){void document.exitFullscreen().catch(()=>{});}else void landscapeFullscreen();};btn('rotateFullscreen').onclick=()=>void landscapeFullscreen();btn('cameraReset').onclick=()=>resetCamera();
window.addEventListener('resize',syncOrientation);window.addEventListener('orientationchange',syncOrientation);document.addEventListener('fullscreenchange',()=>{btn('fullscreen').setAttribute('aria-label',document.fullscreenElement?'Keluar layar penuh':'Layar penuh');syncOrientation();});
const ray=new THREE.Raycaster(),ndc=new THREE.Vector2();ray.layers.enable(1);const canvas=$<HTMLCanvasElement>('world');let cameraPointer:number|null=null,downX=0,downY=0,prevX=0,prevY=0,dragged=false;
// Assign a touch to one role at touch-down; crossing the centre never changes its role.
const touchInput=(e:PointerEvent)=>e.pointerType==='touch'||e.pointerType==='pen';
const menuOpen=()=>!!document.querySelector('.menu[open]');
const canLook=()=>sceneReady&&selected&&!departure&&!modal&&gateEncounter!=='clerk'&&(!encounter||guideMode)&&!portraitBlocked&&!introPlaying&&!paused&&!menuOpen();
const leadCooking=()=>buburLead&&!!buburMarket?.leadOrders().some(o=>o.stage==='cooking');
const canWalk=()=>!buburCookApproach&&!buburDelivery&&!leadCooking()&&sceneReady&&selected&&!modal&&!encounter&&!portraitBlocked&&!queueJoining&&!queueAuthorized&&!departure&&!introPlaying&&!paused&&!menuOpen()&&(sales.pending===null||escortManual);
canvas.addEventListener('pointerdown',e=>{
 if(e.button!==0)return;
 if(touchInput(e)){
  if(e.cancelable)e.preventDefault();
  const bounds=canvas.getBoundingClientRect();
  if(e.clientX<bounds.left+bounds.width*.5){if(canWalk())beginMove(e,canvas,true);return;}
 }
 if(!canLook()||cameraPointer!==null)return;
 cameraPointer=e.pointerId;downX=prevX=e.clientX;downY=prevY=e.clientY;dragged=false;canvas.setPointerCapture(e.pointerId);
});
canvas.addEventListener('pointermove',e=>{
 if(e.pointerId===pid){if(canWalk())jp(e);else resetMove();return;}
 if(e.pointerId!==cameraPointer||!canLook())return;
 if(touchInput(e)&&e.cancelable)e.preventDefault();
 const dx=e.clientX-prevX,dy=e.clientY-prevY;
 if(Math.hypot(e.clientX-downX,e.clientY-downY)>3)dragged=true;
 if(dragged){
  const sensitivity=lookFactor()*cameraPrefs.sensitivity;
  tutorial.event({type:'look',amount:Math.hypot(dx,dy)});
  cameraYaw-=dx*.005*sensitivity;
  cameraPitch=THREE.MathUtils.clamp(cameraPitch+dy*.0035*sensitivity,.045,.75);lookedAt=performance.now();
 }
 prevX=e.clientX;prevY=e.clientY;
});
canvas.addEventListener('pointerup',e=>{
 if(e.pointerId===pid){resetMove();return;}
 if(e.pointerId!==cameraPointer)return;cameraPointer=null;
 if(buburLead||touchInput(e)||dragged||modal||encounter||portraitBlocked)return;
 const bounds=canvas.getBoundingClientRect();ndc.set((e.clientX-bounds.left)/bounds.width*2-1,1-(e.clientY-bounds.top)/bounds.height*2);ray.setFromCamera(ndc,cam);for(const p of ['hajj','umrah'] as const){if(ray.intersectObject(guides[p].root,true).length){go(p);return;}}
});
const cancelCanvas=(e:PointerEvent)=>{if(e.pointerId===pid)resetMove();if(e.pointerId===cameraPointer)cameraPointer=null;};
canvas.addEventListener('pointercancel',cancelCanvas);canvas.addEventListener('lostpointercapture',cancelCanvas);
canvas.addEventListener('wheel',e=>{if(modal||gateEncounter==='clerk'||(encounter&&!guideMode))return;e.preventDefault();if(touchMode||e.ctrlKey||cameraPrefs.mode==='first')return;cameraRadius=THREE.MathUtils.clamp(cameraRadius+e.deltaY*.003,2.5,guideMode?10.6:5.2);lookedAt=performance.now();},{passive:false});
window.addEventListener('keydown',e=>{const k=e.key.toLowerCase();if((e.target as HTMLElement)?.closest('.minimalGameMenu')||document.querySelector('.menu[open]'))return;if(guideMode&&k==='e'&&!e.repeat&&!modal&&!encounter&&!portraitBlocked){e.preventDefault();currentGateAction()?.run?.();return;}if(!buburCookApproach&&!buburDelivery&&!leadCooking()&&!introPlaying&&!modal&&!encounter&&!queueJoining&&!queueAuthorized&&!departure&&!portraitBlocked&&['w','a','s','d','arrowup','arrowdown','arrowleft','arrowright'].includes(k)){e.preventDefault();keys.add(k);target=null;}});window.addEventListener('keyup',e=>keys.delete(e.key.toLowerCase()));window.addEventListener('blur',()=>{stopMotion();cameraPointer=null;});document.addEventListener('visibilitychange',()=>{paused=document.hidden;stopMotion();cameraPointer=null;if(guideMode&&document.hidden)dismissGuideCall();});window.addEventListener('pagehide',()=>{resetTouchControls();stopGuideVoice();});
let pid:number|null=null;const j=$('joystick');let moveTarget:HTMLElement|null=null,originX=0,originY=0,moveRadius=36;
const floating=document.createElement('div');floating.className='joy floatingMoveStick';floating.setAttribute('aria-hidden','true');floating.hidden=true;const floatingKnob=document.createElement('div');floating.append(floatingKnob);$('lobby').append(floating);
function beginMove(e:PointerEvent,owner:HTMLElement,free:boolean){
 if(!canWalk()||pid!==null)return;
 if(e.cancelable)e.preventDefault();pid=e.pointerId;moveTarget=owner;owner.setPointerCapture(e.pointerId);
 const b=j.getBoundingClientRect(),size=Math.max(84,Math.min(119,innerHeight*.27));
 moveRadius=free?size*.34:Math.max(22,b.width*.34);
 originX=free?e.clientX:b.left+b.width/2;originY=free?e.clientY:b.top+b.height/2;
 if(free){
  const bounds=$('lobby').getBoundingClientRect();floating.style.width=size+'px';floating.style.height=size+'px';
  floating.style.left=originX-bounds.left+'px';floating.style.top=originY-bounds.top+'px';floating.hidden=false;j.classList.add('floatingMoveActive');
 }
 jp(e);
}
function jp(e:PointerEvent){
 const dx=(e.clientX-originX)/moveRadius,dy=(e.clientY-originY)/moveRadius,length=Math.hypot(dx,dy),dead=.12;
 if(length<=dead)joy.set(0,0);else{const strength=Math.min(1,(length-dead)/(1-dead));joy.set(dx/length*strength,dy/length*strength);}
 const knob=floating.hidden?$('knob'):floatingKnob;
 knob.style.transform='translate(calc(-50% + '+joy.x*moveRadius*.82+'px),calc(-50% + '+joy.y*moveRadius*.82+'px))';target=null;
}
function resetMove(){
 const id=pid,owner=moveTarget;pid=null;moveTarget=null;joy.set(0,0);
 $('knob').style.transform='translate(-50%,-50%)';floatingKnob.style.transform='translate(-50%,-50%)';floating.hidden=true;j.classList.remove('floatingMoveActive');
 if(id!==null&&owner?.hasPointerCapture(id))owner.releasePointerCapture(id);
}
function resetTouchControls(){resetMove();const id=cameraPointer;cameraPointer=null;if(id!==null&&canvas.hasPointerCapture(id))canvas.releasePointerCapture(id);resetCameraStick();}
j.addEventListener('pointerdown',e=>{if(e.button===0)beginMove(e,j,false);});
j.addEventListener('pointermove',e=>{if(e.pointerId===pid){if(canWalk())jp(e);else resetMove();}});
function ju(e:PointerEvent){if(e.pointerId===pid)resetMove();}
j.addEventListener('pointerup',ju);j.addEventListener('pointercancel',ju);j.addEventListener('lostpointercapture',ju);
// One contextual interaction at a time, with the same range checks for touch, mouse and E.
type GateAction={id:'guide'|'queue'|'leave'|'clerk'|'door'|'souvenir'|SalesJob|`vendor-${number}`|`prospect-${number}`;title:string;label:string;line:string;point:THREE.Vector3;run?:()=>void};
let gatePrompt:HTMLElement|undefined,gatePromptTitle:HTMLElement|undefined,gatePromptLine:HTMLElement|undefined,gatePromptButton:HTMLButtonElement|undefined,gateQueueCancel:HTMLButtonElement|undefined;
const cameraStick=new THREE.Vector2();let cameraStickPointer:number|null=null;let gateCameraPad:HTMLElement|undefined;
function currentGateAction():GateAction|null{
 if(!guideMode||!sceneReady||!selected||modal||encounter||portraitBlocked||paused)return null;
 const p=gateGuide(avatar).slot,female=avatar==='female',pos=hero.root.position;
 if(departure)return null;
 if(buburLead&&buburMarket){
  const orders=buburMarket.leadOrders(),queue=buburMarket.leadQueue(),cartNear=Math.hypot(pos.x-BUBUR_LEAD_POINT.x,pos.z-BUBUR_LEAD_POINT.z)<=2.85;
  if(buburServingBatch){
   if(buburCookApproach||buburDelivery||orders.some(o=>o.stage==='cooking'))return null;
   const ready=orders.find(o=>o.stage==='ready-to-serve');
   if(ready)return {id:'bubur',title:'BUBUR SIAP',line:'Antarkan pesanan kepada '+ready.name,label:pos.distanceTo(ready.point)<=1.25?'BERIKAN BUBUR':'ANTAR BUBUR',point:ready.point.clone().add(new THREE.Vector3(0,1.5,0)),run:()=>{if(buburDelivery)return;stopMotion();buburDeliveryBlocked=false;if(buburMarket?.leadServe(ready.id,hero.root)){salesHud();return;}buburDelivery={id:ready.id,route:[],retry:0,elapsed:0,faceTime:0};salesHud();}};
   const pay=orders.find(o=>o.stage==='pay-ready');
   if(pay&&cartNear&&pos.distanceTo(pay.point)<=2.3)return {id:'bubur',title:pay.name.toUpperCase(),line:'Sudah selesai makan · siap membayar',label:'TERIMA BAYARAN',point:pay.point.clone().add(new THREE.Vector3(0,1.9,0)),run:()=>{if(buburMarket?.leadPay(pay.id,hero.root))settleMarketSales();}};
   const head=orders.find(o=>o.stage==='seated');
   if(!ready&&head&&cartNear)return {id:'bubur',title:'GEROBAK BUBUR',line:'Pesanan: '+head.name+' · '+head.portions+' porsi',label:'BUAT BUBUR',point:BUBUR_LEAD_POINT.clone(),run:()=>{stopMotion();buburCookApproach={id:head.id,route:[],retry:0,elapsed:0};salesHud();}};
   if(!(queue[0]?.stage==='queue'&&cartNear&&orders.length<BUBUR_BATCH))return null;
  }
  const walkIn=queue[0];if(walkIn?.stage==='queue'&&cartNear&&orders.length<BUBUR_BATCH)return {id:'bubur',title:walkIn.name.toUpperCase(),line:'Pesan '+walkIn.portions+' porsi bubur',label:'TERIMA PESANAN',point:walkIn.point.clone().add(new THREE.Vector3(0,1.9,0)),run:()=>{if(buburMarket?.leadAdmit(walkIn.id)){buburServingBatch=true;salesHud();}}};
  if(orders.length&&cartNear)return {id:'bubur',title:'GEROBAK BUBUR',line:orders.length+' pelanggan sudah memesan',label:'MULAI MELAYANI',point:BUBUR_LEAD_POINT.clone(),run:()=>{buburServingBatch=true;salesHud();}};
  const customer=buburMarket.prospects.filter(p=>buburMarket?.leadAvailable(p.id)&&!sales.rejected.includes(p.id)&&marketWalkable(p.actor.position.x,p.actor.position.z)).map(p=>({p,d:Math.hypot(pos.x-p.actor.position.x,pos.z-p.actor.position.z)})).filter(x=>x.d<=2.25).sort((a,b)=>a.d-b.d)[0]?.p;
  if(customer)return {id:`prospect-${customer.id}`,title:customer.name,line:'Calon pembeli bubur ayam',label:'TAWARKAN BUBUR',point:customer.actor.position.clone().add(new THREE.Vector3(0,1.95,0)),run:()=>offerProspect(customer)};
  if(sales.rejected.some(id=>id%4!==3)&&cartNear)return {id:'bubur',title:'GEROBAK BUBUR',line:'Perbaiki cara menawarkan dagangan',label:'COBA JUALAN LAGI',point:BUBUR_LEAD_POINT.clone(),run:()=>{sales.rejected=sales.rejected.filter(id=>id%4===3);saveSales(sales);salesHud();}};
  return null;
 }
 if(!registrationHall)return null;
 if(queueAuthorized){const point=registrationHall.clerk(female).position.clone();point.y=1.88;return {id:'clerk',title:'PETUGAS PENDAFTARAN',line:'Silakan, sekarang giliran Anda.',label:'DAFTAR',point,run:()=>greet(p)};}
 if(queueJoining){if(registrationHall.ahead(female)===0){const point=registrationHall.clerk(female).position.clone();point.y=1.88;return {id:'clerk',title:'GILIRAN ANDA',line:'Silakan lanjut mendaftar di loket.',label:'DAFTAR',point,run:beginQueueService};}const point=pos.clone();point.y=2.12;return {id:'leave',title:'ANTREAN',line:'Tunggu giliran Anda.',label:'BATALKAN ANTREAN',point,run:()=>{leaveRegistrationQueue();$('instruction').textContent='Antrean dibatalkan.';}};}
 if(buburMarket){
  if(sales.pending!==null&&!escortArrived&&!escortManual)return null;
  const owners=buburMarket.owners;
  for(const job of ['bubur','hijab','alfamart'] as const){
   if(buburLead&&job!=='bubur')continue;
   const owner=owners[job],point=job==='bubur'?BUBUR_POINT.clone():owner.position.clone().add(new THREE.Vector3(0,1.9,0));
   const near=job==='alfamart'?pos.distanceTo(escortDestination(job))<1.6:Math.hypot(pos.x-point.x,pos.z-point.z)<=(job==='bubur'?2.7:2.4);
   if(inSalesShop(job,pos)&&near)return {id:job,title:job==='bubur'?salesNames[job]:ownerNames[job],line:sales.job===job&&sales.pending!==null?'Laporkan pembeli yang kamu antar.':sales.job===job&&sales.accepted.length>=SALES_TARGET?'Target tercapai! Ambil hadiah.':'Mau membantu menjual produk?',label:job==='alfamart'?'AKSI':sales.job===job&&sales.pending!==null?'LAPOR PEMBELI':sales.job===job&&sales.accepted.length>=SALES_TARGET?'AMBIL HADIAH':job==='hijab'?'BICARA KASIR':'BICARA PEMILIK',point,run:()=>talkOwner(job)};
  }
  for(const [index,npc] of buburMarket.talkers.entries()){
   if(npc.actor.position.distanceTo(pos)>1.95)continue;
   return {id:`vendor-${index}`,title:npc.name,line:npc.line,label:'AKSI',point:npc.actor.position.clone().add(new THREE.Vector3(0,1.95,0)),run:()=>openSales(npc.name,(say,button,close)=>{say(npc.line);button('Terima kasih',close,true);},npc.actor)};
  }
  if(sales.job&&sales.serving===null&&sales.pending===null&&!sales.claimed&&sales.accepted.length<SALES_TARGET){
   const p=buburMarket.prospects.filter(p=>!sales.accepted.includes(p.id)&&!sales.rejected.includes(p.id)&&marketWalkable(p.actor.position.x,p.actor.position.z)).map(p=>({p,d:Math.hypot(pos.x-p.actor.position.x,pos.z-p.actor.position.z)})).filter(x=>x.d<=2.25).sort((a,b)=>a.d-b.d)[0]?.p;
   if(p)return {id:`prospect-${p.id}`,title:p.name,line:'Calon pembeli · tawarkan '+salesNames[sales.job],label:sales.job==='alfamart'?'AKSI':'TAWARKAN',point:p.actor.position.clone().add(new THREE.Vector3(0,1.95,0)),run:()=>offerProspect(p)};
  }
 }
 if(buburLead)return null;
 const g=placements[p],q=new THREE.Vector3(female?4.15:-4.15,0,5.34);
 const dg=Math.hypot(pos.x-g.x,pos.z-g.z),dq=Math.hypot(pos.x-q.x,pos.z-q.z);
 if(Math.abs(pos.x)<1.75&&pos.z>-2.55&&pos.z<-.15&&sales.pending===null&&sales.serving===null){const point=new THREE.Vector3(GATE_SOUVENIR_POINT.x,GATE_SOUVENIR_POINT.y,GATE_SOUVENIR_POINT.z);return {id:'souvenir',title:'23 OLEH-OLEH KELULUSAN',line:'Lihat hadiah sebelum mendaftar.',label:'LIHAT OLEH-OLEH',point,run:()=>openSales('Oleh-oleh HAJJI.DIGITAL',(say,button,close)=>{say('Bonus untuk peserta yang menyelesaikan 12 level. Pameran ini hanya pratinjau.');const titles=gateSouvenirTitles();for(let i=0;i<titles.length;i+=5)say(titles.slice(i,i+5).join(' · '),'system');say('Materi yang belum tersedia menyusul. Komisi hanya dari pembayaran referral terverifikasi.');button('Mulai antrean',()=>{close();registrationAction();},true);button('Kembali',close);})};}
 if(dg<=2.1&&dg<=dq){const point=g.clone();point.y=2.12;return {id:'guide',title:gateGuide(avatar).name,line:'Assalamualaikum! Mau tahu tentang HAJJI.DIGITAL?',label:'BICARA',point,run:()=>greet(p)};}
 if(dq<=2.35){q.y=2.18;return {id:'queue',title:female?'LOKET PEREMPUAN':'LOKET LAKI-LAKI',line:'Silakan ikut barisan dari sini.',label:'MASUK ANTREAN',point:q,run:registrationAction};}
 return null;
}
function paintGateAction(a:GateAction|null){
 if(!gatePrompt||!gatePromptTitle||!gatePromptLine||!gatePromptButton)return;
 if(!a){gatePrompt.hidden=true;delete document.documentElement.dataset.gateAction;return;}
 document.documentElement.dataset.gateAction=a.id;
 const pt=a.point.clone(),v=pt.clone().applyMatrix4(cam.matrixWorldInverse);pt.project(cam);
 const offscreen=v.z>=-cam.near||pt.z< -1||pt.z>1||Math.abs(pt.x)>1||Math.abs(pt.y)>1;if(offscreen&&a.id!=='door'&&a.id!=='clerk'&&a.id!=='leave'&&a.id!=='bubur'&&a.id!=='hijab'&&a.id!=='alfamart'){gatePrompt.hidden=true;return;}
 if(gatePrompt.dataset.action!==a.id||gatePromptButton.textContent!==a.label||gatePromptLine.textContent!==a.line){gatePrompt.dataset.action=a.id;gatePromptTitle.textContent=a.title;gatePromptLine.textContent=a.line;gatePromptButton.textContent=a.label;gatePromptButton.hidden=!a.run;}
 gatePrompt.hidden=false;
 const rect=canvas.getBoundingClientRect(),x=rect.left+(pt.x*.5+.5)*rect.width,y=rect.top+(.5-pt.y*.5)*rect.height,w=gatePrompt.offsetWidth,h=gatePrompt.offsetHeight;
 const left=offscreen?Math.round((innerWidth-w)/2):Math.max(10,Math.min(innerWidth-w-10,x-w/2)),top=offscreen?76:Math.max(68,Math.min(innerHeight-h-12,y-h-12));
 gatePrompt.style.left=Math.round(left)+'px';gatePrompt.style.top=Math.round(top)+'px';gatePrompt.style.setProperty('--gate-tail',Math.round(Math.max(15,Math.min(w-15,x-left)))+'px');
 gatePrompt.classList.toggle('detached',offscreen||Math.abs(top-(y-h-12))>20);
}
function resetCameraStick(){cameraStickPointer=null;cameraStick.set(0,0);const knob=gateCameraPad?.firstElementChild as HTMLElement|undefined;if(knob&&!gateCameraPad?.classList.contains('swipeLookHint'))knob.style.transform='translate(-50%,-50%)';}
function mountGateControls(){
 const pad=document.createElement('div');pad.className='gateCameraPad joy';pad.setAttribute('aria-label','Joystick kamera');pad.title='Geser untuk memutar kamera';pad.append(document.createElement('div'));document.querySelector('.bottom')!.append(pad);gateCameraPad=pad;if(touchMode){pad.classList.add('swipeLookHint');pad.setAttribute('aria-hidden','true');pad.title='';pad.replaceChildren();const mark=document.createElement('span');mark.textContent='↔';pad.append(mark);const note=document.createElement('small');note.textContent='KAMERA';pad.append(note);}
 function move(e:PointerEvent){const b=pad.getBoundingClientRect();cameraStick.set((e.clientX-b.left-b.width/2)/(b.width*.34),(e.clientY-b.top-b.height/2)/(b.height*.34));if(cameraStick.length()>1)cameraStick.normalize();(pad.firstElementChild as HTMLElement).style.transform='translate(calc(-50% + '+cameraStick.x*b.width*.28+'px),calc(-50% + '+cameraStick.y*b.height*.28+'px))';}
 pad.addEventListener('pointerdown',e=>{if(touchMode||!selected||modal||gateEncounter==='clerk'||portraitBlocked||cameraStickPointer!==null||e.button!==0)return;e.preventDefault();cameraStickPointer=e.pointerId;pad.setPointerCapture(e.pointerId);move(e);});
 pad.addEventListener('pointermove',e=>{if(e.pointerId===cameraStickPointer)move(e);});
 const release=(e:PointerEvent)=>{if(e.pointerId===cameraStickPointer)resetCameraStick();};
 pad.addEventListener('pointerup',release);pad.addEventListener('pointercancel',release);pad.addEventListener('lostpointercapture',release);
 window.addEventListener('blur',resetCameraStick);document.addEventListener('visibilitychange',resetCameraStick);window.addEventListener('orientationchange',resetTouchControls);
 const prompt=document.createElement('section');prompt.className='gateContextPrompt';prompt.hidden=true;
 const title=document.createElement('strong'),line=document.createElement('p'),row=document.createElement('div'),action=document.createElement('button');
 row.className='gateContextActions';action.type='button';
 action.onclick=()=>{const a=currentGateAction();if(a&&a.id===prompt.dataset.action)a.run?.();};
 row.append(action);prompt.append(title,line,row);$('lobby').append(prompt);
 gatePrompt=prompt;gatePromptTitle=title;gatePromptLine=line;gatePromptButton=action;
 const cancel=document.createElement('button');cancel.type='button';cancel.textContent='Batalkan antrean';cancel.hidden=true;cancel.onclick=()=>{if(!queueJoining&&!queueAuthorized)return;leaveRegistrationQueue();document.querySelector<HTMLDetailsElement>('.menu')!.open=false;$('instruction').textContent='Antrean dibatalkan. Silakan lanjut menjelajah.';};document.querySelector('.menu nav')!.append(cancel);gateQueueCancel=cancel;
}
const legacyWalkable=(x:number,z:number)=>canWalkOnPlaza(x,z,LEGACY_PLAZA,legacyPlazaSolids);
let lastBodyContact=-Infinity;
function frame(now:number){
 requestAnimationFrame(frame);const dt=Math.min(.05,last?(now-last)/1000:0);last=now;if(paused||document.querySelector('.menu[open]')||document.hidden||(portraitBlocked&&(!entranceMode||entranceFramePresented))||introPlaying||budget.lost()){videotron?.draw(cam,false);return;}tutorial.paint();
 if(pid!==null&&!canWalk())resetMove();if(cameraPointer!==null&&!canLook()){const id=cameraPointer;cameraPointer=null;if(canvas.hasPointerCapture(id))canvas.releasePointerCapture(id);}
 if(guideMode&&gateCameraPad){gateCameraPad.hidden=!selected||modal||!!departure||portraitBlocked||gateEncounter==='clerk';if(modal||departure||portraitBlocked||gateEncounter==='clerk')resetCameraStick();if(cameraStick.lengthSq()>.006){cameraYaw-=cameraStick.x*dt*2.15*lookFactor()*cameraPrefs.sensitivity;cameraPitch=THREE.MathUtils.clamp(cameraPitch+cameraStick.y*dt*1.35*lookFactor()*cameraPrefs.sensitivity,.045,.75);lookedAt=now;tutorial.event({type:'look',amount:cameraStick.length()*dt*90});}}
 const pos=hero.root.position;let dx=0,dz=0;let automatic=false;
 if(selected&&!modal&&!encounter&&!queueAuthorized&&!leadCooking()){
  if(buburCookApproach&&buburMarket){
   const cook=buburCookApproach,goal=BUBUR_COOK_POINT;
   automatic=true;cook.elapsed+=dt;cook.retry=Math.max(0,cook.retry-dt);
   const order=buburMarket.leadStatus(cook.id);
   if(!order||order.stage!=='seated'){buburCookApproach=null;stopMotion();}
   else if(pos.distanceTo(goal)<=.12){
    stopMotion();
    heading=BUBUR_COOK_YAW;hero.root.rotation.y=heading;
    buburCookApproach=null;
    if(buburMarket.leadCook(cook.id,hero.root))salesHud();
   }else if(cook.elapsed>12){
    buburCookApproach=null;stopMotion();$('instruction').textContent='Jalan ke panci terhalang · dekati gerobak dan coba lagi';
   }else{
    if(cook.retry===0){
     const bodies=humanBodies(s,hero.root);
     const clear=(x:number,z:number)=>marketWalkable(x,z,.32)&&bodies.every(body=>Math.hypot(x-body.x,z-body.z)>=.32+(body.radius??.32));
     cook.route=planMarketRoute(pos,goal,clear);cook.retry=.8;
    }
    while(cook.route[0]&&pos.distanceTo(cook.route[0])<.10)cook.route.shift();
    const next=cook.route[0];if(next){dx=next.x-pos.x;dz=next.z-pos.z;}
   }
  }
  else if(buburDelivery&&buburMarket){
   const delivery=buburDelivery,order=buburMarket.leadStatus(delivery.id);
   if(!order||order.stage!=='ready-to-serve'){buburDelivery=null;stopMotion();}
   else{
    automatic=true;delivery.elapsed+=dt;delivery.retry=Math.max(0,delivery.retry-dt);
    const dist=pos.distanceTo(order.point);
    if(dist<=1.15){
     velocity.set(0,0);heading+=deltaAngle(heading,Math.atan2(order.point.x-pos.x,order.point.z-pos.z))*(1-Math.exp(-dt*15));
     delivery.faceTime+=dt;
     if(delivery.faceTime>=.42){
      if(buburMarket.leadServe(delivery.id,hero.root)){buburDelivery=null;buburDeliveryBlocked=false;stopMotion();salesHud();}
      else{buburDelivery=null;buburDeliveryBlocked=true;stopMotion();}
     }
    }else{
     delivery.faceTime=0;
     if(delivery.retry===0){
      const bodies=humanBodies(s,hero.root),clear=(x:number,z:number)=>marketWalkable(x,z,.32)&&bodies.every(body=>Math.hypot(x-body.x,z-body.z)>=.33+(body.radius??.32));
      const candidates=Array.from({length:12},(_,i)=>new THREE.Vector3(order.point.x+Math.cos(i*Math.PI/6)*1.02,0,order.point.z+Math.sin(i*Math.PI/6)*1.02)).filter(q=>clear(q.x,q.z)).sort((a,b)=>a.distanceToSquared(pos)-b.distanceToSquared(pos));
      const goal=candidates[0];delivery.route=goal?planMarketRoute(pos,goal,clear):[];delivery.retry=.9;
     }
     while(delivery.route[0]&&pos.distanceTo(delivery.route[0])<.15)delivery.route.shift();
     const next=delivery.route[0];if(next){dx=next.x-pos.x;dz=next.z-pos.z;}
     if(delivery.elapsed>12){buburDelivery=null;buburDeliveryBlocked=true;stopMotion();dx=dz=0;}
    }
   }
  }
  else if(departure){
   const d=departure,goal=new THREE.Vector3(d.side*6,0,-7.15);automatic=true;
   if(d.overlay){d.fade+=dt;if(d.fade>=.65&&!d.navigated){d.navigated=true;location.assign(d.href);}}
   else if(pos.distanceTo(goal)<.13){
    stopMotion();$('instruction').textContent='Memasuki distrik · selamat datang';
    const overlay=document.createElement('div');overlay.setAttribute('aria-label','Memasuki distrik');overlay.style.cssText='position:fixed;inset:0;z-index:9999;background:#102a23;opacity:0;transition:opacity .5s ease;pointer-events:all;display:grid;place-items:center;color:#f7dfa0;font:600 18px system-ui';overlay.textContent='Selamat datang di HAJJI.DIGITAL';document.body.append(overlay);d.overlay=overlay;requestAnimationFrame(()=>{if(departure===d)overlay.style.opacity='1';});
   }else{
    d.retry=Math.max(0,d.retry-dt);
    if(!d.route.length&&d.retry===0){
     const bodies=humanBodies(s,hero.root),start=pos.clone();
     d.route=planMarketRoute(start,goal,(x,z)=>marketWalkable(x,z,.36)&&bodyClear(start,{x,z},bodies,.36));
     if(!d.route.length)d.route=planMarketRoute(start,goal);
     d.retry=.8;d.stall=0;d.best=Infinity;
    }
    const waypoint=d.route[0];
    if(waypoint){const distance=pos.distanceTo(waypoint);if(distance<.11){d.route.shift();d.stall=0;d.best=Infinity;}else{
     dx=waypoint.x-pos.x;dz=waypoint.z-pos.z;
     if(distance<d.best-.025){d.best=distance;d.stall=0;}else d.stall+=dt;
     if(d.stall>1.4){d.route=[];d.retry=0;d.best=Infinity;d.stall=0;dx=dz=0;}
    }}
    $('instruction').textContent=d.route.length?'Tiket aktif · menuju pintu keberangkatan':'Menunggu jalan kosong menuju pintu';
   }
  }
  else if(queueJoining&&registrationHall){
   automatic=true;const female=avatar==='female',q=registrationHall.playerSlot(female),side=female?1:-1;
   if(registrationHall.ahead(female)===0){
    queueTurnElapsed+=dt;queueTurnRetry=Math.max(0,queueTurnRetry-dt);
    // The service turn is authoritative; a blocked animation must not strand a registrant.
    if(pos.distanceTo(q)<.22||queueTurnElapsed>=6){beginQueueService();}
    else{
     if(queueTurnRetry===0){
      const bodies=humanBodies(s,hero.root),origin=pos.clone();
      queueTurnRoute=planMarketRoute(origin,q,(x,z)=>marketWalkable(x,z,.32)&&bodyClear(origin,{x,z},bodies,.32));
      queueTurnRetry=1.2;
     }
     while(queueTurnRoute[0]&&pos.distanceTo(queueTurnRoute[0])<.16)queueTurnRoute.shift();
     const dest=queueTurnRoute[0];if(dest){dx=dest.x-pos.x;dz=dest.z-pos.z;}
    }
   }else{
    const points=[new THREE.Vector3(side*2.25,0,5.35),new THREE.Vector3(q.x,0,5.35),q];const dest=points[Math.min(queueStage,2)]!;
    dx=dest.x-pos.x;dz=dest.z-pos.z;if(Math.hypot(dx,dz)<.15){if(queueStage<2)queueStage++;dx=dz=0;}
   }
  }
  else if(sales.pending!==null&&sales.job&&buburMarket&&!escortManual){
   automatic=true;const dest=escortDestination(sales.job);
   if(!escortRoute){escortRoute=planEscortRoute(pos,sales.job);if(!escortRoute.length&&pos.distanceTo(dest)>.3)escortManual=true;}
   if(escortRoute.length){const next=escortRoute[0]!;const d=pos.distanceTo(next);if(d<.18){escortRoute.shift();escortStall=0;escortLastDistance=Infinity;}else{dx=next.x-pos.x;dz=next.z-pos.z;if(d<escortLastDistance-.025){escortStall=0;escortLastDistance=d;}else escortStall+=dt;if(escortStall>3){escortManual=true;dx=dz=0;}}}
   else if(!escortManual&&pos.distanceTo(dest)<.45&&buburMarket.escortReady(sales.pending,pos)&&(sales.job!=='hijab'||insideHijab(buburMarket.prospects[sales.pending]!.actor.position.x,buburMarket.prospects[sales.pending]!.actor.position.z))){if(!escortArrived){escortArrived=true;stopMotion();talkOwner(sales.job);}}
  }
  else if(target){automatic=true;const t=placements[target];dx=t.x-pos.x;dz=t.z+.96-pos.z;if(Math.hypot(dx,dz)<.10){greet(target);dx=dz=0;}}
  else{const side=joy.x+Number(keys.has('d')||keys.has('arrowright'))-Number(keys.has('a')||keys.has('arrowleft')),forward=-joy.y+Number(keys.has('w')||keys.has('arrowup'))-Number(keys.has('s')||keys.has('arrowdown'));dx=-Math.cos(cameraYaw)*side+Math.sin(cameraYaw)*forward;dz=Math.sin(cameraYaw)*side+Math.cos(cameraYaw)*forward;}
 }
 const n=Math.hypot(dx,dz),speed=(sales.pending!==null&&!escortManual?2.05:2.6)*walkFactor(automatic);const wish=n>.015?new THREE.Vector2(dx/n,dz/n).multiplyScalar(speed*Math.min(1,automatic?n*3:n)):new THREE.Vector2();velocity.lerp(wish,1-Math.exp(-dt*(n>.015?10:14)));
 if(modal||encounter||queueAuthorized||leadCooking())velocity.set(0,0);
 let moving=false;
 if(velocity.length()>.055){
  const next={x:pos.x+velocity.x*dt,z:pos.z+velocity.y*dt};
  const walkable=guideMode?marketWalkable:legacyWalkable;
  const bodies=humanBodies(s);
  const step=sweepGround(pos,next,bodies,walkable);
  if(step.hit&&!bodyClear(pos,next,bodies)&&now-lastBodyContact>550){
   lobbySound.impact();lastBodyContact=now;
  }
  const movedX=step.x-pos.x,movedZ=step.z-pos.z,moved=Math.hypot(movedX,movedZ);
  moving=moved>.001;
  if(step.hit&&Math.abs(movedX)<.001)velocity.x=0;
  if(step.hit&&Math.abs(movedZ)<.001)velocity.y=0;
  if(moving){
   lobbySound.walk(moved);tutorial.event({type:'walk',amount:moved});
   pos.x=step.x;pos.z=step.z;
   const desired=Math.atan2(movedX,movedZ);
   heading+=deltaAngle(heading,desired)*(1-Math.exp(-dt*13));walkPhase+=moved*3.65;
  }
 }
 if(!guideMode&&selected&&!modal&&!encounter){for(const p of ['hajj','umrah'] as const){const d=Math.hypot(pos.x-placements[p].x,pos.z-placements[p].z);if(d<1.05){greet(p);break;}}}
 if(encounter&&encounterProgram){const t=gateEncounter==='clerk'?(registrationHall?.clerk(avatar==='female').position??placements[encounterProgram]):placements[encounterProgram];heading+=deltaAngle(heading,Math.atan2(t.x-pos.x,t.z-pos.z))*(1-Math.exp(-dt*9));}
 hero.root.rotation.y=heading;
 hero.legs.forEach((g,i)=>{g.rotation.x=THREE.MathUtils.lerp(g.rotation.x,moving?Math.sin(walkPhase+i*Math.PI)*.43:0,1-Math.exp(-dt*17));});hero.arms.forEach((g,i)=>{g.rotation.x=THREE.MathUtils.lerp(g.rotation.x,moving?Math.sin(walkPhase+i*Math.PI+Math.PI)*.28:0,1-Math.exp(-dt*17));});
 // Free exploration orbit stays untouched; only the seated clerk has a temporary cinematic shot.
 if((buburCookApproach&&moving||buburDelivery&&moving||leadCooking()||departure&&moving||(!guideMode||sales.pending!==null&&automatic&&moving)&&(encounter||automatic&&now-lookedAt>1800||!moving&&now-lookedAt>3500&&!modal))&&cameraPointer===null){cameraYaw+=deltaAngle(cameraYaw,heading)*(1-Math.exp(-dt*(encounter?4:2.6)));}
 const narrow=cam.aspect<.85;const fx=Math.sin(cameraYaw),fz=Math.cos(cameraYaw),rx=-Math.cos(cameraYaw),rz=Math.sin(cameraYaw);const shopInterior=guideMode&&insideMarketShop(pos.x,pos.z),firstPerson=!departure&&cameraPrefs.mode==='first',radius=(shopInterior&&cameraPrefs.indoor?Math.min(cameraRadius,2.85):cameraPrefs.mode==='near'?Math.min(cameraRadius,3.5):cameraRadius)+(narrow?.35:touchMode?.12:0);const pivot=new THREE.Vector3(pos.x,1.32,pos.z);
 const cameraGoal=pivot.clone().add(new THREE.Vector3(-fx*Math.cos(cameraPitch)*radius+rx*.34,Math.sin(cameraPitch)*radius+.12,-fz*Math.cos(cameraPitch)*radius+rz*.34));
 cameraGoal.y=Math.max(1.5,cameraGoal.y);
 keepMarketCameraClear(pivot,cameraGoal,guideMode);
 const plazaView=guideMode&&!shopInterior?Math.min(1.25,cameraGoal.distanceTo(pivot)*.13):0;
 const look=pivot.clone().add(new THREE.Vector3(fx*.82+rx*.34,.13+plazaView,fz*.82+rz*.34));
 if(firstPerson){const eye=avatar==='female'?1.50:1.60;cameraGoal.set(pos.x,eye,pos.z);look.set(pos.x+fx*5,eye-Math.tan(cameraPitch-.19)*5,pos.z+fz*5);}
 const clerk=gateEncounter==='clerk'?registrationHall?.clerk(avatar==='female'):undefined;
 if(clerk){
  // First-person at the participant's eye line, facing the seated clerk across the ledger.
  // The slight downward gaze keeps the paperwork on the counter in the same shot.
  const eyeHeight=avatar==='female'?1.50:1.60;
  const eyePoint=queueDeskCamera??pos;cameraGoal.set(eyePoint.x,eyeHeight,eyePoint.z+.10);
  look.copy(clerk.position).add(new THREE.Vector3(0,1.49,.08));
  look.lerp(gateDeskPoint(),.27);
 }
 const normalFov=guideMode?(touchMode?65:cam.aspect<.85?69:64):(touchMode?57:cam.aspect<.85?66:60);
 const targetFov=clerk?(cam.aspect<1.2?62:58):normalFov;
 // On short landscape screens reserve the right side for the complete invoice.
 // Lens shift preserves the player's eye position and gaze direction.
 const billVisible=!!clerk&&innerHeight<=650&&innerWidth>=600&&innerWidth<=1200&&!!document.querySelector('.gateClerkDialogue[data-line=bill]');
 const targetFilm=billVisible?.64*cam.getFilmWidth()*Math.tan(THREE.MathUtils.degToRad(targetFov*.5))*cam.aspect:0;
 const blend=1-Math.exp(-dt*6);
 const nextFov=Math.abs(cam.fov-targetFov)>.02?THREE.MathUtils.lerp(cam.fov,targetFov,blend):targetFov;
 const nextFilm=Math.abs(cam.filmOffset-targetFilm)>.02?THREE.MathUtils.lerp(cam.filmOffset,targetFilm,blend):targetFilm;
 if(nextFov!==cam.fov||nextFilm!==cam.filmOffset){cam.fov=nextFov;cam.filmOffset=nextFilm;cam.updateProjectionMatrix();}
 document.documentElement.dataset.alfamartInside=String(insideAlfamart(pos.x,pos.z));
 document.documentElement.dataset.gateCamera=clerk?'clerk':firstPerson?'first-person':shopInterior?'shop':cameraPrefs.mode;
 if(!cameraInitialized){cam.position.copy(cameraGoal);cameraFocus.copy(look);cameraInitialized=true;}else{const ease=1-Math.exp(-dt*(clerk?5.5:8));cam.position.lerp(cameraGoal,ease);cameraFocus.lerp(look,guideMode?ease:1-Math.exp(-dt*12));}
 if(!clerk&&!firstPerson)keepMarketCameraClear(pivot,cam.position,guideMode);
 cam.lookAt(cameraFocus);cam.updateMatrixWorld();
 hero.root.visible=!clerk&&!firstPerson;
 const activeSlot=!buburLead&&guideMode&&selected&&!modal&&!encounter&&!queueJoining&&!queueAuthorized&&!departure&&!guideIntroduced?gateGuide(avatar).slot:null;
 if(activeSlot){
  callClock+=dt;
  const cycle=Math.floor(callClock/CALL_PERIOD);
  if(cycle!==callCycle){callCycle=cycle;if(cycle%2===0)speakGuide(guideLines[avatar][cycle%3]);}
 }else if(guideMode){dismissGuideCall();}
 let showCallBubble=false;
 if(!buburLead)for(const p of ['hajj','umrah'] as const){
  const actor=guides[p],d=Math.hypot(pos.x-placements[p].x,pos.z-placements[p].z),calling=activeSlot===p;
  if(d<3.5||calling){const facing=Math.atan2(pos.x-placements[p].x,pos.z-placements[p].z);actor.root.rotation.y+=deltaAngle(actor.root.rotation.y,facing)*(1-Math.exp(-dt*4));}
  if(guideMode){
   const phase=(callClock%CALL_PERIOD)/CALL_PERIOD;
   if(calling)actor.root.userData.campPose={clip:Clip.GUIDE_WAVE,phase:reduceGuideMotion.matches ? .34 : phase};
   else delete actor.root.userData.campPose;
   const ring=guideRings[p];
   if(ring){
    const pulse=calling&&!reduceGuideMotion.matches?(.5+.5*Math.sin(callClock*3.4)):0;
    ring.material.opacity=calling ? .82+.16*pulse : activeSlot ? .25 : .60;
    ring.material.color.setHex(calling?0xffd36d:0xd4bb83);
    ring.scale.setScalar(calling?1.02+.08*pulse:1);
   }
  }
  const pt=placements[p].clone();pt.y=1.98;pt.project(cam);
  const el=$(p==='hajj'?'hajjLabel':'umrahLabel');
  el.style.left=(pt.x*.5+.5)*100+'%';el.style.top=(.5-pt.y*.5)*100+'%';
  const offscreen=pt.z>1||pt.z< -1||Math.abs(pt.x)>.94||Math.abs(pt.y)>.92;
  el.hidden=offscreen||!!encounterProgram&&encounter;
  if(guideMode){
   el.classList.toggle('guideIsCalling',calling);el.classList.toggle('guideIsPassive',!!activeSlot&&!calling);
   const title=(p==='hajj'?'PAK HUSEN':'BU SALMA')+(calling?' · MARI KE SINI':' · PEMANDU');
   if(el.textContent!==title)el.textContent=title;
   if(calling&&!offscreen&&callClock%CALL_PERIOD<CALL_SHOW){
    const bubble=$('bubble'),line=guideLines[avatar][Math.max(0,callCycle)%3];
    $('speaker').textContent=gateGuide(avatar).name;$('speech').textContent=line;
    const anchor=placements[p].clone();anchor.y=2.30;anchor.project(cam);
    bubble.style.left=THREE.MathUtils.clamp((anchor.x*.5+.5)*100,20,80)+'%';
    bubble.style.top=THREE.MathUtils.clamp((.5-anchor.y*.5)*100,14,73)+'%';
    showCallBubble=true;
   }
  }else if(encounter&&encounterProgram===p){
   const bubble=$('bubble');bubble.style.left=THREE.MathUtils.clamp((pt.x*.5+.5)*100,23,77)+'%';bubble.style.top=THREE.MathUtils.clamp((.5-pt.y*.5)*100,22,69)+'%';
  }
 }

 if(guideMode){const a=currentGateAction();$('bubble').hidden=!showCallBubble||a?.id==='guide';paintGateAction(a);}
 registrationHall?.update(dt,pos);if(sales.pending!==null&&sales.job&&buburMarket&&!buburMarket.hasEscort(sales.pending)){if(sales.job==='alfamart')escortManual=true;buburMarket.startEscort(sales.pending,pos);}buburMarket?.update(dt,salesHold,pos,buburLead&&selected&&!modal&&!encounter&&!portraitBlocked);settleMarketSales();paintMarketSpeech();if(sales.job&&!modal&&!encounter&&!queueJoining&&!queueAuthorized&&!departure)salesHud();
 if(guideMode){if(gateQueueCancel)gateQueueCancel.hidden=!(queueJoining||queueAuthorized);const ahead=registrationHall?.ahead(avatar==='female');if(queueJoining&&ahead!==null&&ahead!==undefined){$('instruction').textContent=ahead===0?'Giliran Anda · menuju loket':'Antrean · '+ahead+' orang di depan';}document.documentElement.dataset.playerQueue=departure?'departing':gateEncounter==='clerk'?'serving':queueAuthorized?'ready':queueJoining?String(ahead):'idle';}
 if(registrationHall){const stats=registrationHall.stats();document.documentElement.dataset.registrationQueue=stats.male+':'+stats.female;document.documentElement.dataset.registrationNpcCycles=String(stats.completed);}
 updateHumanActors(s,dt,!!registrationHall||!modal&&!encounter&&selected,cam);budget.draw(now,s,cam,modal);videotron?.draw(cam,!modal&&!portraitBlocked&&!budget.lost());
 // Present the character picker only after the first rendered registration scene has been painted.
 if(entranceMode&&!entranceFramePresented){entranceFramePresented=true;requestAnimationFrame(()=>{if(!sceneReady||budget.lost()){entranceFramePresented=false;return;}document.documentElement.dataset.gateWorldReady='true';$('avatarModal').hidden=false;$('lobby').inert=false;document.documentElement.classList.remove('gatePreparing');document.documentElement.dataset.guideReady='true';if(portraitBlocked)btn('rotateFullscreen').focus({preventScroll:true});else btn(readSetup()?.avatar??'male').focus({preventScroll:true});});}
}
if(!buburLead)mountPwa();mountComfort($('comfortIntro'),{intro:true});mountComfort(document.querySelector<HTMLElement>('.menu nav')!);mountGraphics(document.querySelector<HTMLElement>('.menu nav')!);window.addEventListener('umroh-comfort-change',()=>{stopMotion();pid=null;cameraPointer=null;});
const tutorial=installSmartTutorial({kind:'lobby',host:document.querySelector<HTMLElement>('.headerRight')!,blocked:()=>introPlaying||portraitBlocked||modal||encounter,ready:()=>selected&&sceneReady});
if(touchMode){
 $('movementHint').textContent='';
 // Prevent browser pinch/double-tap zoom on the gameplay surface, not on forms or payment dialogs.
 const surface=$('lobby');
 const isGameGesture=(e:Event)=>{const el=e.target;return el instanceof Element&&!el.closest('dialog,input,textarea,select,.gateClerkDialogue,.gateGuideDialogue,.menu');};
 surface.addEventListener('touchmove',e=>{if(e.touches.length>1&&isGameGesture(e)&&e.cancelable)e.preventDefault();},{passive:false});
 for(const type of ['gesturestart','gesturechange'])surface.addEventListener(type,e=>{if(isGameGesture(e)&&e.cancelable)e.preventDefault();},{passive:false});
 surface.addEventListener('dblclick',e=>{if(isGameGesture(e)&&e.cancelable)e.preventDefault();});
 window.addEventListener('blur',()=>{stopMotion();pid=null;cameraPointer=null;resetCameraStick();});
 document.addEventListener('visibilitychange',()=>{if(document.hidden){stopMotion();pid=null;cameraPointer=null;resetCameraStick();}});
 }syncOrientation();try{build();}catch(error){if(entranceMode)throw error;sceneReady=false;$('joystick').hidden=true;$('cameraReset').hidden=true;$('hajjLabel').hidden=true;$('umrahLabel').hidden=true;$('movementHint').textContent='Pilih Haji atau Umroh.';}
installMissionMap({host:$('previewMap'),get:()=>({program:chosenProgram,save:readCore(chosenProgram)}),blocked:()=>portraitBlocked,keyboard:false,onChange:open=>{if(open){stopMotion();cameraPointer=null;pid=null;}tutorial.paint();}});
if(slug)$('partner').hidden=false;for(const a of document.querySelectorAll<HTMLAnchorElement>('.menu nav a'))a.href=tenantUrl(a.getAttribute('href')!);if(!buburLead){bootTenant();void loadSettings();}for(const a of document.querySelectorAll<HTMLAnchorElement>('.accountLink')){a.href=tenantUrl('./account.html');if(accountId())a.textContent='Akun saya';}

if(!gateMode&&!guideMode){$('avatarModal').hidden=false;mountCinematicIntro({canReplay:()=>!modal&&!encounter&&!portraitBlocked,onChange:playing=>{introPlaying=playing;stopMotion();cameraPointer=null;pid=null;target=null;lobbySound.setPaused(portraitBlocked||playing);tutorial.paint();if(!playing){syncOrientation();if(portraitBlocked)btn('rotateFullscreen').focus({preventScroll:true});else if(modal)btn('male').focus({preventScroll:true});}}});}

if(gateMode){$('avatarModal').hidden=true;$('cinematicIntro').remove();document.documentElement.dataset.entranceReady='true';}
if(guideMode){
 $('bubble').classList.add('guideCallBubble');
 // Keep projected guide anchors for interaction, but remove their floating nameplates from the registration HUD.
 for(const id of ['hajjLabel','umrahLabel']){const tag=$(id);tag.style.setProperty('opacity','0','important');tag.style.pointerEvents='none';tag.setAttribute('aria-hidden','true');}
 $('movementHint').style.setProperty('display','none','important');
 $('cinematicIntro').remove();$('hajjLabel').textContent='PAK HUSEN · PENDAFTARAN';$('umrahLabel').textContent='BU SALMA · PENDAFTARAN';document.querySelector('#lobby .brand')!.textContent=buburLead?'TUKANG BUBUR NAIK HAJI':'HAJJI.DIGITAL';
 const npcNotice=document.createElement('small');npcNotice.textContent=buburLead?'Calon pembeli · berjalan bebas':'Antrean NPC · simulasi';npcNotice.style.cssText='display:block;color:#f0dcad;font-size:11px;margin-top:4px;letter-spacing:.02em';document.querySelector('.menu nav')!.append(npcNotice);
 document.querySelector('.chooser')!.setAttribute('hidden','');mountGateControls();
 const settingsLink=document.createElement('a');settingsLink.className='gateSettings';settingsLink.href=tenantUrl('./index.html?setup=1');settingsLink.textContent='⚙ Perjalanan, suara & grafis';document.querySelector('.menu nav')!.append(settingsLink);
 if(!buburLead)document.querySelector('#avatarModal h1')!.textContent='Pilih karakter';else btn('buburReward').onclick=()=>buburReward();
 // Keep the entrance character picker minimal. Comfort settings and account access remain in the main menu.
 for(const element of document.querySelectorAll('#avatarModal #comfortIntro, #avatarModal .fine, #avatarModal .pwaInstall, #avatarModal .accountLink'))element.remove();
 if(entranceMode){modal=true;$('avatarModal').hidden=true;$('instruction').textContent=buburLead?'Pilih karakter · mulai jualan bubur':'Pilih karakter · antre · daftar · berangkat';}else{selectAtGate(readSetup()?.avatar??'male');document.documentElement.dataset.guideReady='true';}
}

// Existing legacy controls are retained for internal callbacks but never exposed in settings.
const gameMenu=document.querySelector<HTMLDetailsElement>('.menu')!;
const gameNav=gameMenu.querySelector('nav')!;gameNav.classList.add('minimalGameMenu');
const gameSummary=gameMenu.querySelector('summary')!;gameSummary.innerHTML=gearIcon;gameSummary.setAttribute('aria-label','Pengaturan');gameSummary.title='Pengaturan';
const settingsRows=mountGameplaySettings(gameNav,{affiliate:!buburLead});
if(buburLead){for(const a of gameNav.querySelectorAll('a'))a.remove();const home=document.createElement('a');home.href='/';home.textContent='Kembali ke HAJJI.DIGITAL';gameNav.append(home);}
window.addEventListener('hajji-camera-change',e=>{cameraPitch=cameraPrefs.pitch;cameraRadius=cameraPrefs.distance;cameraInitialized=false;if((e as CustomEvent).detail?.reset)resetCamera();});
settingsRows.style.maxHeight='none';settingsRows.style.overflow='visible';settingsRows.style.touchAction='auto';gameNav.style.width='min(285px,calc(100vw - 24px))';gameNav.style.maxHeight='calc(100dvh - 72px)';gameNav.style.overflowY='auto';gameNav.style.touchAction='pan-y';
document.querySelector('.headerRight')?.classList.add('onlyGameplayGear');
gameMenu.addEventListener('toggle',()=>{stopMotion();cameraPointer=null;});
document.addEventListener('pointerdown',e=>{if(gameMenu.open&&e.target instanceof Node&&!gameMenu.contains(e.target))gameMenu.open=false;});
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&gameMenu.open){gameMenu.open=false;gameSummary.focus();}});
