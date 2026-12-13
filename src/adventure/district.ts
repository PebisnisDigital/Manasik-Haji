import {installTicketAutosave} from '../ticketAutosave.ts';
import {TICKET_PROGRESS_EVENT,ticketOwner,ticketSyncState} from '../ticketProgress.ts';
import {mountCharacterMenu} from '../characterMenu.ts';
import {mountAffiliateHud} from '../gameAffiliateHud.ts';
import {cameraPrefs} from '../gameplayCamera.ts';
import {endReplay} from './levelReplay.ts';
import {walkFactor,lookFactor,comfortable} from '../comfortMode.ts';
import {mountGameplaySettings,gearIcon} from '../gameplaySettings.ts';
import {humanBodies} from '../characters/HumanActors.ts';
import {sweepGround,reportContact,clearGroundPoint,recoverLocalGround,type GroundPoint} from '../sim/GroundCollision.ts';
import {publishWorldAction} from '../worldInteraction.ts';
import {mountDistrictGuard,verifyDistrictIdentity} from './districtGuardTalk.ts';
import {SOUVENIR_BUILDING,SOUVENIR_NUMBER} from './citySouvenir.ts';
import {contextualActionLabel} from '../contextualAction.ts';
import {doorwayPoint} from './cityMissionEntry.ts';
import {isExampleMode,validExampleCode} from './exampleAccess.ts';
import {districtVisit,clearDistrictVisit} from './districtReturn.ts';
import {stepRoamingNpc} from './npcBehavior.ts';
import {questHudHint} from './questGuide.ts';
import {stepQueueWalk} from './queueWalk.ts';
import {mountCityMinimap} from './cityMinimap.ts';
import {mountSimplePlayHud} from '../simplePlayHud.ts';
import {simpleSprinting,clearSimpleInput} from '../simpleInput.ts';
import {gateGuide} from '../gateGuide.ts';
import {PlayerRenderer} from '../characters/PlayerRenderer.ts';
import {journeyAvatar,journeyAmbience,readSetup} from '../frontSettings.ts';
import {resolveStop,saveStory} from '../travelStory.ts';
import {TRANSFER_ROUTE,decodeTransfer,transferBus,nextTransferGate,transferCue,transferExit,type TransferSave} from './transferRoute.ts';
import {installLife} from './lifeWorld.ts';
import * as THREE from 'three';
import {CrowdRenderer} from '../characters/CrowdRenderer.ts';
import {resolveFrames} from '../characters/CrowdView.ts';
import {Clip} from '../sim/States.ts';
import {nextFrameDeadline} from '../mobilePerformance.ts';
import {graphicsTier,createRenderBudget} from '../graphicsQuality.ts';
import {scopedKey,tenantUrl} from '../tenant.ts';
import {attachAdventureControls,cameraMove,stickVector} from './adventureControls.ts';
import {stepManualVelocity,type MoveVector} from '../playerMovement.ts';
import {ThirdPersonCamera,followAlpha} from './thirdPersonCamera.ts';
import {createDistrictWorld} from './districtWorld.ts';
import {DistrictLocomotion,DistrictCameraPresentation,wheelTravel} from './districtPresentation.ts';
import {districtDialogue,districtText,type DistrictSpeaker,type DialogueCommand} from './districtDialogue.ts';
import {createMissionCity,type CityVehicle,CITY_BUILDINGS} from './missionCity.ts';
import {BUILDINGS,STATIONS,DISTRICT_STEPS,advanceDistrict,decodeDistrict,storeDistrict,districtSpawn,districtReward,busSpawn,stepBus,insideBus,canStand,exitPoint,atTerminal,type DistrictEvent,type DistrictSave,type Point} from './districtModel.ts';
import {loadProgress,decodeRoute,decodeTahallul,QUEST_KEYS,chapterSummary,npcWaiting} from './questProgress.ts';
import {Ambience} from './ambience.ts';
import {starCelebration} from './immersionModel.ts';
import './immersion.css';
import {loadJourney} from './journeyView.ts';
import {NEW_ERRANDS,ERRAND_STATIONS,ESCORT_PATH,TERMINAL_ROUTE,decodeErrands,storeErrands,advanceErrand,errandReward,errandSpawn,companionSpawn,stepCompanion,routeCue,walkingRoute,type ErrandSave} from './districtActivities.ts';

