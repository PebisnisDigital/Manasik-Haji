export function followUpPhone(value:unknown):string{
 if(typeof value!=='string'||!/^\+?[0-9\s().-]+$/.test(value.trim()))return '';
 const digits=value.replace(/\D/g,'').replace(/^0/,'62');
 return /^628[0-9]{7,12}$/.test(digits)?digits:'';
}
export function canAdminFollowUp(row:{status:string;access_suspended:boolean}){return row.status==='pending'&&!row.access_suspended;}
export function adminFollowUpMessage(row:{name:string;amount:number}){
 const name=row.name.trim().replace(/[\r\n]+/g,' ').slice(0,60);
 const amount=new Intl.NumberFormat('id-ID',{style:'currency',currency:'IDR',maximumFractionDigits:0}).format(row.amount);
 return ['Assalamualaikum'+(name?', '+name:'')+'.','Saya admin HAJJI.DIGITAL. Izin follow up pendaftarannya, ya.','Di sistem kami, tagihan '+amount+' masih tercatat belum dibayar.','Apakah ada kendala saat pembayaran atau ada yang ingin ditanyakan? Kami siap bantu sampai bisa mulai bermain.','Jika sudah membayar, mohon konfirmasi agar kami bisa memeriksa pembayaran. Terima kasih.'].join('\n\n');
}
export function adminFollowUpUrl(phone:string,message:string){const n=followUpPhone(phone);if(!n||!message.trim())return '';return 'https://wa.me/'+n+'?text='+encodeURIComponent(message.trim());}
