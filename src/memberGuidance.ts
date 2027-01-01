import type { MissionSnapshot } from './memberMissionState.ts';
import { APP_ORIGIN } from '../server/autojualanDomain.js';

export type SalesAccount={
 member_name?:string;member_id?:string;eligible:boolean;enabled:boolean;code:string;coupon_code?:string;
 parent_coupon_code?:string;parent_coupons?:{code:string}[];contest_enabled?:boolean;contest_code?:string;
 referrals?:number;paid_referrals?:number;wallet?:{available?:number}
};
export function salesLinks(a:SalesAccount){
 const valid=(s?:string):s is string=>typeof s==='string'&&/^[A-Z0-9][A-Z0-9-]{2,29}$/i.test(s);
 const active=a.enabled===true&&a.eligible===true;
 const coupon=a.coupon_code??a.code;
 const ready=active&&valid(a.code)&&valid(coupon)&&!!a.parent_coupon_code&&a.parent_coupons?.some(p=>p.code===a.parent_coupon_code);
 return {
  sale:ready?APP_ORIGIN+(a.code.startsWith('HJ-')?'/?ref='+a.code:'/'+a.code.toLowerCase()):'',
  coupon:ready?coupon:'',
  contest:active&&a.contest_enabled&&valid(a.contest_code)?APP_ORIGIN+'/50juta/'+a.contest_code.toUpperCase():''
 };
}
export const steps=['Siapkan kode dan kupon','Pilih tempat promosi','Hubungkan akun','Aktifkan jadwal','Posting pertama terbit'];
export function guide(s:MissionSnapshot){
 const done=[s.codesReady,!!s.platform,s.connected,s.connected&&s.campaignApproved,s.connected&&s.campaignApproved&&s.published>0];
 const count=done.filter(Boolean).length;
 const channel=s.platform==='instagram'?'Instagram':s.platform==='whatsapp'?'WhatsApp':'Threads';
 const messages={
  checking:['Memeriksa progres…','Sebentar, kami cek status akunmu.',''],
  codes:['Siapkan kode jualan','Pakai saran kode atau pilih sendiri. Cek link dan potongan harga sebelum menyimpan.','Atur kode dan kupon'],
  choose:['Mau posting di mana?','Pilih Status WhatsApp, Threads atau Instagram Reels. Kamu bisa pakai satu akun untuk posting otomatis.','Pilih tempat promosi'],
  connect:['Hubungkan '+channel,s.message||'Selesaikan izin koneksi akun.','Lanjutkan koneksi'],
  activate:[channel+' terhubung','Jadwal belum aktif. Cek akun, jumlah konten dan waktu mulai sebelum memberi izin.','Tinjau jadwal'],
  active:['Jadwal aktif · '+channel,s.published+' dari '+s.total+' konten terbit. '+(s.message?.includes('perlu diperiksa')?'Ada kiriman yang perlu dicek.':s.published?'Lihat hasil dan jadwal berikutnya.':'Kamu boleh menutup halaman ini.'),'Cek status posting'],
  complete:s.renewable?['Paket selesai',s.published+' dari '+s.total+' konten terbit. Aktifkan ulang tanpa menyambungkan kembali akun.','Aktifkan Ulang']:['Paket selesai','Semua '+s.total+' konten sudah terbit. Lihat hasilnya di Jaringan dan Komisi.','Lihat hasil posting'],
  recover:['Periksa akun dan jadwal',s.message||'Cek koneksi sebelum melanjutkan.','Periksa status'],
  unavailable:['Status belum tersedia',s.message||'Periksa koneksi internet, lalu coba lagi.','Coba lagi']
 }[s.stage];
 return {done,count,title:messages[0],text:messages[1],action:messages[2]};
}
export type Delivery={last_published_at?:string|null;next_schedule_at?:string|null;latest_failed_at?:string|null;failed_count?:number;uncertain_count?:number;issues:number};
export function deliveryInfo(rows:Delivery[]){
 const times=(v:(string|null|undefined)[])=>v.map(t=>Date.parse(t??'')).filter(Number.isFinite);
 const last=Math.max(...times(rows.map(p=>p.last_published_at)));
 const next=Math.min(...times(rows.map(p=>p.next_schedule_at)));
 const failed=Math.max(...times(rows.map(p=>p.latest_failed_at)));
 const fmt=(n:number)=>new Date(n).toLocaleString('id-ID',{timeZone:'Asia/Jakarta',day:'numeric',month:'short',hour:'2-digit',minute:'2-digit'})+' WIB';
 const lines:string[]=[];
 if(Number.isFinite(last))lines.push('Jadwal terakhir yang berhasil terbit · '+fmt(last));
 if(Number.isFinite(next))lines.push('Jadwal berikutnya · '+fmt(next));
 if(Number.isFinite(failed)){
  lines.push('Kiriman gagal · '+rows.reduce((n,p)=>n+(p.failed_count??0),0)+'. Terakhir dijadwalkan '+fmt(failed)+'.');
  if(rows.length===1&&last>failed)lines.push('Posting setelah kendala itu berhasil. Tidak perlu menyambungkan ulang akun.');
  else lines.push('Cek koneksi akun dan perbarui progres. Jika terus gagal, buka Bantuan. Jangan putuskan koneksi untuk mencoba lagi.');
 }
 if(rows.some(p=>(p.uncertain_count??0)>0))lines.push('Ada kiriman yang belum terkonfirmasi. Cek akun tujuan dan hindari posting ulang agar tidak terkirim dua kali.');
 else if(rows.some(p=>p.issues>(p.failed_count??0)))lines.push('Sebagian kiriman masih perlu dicek. Perbarui progres sebelum mencoba lagi.');
 return lines;
}
