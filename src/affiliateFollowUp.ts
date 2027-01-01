export function buyerFollowUpUrl(data:{name?:unknown;phone?:unknown;expired?:boolean}):string{
 if(typeof data.phone!=='string'||!/^628[0-9]{7,12}$/.test(data.phone))throw Error('Nomor WhatsApp pembeli belum valid.');
 const name=typeof data.name==='string'?data.name.trim().slice(0,60).replace(/[\r\n]+/g,' '):'';
 const message='Assalamualaikum'+(name?', Kak '+name:'')+'.\n\nSaya affiliate AUTOJUALAN. Izin follow up pendaftaran Kakak, ya. '+(data.expired?'Waktu pembayaran pendaftaran sebelumnya sudah habis. Kalau Kakak masih berminat, saya bisa bantu cek cara melanjutkan dengan tagihan yang berlaku.':'Status pembayaran di sistem masih menunggu penyelesaian.')+'\n\nApakah ada kendala saat pembayaran atau ada yang ingin ditanyakan tentang programnya? Saya siap bantu.\n\nKalau sudah membayar, abaikan pengingat ini dan silakan konfirmasi melalui jalur resmi AUTOJUALAN. Terima kasih.';
 return 'https://wa.me/'+data.phone+'?text='+encodeURIComponent(message);
}
