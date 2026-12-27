export const promoChannels=['Status WA','Grup WA','Threads'] as const;
export type PromoChannel=typeof promoChannels[number];
export type PromoGoal='contest'|'sales';

const openings:Record<PromoGoal,Record<PromoChannel,string[]>>={
 contest:{
  'Status WA':[
   'Punya WA, tapi bingung mau jualan apa?\n\nDi Kontes 50 Juta, kita belajar promosi pakai link sendiri. Daftarnya gratis.',
   'Kalau diminta jualan hari ini, kamu lebih bingung cari produk atau nulis statusnya? 😅\n\nYuk, coba pakai contoh status yang sudah disiapkan di Kontes 50 Juta.',
   'Pengen mulai belajar bisnis online tapi bingung mau jual apa? Yuk ikut Kontes 50 Juta. Belajar affiliate dari nol, langsung praktek. Daftarnya gratis.'
  ],
  'Grup WA':[
   'Buat yang pengin belajar jualan dari HP, coba mulai dari satu status WA dulu.\n\nDi Kontes 50 Juta, kamu dapat link afiliasi sendiri dan contoh tulisan yang bisa langsung dicoba. Daftarnya gratis, lho.',
   'Teman-teman, pernah penasaran berapa orang yang daftar setelah baca promosi kita?\n\nDi Kontes 50 Juta, kita bisa latihan bikin promosi dan cek jumlah pendaftar dari link masing-masing. Ikutnya gratis.',
   'Buat yang lagi cari kesibukan produktif dari HP, yuk belajar affiliate bareng di Kontes 50 Juta. Kita praktek promosi AUTOJUALAN dan belajar cara mendapatkan komisi dari penjualan.'
  ],
  'Threads':[
   'Punya ide jualan, tapi pas buka kolom posting malah bengong. Ada yang gitu juga? 😅\n\nKalau mau latihan bareng, di Kontes 50 Juta ada contoh tulisan dan link afiliasi buat mulai. Gratis.',
   'Satu hal yang pengin aku tahu setelah posting promosi. Ada yang beneran daftar nggak, ya?\n\nDi Kontes 50 Juta, jumlah pendaftar lewat link kita bisa dicek sendiri. Mau ikutan belajar?',
   'Kalau ada tempat belajar jualan online tanpa harus punya produk sendiri, kamu mau coba nggak? Ada Kontes 50 Juta, belajar promosi bareng. Gratis ikut.'
  ]
 },
 sales:{
  'Status WA':[
   'Mau jualan lewat WA, tapi tiap pagi bingung mau posting apa?\n\nDi AUTOJUALAN, tim bantu siapkan konten dan jadwal postingnya.',
   'Baru sempat buka HP setelah urusan rumah beres?\n\nCoba intip cara kerja AUTOJUALAN. Konten promosi bisa dijadwalkan di akun yang kamu hubungkan.',
   'Punya WhatsApp tapi belum tahu cara memanfaatkannya buat bisnis? AUTOJUALAN adalah program affiliate dengan bantuan tim dalam menyiapkan konten dan penjualan. Cek cara kerjanya.'
  ],
  'Grup WA':[
   'Teman-teman, siapa yang sering punya niat jualan tapi nggak sempat bikin konten tiap hari?\n\nDi program afiliasi AUTOJUALAN, tim bantu siapkan konten dan jadwal posting. Kita bisa pantau pendaftar dari link sendiri.',
   'Kalau mau coba jualan lewat HP, biasanya yang bikin ragu itu harus mulai dari mana.\n\nDi AUTOJUALAN, kamu bisa pilih WhatsApp atau Threads untuk promosi. Tim bantu siapkan kontennya. Detail program dan biayanya ada di link ini.',
   'Kalau ingin mulai mengenal bisnis affiliate, ada AUTOJUALAN. Siapkan akun yang didukung, tim bantu konten dan penjualan. Komisi mengikuti penjualan yang terverifikasi. Lihat programnya di sini.'
  ],
  'Threads':[
   'Nulis satu postingan bisa. Yang bikin mikir, besok mau nulis apa lagi? 😅\n\nDi AUTOJUALAN, peserta afiliasi dibantu menyiapkan dan menjadwalkan konten promosi.',
   'Pernah posting jualan, terus bolak-balik cek siapa yang lihat?\n\nDi AUTOJUALAN, kamu juga bisa cek berapa orang yang daftar dan sudah bayar lewat link afiliasimu.',
   'Banyak orang pengen mulai affiliate, tapi mentok di waktu buat konten. Di AUTOJUALAN, tim membantu proses konten dan closing. Penasaran cara kerjanya?'
  ]
 }
};

export function promoTexts(goal:PromoGoal,channel:PromoChannel,link:string,coupon:string){
 if(!link||(goal==='sales'&&!coupon))return [];
 const end=goal==='contest'?'Daftar gratis di sini 👇':'Pakai kode kupon '+coupon+'\nCek programnya 👇';
 return openings[goal][channel].map(body=>body+'\n\n'+end+'\n'+link+'\n(Link afiliasi saya)');
}