const el=<T extends HTMLElement=HTMLElement>(id:string)=>document.getElementById(id) as T;
const requestedTransfer=new URLSearchParams(location.search).get('transfer');
const transfer=requestedTransfer?resolveStop(requestedTransfer):null;
const minaToArafah=transfer?.id==='hajj:arafah',arafahToMuzdalifah=transfer?.id==='hajj:muzdalifah',muzdalifahToMina=transfer?.id==='hajj:aqabah';
const boarding=new URLSearchParams(location.search).get('boarding'),magicBoarding=!!transfer&&(boarding==='magic'||boarding==='demo'),demoBoarding=magicBoarding&&boarding==='demo';
const key=scopedKey(transfer?(demoBoarding?'manasik-demo-transfer-':'manasik-transfer-')+transfer.id+'-v1':'manasik-district-v1');
const errandsKey=scopedKey('manasik-district-errands-v1');
const intro=el<HTMLDialogElement>('districtIntro'),dialog=el<HTMLDialogElement>('districtDialog');
document.querySelectorAll<HTMLAnchorElement>('a[href]').forEach(a=>a.href=tenantUrl(a.getAttribute('href')!));
let save:DistrictSave=transfer?(loadProgress(key,decodeTransfer)??{version:1,stage:2,avatar:'male',gate:1} as TransferSave):(loadProgress(key,decodeDistrict)??{version:1,stage:0,avatar:'male'});
save={...save,avatar:journeyAvatar(save.avatar)};
const transferGuide=gateGuide(save.avatar).name,arrivalGuide=transfer?transferGuide:'Bu Salma';
let errands:ErrandSave=loadProgress(errandsKey,decodeErrands)??{...NEW_ERRANDS};
function saveStatus(stored:boolean){
  el('checkpointStatus').textContent=stored?'Checkpoint kawasan tersimpan di perangkat ini':'Checkpoint belum tersimpan · penyimpanan browser tidak tersedia / versi berbeda';
  el('checkpointStatus').classList.toggle('failed',!stored);
}
function persist(){
  let stored=false;try{if(transfer){for(const k of [key,key+'.backup']){try{if(JSON.parse(localStorage.getItem(k)??'null')?.version>1){saveStatus(false);return;}}catch{}}}stored=storeDistrict(localStorage,key,save);}catch{/* Disabled storage. */}
  saveStatus(stored);
}
function persistErrands(){let stored=false;try{stored=storeErrands(localStorage,errandsKey,errands);}catch{}saveStatus(stored);}
function boot(hub?:{access:import('./districtBoard.ts').DistrictBoardAccess;module:typeof import('./districtBoard.ts')}){
  const canvas=el<HTMLCanvasElement>('districtWorld');canvas.tabIndex=0;
  const renderer=new THREE.WebGLRenderer({canvas,antialias:!hub&&graphicsTier()!=='low',powerPreference:graphicsTier()==='low'?'low-power':'high-performance'});
  renderer.toneMapping=THREE.ACESFilmicToneMapping;renderer.toneMappingExposure=1.02;
  const budget=createRenderBudget(renderer,{externalCadence:true}),world=createDistrictWorld(renderer,arafahToMuzdalifah,!!hub),camera=new THREE.PerspectiveCamera(61,1,.1,hub?125:230);
  camera.far=graphicsTier()==='low'?(hub?100:130):(hub?320:230);camera.updateProjectionMatrix();
  const rig=new ThirdPersonCamera(camera,(hub?(hub.access.program==='hajj'?[...CITY_BUILDINGS,SOUVENIR_BUILDING]:CITY_BUILDINGS.slice(0,5)):BUILDINGS).map(b=>new THREE.Box3(new THREE.Vector3(b.x-b.w/2,0,b.z-b.d/2),new THREE.Vector3(b.x+b.w/2,b.height,b.z+b.d/2))));
  const journeyBus=()=>transfer?transferBus(save as TransferSave):busSpawn(save);
  const journeySpawn=()=>hub?hub.module.BOARD_SPAWN:transfer?(transferExit(journeyBus(),save.stage>=4?STATIONS.arrival:STATIONS.luggage)??districtSpawn(save)):(save.stage===5?errandSpawn(errands):null)??districtSpawn(save);
  const returning=hub?.access.program==='hajj'&&new URLSearchParams(location.search).get('board')!=='preview'?[...CITY_BUILDINGS,SOUVENIR_BUILDING].find(b=>b.number===districtVisit()):undefined;
  const first=CITY_BUILDINGS[0]!;const quick=hub&&isExampleMode()&&new URLSearchParams(location.search).get('start')==='1';
  const spawn=returning?doorwayPoint(returning,8.35):quick?{x:first.x+Math.cos(first.yaw)*-9.3+Math.sin(first.yaw)*17,z:first.z-Math.sin(first.yaw)*-9.3+Math.cos(first.yaw)*17}:journeySpawn(),hero=new THREE.Vector3(spawn.x,0,spawn.z);
  let hasan=companionSpawn(errands);
  let bus=journeyBus(),heading=returning?returning.yaw:quick?first.yaw+Math.PI:hub?Math.PI:1.3,cameraYaw=returning?returning.yaw:quick?first.yaw+Math.PI:hub?Math.PI:1.3,driving=false,started=false,lastLook=0,clock=0,fast=false,sound=journeyAmbience(),wheelAngle=0;
  const playerMotion=new DistrictLocomotion(),hasanMotion=new DistrictLocomotion(),cameraPresentation=new DistrictCameraPresentation();
  const reducedMotion=matchMedia('(prefers-reduced-motion: reduce)');
  const keys=new Set<string>(),joy={x:0,y:0},audio=new Ambience(hub?'city':arafahToMuzdalifah?'night-travel':'day-travel');
  const audioEvents=new AbortController();const resumeAudio=()=>{if(sound&&started&&!document.hidden&&!dialog.open&&!guardTalk)void audio.start();};
  window.addEventListener('hajji-game-audio-change',()=>{sound=journeyAmbience();if(sound)resumeAudio();else audio.stop();},{signal:audioEvents.signal});
  const quality={lod0Budget:hub?4:8,lod1Budget:hub?8:16,lod0Distance:hub?12:20,lod1Distance:hub?32:60,blobShadows:graphicsTier()!=='low'};
  let player: PlayerRenderer;
  function makePlayer(){
    if(player){world.scene.remove(player.group);player.dispose();}
    player=new PlayerRenderer(1,quality,save.avatar,'journey');world.scene.add(player.group);
  }
  makePlayer();
  // Free-roaming pilgrims and legacy transfer guides are not part of the member hub.
  const crowd=hub?null:new CrowdRenderer(16,quality),salma=hub?null:new CrowdRenderer(1,quality,transfer&&save.avatar==='male'?{robeLength:.19,coverHead:false,pilgrimStyle:'male'}:{robeLength:.065,coverHead:true,pilgrimStyle:'female'});
  if(crowd&&salma)world.scene.add(crowd.group,salma.group);
  const routes=[[-28,14,-14,14,-14,19,-28,19],[-3,-16,3,-16,3,-3,-3,-3],[30,14,32,14,32,-2,30,-2],[-45,-12,-45,10,-48,10,-48,-12]];
  const npcs=Array.from({length:hub?0:graphicsTier()==='low'?6:12},(_,i)=>{const route=routes[i%routes.length],index=i%4;return {x:route[index*2],z:route[index*2+1],route,index:(index+1)%4,yaw:0,motion:new DistrictLocomotion(i*.13),palette:i%8,waiting:false,blockedFor:0};});
  let toastTimer=0;
  const city=hub?createMissionCity(world.scene,hub.access.program,hub.module.BOARD_SOLID):null;
  const cityMinimap=city&&hub?mountCityMinimap(city.places,city.solids,hub.module.BOARD_SOLID):null;
  const navigationArrow=cityMinimap?new THREE.ArrowHelper(new THREE.Vector3(0,0,1),new THREE.Vector3(),2.4,0xf5ca70,.7,.46):null;
  const navDirection=new THREE.Vector3();if(navigationArrow){navigationArrow.visible=false;world.scene.add(navigationArrow);}
  let cityVehicle:CityVehicle|null=null,targetLevel=1,queuedBuilding:number|null=null,queueStage=0,queueAuthorized:number|null=null;
  let guardTalk:ReturnType<typeof mountDistrictGuard>|null=null,guardNumber:number|null=null;
  const lookStick=new THREE.Vector2();
  let entering:{number:number;code:string;replay?:boolean;phase:'approach'|'open'|'walk'|'launch';elapsed:number}|null=null;
  const journeyBoard=hub?.module.createWorldJourneyBoard(world.scene,hub.access,toast,n=>{targetLevel=n;toast('Tujuan: '+(n===SOUVENIR_NUMBER?'Gedung Oleh-Oleh':'Gedung '+n)+' · ikuti penanda pada peta.');});
  if(journeyBoard)targetLevel=returning&&returning.number!==SOUVENIR_NUMBER?returning.number:journeyBoard.next();
  endReplay();
  let pendingExit=returning?.number===SOUVENIR_NUMBER?null:returning?.number??null;
  const starCounter=document.createElement('div');starCounter.className='cityStarCounter';starCounter.setAttribute('aria-label','Bintang perjalanan');if(hub?.access.program==='hajj')document.querySelector('.miniMap')?.append(starCounter);
  function refreshStars(){if(!journeyBoard||hub?.access.program!=='hajj')return;const n=journeyBoard.stars().length;starCounter.textContent='★ '+n+' / 12';document.documentElement.dataset.cityStars=String(n);if(isExampleMode())starCounter.textContent='CONTOH · ★ '+n+' / 12';}
  const syncLabel=document.createElement('div');syncLabel.className='citySaveStatus';syncLabel.setAttribute('role','status');syncLabel.setAttribute('aria-live','polite');if(hub&&ticketOwner()&&!isExampleMode())document.querySelector('.miniMap')?.append(syncLabel);
  function paintSync(){refreshStars();const state=ticketSyncState();const label=state==='saved'?'Tersimpan di akun':state==='saving'?'Menyimpan…':'Belum sinkron';if(syncLabel.textContent!==label)syncLabel.textContent=label;syncLabel.dataset.sync=state;syncLabel.title=state==='pending'?'Data lokal dipertahankan jika penyimpanan perangkat berhasil. Sinkronisasi akan dicoba lagi saat online.':label;}
  paintSync();window.addEventListener(TICKET_PROGRESS_EVENT,paintSync);window.addEventListener('storage',paintSync);
  const boardPoint=hub?.module.BOARD_POINT;
  const walkAllowed=(x:number,z:number)=>city?city.walk({x,z}):canStand(x,z)&&(!hub||Math.abs(x-hub.module.BOARD_SOLID.x)>=hub.module.BOARD_SOLID.w/2+.4||Math.abs(z-hub.module.BOARD_SOLID.z)>=hub.module.BOARD_SOLID.d/2+.4);
  function toast(text:string){el('notification').textContent=text;el('notification').hidden=false;clearTimeout(toastTimer);toastTimer=window.setTimeout(()=>el('notification').hidden=true,3500);}
  function advance(event:DistrictEvent){const next=advanceDistrict(save,event);if(next===save)return;save=next;persist();audio.reward();toast(transfer?(save.stage===4?'Bus tiba · rem, turun, lalu temui '+transferGuide:save.stage===5?'Siap memulai misi':'Ikuti rute bersama rombongan'):'+20 poin · '+(save.stage===5?'Misi kawasan selesai':DISTRICT_STEPS[save.stage].title));}
  function advanceBonus(event:Parameters<typeof advanceErrand>[1]){const next=advanceErrand(errands,event);if(next===errands)return;const points=errandReward(next)-errandReward(errands);errands=next;persistErrands();if(points){audio.reward();toast('+'+points+' poin · '+(event==='finishEscort'?'Pak Hasan tiba di halte':'Paket sampai ke pembimbing'));}}
  function closeDialog(){dialog.classList.remove('gameplaySettingsDialog');dialog.hidden=true;dialog.close();delete dialog.dataset.speaker;delete dialog.dataset.node;dialog.querySelector('.earnedStar')?.remove();controls.clear();fast=false;el('fastButton').setAttribute('aria-pressed','false');if(sound)void audio.start();canvas.focus();}
  type Action={text:string;run?:()=>void;href?:string;secondary?:boolean;keepOpen?:boolean;id?:string};
  function showDialog(title:string,text:string,actions:Action[],eyebrow='PERCAKAPAN'){
    closeSettings(false);delete dialog.dataset.speaker;delete dialog.dataset.node;dialog.querySelector('.earnedStar')?.remove();
    controls.clear();audio.stop();el('dialogTitle').textContent=title;el('dialogText').textContent=text;el('dialogEyebrow').textContent=eyebrow;
    el('dialogActions').replaceChildren();el('graphicsOptions').replaceChildren();
    for(const a of actions){const item=document.createElement(a.href?'a':'button');item.className=a.secondary?'secondary':'primary';item.textContent=a.text;
      if(a.id)item.dataset.choice=a.id;
      if(a.href)(item as HTMLAnchorElement).href=tenantUrl(a.href);else item.onclick=()=>{if(!a.keepOpen)closeDialog();a.run?.();};el('dialogActions').append(item);}
    dialog.hidden=false;if(!dialog.open)dialog.showModal();dialog.scrollTop=0;
    el('dialogActions').querySelector<HTMLElement>('button,a')?.focus({preventScroll:true});
  }
  function conversation(speaker:DistrictSpeaker,node='root'){
    if(transfer){
      if(speaker==='salma'&&save.stage>=4){
        showDialog(transferGuide+' · '+transfer.title,'Alhamdulillah, kita sudah tiba. Turun dan tenangkan diri sebelum memulai. Tujuanmu: '+transfer.title+'. Saya tetap menemanimu lewat panduan di layar.',[{text:'Mulai Level '+String(transfer.number).padStart(2,'0')+' · '+transfer.title,run:()=>{if(!saveStory({},transfer.id)){toast('Kedatangan belum tersimpan. Periksa penyimpanan browser, lalu bicara lagi dengan '+transferGuide+'.');return;}if(save.stage===4)advance('arrivalBriefing');location.assign(tenantUrl(transfer.href));}},{text:'Saya mau periksa bekal dulu',secondary:true}], 'TIBA DI LEVEL '+transfer.number);
      }else showDialog(transferGuide,'Bus rombongan sudah siap. Naik dari sisi bus, ikuti garis rute mengelilingi kawasan, lalu rem hingga berhenti di terminal. Kamu boleh berhenti kapan saja. Setelah tiba, temui saya di pelataran terminal.',[{text:'Baik, saya siap'}],'PERJALANAN MENUJU '+transfer.title.toUpperCase());
      return;
    }
    const progress=chapterSummary(loadProgress(QUEST_KEYS.tawaf,r=>decodeRoute(r,'tawaf')),loadProgress(QUEST_KEYS.sai,r=>decodeRoute(r,'sai')),loadProgress(QUEST_KEYS.tahallul,decodeTahallul));
    const graph=districtDialogue(speaker,{main:save,errands,companion:hasan,chapters:progress}),screen=graph.nodes[node];
    function command(command:DialogueCommand){
      if(command==='briefing')advance(command);
      else if(command==='arrivalBriefing'){advance(command);conversation('salma');}
      else advanceBonus(command);
    }
    const actions:Action[]=screen.choices.map(choice=>({id:choice.id,text:districtText(choice.text),secondary:choice.secondary,
      ...('to'in choice?{keepOpen:true,run:()=>conversation(speaker,choice.to)}:'href'in choice?{href:choice.href}:'command'in choice?{run:()=>command(choice.command)}:{})}));
    showDialog(districtText(graph.speaker),districtText(screen.line),actions,districtText(screen.label??'label.conversation'));
    dialog.dataset.speaker=speaker;dialog.dataset.node=node;
  }
  function missionBook(){
    if(transfer){showDialog('Perjalanan bersama '+transferGuide,'Tujuan: '+transfer.title+'.\n1. Naik bus.\n2. Ikuti garis rute dan petunjuk belokan.\n3. Parkir di terminal, rem, lalu turun.\n4. Temui '+transferGuide+' untuk mulai misi.\n\nW/S: maju atau mundur · A/D: kemudi · Spasi: rem · Tombol NAIK BUS / TURUN BUS. Di HP gunakan joystick, Rem dan tombol sesuai tujuan.',[{text:'Lanjut perjalanan'},{text:'Peta perjalanan',href:'./adventure-map.html?journey='+transfer.program,secondary:true}],'RUTE ROMBONGAN');return;}
    const main=save.stage===5,escort=errands.stage>=2,parcel=errands.stage===4;
    const journey=loadJourney(),chapterText=journey.stops.slice(1).map(s=>s.title+': '+s.detail).join('\n');
    const escortStatus=escort?'selesai · 30 poin':main?errands.stage===1?'sedang didampingi':'tersedia di pelataran':'terbuka setelah perjalanan utama';
    const parcelStatus=parcel?'selesai · 40 poin':errands.stage===3?'paket sedang dibawa':escort?'tersedia di kedai':'terbuka setelah Pak Hasan tiba';
    const actions:Action[]=[{text:'Kembali bermain'},{text:'Peta level',href:'./adventure-map.html',secondary:true}];
    if(journey.next.href!=='./district.html')actions.push({text:journey.next.label,href:journey.next.href,secondary:true});
    showDialog('Buku perjalanan',`Perjalanan utama: ${save.stage}/5 tujuan · ${districtReward(save)} poin.\nDampingi Pak Hasan ke halte: ${escortStatus}.\nAntar paket dari Pak Rizal ke Bu Salma: ${parcelStatus}.\n\n${chapterText}\n\n${main?'Misi tambahan bersifat opsional. Ikuti penanda emas dan gunakan Interaksi di dekat tokoh.':'Selesaikan perjalanan ke terminal untuk membuka misi tambahan.'}`,actions,'MISI UTAMA & TAMBAHAN');
  }
  function frameCamera(cut=false){cameraPresentation.transition(driving,cut||reducedMotion.matches);if(cut||reducedMotion.matches)rig.reset();playerMotion.reset();lastLook=performance.now();}
  function exitBus(){const p=transfer?transferExit(bus):exitPoint(bus);if(!p){toast('Berhenti dahulu dan pastikan sisi bus bebas.');return;}clearSimpleInput();hero.set(p.x,0,p.z);heading=bus.yaw;cameraYaw=heading;driving=false;bus.speed=0;frameCamera();controls.clear();}
  function boardBus(){clearSimpleInput();driving=true;bus.speed=0;cameraYaw=bus.yaw;frameCamera();controls.clear();advance('board');toast('Joystick untuk gas dan kemudi · Rem untuk berhenti · TURUN BUS untuk keluar');}
  let starSaving=false;const uncelebratedStars=new Set<number>();
  async function receiveStar(number:number){if(starSaving||!journeyBoard||!city)return;const building=city.places.find(b=>b.number===number);if(!building)return;const status=journeyBoard.check(number);const title=building.guardName+' · Gedung '+number;
    if(!status.done){showDialog(title,'Misi Level '+number+' belum selesai. Checkpoint tetap tersimpan. Silakan kembali mengantre untuk melanjutkan.',[{text:'Baik',run:()=>{pendingExit=null;clearDistrictVisit();}}],'PEMERIKSAAN KELUAR');return;}
    const award=journeyBoard.claim(number);if(!award.stored){showDialog(title,'Bintang belum tersimpan. Periksa penyimpanan browser, lalu coba lagi.',[{text:'Coba lagi',run:()=>receiveStar(number)}],'BINTANG BELUM TERSIMPAN');return;}
    if(award.awarded)uncelebratedStars.add(number);starSaving=true;controls.clear();showDialog(title,'Menyimpan progres dan bintang ke akun pemain…',[],'SIMPAN PROGRES');
    try{await journeyBoard.sync();}catch{showDialog(title,'Bintang tersimpan di perangkat ini. Sinkronisasi akun belum berhasil; coba lagi sebelum keluar agar progres tersedia di perangkat lain.',[{text:'Coba lagi',run:()=>{void receiveStar(number);}}],'SINKRONISASI BELUM BERHASIL');return;}finally{starSaving=false;}
    award.stars=journeyBoard.stars();refreshStars();targetLevel=journeyBoard.next();pendingExit=null;clearDistrictVisit();
    const celebration=starCelebration(number,award.stars.length,uncelebratedStars.has(number)&&award.stars.includes(number));uncelebratedStars.delete(number);
    showDialog(title,(award.awarded?'Alhamdulillah! Level '+number+' telah selesai. Saya berikan satu bintang emas.':'Level '+number+' sudah selesai dan bintangnya sudah tercatat.')+' Total bintang: '+award.stars.length+'/12. '+(award.stars.length===12?'Selamat! Semua bintang terkumpul.':'Silakan lanjutkan perjalanan ke gedung berikutnya.'),[{text:award.stars.length===12?'Menuju Gedung Oleh-Oleh':'Lanjut perjalanan',id:'guardStar',run:()=>{if(celebration&&sound)void audio.start().then(ok=>{if(ok&&!document.hidden&&!guardTalk&&!dialog.open)audio.reward();});if(award.stars.length===12){targetLevel=SOUVENIR_NUMBER;toast('Ikuti jalur hijau menuju Gedung Oleh-Oleh.');}}}],'★ '+award.stars.length+' / 12 BINTANG PERJALANAN');
    if(celebration){const badge=document.createElement('section');badge.className='earnedStar';const symbol=document.createElement('span');symbol.textContent='★';symbol.setAttribute('aria-hidden','true');const title=document.createElement('strong');title.textContent=celebration.title;const detail=document.createElement('small');detail.textContent=celebration.detail;badge.append(symbol,title,detail);el('dialogText').before(badge);if(celebration.complete)badge.dataset.complete='true';}
  }
  function souvenirEnter(){
    if(!city||!journeyBoard||cityVehicle||guardTalk||!hub)return;
    const b=SOUVENIR_BUILDING,g=city.guardPoint(b.number);if(!g||Math.hypot(hero.x-g.x,hero.z-g.z)>3.5){toast('Dekati Pak Rahmat di depan Gedung Oleh-Oleh.');return;}
    targetLevel=SOUVENIR_NUMBER;guardNumber=b.number;controls.clear();lookStick.set(0,0);
    audio.stop();guardTalk=mountDistrictGuard({
     title:b.guardName+' · Gedung Oleh-Oleh',intro:'Assalamualaikum! Saya periksa tiket dan 12 bintang sebelum Anda menerima oleh-oleh.',entryLabel:'POTONG PITA & MASUK',
     playerName:hub.access.name,practice:new URLSearchParams(location.search).get('board')==='preview'||(['localhost','127.0.0.1'].includes(location.hostname)&&new URLSearchParams(location.search).get('board')==='demo'),example:isExampleMode(),validCode:validExampleCode,
     verify:identity=>verifyDistrictIdentity(identity,hub.access.program),
     check:()=>{const allowed=journeyBoard.bonusReady();return {allowed,done:false,message:allowed?'Alhamdulillah, 12 bintang lengkap! Mari potong pita dan ambil oleh-oleh perjalanan Anda.':journeyBoard.bonusMessage()+' Bintang: '+journeyBoard.stars().length+'/12.'};},
     onClose:()=>{guardNumber=null;guardTalk=null;rig.reset();controls.clear();resumeAudio();canvas.focus();},
     onDone:()=>{},
     onEnter:()=>{if(!journeyBoard.bonusReady())return;city.celebrateSouvenir();entering={number:SOUVENIR_NUMBER,code:'',phase:'approach',elapsed:0};controls.clear();}
    });
  }
  function cityEnter(){
    if(!city||!journeyBoard||cityVehicle||queueAuthorized===null||guardTalk)return;
    const building=city.places.find(b=>b.number===queueAuthorized);if(!building)return;
    const number=building.number,initial=journeyBoard.check(number);
    guardNumber=number;controls.clear();lookStick.set(0,0);
    audio.stop();guardTalk=mountDistrictGuard({
     title:building.guardName+' · Gedung '+number,playerName:hub?.access.name??'',practice:initial.preview||(['localhost','127.0.0.1'].includes(location.hostname)&&new URLSearchParams(location.search).get('board')==='demo'),example:initial.example,validCode:validExampleCode,
     verify:identity=>verifyDistrictIdentity(identity,hub!.access.program),
     check:code=>{const r=journeyBoard.check(number);const done=r.done&&hub?.access.program==='hajj'&&!r.preview;const allowed=r.allowed&&(!r.example||validExampleCode(code));return {done,allowed,message:done?'Alhamdulillah, level ini sudah selesai. Mau main lagi atau langsung terima bintang?':allowed?'Alhamdulillah, '+(r.preview?'izin masuk simulasi tersedia.':'akses aktif dan progres sesuai. Silakan masuk.'):'Maaf, '+(r.example&&!validExampleCode(code)?'kode akses belum benar.':'Selesaikan Level '+(number-1)+' · '+r.previousTitle+' terlebih dahulu.')};},
     onClose:()=>{city.leaveQueue(number);queuedBuilding=null;queueAuthorized=null;guardNumber=null;guardTalk=null;rig.reset();controls.clear();resumeAudio();canvas.focus();},
     onDone:()=>receiveStar(number),
     onEnter:(code,replay)=>{if(initial.preview){journeyBoard.launch(number,code);return;}entering={number,code,replay,phase:'approach',elapsed:0};controls.clear();document.documentElement.dataset.cityEntry='approach';}
    });
  }
  function interact(){
    if(!controls.playable()||entering||leavingBuilding)return;
    if(city){if(pendingExit!==null&&!cityVehicle){const b=city.places.find(b=>b.number===pendingExit);if(b&&Math.hypot(hero.x-b.door.x,hero.z-b.door.z)<5){receiveStar(b.number);return;}}if(queuedBuilding!==null){city.leaveQueue(queuedBuilding);queuedBuilding=null;queueAuthorized=null;queueStage=0;controls.clear();toast('Antrean dibatalkan.');return;}if(cityVehicle){const p=city.leave(cityVehicle);if(!p){toast('Rem sampai berhenti, lalu cari sisi yang kosong.');return;}hero.set(p.x,0,p.z);heading=cityVehicle.yaw;cameraYaw=heading;cityVehicle=null;driving=false;bus={...city.bus()};frameCamera(true);controls.clear();return;}
      const building=city.queueNear(hero)??city.entrance(hero)?.number;if(building!==undefined&&building!==null){if(building===SOUVENIR_NUMBER){souvenirEnter();return;}if(city.joinQueue(building)){queuedBuilding=building;queueStage=0;controls.clear();toast('Ikut antrean Gedung '+building);}return;}const v=city.near(hero);if(v){cityVehicle=city.take(v.kind);bus=cityVehicle;driving=true;cameraYaw=v.yaw;wheelAngle=0;frameCamera(true);controls.clear();toast('Naik '+city.label(v.kind)+' · Rem lalu pilih TURUN '+city.label(v.kind));return;}if(boardPoint&&Math.hypot(hero.x-boardPoint.x,hero.z-boardPoint.z)<5)journeyBoard?.open();return;}
    if(driving){exitBus();return;}
    const distance=(p:{x:number;z:number})=>Math.hypot(hero.x-p.x,hero.z-p.z);
    if(save.stage===5&&distance(hasan)<2.8){
      conversation('hasan');return;
    }
    if(save.stage===5&&distance(ERRAND_STATIONS.rizal)<2.8){
      conversation('rizal');return;
    }
    if(distance(STATIONS.briefing)<2.8){
      conversation('farid');return;
    }
    if(save.stage===1&&distance(STATIONS.luggage)<2.2){showDialog('Koper perjalanan','Koper siap dibawa. Dekati bus rombongan di tepi jalan, lalu pilih Naik bus.',[{text:'Bawa koper',run:()=>advance('luggage')}],'INTERAKSI LINGKUNGAN');return;}
    if(insideBus(hero,bus,2.2)){boardBus();return;}
    if(distance(STATIONS.arrival)<2.8){
      conversation('salma');return;
    }
    if(npcs.some(n=>distance(n)<2))conversation('pilgrim');
  }
  const settingsPanel=document.createElement('aside');settingsPanel.id='districtSettingsPopover';settingsPanel.hidden=true;settingsPanel.setAttribute('aria-label','Pengaturan');settingsPanel.setAttribute('role','region');
  const settingsTitle=document.createElement('h2');settingsTitle.textContent='Pengaturan';
  const settingsHost=document.createElement('div');mountGameplaySettings(settingsHost,{affiliate:false,resetCamera:()=>{controls.clear();clearSimpleInput();lookStick.set(0,0);cameraYaw=driving?bus.yaw:heading;frameCamera(true);toast('Kamera dipulihkan.');}});
  const settingsClose=document.createElement('button');settingsClose.type='button';settingsClose.className='secondary';settingsClose.textContent='Tutup';
  settingsPanel.append(settingsTitle,settingsHost,settingsClose);document.body.append(settingsPanel);
  const gear=el<HTMLButtonElement>('pauseButton');
  const help=document.createElement('button');help.type='button';help.id='districtRecovery';help.className='iconButton secondary';help.textContent='?';help.title='Bantuan cara bermain';help.setAttribute('aria-label','Bantuan cara bermain');help.onclick=()=>{if(settingsPanel.hidden)pause();if(!settingsPanel.hidden){const button=settingsHost.querySelector<HTMLButtonElement>('.gameControlHelp>button');if(button?.getAttribute('aria-expanded')==='false')button.click();button?.scrollIntoView({block:'nearest'});}};gear.parentElement?.prepend(help);gear.setAttribute('aria-controls',settingsPanel.id);gear.setAttribute('aria-expanded','false');
  function positionSettings(){const rect=gear.getBoundingClientRect();settingsPanel.style.top=Math.round(rect.bottom+(gear.dataset.hudLabel?25:8))+'px';settingsPanel.style.right=Math.max(8,Math.round(window.innerWidth-rect.right))+'px';settingsPanel.style.maxHeight=Math.max(80,window.innerHeight-rect.bottom-(gear.dataset.hudLabel?37:20))+'px';}
  function closeSettings(restoreFocus=true){if(settingsPanel.hidden)return;settingsPanel.hidden=true;gear.setAttribute('aria-expanded','false');controls.clear();if(restoreFocus)gear.focus({preventScroll:true});}
  window.addEventListener('resize',()=>{if(!settingsPanel.hidden)positionSettings();});
  window.addEventListener('umroh-comfort-change',()=>{controls.clear();resetCityLook();manualVelocity={x:0,z:0};});
  document.addEventListener('pointerdown',e=>{if(!settingsPanel.hidden&&e.target instanceof Node&&!settingsPanel.contains(e.target)&&!gear.contains(e.target))closeSettings(false);},true);
  document.addEventListener('keydown',e=>{if(e.key==='Escape'&&!settingsPanel.hidden){e.preventDefault();e.stopPropagation();closeSettings();}},true);
  settingsClose.onclick=()=>closeSettings();
  function pause(){if(!settingsPanel.hidden){closeSettings();return;}if(!started||entering||guardTalk||dialog.open||intro.open)return;controls.clear();lookStick.set(0,0);clearSimpleInput();positionSettings();settingsPanel.hidden=false;gear.setAttribute('aria-expanded','true');settingsHost.querySelector('select')?.focus({preventScroll:true});}
  const controls=attachAdventureControls({canvas,keys,joy,active:()=>started&&!budget.lost()&&!guardTalk&&settingsPanel.hidden,look:(dx,dy)=>{cameraYaw-=dx*.004*lookFactor();rig.orbitPitch(dy*lookFactor());lastLook=performance.now();},interact,pause,extraKeys:['Space']});
  dialog.addEventListener('cancel',e=>{e.preventDefault();closeDialog();});intro.addEventListener('cancel',e=>e.preventDefault());
  el('pauseButton').innerHTML=gearIcon;el('pauseButton').setAttribute('aria-label','Pengaturan');el('pauseButton').onclick=pause;el('missionButton').style.display=hub?'':'none';el('interactButton').onclick=interact;
  el('missionButton').onclick=hub?()=>journeyBoard?.open():missionBook;
  if(hub){let tap:{x:number;y:number;id:number}|null=null;canvas.addEventListener('pointerdown',e=>{if(e.button===0&&controls.playable())tap={x:e.clientX,y:e.clientY,id:e.pointerId};});canvas.addEventListener('pointerup',e=>{const t=tap;tap=null;if(t&&t.id===e.pointerId&&Math.hypot(e.clientX-t.x,e.clientY-t.y)<8&&controls.playable()&&boardPoint&&Math.hypot(hero.x-boardPoint.x,hero.z-boardPoint.z)<22)journeyBoard?.tap(e.clientX,e.clientY,camera,canvas);});canvas.addEventListener('pointercancel',()=>{tap=null;});}
  let cityPrompt:HTMLElement|undefined,cityPromptTitle:HTMLElement|undefined,cityPad:HTMLElement|undefined;
  let resetCityLook=()=>{};
  let promptWidth=200,promptHeight=90,promptObserver:ResizeObserver|undefined;
  if(hub){
   const pad=document.createElement('div');pad.className='districtJoy districtLookStick';pad.setAttribute('role','group');pad.setAttribute('aria-label','Joystick kanan untuk melihat sekeliling');const knob=document.createElement('span');pad.append(knob);document.querySelector('.districtBottom')!.append(pad);cityPad=pad;
   let pointer:number|null=null;
   const reset=()=>{const previous=pointer;pointer=null;lookStick.set(0,0);knob.style.left=knob.style.top='50%';if(previous!==null&&pad.hasPointerCapture(previous))pad.releasePointerCapture(previous);};
   const move=(e:PointerEvent)=>{const r=pad.getBoundingClientRect(),radius=Math.max(1,Math.min(r.width,r.height)*.35),v=stickVector((e.clientX-r.left-r.width/2)/radius,(e.clientY-r.top-r.height/2)/radius,.12);lookStick.set(v.x,v.y);knob.style.left=(50+lookStick.x*35)+'%';knob.style.top=(50+lookStick.y*35)+'%';};
   pad.addEventListener('pointerdown',e=>{if(pointer!==null||!controls.playable()||e.button!==0)return;e.preventDefault();pointer=e.pointerId;try{pad.setPointerCapture(e.pointerId);}catch{reset();return;}move(e);});
   pad.addEventListener('pointermove',e=>{if(pointer===e.pointerId&&controls.playable())move(e);});
   for(const evt of ['pointerup','pointercancel','lostpointercapture'])pad.addEventListener(evt,e=>{if((e as PointerEvent).pointerId===pointer)reset();});
   window.addEventListener('blur',reset);window.addEventListener('orientationchange',reset);window.addEventListener('pagehide',reset);document.addEventListener('visibilitychange',reset);
   resetCityLook=()=>{if(pointer!==null||lookStick.lengthSq()>0)reset();};
   const p=document.createElement('section');p.className='districtContextPrompt districtSpeech';p.hidden=true;const title=document.createElement('strong');p.append(title,el('brakeButton'),el('interactButton'));document.body.append(p);cityPrompt=p;cityPromptTitle=title;if(typeof ResizeObserver!=='undefined'){promptObserver=new ResizeObserver(entries=>{const rect=entries[0]?.borderBoxSize?.[0];if(rect&&rect.inlineSize>0){promptWidth=rect.inlineSize;promptHeight=rect.blockSize;}});promptObserver.observe(p);}
  }
  function paintCityPrompt(prompt:string){
   if(!city||!cityPrompt||!cityPromptTitle)return;
   if(cityPad)cityPad.hidden=!controls.playable();
   const waiting=queuedBuilding!==null&&!guardTalk;cityPrompt.hidden=!controls.playable()||(!prompt&&!waiting);
   if(cityPrompt.hidden)return;
   let point:Point=hero,height=2.1;
   if(waiting){cityPromptTitle.textContent='ANTREAN · '+(city.queueAhead(queuedBuilding!)??0)+' orang di depan';}
   else if(cityVehicle){point=cityVehicle;height=2.8;cityPromptTitle.textContent=city.label(cityVehicle.kind).toUpperCase();}
   else if(prompt==='Terima bintang'&&pendingExit!==null){point=city.guardPoint(pendingExit)??hero;cityPromptTitle.textContent='PETUGAS KEAMANAN';}
   else if(prompt==='Masuk antrean'||prompt==='Periksa oleh-oleh'){const n=city.queueNear(hero)??city.entrance(hero)?.number;const b=city.places.find(x=>x.number===n);if(b){point=city.queueNear(hero)!==null?city.queueApproach(b.number,1)??b.door:city.guardPoint(b.number)??b.door;cityPromptTitle.textContent=b.number===SOUVENIR_NUMBER?'GEDUNG OLEH-OLEH':'GEDUNG '+b.number;}}
   else if(prompt.startsWith('Naik ')){point=city.near(hero)??hero;cityPromptTitle.textContent=prompt.slice(5).toUpperCase();}
   else if(boardPoint){point=boardPoint;cityPromptTitle.textContent='PAPAN PERJALANAN';}
   const p=new THREE.Vector3(point.x,height,point.z),view=p.clone().applyMatrix4(camera.matrixWorldInverse);p.project(camera);
   if(view.z>=-camera.near||Math.abs(p.x)>1||Math.abs(p.y)>1){p.set(0,-.25,0);}
   const w=Math.min(promptWidth,innerWidth-16),h=promptHeight;cityPrompt.style.left=Math.max(8,Math.min(innerWidth-w-8,(p.x*.5+.5)*innerWidth-w/2))+'px';cityPrompt.style.top=Math.max(64,Math.min(innerHeight-h-(innerWidth<innerHeight?140:16),(.5-p.y*.5)*innerHeight-h-10))+'px';
  }
  el('cameraButton').onclick=()=>{cameraYaw=driving?bus.yaw:heading;lastLook=0;rig.reset();};
  el('fastButton').onclick=()=>{fast=!fast;el('fastButton').setAttribute('aria-pressed',String(fast));};
  const life=installLife(world.scene,{chapter:'district',station:{x:-7,z:18},bag:{x:-18,z:14},active:()=>controls.playable()&&!driving});
  const brake=el('brakeButton');brake.addEventListener('pointerdown',e=>{if(controls.playable()){e.preventDefault();keys.add('Space');brake.setPointerCapture(e.pointerId);}});
  for(const event of ['pointerup','pointercancel','lostpointercapture'])brake.addEventListener(event,()=>keys.delete('Space'));
  window.addEventListener('blur',()=>{fast=false;el('fastButton').setAttribute('aria-pressed','false');audio.stop();});
  document.addEventListener('visibilitychange',()=>{if(document.hidden)audio.stop();else resumeAudio();},{signal:audioEvents.signal});
  window.addEventListener('focus',resumeAudio,{signal:audioEvents.signal});
  // A genuine user gesture unlocks audio on mobile browsers. No forced autoplay.
  canvas.addEventListener('pointerdown',resumeAudio,{signal:audioEvents.signal});
  window.addEventListener('keydown',e=>{if(!e.repeat&&['KeyW','KeyA','KeyS','KeyD','ArrowUp','ArrowDown','ArrowLeft','ArrowRight'].includes(e.code))resumeAudio();},{signal:audioEvents.signal});
  el('joy').addEventListener('pointerdown',resumeAudio,{signal:audioEvents.signal});
  const avatar=el<HTMLSelectElement>('districtAvatar');avatar.value=save.avatar;avatar.disabled=!!readSetup();
  if(transfer){const article=intro.querySelector('article')!;article.querySelector('h1,h2')!.textContent='Bersama '+transferGuide+' menuju '+transfer.title;const description=article.querySelector('p');if(description)description.textContent='Naik bus, kemudikan mengikuti rute kota, lalu temui '+transferGuide+' di terminal. Setelah perjalanan ini, kamu langsung memulai misi '+transfer.title+'.';el('npcFarid').innerHTML='PETUGAS ROMBONGAN';el('npcSalma').textContent=transferGuide.toUpperCase()+' · PENDAMPING';el('districtCoins').closest('.rewardCard')?.setAttribute('hidden','');}
  el<HTMLButtonElement>('startDistrict').disabled=false;el('startDistrict').textContent=save.stage?'Lanjutkan perjalanan':'Mulai jelajahi kawasan';
  if(minaToArafah){const article=intro.querySelector('article')!;article.querySelector('h1,h2')!.textContent='Mina → Arafah · pagi 9 Zulhijah';const p=article.querySelector('p');if(p)p.textContent='Setelah Subuh dan matahari terbit, berangkat bersama '+transferGuide+' dari Mina menuju Arafah. Naik bus, ikuti rute ilustratif perjalanan, parkir dan turun. Talbiyah menemani perjalanan; kegiatan Arafah dimulai setelah bertemu pembimbing di terminal.';}
  if(muzdalifahToMina){const article=intro.querySelector('article')!;article.querySelector('h1,h2')!.textContent='Muzdalifah → Mina · pagi Aqabah';const p=article.querySelector('p');if(p)p.textContent='Setelah fajar terang, rombongan berangkat menuju Mina. Kemudikan bus pada rute ilustratif, parkir dan temui '+transferGuide+'. Di Jamarat, ikuti jadwal petugas untuk melontar Aqabah.';}
  if(arafahToMuzdalifah){const article=intro.querySelector('article')!;article.querySelector('h1,h2')!.textContent='Arafah → Muzdalifah · perjalanan malam';const p=article.querySelector('p');if(p)p.textContent='Matahari telah terbenam. Bersama '+transferGuide+', kemudikan bus dengan tenang menuju Muzdalifah pada rute ilustratif kawasan. Setelah parkir dan turun, temui pembimbing. Magrib dan Isya dilaksanakan setelah tiba.';}
  if(transfer)el('startDistrict').textContent=save.stage>=4?'Temui '+transferGuide+' di terminal':magicBoarding?'Naik bus bersama '+transferGuide+' →':'Ayo naik bus →';
  if(magicBoarding){const article=intro.querySelector('article')!,description=article.querySelector('p');if(description)description.textContent=(demoBoarding?'DEMO · Tidak ada transaksi pembayaran. ':'')+'Assalamualaikum, saya '+transferGuide+'. Bus sudah siap. Mari naik bersama, kemudian kamu bisa mengemudikan bus menuju '+transfer!.title+'. Gunakan W/S untuk maju-mundur, A/D untuk belok, dan Spasi untuk rem. Di HP gunakan joystick dan Rem.';}
  el('startDistrict').onclick=()=>{const chosen=avatar.value==='female'?'female':'male';if(save.avatar!==chosen){save={...save,avatar:chosen};makePlayer();}persist();intro.hidden=true;intro.close();started=true;controls.clear();if(magicBoarding&&save.stage<4)boardBus();if(sound)void audio.start();canvas.focus();};
  if(hub){intro.hidden=true;started=true;document.documentElement.classList.add('districtHubMode');document.title='Distrik Perjalanan — HAJJI.DIGITAL';el('objectiveNumber').parentElement!.firstChild!.textContent='HAJJI.DIGITAL ';el('districtCoins').closest('.rewardCard')?.setAttribute('hidden','');el('actionHint').textContent='Pilih gedung · naik kendaraan · masuk pintu';el('missionButton').setAttribute('aria-label','Baca peta perjalanan');canvas.focus();}else{intro.hidden=false;intro.showModal();}
  const full=document.createElement('button');full.id='districtFullscreen';full.type='button';full.className='iconButton secondary';full.textContent='⛶';
  const canFullscreen=typeof document.documentElement.requestFullscreen==='function'&&document.fullscreenEnabled!==false;
  full.hidden=!canFullscreen;full.setAttribute('aria-label','Layar penuh');full.title='Layar penuh';el('pauseButton').parentElement?.prepend(full);
  function syncFullscreen(){const active=!!document.fullscreenElement;full.setAttribute('aria-pressed',String(active));full.setAttribute('aria-label',active?'Keluar layar penuh':'Layar penuh');full.title=active?'Keluar layar penuh':'Layar penuh';}
  full.onclick=()=>{controls.clear();lookStick.set(0,0);clearSimpleInput();try{const action=document.fullscreenElement?document.exitFullscreen():document.documentElement.requestFullscreen();void action.catch(()=>toast('Layar penuh tidak tersedia. Permainan tetap bisa dilanjutkan.'));}catch{toast('Layar penuh tidak tersedia. Permainan tetap bisa dilanjutkan.');}};
  let viewW=0,viewH=0;
  function resize(){const w=Math.max(1,Math.round(canvas.clientWidth||innerWidth)),h=Math.max(1,Math.round(canvas.clientHeight||innerHeight));if(w===viewW&&h===viewH)return;viewW=w;viewH=h;budget.resize(w,h);camera.aspect=w/h;camera.updateProjectionMatrix();}
  let resizeFrame=0;function scheduleResize(){if(resizeFrame)return;resizeFrame=requestAnimationFrame(()=>{resizeFrame=0;resize();});}
  const onFullscreen=()=>{syncFullscreen();scheduleResize();};
  const viewport=window.visualViewport;const canvasObserver=typeof ResizeObserver!=='undefined'?new ResizeObserver(scheduleResize):undefined;canvasObserver?.observe(canvas);
  window.addEventListener('resize',scheduleResize);window.addEventListener('orientationchange',scheduleResize);document.addEventListener('fullscreenchange',onFullscreen);viewport?.addEventListener('resize',scheduleResize);syncFullscreen();resize();frameCamera(true);
  let leavingBuilding=returning??null;if(leavingBuilding){city?.openDoor(leavingBuilding.number,1);if(leavingBuilding.number===SOUVENIR_NUMBER)city?.celebrateSouvenir();}
  const f={f0:0,f1:0,frac:0,frameB:0,blend:0},projected=new THREE.Vector3();
  function submit(r:Pick<CrowdRenderer,'submit'>,x:number,z:number,yaw:number,phase:number,moving:boolean,palette=0,motion?:DistrictLocomotion){if(!motion){resolveFrames(moving?Clip.WALK:Clip.IDLE,phase,f);f.frameB=f.f0;}const pose=motion?.pose??f;const distance=Math.hypot(x-camera.position.x,z-camera.position.z);r.submit(distance<20?0:distance<60?1:2,x,.1,z,yaw,1.74,1,pose.f0,pose.f1,pose.frac,pose.frameB,pose.blend,palette,1);}
  function label(id:string,p:{x:number;z:number}){const item=el(id);projected.set(p.x,2.5,p.z).project(camera);item.hidden=!started||projected.z>1||projected.z< -1||Math.hypot(hero.x-p.x,hero.z-p.z)>28;item.style.left=(projected.x*.5+.5)*innerWidth+'px';item.style.top=(-projected.y*.5+.5)*innerHeight+'px';}
  const cache=new Map<string,string>();
  const busGuide=document.createElement('aside');busGuide.className='busGuide';busGuide.setAttribute('aria-live','polite');busGuide.hidden=true;const busGuideName=document.createElement('strong'),busGuideLine=document.createElement('span');busGuideName.textContent=transferGuide.toUpperCase()+' · RADIO ROMBONGAN';busGuide.append(busGuideName,busGuideLine);if(transfer)document.body.append(busGuide);
  let walkingPath:Point[]=[],navigationTime=-Infinity,navigationStage=-1;
  el('mapRoute').setAttribute('points',TERMINAL_ROUTE.map(p=>`${p.x+70},${p.z+57}`).join(' '));
  function text(id:string,value:string){if(cache.get(id)!==value){el(id).textContent=value;cache.set(id,value);}}
  let previous=performance.now(),frame=0,lastInputDraw=0,nextTick=-Infinity,lastTargetFps=0;
  let manualVelocity:MoveVector={x:0,z:0};
  let lastSafeGround:GroundPoint|null=null;
  function tick(now:number){
    frame=requestAnimationFrame(tick);if(document.hidden||budget.lost()){previous=now;nextTick=-Infinity;manualVelocity={x:0,z:0};return;}const targetFps=budget.targetFps();if(targetFps!==lastTargetFps){lastTargetFps=targetFps;nextTick=-Infinity;}const deadline=nextFrameDeadline(now,nextTick,targetFps);if(deadline===null)return;nextTick=deadline;const dt=Math.min(.1,Math.max(0,(now-previous)/1000));previous=now;const active=controls.playable(),step=active?dt:0;clock+=step*1000;
    let beforeX=hero.x,beforeZ=hero.z;
    const followingQueue=queuedBuilding!==null&&queueStage===2;
    if(!active||driving||cityVehicle||queuedBuilding!==null||entering||leavingBuilding)manualVelocity={x:0,z:0};
    if(driving||cityVehicle||queuedBuilding!==null||entering||leavingBuilding)lastSafeGround=null;
    city?.advanceQueues(hero,guardTalk?dt:step);
    const allBodies=humanBodies(world.scene),nearbyBodies=allBodies.filter(b=>Math.hypot(b.x-hero.x,b.z-hero.z)<12);
    if(!active)resetCityLook();
    if(hub&&active&&lookStick.lengthSq()>0){cameraYaw-=lookStick.x*dt*2.2*cameraPrefs.sensitivity*lookFactor();rig.orbitPitch(lookStick.y*dt*420*cameraPrefs.sensitivity*lookFactor());lastLook=now;}
    const forward=Number(keys.has('KeyW')||keys.has('ArrowUp'))-Number(keys.has('KeyS')||keys.has('ArrowDown'))-joy.y;
    const right=Number(keys.has('KeyD')||keys.has('ArrowRight'))-Number(keys.has('KeyA')||keys.has('ArrowLeft'))+joy.x;
    if(leavingBuilding&&city&&active){const b=leavingBuilding,next=stepQueueWalk(hero,doorwayPoint(b,12.9),step,2.1);hero.x=next.x;hero.z=next.z;if(next.yaw!==null&&next.travel>.00005){heading=next.yaw;}if(next.arrived){city.openDoor(b.number,0);leavingBuilding=null;if(b.number===SOUVENIR_NUMBER){clearDistrictVisit();toast('Oleh-oleh tersimpan. Sampai jumpa!');}else receiveStar(b.number);}}
    else if(entering&&city&&journeyBoard){
      const transition=entering,b=city.places.find(p=>p.number===transition.number);if(b&&active){
        const walkTo=(depth:number)=>{const next=stepQueueWalk(hero,doorwayPoint(b,depth),step,2.1);hero.x=next.x;hero.z=next.z;if(next.yaw!==null&&next.travel>.00005){heading+=Math.atan2(Math.sin(next.yaw-heading),Math.cos(next.yaw-heading))*followAlpha(14,step);}return next.arrived;};
        const look=b.yaw+Math.PI;if(!hub)cameraYaw+=Math.atan2(Math.sin(look-cameraYaw),Math.cos(look-cameraYaw))*followAlpha(4,step);
        if(transition.phase==='approach'&&walkTo(11.5)){transition.phase='open';transition.elapsed=0;}
        else if(transition.phase==='open'){transition.elapsed+=step;city.openDoor(b.number,Math.min(1,transition.elapsed/.8));if(transition.elapsed>=.8)transition.phase='walk';}
        else if(transition.phase==='walk'&&walkTo(8.35)){transition.phase='launch';transition.elapsed=0;}
        else if(transition.phase==='launch'){transition.elapsed+=step;if(transition.elapsed>=.16){if(!journeyBoard.launch(b.number,transition.code,transition.replay)){const p=doorwayPoint(b,11.5);hero.set(p.x,0,p.z);city.openDoor(b.number,0);entering=null;delete document.documentElement.dataset.cityEntry;}else transition.elapsed=-100000;}}
        if(entering)document.documentElement.dataset.cityEntry=entering.phase;
      }
    }else if(city&&cityVehicle){if(active){const before=cityVehicle;cityVehicle=city.drive(cityVehicle,forward,right,(simpleSprinting()||keys.has('Space')),step);city.update(cityVehicle);wheelAngle=(wheelAngle+wheelTravel(before,cityVehicle))%(Math.PI*2);bus=cityVehicle;if(!hub&&now-lastLook>1500)cameraYaw+=Math.atan2(Math.sin(bus.yaw-cameraYaw),Math.cos(bus.yaw-cameraYaw))*followAlpha(3,step);}hero.set(cityVehicle.x,0,cityVehicle.z);}
    else if(driving){
      if(active){const previousBus=bus;bus=stepBus(bus,forward,right,simpleSprinting()||keys.has('Space'),step);wheelAngle=(wheelAngle+wheelTravel(previousBus,bus))%(Math.PI*2);if(now-lastLook>1800){const delta=Math.atan2(Math.sin(bus.yaw-cameraYaw),Math.cos(bus.yaw-cameraYaw));cameraYaw+=delta*followAlpha(2,step);}
        if(transfer&&save.stage===3){const gate=nextTransferGate(bus,(save as TransferSave).gate);if(gate!==(save as TransferSave).gate){save={...save,gate} as TransferSave;persist();}if(bus.speed>7.5)bus.speed=7.5;}
        if(save.stage===3&&atTerminal(bus)&&(!transfer||(save as TransferSave).gate===TRANSFER_ROUTE.length))advance('arrive');}
      hero.set(bus.x,0,bus.z);
    }else if(active&&city&&queuedBuilding!==null){
      const guard=queueStage===3?city.guardPoint(queuedBuilding):null;const q=guard?{x:guard.x+Math.sin(city.places.find(b=>b.number===queuedBuilding)!.yaw)*1.6,z:guard.z+Math.cos(city.places.find(b=>b.number===queuedBuilding)!.yaw)*1.6}:city.queueApproach(queuedBuilding,queueStage);if(q){const next=stepQueueWalk(hero,q,step);hero.x=next.x;hero.z=next.z;if(next.yaw!==null&&next.travel>.00005){heading+=Math.atan2(Math.sin(next.yaw-heading),Math.cos(next.yaw-heading))*followAlpha(14,step);}if(next.arrived){if(queueStage===3){cityEnter();}else if(queueStage<2)queueStage++;else if(city.queueAhead(queuedBuilding)===0){queueAuthorized=queuedBuilding;queueStage=3;}}}
    }else if(active){
      const m=cameraMove(forward,right,cameraYaw),speed=((simpleSprinting()||fast||keys.has('ShiftLeft')||keys.has('ShiftRight'))&&life.canSprint()&&!comfortable()?4.4:2.8)*life.factor(hero)*walkFactor();
      const bodies=hub?nearbyBodies:[...nearbyBodies,...npcs],walkable=(x:number,z:number)=>walkAllowed(x,z)&&(!!city||!insideBus({x,z},bus));
      if(Math.hypot(m.x,m.z)>.01){const safe=recoverLocalGround(hero,lastSafeGround,bodies,walkable);if(safe){hero.set(safe.x,0,safe.z);beforeX=safe.x;beforeZ=safe.z;manualVelocity={x:0,z:0};controls.clear();resetCityLook();rig.reset();toast('Posisi aman dipulihkan.');}}
      manualVelocity=stepManualVelocity(manualVelocity,{x:m.x*speed,z:m.z*speed},step);
      const nextX=hero.x+manualVelocity.x*step,nextZ=hero.z+manualVelocity.z*step;
      const moved=sweepGround(hero,{x:nextX,z:nextZ},bodies,walkable);hero.x=moved.x;hero.z=moved.z;reportContact(moved.hit);if(walkable(hero.x,hero.z)&&clearGroundPoint(hero,bodies))lastSafeGround={x:hero.x,z:hero.z};
      if(Math.hypot(hero.x-beforeX,hero.z-beforeZ)>.001){const desired=Math.atan2(hero.x-beforeX,hero.z-beforeZ);heading+=Math.atan2(Math.sin(desired-heading),Math.cos(desired-heading))*followAlpha(14,step);}
    }
    if(city){document.documentElement.dataset.playerQueue=guardTalk?'serving':queuedBuilding===null?'idle':String(city.queueAhead(queuedBuilding));}
    if(!hub)life.tick(step,hero,active,simpleSprinting()||fast||keys.has('ShiftLeft')||keys.has('ShiftRight'),driving);
    const travelled=driving?0:Math.hypot(hero.x-beforeX,hero.z-beforeZ);audio.walk(travelled,active&&!driving&&!guardTalk);
    playerMotion.update(travelled,step,active&&!driving,followingQueue?.76:1.42);
    let companionTravel=0;
    if(!hub&&!transfer&&save.stage===5&&errands.stage===1&&active){const next=stepCompanion(hasan,hero,step,driving,bus);companionTravel=Math.hypot(next.x-hasan.x,next.z-hasan.z);
      if(next.gate!==hasan.gate){errands={...errands,escortGate:next.gate};persistErrands();}hasan=next;}
    hasanMotion.update(companionTravel,step,active);
    let bonusGoal:Point|null=errands.stage===0?hasan:errands.stage===1?hasan.waiting==='distance'||Math.hypot(hero.x-hasan.x,hero.z-hasan.z)>6.5?hasan:ESCORT_PATH[Math.min(3,hasan.gate+1)]:errands.stage===2?ERRAND_STATIONS.rizal:errands.stage===3?ERRAND_STATIONS.delivery:null;
    const walkingNavigation=!hub&&!transfer&&save.stage===5&&!driving&&(errands.stage===0||errands.stage===2||errands.stage===3);
    if(walkingNavigation&&bonusGoal){if(now-navigationTime>300||navigationStage!==errands.stage){walkingPath=walkingRoute(hero,bonusGoal);navigationTime=now;navigationStage=errands.stage;}bonusGoal=walkingPath.find((p,i)=>i>0&&Math.hypot(p.x-hero.x,p.z-hero.z)>1)??bonusGoal;}
    world.update(clock,city?city.bus():bus,save.stage,save.stage===2,hero,heading,hub?{target:null,parcel:false}:transfer?{target:save.stage>=4?STATIONS.arrival:save.stage===3?transferCue(bus,(save as TransferSave).gate).target:bus,parcel:false}:save.stage===5?{target:bonusGoal,parcel:errands.stage===3&&!driving}:undefined,wheelAngle);
    if(hub)world.luggage.visible=false;
    if(city&&journeyBoard)city.render(cityVehicle,wheelAngle,journeyBoard.available(),targetLevel);
    player.beginFrame();if(!driving&&!guardTalk&&cameraPrefs.mode!=='first')submit(player,hero.x,hero.z,heading,0,false,save.avatar==='female'?8:0,playerMotion);player.endFrame();
    if(crowd){crowd.beginFrame();submit(crowd,STATIONS.briefing.x,STATIONS.briefing.z,Math.atan2(hero.x+12,hero.z-17),clock*.00015,false,9);
    for(const n of npcs){
      n.waiting=npcWaiting(Math.hypot(n.x-hero.x,n.z-hero.z),n.waiting)||insideBus(n,bus,.9);let travel=0,travelYaw:number|null=null;
      if(active&&!n.waiting){const next=stepRoamingNpc(n,n.route,step,[hero,...npcs.filter(p=>p!==n),...allBodies],(x,z)=>walkAllowed(x,z)&&!insideBus({x,z},bus,.4));n.x=next.x;n.z=next.z;n.index=next.index;n.blockedFor=next.blockedFor;travel=next.travel;travelYaw=next.yaw;}else if(n.waiting)n.blockedFor=0;
      n.motion.update(travel,step,active);
      if(active){const desired=n.waiting?Math.atan2(hero.x-n.x,hero.z-n.z):travelYaw??n.yaw;n.yaw+=Math.atan2(Math.sin(desired-n.yaw),Math.cos(desired-n.yaw))*followAlpha(8,step);}
      submit(crowd,n.x,n.z,n.yaw,0,false,n.palette,n.motion);
    }
    if(save.stage===5){submit(crowd,hasan.x,hasan.z,hasanMotion.moving?hasan.yaw:Math.atan2(hero.x-hasan.x,hero.z-hasan.z),0,false,5,hasanMotion);submit(crowd,ERRAND_STATIONS.rizal.x,ERRAND_STATIONS.rizal.z,Math.atan2(hero.x-ERRAND_STATIONS.rizal.x,hero.z-ERRAND_STATIONS.rizal.z),clock*.00015,false,9);}
    crowd.endFrame();}
    const guidePoint=magicBoarding&&save.stage<4?{x:bus.x-3,z:bus.z+1.5}:STATIONS.arrival;
    if(salma){salma.beginFrame();if(!magicBoarding||!driving||save.stage>=4)submit(salma,guidePoint.x,guidePoint.z,Math.atan2(hero.x-guidePoint.x,hero.z-guidePoint.z),clock*.00016,false,transfer&&save.avatar==='male'?0:8);salma.endFrame();}
    cameraPresentation.update(hero,cameraYaw,step);rig.framing=cameraPresentation.framing;
    if(guardTalk&&guardNumber!==null&&city){const g=city.guardPoint(guardNumber);if(g){camera.position.set(hero.x,save.avatar==='female'?1.52:1.64,hero.z);camera.lookAt(g.x,1.58,g.z);camera.updateMatrixWorld();guardTalk.layout(camera,g);}}else rig.update(cameraPresentation.focus.x,cameraPresentation.focus.z,cameraPresentation.focus.yaw,dt,{vehicle:driving,eye:save.avatar==='female'?1.52:1.64});
    const targetFov=guardTalk?58:driving&&!reducedMotion.matches?61+Math.abs(bus.speed)*.45:61;
    if(Math.abs(camera.fov-targetFov)>.02){camera.fov+=(targetFov-camera.fov)*(reducedMotion.matches?1:followAlpha(3,guardTalk?dt:step));camera.updateProjectionMatrix();}
    const goal=city?.places.find(b=>b.number===targetLevel)?.door??boardPoint??(transfer?(save.stage>=4?STATIONS.arrival:save.stage===3?transferCue(bus,(save as TransferSave).gate).target:bus):save.stage===5?(bonusGoal??STATIONS.arrival):save.stage===2?bus:DISTRICT_STEPS[save.stage].target);
    if(cityMinimap){cityMinimap.update(hero,driving?bus.yaw:heading,targetLevel,now);const cue=cityMinimap.cue(),waypoint=cue.waypoint;if(navigationArrow){navigationArrow.visible=!!waypoint&&active&&!driving&&!entering&&!leavingBuilding&&queuedBuilding===null&&!guardTalk;if(navigationArrow.visible&&waypoint){navDirection.set(waypoint.x-hero.x,0,waypoint.z-hero.z);const length=navDirection.length();if(length>.85){navDirection.multiplyScalar(1/length);navigationArrow.position.set(hero.x+navDirection.x*.55,.28,hero.z+navDirection.z*.55);navigationArrow.setDirection(navDirection);navigationArrow.setLength(Math.min(2.4,length-.55),Math.min(.7,(length-.55)*.55),.46);}else navigationArrow.visible=false;}}}
    else{el('mapPlayer').setAttribute('transform',`translate(${hero.x+70} ${hero.z+57}) rotate(${180-(driving?bus.yaw:heading)*180/Math.PI})`);el('mapGoal').setAttribute('cx',String(goal.x+70));el('mapGoal').setAttribute('cy',String(goal.z+57));}
    const bonusTitles=['Opsional: temui Pak Hasan','Dampingi Pak Hasan ke halte','Opsional: temui petugas kedai','Antar paket ke Bu Salma','Semua bantuan selesai'];
    const escortHint=hasan.waiting==='distance'?'Pak Hasan menunggu. Kembali mendekat; jaga jarak maksimal 7 m.':hasan.waiting==='vehicle'?'Turun dari kendaraan untuk berjalan bersama Pak Hasan.':hasan.waiting==='bus'?'Bus menghalangi jalur Pak Hasan. Pindahkan kendaraan dahulu.':hasan.gate===3?'Pak Hasan sudah di halte. Bicara dengannya untuk menerima reward.':'Berjalan bersama di jalur menuju halte. Pak Hasan menunggu bila kamu menjauh.';
    const bonusDetails=['Ada jemaah yang membutuhkan teman berjalan. Ikuti penanda emas di pelataran.',escortHint,'Pak Rizal berada di deretan kedai sebelah utara penginapan.','Bawa paket ke pelataran terminal, lalu serahkan melalui Interaksi.','Dua misi tambahan selesai. Lanjutkan manasik atau jelajahi kawasan.'];
    if(!hub){text('missionTitle',save.stage===5?bonusTitles[errands.stage]:DISTRICT_STEPS[save.stage].title);text('missionDetail',save.stage===5?bonusDetails[errands.stage]:DISTRICT_STEPS[save.stage].detail);text('objectiveNumber',save.stage<5?`MISI ${save.stage+1} / 5`:errands.stage===4?'2/2 BANTUAN SELESAI':'MISI TAMBAHAN · '+(errands.stage<2?'1/2':'2/2'));el('missionFill').style.width=(save.stage===5?[0,25,50,75,100][errands.stage]:save.stage*20)+'%';text('districtCoins',String(districtReward(save)+(save.stage===5?errandReward(errands):0)));}
    if(transfer){const gate=(save as TransferSave).gate;text('missionTitle',save.stage<3?(muzdalifahToMina?'Naik bus Muzdalifah → Mina':minaToArafah?'Naik bus Mina → Arafah':arafahToMuzdalifah?'Naik bus malam ke Muzdalifah':'Naik bus rombongan'):save.stage===3?(muzdalifahToMina?'Muzdalifah → Mina · Aqabah':minaToArafah?'Mina → Arafah · bersama rombongan':arafahToMuzdalifah?'Arafah → Muzdalifah · malam':'Menuju '+transfer.title):'Temui '+transferGuide+' di terminal');text('missionDetail',save.stage<3?'Dekati bus dan pilih NAIK BUS. '+transferGuide+' menunggu rombongan siap berangkat.':save.stage===3?'Ikuti garis rute. Pelan di tikungan, lalu rem di terminal.':'Parkir dan turun dari bus, lalu dekati '+transferGuide+' untuk memulai misi.');text('objectiveNumber','PERJALANAN KE LEVEL '+transfer.number);el('missionFill').style.width=(save.stage>=4?100:Math.round(gate/TRANSFER_ROUTE.length*85))+'%';}
    if(hub&&journeyBoard){const p=journeyBoard.progress();text('missionTitle',journeyBoard.targetTitle(targetLevel));text('missionDetail',queuedBuilding!==null?'Tetap di barisan sampai giliran Anda.':cityVehicle?'Kemudikan '+(city?.label(cityVehicle.kind)??'kendaraan')+' menuju gedung tujuan.':'Pilih tujuan di papan. Naik kendaraan atau berjalan ke pintu gedung.');text('objectiveNumber',p.done+' / '+p.total+' LEVEL SELESAI');el('missionFill').style.width=(p.done/p.total*100)+'%';}
    if(transfer){busGuide.hidden=!driving||!active;const gate=(save as TransferSave).gate;const line=save.stage>=4?'Kita sudah sampai. Pilih TURUN BUS, lalu temui saya di pelataran terminal.':gate<8?(muzdalifahToMina?'Kita menuju Mina pada 10 Zulhijah. Bawa tujuh kerikil dan ikuti petugas di Jamarat.':minaToArafah?'Kita berangkat dari Mina menuju Arafah pada pagi 9 Zulhijah. Ikuti rute dengan tenang dan lanjutkan talbiyah.':arafahToMuzdalifah?'Kita meninggalkan Arafah setelah matahari terbenam. Lanjutkan talbiyah dan kemudikan bus dengan tenang menuju Muzdalifah.':'Ikuti garis rute ke kiri, lalu kelilingi kawasan. Tidak perlu mengebut; saya menemanimu lewat radio.'):gate<16?'Lihat bangunan di sepanjang jalan. Pelankan bus di tikungan dan jaga rombongan tetap nyaman.':gate<21?'Sebentar lagi tiba di lokasi '+transfer.title+'. Persiapanmu dan bekal akan terbawa ke misi.':'Terminal ada di depan. Tahan Rem sampai bus berhenti, lalu turun untuk bertemu saya.';if(busGuideLine.textContent!==line)busGuideLine.textContent=line;}
    const navigation=!city&&driving&&save.stage===3;if(!city)el('mapRoute').toggleAttribute('hidden',!navigation&&!walkingNavigation);el('routeCue').hidden=!navigation&&!walkingNavigation;
    if(navigation){el('mapRoute').setAttribute('points',(transfer?TRANSFER_ROUTE:TERMINAL_ROUTE).map(p=>`${p.x+70},${p.z+57}`).join(' '));const cue=transfer?transferCue(bus,(save as TransferSave).gate):routeCue(bus);text('routeCue',cue.text+' · '+cue.remaining+' m');}
    else if(walkingNavigation){el('mapRoute').setAttribute('points',walkingPath.map(p=>`${p.x+70},${p.z+57}`).join(' '));text('routeCue',errands.stage===0?'Ikuti rute jalan kaki ke Pak Hasan':errands.stage===2?'Ikuti rute jalan kaki ke kedai':'Ikuti rute jalan kaki ke pembimbing');}
    if(!city){text('targetDistance',Math.round(Math.hypot(hero.x-goal.x,hero.z-goal.z))+' m');text('locationName',hero.x>28?'TERMINAL & JALAN TIMUR':Math.abs(hero.z)>20?'JALAN ROMBONGAN':'PELATARAN PENGINAPAN');}
    text('speed',String(Math.round(Math.abs(bus.speed)*3.6)));el('vehicleInfo').hidden=!driving;el('brakeButton').hidden=!driving;el('fastButton').hidden=!!hub||driving;text('movementLabel',driving?'W/S · MAJU / MUNDUR':'WASD · JALAN');if(cityVehicle)el('vehicleInfo').querySelector('small')!.textContent=city?.label(cityVehicle.kind).toUpperCase()??'';
    let prompt='';
    if(driving)prompt=Math.abs(bus.speed)<=.5?'Turun bus':'Berhenti untuk turun';
    else if(Math.hypot(hero.x+12,hero.z-17)<2.8)prompt='Bicara dengan Pak Farid';
    else if(save.stage===1&&Math.hypot(hero.x+5,hero.z-15)<2.2)prompt='Ambil koper';
    else if(insideBus(hero,bus,2.2))prompt='Naik bus';
    else if(Math.hypot(hero.x-30,hero.z+12)<2.8)prompt='Bicara dengan '+arrivalGuide;
    if(!transfer&&!driving&&save.stage===5&&Math.hypot(hero.x-hasan.x,hero.z-hasan.z)<2.8)prompt='Bicara dengan Pak Hasan';
    else if(!transfer&&!driving&&save.stage===5&&Math.hypot(hero.x-ERRAND_STATIONS.rizal.x,hero.z-ERRAND_STATIONS.rizal.z)<2.8)prompt='Bicara dengan Pak Rizal';
    else if(!prompt&&npcs.some(n=>Math.hypot(hero.x-n.x,hero.z-n.z)<2))prompt='Sapa jemaah';
    if(city){const entry=city.entrance(hero),v=city.near(hero),tail=city.queueNear(hero);prompt=queuedBuilding!==null?'Batalkan antrean':cityVehicle?(Math.abs(cityVehicle.speed)<=.5?'Turun '+city.label(cityVehicle.kind):'Rem dahulu'):entry?.number===SOUVENIR_NUMBER?(Math.hypot(hero.x-(city.guardPoint(SOUVENIR_NUMBER)?.x??Infinity),hero.z-(city.guardPoint(SOUVENIR_NUMBER)?.z??Infinity))<=3.5?'Periksa oleh-oleh':''):tail!==null||entry?'Masuk antrean':v?'Naik '+city.label(v.kind):boardPoint&&Math.hypot(hero.x-boardPoint.x,hero.z-boardPoint.z)<5?'Baca peta perjalanan':'';}
    if(city&&pendingExit!==null&&!cityVehicle&&queuedBuilding===null){const b=city.places.find(b=>b.number===pendingExit);if(b&&Math.hypot(hero.x-b.door.x,hero.z-b.door.z)<5)prompt='Terima bintang';}if(entering||leavingBuilding||guardTalk)prompt='';el('interactButton').hidden=!prompt;el<HTMLButtonElement>('interactButton').disabled=driving&&Math.abs(bus.speed)>.5;if(!hub){let a:Point=hero;if(driving||prompt.startsWith('Naik bus'))a=bus;else if(prompt.includes('Farid'))a=STATIONS.briefing;else if(prompt.includes('Hasan'))a=hasan;else if(prompt.includes('Rizal'))a=ERRAND_STATIONS.rizal;else if(prompt.includes(arrivalGuide))a=guidePoint;else if(prompt.includes('koper'))a=STATIONS.luggage;publishWorldAction(camera,a.x,2.15,a.z,!!prompt);}
    const actionLabel=contextualActionLabel(prompt);text('interactButton',actionLabel);el('interactButton').setAttribute('aria-label',actionLabel);text('actionHint',hub&&journeyBoard?questHudHint({entering:!!entering,leaving:!!leavingBuilding,queue:queuedBuilding!==null?city?.queueAhead(queuedBuilding)??null:null,building:queuedBuilding,vehicle:cityVehicle?city?.label(cityVehicle.kind)??'kendaraan':null,prompt,suggestion:journeyBoard.suggestion(),target:targetLevel,title:journeyBoard.targetTitle(targetLevel)}):prompt||'Dekati pembimbing atau tujuan berikutnya');
    if(hub)paintCityPrompt(prompt);else{label('npcFarid',STATIONS.briefing);label('npcSalma',guidePoint);if(magicBoarding&&driving&&save.stage<4)el('npcSalma').hidden=true;label('npcHasan',hasan);label('npcRizal',ERRAND_STATIONS.rizal);if(save.stage!==5){el('npcHasan').hidden=true;el('npcRizal').hidden=true;}}city?.updateGuards(hero,guardTalk?dt:step,camera,active||!!guardTalk,guardNumber);if(hub){for(const id of ['npcFarid','npcSalma','npcHasan','npcRizal'])el(id).hidden=true;}const typing=!!guardTalk&&document.activeElement instanceof HTMLInputElement;if(!typing||now-lastInputDraw>=90){lastInputDraw=now;budget.draw(now,world.scene,camera,!active&&!guardTalk||typing);}if(renderer.info.render.frame>0&&!budget.lost())document.documentElement.dataset.districtRendered='true';
  }
  if(hub){
    installTicketAutosave(hub.access.program,true);
    const canChoose=()=>started&&!entering&&!guardTalk&&!dialog.open&&!intro.open&&settingsPanel.hidden&&!cityVehicle&&queuedBuilding===null&&!leavingBuilding;
    mountAffiliateHud(gear,()=>started&&!entering&&!guardTalk&&!dialog.open&&!intro.open);
    mountCharacterMenu(gear,{getAvatar:()=>save.avatar,program:hub.access.program,canOpen:canChoose,apply:a=>{save={...save,avatar:a};avatar.value=a;controls.clear();makePlayer();persist();canvas.focus();}});
  }else mountSimplePlayHud('district',{getAvatar:()=>save.avatar,canOpen:()=>!driving&&!entering&&!guardTalk});
  if(import.meta.env.DEV){
    const lights:string[]=[],colorMapsNotSRGB:string[]=[];let casters=0;
    world.scene.traverse(o=>{if(o instanceof THREE.Light)lights.push(o.type+':'+o.intensity);if(o instanceof THREE.Mesh){if(o.castShadow)casters++;for(const m of Array.isArray(o.material)?o.material:[o.material])if('map'in m&&m.map instanceof THREE.Texture&&m.map.colorSpace!==THREE.SRGBColorSpace)colorMapsNotSRGB.push(m.type);}});
    Object.defineProperty(window,'__districtDebug',{configurable:true,value:Object.freeze({snapshot:()=>({stage:save.stage,transfer:transfer?{id:transfer.id,gate:(save as TransferSave).gate}:null,avatar:save.avatar,life:life.snapshot(),driving,x:hero.x,z:hero.z,heading,cameraYaw,bus:{...bus},errands:{...errands},hasan:{...hasan},calls:renderer.info.render.calls,performance:budget.snapshot(),npcs:npcs.length,waiting:npcs.filter(n=>n.waiting).length,playable:controls.playable(),presentation:{focus:{...cameraPresentation.focus},framing:{...rig.framing},camera:camera.position.toArray(),fov:camera.fov,locomotion:{moving:playerMotion.moving,phase:playerMotion.phase,...playerMotion.pose},wheels:world.wheels.map(w=>({front:w.front,steer:w.steering.rotation.y,roll:w.rolling.rotation.x}))},lighting:{lights:[...lights],casters,environment:!!world.scene.environment,shadowMap:renderer.shadowMap.enabled,toneMapping:renderer.toneMapping,colorMapsNotSRGB:[...colorMapsNotSRGB]}})})});
  }
  frame=requestAnimationFrame(tick);
  window.addEventListener('pagehide',e=>{controls.clear();audio.stop();if(e.persisted)return;cancelAnimationFrame(frame);cancelAnimationFrame(resizeFrame);canvasObserver?.disconnect();window.removeEventListener('resize',scheduleResize);window.removeEventListener('orientationchange',scheduleResize);document.removeEventListener('fullscreenchange',onFullscreen);viewport?.removeEventListener('resize',scheduleResize);promptObserver?.disconnect();cityMinimap?.dispose();if(navigationArrow){world.scene.remove(navigationArrow);navigationArrow.dispose();}journeyBoard?.dispose();city?.dispose();life.dispose();controls.dispose();audioEvents.abort();audio.dispose();player.dispose();crowd?.dispose();salma?.dispose();budget.dispose();world.dispose();renderer.dispose();},{once:true});
}
if(new URLSearchParams(location.search).has('board')){document.documentElement.classList.add('districtHubLoading');void import('./districtBoard.ts').then(async m=>{const access=await m.verifyDistrictBoard();save={...save,stage:0,avatar:journeyAvatar(save.avatar)};document.documentElement.classList.remove('districtHubLoading');boot({access,module:m});}).catch(error=>{document.documentElement.classList.remove('districtHubLoading');el('districtError').hidden=false;el('districtError').querySelector('h2')!.textContent='GAME BELUM DAPAT DIMUAT';el('errorMessage').textContent=error instanceof Error?error.message:'Buka kembali magic link pribadi.';const panel=el('districtError');panel.querySelectorAll('a').forEach(a=>a.remove());const a=document.createElement('a');a.className='primary';a.href=tenantUrl('./lp3?member=required');a.textContent='Masuk kembali';panel.append(a);});}else if(requestedTransfer&&!transfer){location.replace(tenantUrl('./adventure-map.html?journey='+readSetup()?.program));}else try{boot();}catch(error){intro.hidden=true;if(intro.open)intro.close();el('districtError').hidden=false;el('errorMessage').textContent='Kawasan membutuhkan WebGL. '+(error instanceof Error?error.message:'Coba muat ulang browser.');console.error(error);}
