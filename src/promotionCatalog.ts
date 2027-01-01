export type Promo={title:string;body:string};
export const promos:Promo[]=[
 {title:'Capek jualan setiap hari?',body:'Pernah niat jualan, tapi baru mau posting saja sudah bingung mau nulis apa?\n\nAUTOJUALAN membantu menyiapkan konten dan jadwal promosi. Kamu cukup pilih satu akun: Status WhatsApp, Threads atau Instagram.'},
 {title:'Kesel kalau harus ikutan kelas terus?',body:'Belajar itu penting. Tapi kapan prakteknya kalau setiap hari cuma belajar?\n\nDi AUTOJUALAN, kamu bisa langsung mencoba sistem affiliate, dengan tim yang membantu konten dan promosi. Ada juga 8 kelas AI dan 27 ebook bisnis untuk bekal belajar.'},
 {title:'Punya HP, punya kesempatan',body:'Punya HP dan akun sosial media, tapi belum punya produk sendiri?\n\nKamu bisa mulai dari affiliate AUTOJUALAN. Produk dan sistemnya sudah tersedia. Tim bantu menyiapkan konten, kamu bisa pantau pendaftar dari link sendiri.'},
 {title:'Kalau sibuk tapi pengen cuan?',body:'Urus anak, pekerjaan, rumah, belum lagi harus mikir konten jualan. Nggak semua orang punya waktu yang sama.\n\nKalau ingin mencoba affiliate dengan bantuan tim, kenalan dulu dengan cara kerja AUTOJUALAN.'},
 {title:'Jualan tanpa stok barang',body:'Kalau jualan produk fisik, biasanya perlu stok, packing dan kirim barang.\n\nAffiliate AUTOJUALAN beda. Kamu mempromosikan produk digital lewat link pribadi, dan komisi berasal dari pembelian yang berhasil terverifikasi.'},
 {title:'Mulai dari satu kolam',body:'Nggak harus aktif di semua sosmed sekaligus. Mulai dari satu akun yang sudah kamu punya: WhatsApp, Threads atau Instagram profesional.\n\nAUTOJUALAN membantu konten dan penjadwalannya setelah kamu menghubungkan akun dan mengaktifkan izin.'},
 {title:'Bukan sekadar ikut kelas',body:'Apa yang kamu dapat di AUTOJUALAN?\n• Bantuan promosi di satu akun sosial media\n• Komisi affiliate 50% untuk member berbayar dari penjualan yang sah\n• 8 kelas AI\n• 27 ebook bisnis\n• Game Manasik Haji Digital\n\nCek detail fasilitas dan cara kerjanya dulu.'},
 {title:'Jualan sendiri atau dibantu?',body:'Jualan sendiri: cari ide, tulis konten, siapkan bahan promosi, posting rutin.\n\nDengan AUTOJUALAN, tim membantu menyiapkan konten dan jadwal promosi. Kamu tetap bisa memantau akun, pendaftar dan komisi sendiri.'},
 {title:'Tidak harus jago teknologi',body:'Bingung mulai bisnis digital? Mulai dari langkah kecil saja. Kenali produk, siapkan akun promosi dan pahami cara kerja affiliate.\n\nAUTOJUALAN menyiapkan sistem dan panduan supaya prosesnya lebih mudah dipelajari.'},
 {title:'Berhenti menunggu ide konten',body:'Yang sering bikin jualan berhenti bukan kehabisan produk, tapi kehabisan ide konten.\n\nDi AUTOJUALAN, tim membantu menyiapkan konten secara rutin. Cek dulu bagaimana sistemnya membantu kamu mulai promosi.'},
 {title:'Cara kerja dalam tiga langkah',body:'1. Daftar AUTOJUALAN\n2. Hubungkan satu akun sosial media dan aktifkan jadwal\n3. Tim bantu promosi, kamu pantau pendaftar dan komisi dari penjualan yang terverifikasi.\n\nMau lihat lebih lengkap?'},
 {title:'Komisi bukan dari sekadar daftar',body:'Affiliate AUTOJUALAN mendapatkan komisi dari penjualan produk yang sah dan terverifikasi. Bukan hanya karena orang mengklik link.\n\nMember berbayar mendapatkan komisi 50% sesuai ketentuan program. Pelajari fasilitas dan cara kerjanya sebelum memutuskan.'},
];
export type PromoMedia={file:string;poster?:string;copy:number;title:string};
export const images:PromoMedia[]=[
 {file:'nggak-capek-jualan.jpg',copy:0,title:'Sistem yang nggak bikin capek jualan'},
 {file:'kesel-kelas-terus.jpg',copy:1,title:'Kesel kalau harus ikutan kelas terus?'},
 {file:'paket-autojualan.jpg',copy:6,title:'Fasilitas lengkap AUTOJUALAN'},
];
export const videos:PromoMedia[]=[
 {file:'belajar-dan-praktek.mp4',poster:'belajar-dan-praktek.jpg',copy:1,title:'Belajar dan langsung praktik'},
 {file:'ibu-sibuk.mp4',poster:'ibu-sibuk.jpg',copy:3,title:'Punya WA tapi nggak sempat ngonten?'},
 {file:'jualan-dibantu-tim.mp4',poster:'jualan-dibantu-tim.jpg',copy:7,title:'Jualan sendiri atau dibantu tim?'},
 {file:'waktu-bikin-konten.mp4',poster:'waktu-bikin-konten.jpg',copy:9,title:'Waktu habis bikin konten'},
 {file:'tanpa-produk-sendiri.mp4',poster:'tanpa-produk-sendiri.jpg',copy:4,title:'Affiliate tanpa produk sendiri'},
 {file:'tiga-langkah.mp4',poster:'tiga-langkah.jpg',copy:10,title:'Mulai dari tiga langkah'},
];
export function caption(copy:Promo,link:string,coupon:string){
 if(!link||!coupon)return '';
 return copy.body+'\n\nCek program AUTOJUALAN di sini 👇\n'+link+'\nKode kupon: '+coupon+'\n(Link affiliate saya)';
}
