import {ADMIN_WHATSAPP} from './registrationHandoff.ts';
import './memberHelp.css';

export const videoTitles={manual:'Bagikan link dari HP',codes:'Siapkan kode dan kupon',connect:'Pilih dan hubungkan akun',activate:'Tinjau izin posting',monitor:'Cek hasil posting',contest:'Bagikan undangan kontes'};
export type Lesson=keyof typeof videoTitles;
export function tutorial(key:Lesson){
 const box=document.createElement('details');box.className='ajTutorial';
 const title=document.createElement('summary');title.textContent='Video · '+videoTitles[key];
 const video=document.createElement('video');
 video.controls=true;video.playsInline=true;video.preload='none';video.setAttribute('aria-label',videoTitles[key]+' · panduan teks tanpa suara');
 box.append(title,video);
 box.ontoggle=()=>{if(!box.open){video.pause();return;}if(!video.src)video.src='/panduan/'+key+'.mp4';};
 return box;
}
export type HelpTopic='link'|'manual'|'auto'|'connect'|'status'|'commission'|'access';
export function memberHelp(paid:boolean,onGo:(topic:HelpTopic)=>void){
 const dialog=document.createElement('dialog');dialog.className='ajHelp';dialog.setAttribute('aria-label','Pusat bantuan');
 const heading=document.createElement('div');heading.innerHTML='<strong>Pusat bantuan</strong><button type="button" aria-label="Tutup bantuan">×</button>';
 heading.querySelector('button')!.onclick=()=>dialog.close();
 dialog.append(heading);document.body.append(dialog);
 const topics:[HelpTopic,string,string,string,Lesson?][]=[
  ['link','Link mana yang saya bagikan?',paid?'Link jualan untuk calon pembeli Autojualan. Link kontes untuk orang yang ingin ikut gratis. Jangan pernah membagikan link masuk pribadi.':'Bagikan hanya link jualan AUTOJUALAN kepada calon pembeli. Jangan membagikan link masuk pribadi.','Lihat link saya'],
  ['manual','Saya hanya punya satu HP',paid?'Salin teks promosi lengkap dengan link. Di WhatsApp, buka Pembaruan → Status saya → ikon pensil. Tempel teks, cek link dan ketuk kirim. Cara ini tidak perlu scan QR.':'Salin link jualan dari menu Link & Komisi. Buat tulisan promosi AUTOJUALAN di Status WhatsApp atau media sosial, tempel link tersebut, lalu posting. Cara ini tidak perlu scan QR.',paid?'Buka contoh status':'Lihat Cara Kerja',paid?'manual':undefined],
  ['commission','Kenapa komisi masih nol?','Pendaftaran gratis belum menghasilkan komisi penjualan. Cek jumlah pembeli lunas di Jaringan. Komisi tercatat setelah pembayaran yang memenuhi syarat terverifikasi. Periksa saldo dan syarat pencairan di '+(paid?'Komisi.':'Link & Komisi.'),'Lihat komisi'],
  ['access','Bagaimana cara ganti HP?',paid?'Buka link masuk pribadi milikmu di perangkat baru dan pilih Masuk. Link jualan tidak bisa dipakai untuk login. Jika akses hilang, minta pemeriksaan kepemilikan akun. Tidak perlu membeli lagi.':'Di browser yang masih masuk, buka Akses pribadi. Salin link sekali pakai ke perangkatmu sendiri dan gunakan dalam 15 menit. Jika semua sesi sudah hilang, gunakan link masuk pribadi yang masih berlaku atau minta pemeriksaan kepemilikan akun.',paid?'':'Buka akses pribadi']
 ];
 if(paid)topics.splice(1,0,
  ['auto','Bagaimana cara mulai posting otomatis?','Siapkan kode link dan kupon, lalu pilih satu akun. Periksa izin dan aktifkan jadwal. Menghubungkan akun saja belum memulai publikasi.','Lanjutkan panduan','codes'],
  ['connect','Bagaimana cara hubungkan WhatsApp?','Tampilkan QR dari Member Area di komputer atau HP kedua milikmu. Di HP WhatsApp, buka Perangkat tertaut → Tautkan perangkat. Pindai QR dan cek status. Jangan kirim QR ke siapa pun.','Periksa koneksi','connect'],
  ['status','Kenapa konten belum terbit?','Cek apakah jadwal sudah aktif. Paket baru dimulai besok. Jika koneksi terputus, sambungkan ulang akun yang sama. Jika status belum pasti, cek posting di akun tujuan dulu agar tidak terkirim dua kali.','Cek jadwal','monitor']);
 const sections=new Map<HelpTopic,HTMLDetailsElement>();
 for(const [id,question,answer,label,lesson] of topics){
  const wrap=document.createElement('details'),summary=document.createElement('summary'),text=document.createElement('p');
  summary.textContent=question;text.textContent=answer;wrap.append(summary,text);sections.set(id,wrap);
  if(label){
   const go=document.createElement('button');go.type='button';go.textContent=label;
   go.onclick=()=>{dialog.close();onGo(id);};wrap.append(go);
  }
  if(lesson)wrap.append(tutorial(lesson));
  wrap.ontoggle=()=>{if(!wrap.open)wrap.querySelector('video')?.pause();};
  dialog.append(wrap);
 }
 const report=document.createElement('details');
 report.innerHTML='<summary>Masih terkendala?</summary><p>Pilih topik dan cek pesan sebelum membuka WhatsApp. Jangan sertakan PIN, OTP, QR atau link masuk.</p><select aria-label="Topik kendala"></select><p class="ajMessage"></p><a target="_blank" rel="noopener noreferrer">Lanjut ke WhatsApp admin</a>';
 const select=report.querySelector('select')!;
 for(const [key,title] of topics)select.add(new Option(title,key));
 const update=()=>{
  const msg='Halo Admin Autojualan, saya '+(paid?'pembeli':'peserta kontes')+'. Saya sudah membaca panduan dan masih perlu bantuan.\nTopik: '+select.selectedOptions[0].text+'\nWaktu cek: '+new Date().toLocaleString('id-ID',{timeZone:'Asia/Jakarta'})+' WIB.';
  report.querySelector('.ajMessage')!.textContent=msg;
  report.querySelector('a')!.href='https://wa.me/'+ADMIN_WHATSAPP+'?text='+encodeURIComponent(msg);
 };
 select.onchange=update;report.ontoggle=update;dialog.append(report);
 dialog.onclose=()=>dialog.querySelectorAll('video').forEach(video=>video.pause());
 return (topic?:HelpTopic)=>{
  report.open=false;
  for(const [key,wrap] of sections)wrap.open=topic===key;
  select.value=topic??'link';dialog.showModal();dialog.scrollTop=0;
  if(topic)sections.get(topic)?.scrollIntoView({block:'nearest'});
 };
}
