# Landing Page V2 HAJJI.DIGITAL

`/lp2` menyajikan `public/landing-v2.html`. Halaman menggunakan HTML, CSS, JavaScript biasa, font lokal, gambar statis dan satu rekaman video yang dimuat saat diputar. Semua harga dalam preview berasal dari satu objek `offer` di `public/lp2-media/landing.js`. Harga resmi kelak mengikuti pengaturan admin.

## Analisis BADAI dan keputusan desain

Pengamatan dilakukan pada viewport 1440 × 900 dan 390 × 844, termasuk membuka paket unggulan hingga formulir muncul. Referensi [BADAI](https://badai.vercel.app/).

| Aspek | Yang terlihat di BADAI | Penerapan pada HAJJI.DIGITAL |
| --- | --- | --- |
| Tampilan dan lebar | Latar gelap memenuhi layar. Kolom isi maksimum 680 px memusatkan perhatian pada pesan, visual dan tindakan berikutnya. Aksen merah muda menghubungkan judul, paket unggulan dan tombol. | Lebar isi maksimum 680 px. Latar putih hangat, teks hitam, logo resmi, dan emas untuk kata yang ditekankan, tindakan utama serta penghematan. |
| Tipografi | Raleway tebal pada judul dan tombol, Nunito pada paragraf. Judul besar dipotong menjadi beberapa baris pendek. Informasi pendukung tampil lebih kecil. | DM Sans untuk navigasi, formulir dan harga. Instrument Serif miring memberi aksen pada tujuan perjalanan. Ukuran judul menyesuaikan layar. |
| Urutan section | Janji hasil belajar → contoh karya → masalah pemula → pendekatan, mentor dan materi → pengalaman member → penerapan bisnis → perbandingan paket → FAQ → CTA akhir. | Janji belajar manasik → galeri area dan cuplikan gameplay → peta 12 level → hadiah penyelesaian → manfaat bisnis opsional → harga → FAQ dan pendaftaran. Produk menyediakan bukti visual dan daftar kegiatan yang dapat diperiksa pengunjung. |
| Copywriting | Judul menjanjikan hasil yang bisa dikenali pemula. Contoh dan rincian materi menjawab “apa yang akan saya praktikkan?” sebelum ajakan membeli. Bagian bisnis menjelaskan peran peserta. | Pengunjung dapat menelusuri miqat, tawaf, sa’i dan seluruh tahap berikutnya. Bagian bisnis menjelaskan tugas nyata seperti memilih konten, membagikan link dan melihat komisi. |
| Penawaran | Paket Pemula dan Untung ditampilkan berdampingan. Daftar materi, manfaat tambahan dan perlakuan visual pada paket unggulan membantu perbandingan. | Satu program dengan manfaat yang sama. Harga normal Rp500.000 menjadi pembanding untuk promo Rp75.000. Selisih Rp425.000 dan potongan 85% dihitung dari dua angka tersebut. Hanya harga promo yang dapat dipilih. |
| CTA dan sticky | Tombol navigasi dan CTA dalam konten mengarah ke harga. Pemilihan paket membuka formulir. Pada lebar hingga 640 px, bilah bawah muncul sesudah hero dan tersembunyi saat harga atau popup terlihat. | Navigasi menuju penawaran, tombol jelajah menuju level, dan CTA promo membuka formulir. Bilah bawah di HP mengikuti kondisi visibilitas yang sama dan menampilkan harga. |
| Checkout | Dialog mempertahankan konteks penawaran. Pengunjung mengisi nama, email, WhatsApp, kupon dan memilih pembayaran. Harga paket tetap terlihat. | Dialog menampilkan ringkasan normal, potongan dan total sebelum konfirmasi. QRIS dan transfer manual mempunyai langkah konfirmasi dan verifikasi. Magic link demo muncul sesudah verifikasi dan membuka layar sambutan lokal. |

## Meninjau secara lokal

```sh
npm ci
npm run dev:lp2 -- --port 4173 --strictPort
```

Buka `http://localhost:4173/lp2`. Gunakan data fiktif. Kupon `MAUHAJJI` menerapkan potongan promo yang sama, sehingga total tetap Rp75.000. Kembali ke formulir mempertahankan isian. Menutup popup menghapus isian. Simulasi tidak menerbitkan QR pembayaran, memakai nomor rekening aktif, mengirim email atau membuat sesi member.

`middleware.js` sudah mencadangkan `lp2` dan `landing-v2`. Di Vercel, rewrite `/lp2` menyajikan dokumen statis pada URL tersebut dan aturan referral mengecualikan slug ini. Mode Vite `lp2` mengikuti keputusan middleware untuk pengunjung anonim serta menutup jalur API selama review. Mode Vite standar juga mengenali alias `/lp2`.

## Pemeriksaan

Dengan preview port 4173 berjalan, jalankan `node tools/landing-v2-qa.mjs`. Chromium Playwright harus tersedia. Untuk memakai Chromium sistem, atur `PLAYWRIGHT_CHROMIUM_EXECUTABLE` ke lokasi executable. Tes memilih empat area, memutar cuplikan 12 detik, membuka peta level, sticky CTA dan checkout, mencoba kedua metode hingga magic link, serta memeriksa aset, referral dan seluruh entry gameplay member. Build proyek dijalankan melalui `npm run build`.

## Sumber visual

Logo berasal dari gambar putih-emas resmi yang URL dan SHA-256-nya tercatat di `tools/pwa-build.mjs`. Galeri menampilkan tampilan pelataran tawaf dari kamera `mataf` di `explore.html`, serta tangkapan layar level 4 (Mina), 5 (Arafah) dan 6 (Muzdalifah) dari game. Gedung Oleh-Oleh diambil dari ruang hadiah setelah 12 level. Video tanpa suara berdurasi 12 detik berasal dari rekaman layar level tawaf qudum, Mina, Arafah dan Muzdalifah yang dijalankan dengan data uji lokal. Pengunjung dapat memilih area dan menonton rekamannya langsung di sales page.
