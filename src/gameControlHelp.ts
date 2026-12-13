export type HelpStep={title:string;touch:string;keyboard:string};
export const CONTROL_HELP:readonly HelpStep[]=[
 {title:'1. Berjalan',touch:'Geser joystick kiri ke arah tujuan. Lepaskan untuk berhenti.',keyboard:'Gunakan W, A, S, D atau tombol panah pada arena yang mendukung.'},
 {title:'2. Melihat sekeliling',touch:'Geser joystick kanan atau usap layar untuk mengatur kamera.',keyboard:'Seret area permainan dengan mouse.'},
 {title:'3. Ikuti petunjuk',touch:'Ikuti penanda atau jalur emas di District City. Dekati pembimbing di arena.',keyboard:'Buka peta perjalanan untuk memilih tujuan.'},
 {title:'4. Lakukan kegiatan',touch:'Dekati objek atau petugas, lalu tekan tombol kegiatan yang muncul.',keyboard:'Gunakan tombol E jika tersedia, atau pilih tombol kegiatan.'},
 {title:'5. Jika kesulitan',touch:'Aktifkan Mode Nyaman. Gunakan pengaturan kamera atau pulihkan checkpoint bila tersangkut.',keyboard:'Buka Pengaturan untuk bantuan. Pemulihan dapat mengulang progres yang belum tersimpan.'}
];
export function helpStep(index:number,delta=0){return Math.max(0,Math.min(CONTROL_HELP.length-1,Math.trunc((Number.isFinite(index)?index:0)+(Number.isFinite(delta)?delta:0))));}
/** Nearby actionable prompts may be pinned when their world anchor is offscreen. */
export function promptPlacement(near:boolean,visible:boolean,assist=false){return assist||!near||!visible?'pinned':'anchored';}
export function mountControlHelp(host:HTMLElement){
 const group=document.createElement('section');group.className='gameControlHelp';group.setAttribute('aria-label','Panduan kontrol');
 const toggle=document.createElement('button');toggle.type='button';toggle.textContent='Cara bermain';toggle.setAttribute('aria-expanded','false');
 const body=document.createElement('div');body.hidden=true;const title=document.createElement('strong'),touch=document.createElement('p'),keyboard=document.createElement('p'),count=document.createElement('span');
 const nav=document.createElement('div');nav.className='gameHelpNav';const prev=document.createElement('button'),next=document.createElement('button');prev.type=next.type='button';prev.textContent='Sebelumnya';next.textContent='Berikutnya';nav.append(prev,next);
 body.append(count,title,touch,keyboard,nav);group.append(toggle,body);host.append(group);
 let index=0;const draw=()=>{const s=CONTROL_HELP[index];count.textContent=(index+1)+' / '+CONTROL_HELP.length;title.textContent=s.title;touch.textContent=s.touch;keyboard.textContent=s.keyboard;prev.disabled=index===0;next.textContent=index===CONTROL_HELP.length-1?'Selesai':'Berikutnya';};
 const open=()=>{body.hidden=false;toggle.setAttribute('aria-expanded','true');index=0;draw();title.tabIndex=-1;title.focus({preventScroll:true});};
 const close=()=>{body.hidden=true;toggle.setAttribute('aria-expanded','false');toggle.focus({preventScroll:true});};
 toggle.onclick=()=>body.hidden?open():close();prev.onclick=()=>{index=helpStep(index,-1);draw();title.focus({preventScroll:true});};next.onclick=()=>{if(index===CONTROL_HELP.length-1){close();return;}index=helpStep(index,1);draw();title.focus({preventScroll:true});};draw();
 return {group,open,close};
}
