import {deliveryInfo,type Delivery} from './memberGuidance.ts';
import {createAutoCodeSetup} from './autoCodeSetup.ts';
import { timeoutSignal } from './requestTimeout.ts';
export const threadsIcon='<path d="M17.8 9.6c-.4-3-2.3-4.7-5.6-4.7-4.4 0-7 3.2-7 7.1s2.5 7.1 7 7.1c3.7 0 6.6-2.1 6.6-5.2 0-2.7-2.1-4.3-5.4-4.3-2.7 0-4.3 1.4-4.3 3.1 0 1.6 1.3 2.7 3 2.7 2.2 0 3.8-2 3.8-5.1 0-2.3-1.3-3.8-3.4-3.8-1.4 0-2.4.5-3.2 1.4"/>';
export const speakerIcon='<path d="M3 11v2a2 2 0 0 0 2 2h2l3 5h2l-2-5 10 4V5L7 9H5a2 2 0 0 0-2 2Z"/><path d="M22 9v6"/>';
type Platform='threads'|'whatsapp'|'instagram';
type Destination='threads'|'status'|'instagram';
export const instagramIcon='<rect x="3" y="3" width="18" height="18" rx="5"/><circle cx="12" cy="12" r="4"/><circle cx="17.5" cy="6.5" r=".8" fill="currentColor"/>';
const platformName=(p?:Platform)=>p==='instagram'?'Instagram':p==='threads'?'Threads':'WhatsApp';
const destinationPlatform=(id:Destination):Platform=>id==='status'?'whatsapp':id;
const isOAuthPlatform=(p?:Platform):p is 'threads'|'instagram'=>p==='threads'||p==='instagram';
export function instagramAuthorizationUrl(value: unknown):string {
 if(typeof value!=='string')throw Error('URL otorisasi tidak valid.');
 const url=new URL(value);if(url.protocol!=='https:'||url.username||url.password||url.port||!['instagram.com','www.instagram.com','api.instagram.com'].includes(url.hostname))throw Error('URL otorisasi tidak valid.');return url.href;
}
type Target={id:string;name:string;type:string};
type Package=Delivery&{id:string;target_id:string;destination:string;dispatch_state:string;start_date:string;duration:number;total:number;accepted:number;published:number;queued:number;issues:number;cancelled:number};
type State={lobby_flow?:string;affiliate_ready?:boolean;code_ready?:boolean;coupon_ready?:boolean;parent_ready?:boolean;codes_locked?:boolean;pilot?:boolean;packages?:Package[];renewal_available?:boolean;renewal_campaign_ids?:string[];created?:number;already?:boolean;platform?:Platform;resumable?:boolean;cancellable?:boolean;disconnectRequested?:boolean;waReconnect?:boolean;igReconnect?:boolean;disconnectNote?:string;expired?:boolean;scanned?:boolean;identityPending?:boolean;qrcode?:string;qrPendingReason?:'not_ready'|'unsupported_format';options?:Target[];targets?:Target[];status?:string;username?:string;accountId?:string;enabled?:boolean;url?:string;error?:string};
async function request(action:string,data:Record<string,unknown>={}):Promise<State>{
 const res=await fetch('/api/threads?action='+action,{method:'POST',credentials:'same-origin',cache:'no-store',headers:{'Content-Type':'application/json'},body:JSON.stringify(data),signal:timeoutSignal(['wa-start','wa-poll','wa-reconnect-start','wa-reconnect-poll'].includes(action)?55000:25000)});
 const d=await res.json();if(!res.ok)throw Object.assign(Error(d.error||'Layanan AUTOJUALAN belum tersedia.'),{status:res.status});return d;
}
export async function paidMember(){try{const r=await fetch('/api/registration',{credentials:'same-origin',cache:'no-store',signal:timeoutSignal(8000)});const d=await r.json();return r.ok&&d.registration?.status==='approved'&&!d.registration.access_suspended;}catch{return false;}}
export function threadsContent(options:{lobby?:boolean;onActivationChange?:()=>void}={}){
 const body=document.createElement('div');body.className='memberThreadsContent autojualanContent';
 const intro=document.createElement('p');intro.className='autoStepTitle';intro.textContent='Memeriksa misi Anda…';
 const info=document.createElement('p');info.className='autojualanRule';info.textContent='Pilih satu akun. Dengan satu HP, gunakan Threads atau Instagram profesional. Untuk Status WhatsApp, siapkan layar kedua untuk QR.';
 const make=(label:string,cls='')=>{const b=document.createElement('button');b.type='button';b.textContent=label;b.className=cls;return b;};
 const gate=document.createElement('section');gate.className='autoTargets';gate.hidden=true;
 const gateTitle=document.createElement('strong');gateTitle.textContent='Misi 1: Siapkan kode jualan';
 const gateText=document.createElement('p');
 const gateLink=make('Atur kode affiliate & kupon','autoCodeCTA');
 const gateCheck=make('Cek ulang','autoSecondary');gateCheck.onclick=()=>void refresh(false);
 gate.append(gateTitle,gateText,gateLink,gateCheck);
 const cards=document.createElement('div');cards.className='autojualanCards';
 const buttons={} as Record<Destination,HTMLButtonElement>,details={} as Record<Destination,HTMLParagraphElement>,descriptions={} as Record<Destination,HTMLParagraphElement>;
 const entries: {id:Destination;name:string;desc:string;icon:string}[]=[
  {id:'threads',name:'Threads',desc:'Login di halaman resmi Threads dan beri izin. Setelah kembali, aktifkan jadwal promosi.',icon:threadsIcon},
  {id:'status',name:'Status WhatsApp',desc:'Buka QR di komputer atau HP kedua, lalu pindai dari WhatsApp di HP Anda.',icon:'<circle cx="12" cy="12" r="9" stroke-dasharray="4 3"/><circle cx="12" cy="12" r="5"/>'},
  {id:'instagram',name:'Instagram',desc:'Gunakan akun profesional (Bisnis atau Kreator). Masuk di halaman resmi Instagram untuk memberi izin koneksi. Setelah tersambung, aktifkan jadwal Reels secara terpisah.',icon:instagramIcon}
 ];
 for(const p of entries){const card=document.createElement('section');card.className='autojualanPlatform '+destinationPlatform(p.id);const title=document.createElement('div');title.className='autoCardTitle';const symbol=document.createElement('span');symbol.className='autoCardSymbol';symbol.innerHTML='<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'+p.icon+'</svg>';const h=document.createElement('strong');h.textContent=p.name;title.append(symbol,h);const desc=document.createElement('p');desc.textContent=p.desc;desc.className='autoCardDescription';descriptions[p.id]=desc;const detail=document.createElement('p');detail.className='autoCardStatus';detail.hidden=true;details[p.id]=detail;const btn=make('Hubungkan '+platformName(destinationPlatform(p.id)),'autoConnect '+destinationPlatform(p.id));buttons[p.id]=btn;card.append(title,desc,detail,btn);cards.append(card);}
 const lockedInstagramNote=document.createElement('p');lockedInstagramNote.className='autojualanRule';lockedInstagramNote.hidden=true;lockedInstagramNote.setAttribute('role','status');
 const switchPlatform=make('Pilih akun lain','autoSecondary');switchPlatform.hidden=true;
 const note=document.createElement('p');note.className='threadsNote';note.setAttribute('role','status');note.hidden=true;
 const qrBox=document.createElement('section');qrBox.className='autoQr';qrBox.hidden=true;const qr=document.createElement('img');qr.alt='QR untuk menautkan WhatsApp';qr.hidden=true;const steps=document.createElement('p');steps.textContent='Buka Member Area di komputer atau HP kedua untuk menampilkan QR ini. Di HP yang memiliki WhatsApp: Perangkat tertaut → Tautkan perangkat → pindai QR. Jangan bagikan QR Anda.';const qrTitle=document.createElement('strong');qrTitle.textContent='Kode QR WhatsApp';const qrStatus=document.createElement('p');qrStatus.setAttribute('role','status');qrStatus.textContent='Menyiapkan QR…';qrBox.append(qrTitle,qrStatus,qr,steps);
 const targetBox=document.createElement('section');targetBox.className='autoTargets';targetBox.hidden=true;
 const autoBox=document.createElement('section');autoBox.className='autoTargets';autoBox.hidden=true;
 const cancelPending=make('Batalkan koneksi / pilih akun lain','disconnect');cancelPending.hidden=true;
 const cancelReconnect=make('Batalkan penyambungan ulang','autoSecondary');cancelReconnect.hidden=true;
 const removeOldWa=make('Lepaskan akun lama','disconnect');removeOldWa.hidden=true;
 const checkThreads=make('Cek kembali koneksi','autoSecondary');checkThreads.hidden=true;let wasThreadsPending=false;
 let gen=0,busy=false,platform:Platform|undefined,status='none',timer:ReturnType<typeof setTimeout>|undefined,deadline=0,pollErrors=0,resumable=false,cancellable=false,disconnectRequested=false;
 let canReconnect=false,reconnecting=false,statusError=false,preferredPlatform:Platform|undefined,codeRequested=false,statusSignature='';
 let qrShown=false,qrWaitSince=0;
 let affiliateReady=false,readinessKnown=false,setupOpen=false,opened=false,accountId:string|undefined,autoState='Memeriksa Autojualan';let autoTimer:ReturnType<typeof setTimeout>|undefined;
 const setup=createAutoCodeSetup(()=>request('auto-status'),()=>{setupOpen=false;options.onActivationChange?.();void refresh(false);say('Kode tersimpan. Sekarang pilih tempat promosi.');},()=>{setupOpen=false;update();void loadAuto();});
 function openCodes(){
  if(setupOpen)return;
  if(busy||!readinessKnown){codeRequested=true;if(!busy&&opened)void refresh(false);return;}
  codeRequested=false;if(affiliateReady)return;
  setupOpen=true;update();void setup.open();
 }
 function setPreferredPlatform(p?:Platform){preferredPlatform=p;update();}
 switchPlatform.onclick=()=>setPreferredPlatform(undefined);
 gateLink.onclick=openCodes;
 function stopAutoTimer(){if(autoTimer!==undefined)clearTimeout(autoTimer);autoTimer=undefined;}
 async function loadAuto(){
  stopAutoTimer();const id=gen;
  try{
   const d=await request('auto-status');if(id!==gen)return;
   readinessKnown=true;gateTitle.textContent='Misi 1: Siapkan kode jualan';gateLink.hidden=false;gateCheck.textContent='Cek ulang';affiliateReady=d.affiliate_ready===true;gate.hidden=affiliateReady||setupOpen;const missing=[!d.code_ready?'kode affiliate':'',!d.coupon_ready?'kode kupon':'',!d.parent_ready?'kupon induk':''].filter(Boolean);gateText.textContent=missing.length?'Lengkapi '+missing.join(', ')+'. Kode ini untuk link jualan dan potongan harga pembeli.':'Periksa pengaturan affiliate dan kupon Anda.';update();
   if(codeRequested){codeRequested=false;openCodes();}
   if(status!=='connected'||setupOpen){autoBox.hidden=true;return;}
   autoBox.replaceChildren();autoBox.hidden=false;
   const h=document.createElement('strong');h.textContent=d.pilot?'Uji Autojualan · 30 hari':'Jadwal Autojualan';autoBox.append(h);
   const packages=d.packages??[],ids=platform==='threads'?['feed']:platform==='instagram'?['reels']:['status'];
   const count=platform==='instagram'?30:platform==='threads'?150:120;
   const renewalIds=Array.isArray(d.renewal_campaign_ids)?d.renewal_campaign_ids:[];
   const renewal=packages.length>0&&d.renewal_available===true&&renewalIds.length===packages.length&&renewalIds.every(i=>typeof i==='string'&&packages.some(p=>p.id===i));
   autoState=renewal?'Autojualan selesai':packages.length?(packages.every(p=>p.total>0&&p.published===p.total)?'Autojualan selesai':packages.some(p=>p.dispatch_state==='approved'&&(typeof p.cancelled!=='number'||p.cancelled<p.total))?'Autojualan aktif':'Autojualan dihentikan'):'Autojualan belum aktif';
   update();
   const add=(message:string)=>{const p=document.createElement('p');p.textContent=message;autoBox.append(p);};
   if(packages.length){
    const total=packages.reduce((sum,p)=>sum+p.total,0),published=packages.reduce((sum,p)=>sum+p.published,0),issues=packages.reduce((sum,p)=>sum+p.issues,0);
    if(platform==='instagram')add(packages.reduce((sum,p)=>sum+p.accepted,0)+'/'+total+' Reels diterima untuk jadwal');
    add(published+'/'+total+' konten terbit'+(issues?' · '+issues+' perlu diperiksa':''));
    const progress=document.createElement('progress');progress.max=Math.max(1,total);progress.value=published;progress.setAttribute('aria-label','Konten terbit');autoBox.append(progress);
    for(const message of deliveryInfo(packages))add(message);
    const complete=packages.every(p=>p.total>0&&p.published===p.total);
    if(renewal){add('Paket selesai. Akun tetap terhubung.'+(published<total?' '+(total-published)+' konten tidak terbit dan tidak dikirim ulang.':''));}
    else if(complete){add('Selesai · seluruh konten terbit.');}
    else if(packages.some(p=>p.dispatch_state==='approved'&&(typeof p.cancelled!=='number'||p.cancelled<p.total))){
     const stop=make('Hentikan jadwal','disconnect');stop.onclick=async()=>{if(!confirm('Cabut izin publikasi? Jadwal tertunda akan dibatalkan; posting yang sudah terbit tidak dihapus.'))return;stop.disabled=true;try{await request('auto-stop',{confirm:true});options.onActivationChange?.();await loadAuto();say('Penghentian diminta. Periksa progres pembatalan.');}catch(e){say(e instanceof Error?e.message:'Gagal menghentikan.');stop.disabled=false;}};const manage=document.createElement('details');const summary=document.createElement('summary');summary.textContent='Kelola jadwal';manage.append(summary,stop);autoBox.append(manage);
     add('Jadwal disetujui. Kode terkunci selama paket berjalan.');
    }else add('Paket dihentikan. Hubungi admin untuk bantuan.');
    const manageBox=autoBox.querySelector('details');if(!renewal)autoBox.append(makeRefresh());if(manageBox)autoBox.append(manageBox);
    if(!renewal){
     if(packages.some(p=>p.queued>0||p.issues>0||p.accepted>p.published))autoTimer=setTimeout(()=>{if(id===gen&&body.isConnected&&!document.hidden)void loadAuto();},15000);
     return;
    }
   }
   if(!affiliateReady){add('Lengkapi kode pribadi dahulu.');return;}
   if(!d.enabled){add('Autojualan belum tersedia.');return;}
   if(renewal)add(count+' '+(platform==='instagram'?'Reels':'konten')+' baru selama 30 hari mulai besok.');
   else {
   add('Akun terhubung. Jadwal belum aktif. Jika kamu setuju sekarang, paket dimulai '+new Date(Date.now()+86400000).toLocaleDateString('id-ID',{timeZone:'Asia/Jakarta',day:'numeric',month:'long',year:'numeric'})+' WIB.');
   add(platform==='instagram'?'30 Reels · 1/hari pukul 19.00 WIB mulai besok. Caption dan DM otomatis untuk komentar kata kunci, dengan link affiliate Kontes 50 Juta milik Anda.':count+' konten promosi selama 30 hari mulai besok ('+(platform==='threads'?5:4)+' konten per hari). Link affiliate dan kupon Anda ikut dipasang.');
   add('Aktifkan hanya jika Anda setuju memberi izin publikasi pada akun ini.');
   }
   if(status==='connected'){
    const activate=make(renewal?'Aktifkan Ulang Autojualan':platform==='instagram'?'AKTIFKAN AUTOJUALAN INSTAGRAM':'Aktifkan Autojualan','autoCodeCTA');
    activate.disabled=busy||!accountId;
    activate.onclick=async()=>{
     if(busy||status!=='connected'||id!==gen||!accountId)return;
     const expected=accountId,p=platform,names=p==='instagram'?'Instagram Reels':p==='threads'?'Threads':'Status WhatsApp';
     if(p!=='threads'&&p!=='whatsapp'&&p!=='instagram')return;
     if(!confirm(p==='instagram'?'Saya mengizinkan Repliz mempublikasikan 30 Reels (1/hari, mulai besok pukul 19.00 WIB) di akun Instagram yang terhubung. Caption mengajak berkomentar kata kunci; hanya komentar kata kunci tepat yang menerima DM otomatis berisi link affiliate Kontes saya, maksimum 1 DM per orang per posting dalam 30 hari. Kode terkunci selama paket; jadwal dapat dihentikan. Lanjutkan?':'Saya mengizinkan '+count+' posting promosi AUTOJUALAN selama 30 hari mulai besok pada '+names+' dari akun yang terhubung saat ini. Konten memakai link affiliate dan kupon saya. Kode affiliate, link dan kupon dikunci selama paket aktif. Paket ini hanya dibuat sekali. Jadwal dikirim ke layanan pihak ketiga dan dapat dihentikan dari AUTOJUALAN. Lanjutkan?'))return;
     activate.disabled=true;busy=true;update();stopAutoTimer();
     try{
      const result=await request('auto-activate',{consent:true,target_ids:ids,expected_account:expected,...(renewal?{renewal:true,renewal_campaign_ids:renewalIds}:{}),...(p==='whatsapp'?{allow_status:true}:p==='instagram'?{ig_publication_consent:true}:{})});options.onActivationChange?.();
      if(id!==gen)return;
      await refresh(false);
      say(result.already?'Paket sudah ada. Periksa progres.':(renewal?'Paket baru dibuat. Jadwal dikirim bertahap':'Paket dibuat. Jadwal dikirim bertahap')+'; progres diperbarui otomatis. Anda boleh menutup game.');
     }catch(e){if(id===gen){const message=e instanceof Error?e.message:'Aktivasi belum berhasil.';await refresh(false);say(message);}}
     finally{if(id===gen){busy=false;update();}}
    };autoBox.append(activate);
    if(renewal)autoBox.append(makeRefresh());
    if(!accountId){const check=make('Periksa Koneksi');check.onclick=()=>void refresh(false);autoBox.append(check);}
   }
  }catch(e){if(id===gen){autoState='Status Autojualan belum tersedia';if(!readinessKnown){gate.hidden=setupOpen;gateTitle.textContent='Kode belum dapat diperiksa';gateText.textContent='Koneksi belum stabil. Cek kembali untuk memuat kode affiliate.';gateLink.hidden=true;gateCheck.textContent='Coba lagi';}autoBox.hidden=setupOpen||status!=='connected';autoBox.replaceChildren(document.createTextNode('Status paket belum tersedia. '),makeRefresh());update();}}
 }
 function makeRefresh(){const b=make('Perbarui Progres');b.onclick=()=>void loadAuto();return b;}
 function say(s:string){note.textContent=s;note.hidden=!s;}
 function halt(){if(timer!==undefined)clearTimeout(timer);timer=undefined;qrBox.hidden=true;qr.hidden=true;qr.removeAttribute('src');qrShown=false;qrWaitSince=0;}
 function preparingQr(message='Menyiapkan QR WhatsApp…'){qrWaitSince ||= Date.now();qrBox.hidden=false;qrStatus.textContent=message;}
 function revealQr(value:string){const first=!qrShown;qrShown=true;qrWaitSince=0;qrBox.hidden=false;qrStatus.textContent='Scan QR dari HP yang memiliki WhatsApp.';if(qr.getAttribute('src')!==value)qr.src=value;qr.hidden=false;if(first)requestAnimationFrame(()=>{if(body.isConnected&&!qr.hidden&&!qrBox.hidden)qrBox.scrollIntoView({block:'nearest',behavior:'instant'});});}
 qr.onerror=()=>{qr.hidden=true;qr.removeAttribute('src');if(!qrBox.hidden)qrStatus.textContent='Gambar QR belum bisa ditampilkan. Menunggu kode terbaru…';};
 function update(){
  cards.hidden=setupOpen||(!affiliateReady&&status==='none')||statusError&&!platform;
  intro.hidden=setupOpen||(!affiliateReady&&readinessKnown&&!statusError);
  intro.textContent=statusError?'Koneksi belum bisa diperiksa':!readinessKnown&&status==='none'?'Memeriksa misi Anda…':!affiliateReady?'Misi 1: Siapkan kode jualan':status==='connected'?(autoState==='Autojualan aktif'?'Misi 5: Pantau konten Anda':autoState==='Autojualan selesai'?'Misi 5: Jadwal selesai':'Misi 4: Aktifkan jadwal'):status==='none'&&!preferredPlatform?'Misi 2 · Mau posting di mana?':status==='disconnected'||status==='disconnecting'?'Sambungkan kembali akun Anda':'Misi 3: Hubungkan akun';
  info.hidden=setupOpen||Boolean(platform)||!affiliateReady||!!preferredPlatform||statusError;
  lockedInstagramNote.hidden=setupOpen||statusError||preferredPlatform!=='instagram'||!platform||platform==='instagram';
  if(!lockedInstagramNote.hidden)lockedInstagramNote.textContent='Satu kolam per member. '+platformName(platform)+' sudah dipilih. Jangan putuskan koneksi yang aktif hanya untuk mencoba Instagram, karena jadwal yang berjalan perlu dijaga.';
  switchPlatform.hidden=setupOpen||!affiliateReady||!!platform||!preferredPlatform||statusError;
  gate.hidden=setupOpen||affiliateReady||!readinessKnown&&busy;gateLink.hidden=!readinessKnown;gateLink.disabled=busy;gateCheck.disabled=busy;if(setupOpen)autoBox.hidden=true;
  
  for(const {id,name} of entries){const p:Platform=destinationPlatform(id),b=buttons[id],detail=details[id],locked=Boolean(platform&&platform!==p);detail.hidden=true;const reconnectButton=(p==='whatsapp'||p==='instagram')&&platform===p&&status==='disconnected'&&canReconnect&&!disconnectRequested;const card=b.closest<HTMLElement>('.autojualanPlatform');if(card)card.hidden=locked||(!platform&&!!preferredPlatform&&p!==preferredPlatform);descriptions[id].hidden=Boolean(platform&&status!=='none');
   const linked=platform===p&&['connected','disconnected','disconnecting'].includes(status);b.disabled=busy||locked||(reconnectButton&&reconnecting)||status==='processing'||(status==='pending'&&(isOAuthPlatform(p)?!cancellable:!resumable));b.classList.toggle('autoDisconnect',linked&&!reconnectButton);
   if(!affiliateReady&&status==='none'){b.textContent=readinessKnown?'Atur kode jualan':'Cek ulang';b.classList.toggle('autoCodeCTA',readinessKnown);}
   else if(locked)b.textContent='Terkunci · '+name;
   else if(reconnectButton){b.textContent=reconnecting?'Menunggu scan QR…':'Sambungkan Ulang '+platformName(p);detail.textContent=p==='instagram'?'Instagram terputus · masuk lagi dengan akun yang sama':'WhatsApp terputus · jadwal yang tersisa tetap tersimpan';detail.hidden=false;}
   else if(linked){b.textContent=disconnectRequested?'Periksa pencabutan':status==='disconnecting'?'Selesaikan pencabutan':'Putuskan koneksi';detail.textContent=status==='connected'?('Terhubung · '+autoState):status==='disconnecting'?'Pencabutan berlangsung':'Akun terputus';detail.hidden=false;}
   else if(status==='pending'&&p===platform)b.textContent=p==='whatsapp'?'Lanjutkan QR':'Coba Login Lagi';
   else b.textContent='Hubungkan '+platformName(p);
   b.classList.remove('autoSecondary');if(affiliateReady||status!=='none')b.classList.remove('autoCodeCTA');
  }
  cancelReconnect.hidden=!reconnecting;cancelReconnect.disabled=busy;
  removeOldWa.hidden=!canReconnect||status!=='disconnected'||reconnecting||setupOpen;removeOldWa.disabled=busy;
  checkThreads.hidden=!statusError&&status!=='processing'&&!(isOAuthPlatform(platform)&&status==='pending');checkThreads.disabled=busy;
  cancelPending.hidden=!platform||status!=='pending'||!cancellable;cancelPending.disabled=busy;
 }
 async function refresh(resumeQR=true,quiet=false){opened=true;const previouslyPending=wasThreadsPending;const id=++gen;halt();reconnecting=false;statusError=false;busy=true;if(!quiet){platform=undefined;status='none';accountId=undefined;autoState='Memeriksa Autojualan';targetBox.hidden=true;update();say('Memeriksa akun…');}try{const d=await request('status');if(id!==gen)return;platform=d.platform;status=d.status??'none';accountId=d.accountId;resumable=!!d.resumable;cancellable=!!d.cancellable;disconnectRequested=!!d.disconnectRequested;canReconnect=platform==='instagram'?d.igReconnect===true:d.waReconnect===true;wasThreadsPending=isOAuthPlatform(platform)&&status==='pending';const signature=String(platform)+':'+status;if(signature!==statusSignature){statusSignature=signature;options.onActivationChange?.();}say(status==='connected'?(d.username?'Akun: '+d.username:''):status==='processing'?'Koneksi sedang diperiksa. Cek kembali; hubungi admin jika tetap belum selesai.':status==='pending'?(platform==='whatsapp'?(resumable?'Lanjutkan scan QR, atau batalkan koneksi untuk memilih akun lain.':'Sesi QR dimulai di perangkat lain. Batalkan koneksi untuk memilih akun kembali.'):'Selesaikan izin di halaman '+platformName(platform)+' pada browser ini. Jika sudah kembali, periksa koneksi atau coba login lagi dengan tautan baru.'):status==='disconnecting'?(d.disconnectRequested?(d.disconnectNote??'Pencabutan otomatis berlangsung. Anda boleh menutup game.'):'Pencabutan sebelumnya belum selesai. Klik Selesaikan pencabutan.'):status==='disconnected'?(canReconnect?(platform==='instagram'?'Instagram terputus. Sambungkan ulang dengan akun yang sama.':'Akun terputus. Sambungkan ulang dengan nomor WhatsApp yang sama.'):'Akun terputus. Hubungi admin jika ingin mempertahankan jadwal yang ada.'):previouslyPending&&status==='none'?'Sesi login berakhir. Hubungkan akun kembali untuk mencoba lagi.':'');if(isOAuthPlatform(platform)&&['pending','processing'].includes(status)){timer=setTimeout(()=>{if(id===gen&&body.isConnected&&!document.hidden)void refresh(false,true);},5000);}if(disconnectRequested&&status==='disconnecting'){timer=setTimeout(()=>{if(id===gen)void refresh(false);},8000);}if(resumeQR&&status==='pending'&&platform==='whatsapp'&&d.resumable){deadline=Date.now()+240000;preparingQr();void poll(id);}}catch(e){if(id===gen){statusError=true;say(e instanceof Error?e.message:'Status belum tersedia.');if(quiet&&isOAuthPlatform(platform)){timer=setTimeout(()=>{if(id===gen&&body.isConnected&&!document.hidden)void refresh(false,true);},5000);}else status='processing';}}finally{if(id===gen){busy=false;update();void loadAuto();}}}
 async function poll(id:number,reconnect=false){if(id!==gen)return;try{const d=await request(reconnect?'wa-reconnect-poll':'wa-poll');if(id!==gen)return;pollErrors=0;if(d.status==='connected'){halt();await refresh();if(status==='connected')say(reconnect?'WhatsApp tersambung ulang. Jadwal yang masih menunggu tetap dipakai. Kiriman yang gagal tidak diulang.':'WhatsApp terhubung. Aktifkan AUTOJUALAN agar konten mulai terjadwal.');return;}if(d.status==='none'){halt();await refresh();say(reconnect?'QR kedaluwarsa. Klik Sambungkan Ulang WhatsApp untuk QR baru.':'QR kedaluwarsa. Klik Hubungkan WhatsApp untuk membuat QR baru.');return;}if(d.expired||Date.now()>deadline){halt();if(reconnect){await refresh(false);say('QR kedaluwarsa. Klik Sambungkan Ulang WhatsApp untuk QR baru.');return;}say(d.scanned?'Sesi scan berakhir. Di HP, lepaskan hanya perangkat baru yang dipakai untuk percobaan AUTOJUALAN, lalu klik Lanjutkan QR. Jika masih tertahan, hubungi support.':'Sesi QR berakhir. Klik Lanjutkan QR untuk memeriksa status atau membuat sesi baru.');return;}const valid=typeof d.qrcode==='string'&&/^data:image\/(png|jpeg);base64,[A-Za-z0-9+/=]+$/.test(d.qrcode);if(valid){revealQr(d.qrcode!);say('Scan QR WhatsApp terbaru…');}else{qr.hidden=true;qr.removeAttribute('src');const message=d.identityPending?'QR sudah dipindai. Menunggu identitas akun dari Repliz…':d.qrPendingReason==='unsupported_format'?'Repliz belum memberikan gambar QR yang valid. Sedang mencoba lagi…':qrWaitSince&&Date.now()-qrWaitSince>15000?'QR belum diterima dari Repliz. Sedang memeriksa sesi yang sama…':'Menyiapkan QR WhatsApp…';preparingQr(message);say(message);}timer=setTimeout(()=>void poll(id,reconnect),3500);}catch(e){if(id===gen){const s=(e as {status?:number})?.status;const message=e instanceof Error?e.message:'QR belum tersedia.';if((!s||s===429||s===503)&&++pollErrors<=3&&Date.now()<deadline){qr.hidden=true;qr.removeAttribute('src');preparingQr(message+' · Memeriksa ulang sesi yang sama…');say(message+' · Memeriksa ulang sesi yang sama…');timer=setTimeout(()=>void poll(id,reconnect),Math.min(12000,4000*pollErrors));}else{halt();await refresh(false);say(message);}}}}
 async function connect(p:Platform){if(busy||!affiliateReady||platform&&platform!==p)return;const resume=p==='whatsapp'&&status==='pending',retry=isOAuthPlatform(p)&&status==='pending';if(!resume&&p==='whatsapp'&&!confirm('Saya mengizinkan layanan penjadwalan pihak ketiga menautkan akun WhatsApp saya sebagai perangkat tertaut untuk publikasi ke tujuan yang saya setujui. Saya bisa mencabut akses dari WhatsApp kapan saja. Lanjutkan?'))return;if(p==='instagram'&&!confirm('Saya mengizinkan Repliz (layanan pihak ketiga) menghubungkan akun Instagram profesional saya ke AUTOJUALAN melalui halaman resmi Instagram. Koneksi ini tidak mengaktifkan jadwal promosi. Lanjutkan?'))return;const id=++gen;halt();pollErrors=0;busy=true;update();try{if(isOAuthPlatform(p)){const d=await request(p==='instagram'?'ig-start':'start',{consent:true,retry,...(p==='instagram'?{platform:p,return_to:'autojualan'}:options.lobby?{return_to:'autojualan'}:{})});if(id!==gen)return;const url=new URL(p==='instagram'?instagramAuthorizationUrl(d.url):d.url??'');if(p==='threads'&&(url.protocol!=='https:'||!['threads.net','www.threads.net','threads.com','www.threads.com'].includes(url.hostname)))throw Error('URL otorisasi tidak valid.');platform=p;status='pending';cancellable=true;resumable=true;wasThreadsPending=true;update();say('Selesaikan izin di halaman '+platformName(p)+'. Status akan diperbarui saat kembali.');if(p==='threads'&&options.lobby&&/^[a-f0-9]{64}$/.test(d.lobby_flow??'')){try{sessionStorage.setItem('hajji-lobby-threads-return',d.lobby_flow!);}catch{}}location.assign(url.href);}else{preparingQr();if(!resume)await request('wa-start',{consent:true});if(id!==gen)return;platform=p;status='pending';resumable=true;cancellable=true;deadline=Date.now()+240000;void poll(id);}}catch(e){if(id===gen){await refresh(false);say(e instanceof Error?e.message:'Koneksi gagal.');}}finally{if(id===gen){busy=false;update();}}}
 async function connectAgain(){
  if(busy||reconnecting||!canReconnect||status!=='disconnected')return;
  if(!confirm('Sambungkan ulang nomor WhatsApp yang sama? Jadwal promosi yang masih menunggu bisa lanjut. Kiriman yang sudah gagal tidak diulang.'))return;
  const id=++gen;halt();busy=true;pollErrors=0;update();
  try{
   preparingQr('Menyiapkan QR sambung ulang…');
   const d=await request('wa-reconnect-start',{consent:true});if(id!==gen)return;
   if(d.status==='connected'){await refresh(false);say('WhatsApp sudah terhubung.');return;}
   reconnecting=true;deadline=Date.now()+240000;
   steps.textContent='Gunakan nomor WhatsApp yang sama. Tampilkan QR di layar lain. Di HP WhatsApp: Perangkat tertaut → Tautkan perangkat → pindai QR. Jangan bagikan QR Anda.';
   preparingQr('Menyiapkan QR sambung ulang…');say('Menyiapkan QR sambung ulang…');void poll(id,true);
  }catch(e){if(id===gen){await refresh(false);say(e instanceof Error?e.message:'Belum bisa menyambungkan ulang.');}}
  finally{if(id===gen){busy=false;update();}}
 }
 cancelReconnect.onclick=async()=>{
  if(busy||!reconnecting)return;
  ++gen;halt();busy=true;update();
  try{await request('wa-reconnect-cancel');await refresh(false);say('QR ditutup. Jika sudah dipindai, periksa status koneksi.');}
  catch(e){await refresh(false);say(e instanceof Error?e.message:'Belum bisa membatalkan sesi QR.');}
 };
 removeOldWa.onclick=()=>void disconnectAccount();
 async function connectInstagramAgain(){
  if(busy||platform!=='instagram'||status!=='disconnected'||!canReconnect)return;
  if(!confirm('Sambungkan ulang akun Instagram profesional yang sama melalui halaman resmi Instagram? Jadwal hanya berjalan setelah aktivasi.'))return;
  const id=++gen;halt();busy=true;update();
  try{const d=await request('ig-reconnect-start',{consent:true,platform:'instagram',return_to:'autojualan'});if(id!==gen)return;
   if(d.status==='connected'){await refresh(false);return;}
   const url=instagramAuthorizationUrl(d.url);
   say('Selesaikan izin di halaman Instagram.');location.assign(url);
  }catch(e){if(id===gen){await refresh(false);say(e instanceof Error?e.message:'Belum dapat menyambungkan ulang Instagram.');}}
  finally{if(id===gen){busy=false;update();}}
 }
 function connectionClick(p:Platform){if(busy)return;if(platform===p&&status==='disconnected'&&canReconnect&&!disconnectRequested){if(p==='whatsapp'){void connectAgain();return;}if(p==='instagram'){void connectInstagramAgain();return;}}if(platform===p&&['connected','disconnected','disconnecting'].includes(status)){void disconnectAccount();return;}if(status==='none'&&!affiliateReady){openCodes();return;}void connect(p);}
 buttons.threads.onclick=()=>connectionClick('threads');
 buttons.instagram.onclick=()=>connectionClick('instagram');
 checkThreads.onclick=()=>void refresh(false);
 const resumeThreads=()=>{if(!opened||!body.isConnected||document.hidden||busy||setupOpen)return;if(isOAuthPlatform(platform)&&['pending','processing'].includes(status))void refresh(false,true);else if(status==='none'||status==='connected')void loadAuto();};
 window.addEventListener('focus',resumeThreads);window.addEventListener('pageshow',resumeThreads);document.addEventListener('visibilitychange',resumeThreads);
 buttons.status.onclick=()=>connectionClick('whatsapp');
 cancelPending.onclick=async()=>{if(busy||status!=='pending'||!platform||!cancellable)return;const p=platform;if(!confirm(p==='whatsapp'?'Batalkan percobaan WhatsApp? Jika QR sudah dipindai, lepaskan hanya perangkat yang baru ditautkan untuk percobaan ini di aplikasi WhatsApp. Anda dapat memilih akun lain atau mencoba QR baru.':'Batalkan percobaan login '+platformName(p)+' dan pilih akun kembali?'))return;const id=++gen;halt();busy=true;update();try{await request('cancel-pending',{confirm:true,platform:p});await refresh(false);say('Percobaan koneksi dibatalkan. Pilih kolam promosi kembali.');}catch(e){await refresh(false);say(e instanceof Error?e.message:'Sesi belum dapat dibatalkan.');}finally{if(id===gen){busy=false;update();}}};
 async function disconnectAccount(){if(busy||!platform)return;if(disconnectRequested){await refresh(false);return;}if(!confirm('Lepas akun '+platformName(platform)+' dari Repliz? Semua jadwal yang belum terbit serta data terkait akun di workspace Repliz akan dihapus permanen. Postingan yang sudah terbit di media sosial tidak dihapus oleh AUTOJUALAN. Publikasi yang sedang berjalan mungkin sudah terkirim. Anda bisa menghubungkan akun lain setelah pencabutan terverifikasi. Lanjutkan?'))return;const p=platform;halt();busy=true;update();try{await request('disconnect',{confirm:true,confirm_remove:true,platform:p});await refresh(false);}catch(e){await refresh(false);say(e instanceof Error?e.message:'Pencabutan belum dapat diproses. Coba lagi.');}finally{busy=false;update();}}
 async function disconnectWhatsApp(){
  // The home shortcut refreshes first; never act on a stale or different platform.
  if(!opened||!body.isConnected||busy||platform!=='whatsapp'||status!=='connected'||statusError||disconnectRequested||!accountId)return;
  await disconnectAccount();
 }
 function clear(){reconnecting=false;canReconnect=false;statusError=false;preferredPlatform=undefined;codeRequested=false;statusSignature='';opened=false;affiliateReady=false;readinessKnown=false;setupOpen=false;setup.hide();gate.hidden=true;gen++;halt();stopAutoTimer();busy=false;platform=undefined;status='none';accountId=undefined;autoState='Memeriksa Autojualan';wasThreadsPending=false;targetBox.replaceChildren();targetBox.hidden=true;autoBox.replaceChildren();autoBox.hidden=true;say('');}
 const style=document.createElement('style');style.textContent='html body #lobbyPanel .autojualanContent button.autoCodeCTA{background:#ffd520!important;color:#171717!important;border:1px solid #171717!important;font-weight:850!important;min-height:44px}html body #lobbyPanel .autojualanContent button.autoConnect:not(.autoDisconnect){background:#171717!important;color:#fff!important;border:1px solid #171717!important}html body #lobbyPanel .autojualanContent button.autoConnect.whatsapp:not(.autoDisconnect){background:#176a40!important;color:#fff!important;border:1px solid #176a40!important}.autojualanContent .autoStepTitle{font-weight:800;font-size:15px;color:#25211b;margin:0 0 10px}.autojualanContent .autoCardDescription{font-size:13px;line-height:1.45;margin:6px 0 10px;color:#40382d}.autojualanContent .autoTargets{max-height:none;overflow:visible}.autojualanContent button{min-height:44px!important}.autojualanContent button.autoSecondary{background:#fffdf8!important;color:#3b3222!important;border:1px solid #b5a78b!important}.autojualanContent .autojualanPlatform[hidden],.autojualanContent [hidden]{display:none!important}.autojualanContent progress{width:100%;accent-color:#b99a54}.autojualanContent .autoQr{box-sizing:border-box;display:grid;justify-items:center;gap:8px;text-align:center;background:white;color:#111;border:1px solid #bbb;border-radius:12px;padding:12px;margin:10px 0;scroll-margin-block:12px}.autojualanContent .autoQr img{display:block;width:min(100%,272px);height:auto;aspect-ratio:1;object-fit:contain;background:#fff;padding:6px;box-sizing:border-box;image-rendering:pixelated}.autojualanContent .autoQr p{margin:0;font-size:13px;color:#252525;line-height:1.4}html body :is(#gameAffiliateDialog,#memberThreadsPanel,#lobbyPanel) .autojualanContent button.autoConnect.autoDisconnect{background:#fffdf8!important;color:#9a2921!important;border:1px solid #c9a09a!important}';document.head.append(style);body.append(intro,info,lockedInstagramNote,note,qrBox,gate,setup.root,autoBox,cards,switchPlatform,checkThreads,cancelPending,cancelReconnect,removeOldWa,targetBox);return {body,refresh,clear,setPreferredPlatform,openCodes,disconnectWhatsApp};
}
export function mountStandaloneThreads(){
 if(window.parent!==window||document.getElementById('gameThreadsButton')||document.getElementById('memberThreadsShortcut'))return;
 const button=document.createElement('button');button.type='button';button.id='memberThreadsShortcut';button.className='memberSupportStandalone';button.title='AUTOJUALAN';button.setAttribute('aria-label','AUTOJUALAN');button.setAttribute('aria-expanded','false');button.hidden=true;button.innerHTML='<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'+speakerIcon+'</svg>';
 const panel=document.createElement('aside');panel.id='memberThreadsPanel';panel.hidden=true;panel.setAttribute('aria-label','AUTOJUALAN');const header=document.createElement('header'),title=document.createElement('strong'),close=document.createElement('button');title.textContent='AUTOJUALAN';close.type='button';close.textContent='×';close.setAttribute('aria-label','Tutup');header.append(title,close);const content=threadsContent();panel.append(header,content.body);document.body.append(button,panel);
 const finish=()=>{panel.hidden=true;content.clear();button.setAttribute('aria-expanded','false');};button.onclick=()=>{if(!panel.hidden){finish();return;}panel.hidden=false;button.setAttribute('aria-expanded','true');void content.refresh();};close.onclick=finish;document.addEventListener('pointerdown',e=>{if(e.target instanceof Node&&!panel.contains(e.target)&&!button.contains(e.target))finish();},true);document.addEventListener('keydown',e=>{if(e.key==='Escape')finish();});void paidMember().then(ok=>{if(ok&&!document.getElementById('gameThreadsButton'))button.hidden=false;});
}
