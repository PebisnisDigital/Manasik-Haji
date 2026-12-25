export function followUpPhone(value:unknown):string{
 if(typeof value!=='string'||!/^\+?[0-9\s().-]+$/.test(value.trim()))return '';
 const digits=value.replace(/\D/g,'').replace(/^0/,'62');
 return /^628[0-9]{7,12}$/.test(digits)?digits:'';
}
export function canAdminFollowUp(row:{status:string;access_suspended:boolean}){return row.status==='pending'&&!row.access_suspended;}
export function adminFollowUpMessage(row:{name:string;amount:number}){
 const name=row.name.trim().replace(/[\r\n]+/g,' ').slice(0,60);
 const amount=new Intl.NumberFormat('id-ID',{style:'currency',currency:'IDR',maximumFractionDigits:0}).format(row.amount);
 return ['Assalamualaikum'+(name?', '+name:'')+'.','Saya admin AUTOJUALAN. Izin follow up pendaftarannya, ya.','Di sistem kami, tagihan '+amount+' masih tercatat belum dibayar.','Apakah ada kendala saat pembayaran atau ada yang ingin ditanyakan? Kami siap membantu proses pendaftaran AUTOJUALAN.','Jika sudah membayar, mohon konfirmasi agar kami bisa memeriksa pembayaran. Terima kasih.'].join('\n\n');
}
export function adminFollowUpUrl(phone:string,message:string){const n=followUpPhone(phone);if(!n||!message.trim())return '';return 'https://wa.me/'+n+'?text='+encodeURIComponent(message.trim());}

export const crmOutcomeLabels={
 sent:'Pesan sudah dikirim',replied:'Sudah merespons',payment_issue:'Kendala pembayaran',payment_claimed:'Mengaku sudah bayar (belum diverifikasi)',not_interested:'Belum berminat',dont_contact:'Jangan hubungi lagi',
} as const;
export type CrmOutcome=keyof typeof crmOutcomeLabels;
export type CrmMeta={last_at:string|null;outcome:CrmOutcome|null;next_on:string|null};
export const crmStopContact=(outcome?:CrmOutcome|null)=>outcome==='dont_contact'||outcome==='not_interested';
export const crmAllowsSchedule=(outcome:CrmOutcome)=>!crmStopContact(outcome)&&outcome!=='payment_claimed';
export const wibDate=(date:Date)=>new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Jakarta',year:'numeric',month:'2-digit',day:'2-digit'}).format(date);
export function crmQueueAge(created:string,now=Date.now()){
 const elapsed=now-Date.parse(created);
 if(!Number.isFinite(elapsed)||elapsed<0)return 'Tanggal pendaftaran tidak tersedia';
 if(elapsed<60*60*1000)return '<1 jam lalu';
 const hours=Math.floor(elapsed/(60*60*1000));return hours<24?hours+' jam lalu':Math.floor(hours/24)+' hari lalu';
}
export function isDue(meta:CrmMeta|undefined,today=wibDate(new Date())){
 return !!meta?.next_on&&meta.next_on<=today&&!crmStopContact(meta.outcome)&&meta.outcome!=='payment_claimed';
}
