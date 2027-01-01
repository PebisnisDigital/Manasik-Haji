# Member Area AUTOJUALAN V3

Rute utama `/member-area` memakai satu sesi HttpOnly dan satu identitas pendaftaran. Middleware dan API kelas memeriksa akses melalui gateway yang sama. Antarmuka memeriksa ulang sesi dan kecocokan ID pengembalian data affiliate. Sesi kontes yang masih menunggu pembayaran tetap mendapat akses gratis ketika gateway mengonfirmasi kepesertaan. Laju komisi, data bank, batas pencairan, saldo dan penerima komisi tetap berasal dari sistem lama.

## Jalur data

- `/affiliasi`, `/affiliate` dan `/affiliate.html` mengarah ke area baru. Alat dalam iframe game tetap memakai alamat lama. Link privat menggunakan mekanisme redeem yang sudah ada.
- HOME membaca status campaign dan koneksi hanya untuk member lunas. Pengguna memilih platform dan memberi persetujuan melalui modul koneksi lama. Grup, ganti perangkat, dan notifikasi tersedia di Profile sesuai akses.
- Jaringan memakai `direct-network`. Hanya kontak yang dikirim gateway untuk rujukan yang berhak dapat ditampilkan. Tautan WhatsApp dibuka secara manual.
- Pencairan memakai `affiliate-withdraw` dengan kunci idempotensi dan versi rekening tersimpan. Pengajuan memerlukan izin gateway dan verifikasi. Tidak ada migrasi, perhitungan ulang komisi, atau perubahan admin.
- Katalog kelas dan buku berbagi metadata dengan kota 3D. Satu video contoh dari kota tersedia untuk delapan kelas. Endpoint `member-lesson` memeriksa pembayaran sebelum memberikan ID video contoh. Ebook tetap melalui `library-download`. Game utama dibuka dari tab GAME. Kota lama tersedia lewat pilihan Kota 3D.
- Ikon aplikasi berasal dari aset PWA proyek. Simbol WhatsApp, Threads dan Instagram berasal dari Simple Icons 14.15.0. Ikon antarmuka memakai Lucide.

## Pengujian terisolasi

Jalankan `npm run build`, kemudian `node tools/member-area-qa.mjs`. Tentukan `CHROME_BIN` jika Chromium berada di luar /usr/bin/chromium. Playwright mengarahkan semua permintaan ke hasil build dan fixture lokal. Tangkapan layar disimpan di `qa-output/member-area`. Jalankan `npm test` untuk suite Vitest lengkap.

Untuk pemeriksaan visual, jalankan `node tools/member-preview.mjs --local`. Buka `qa-output/index.html` di browser. Build Vercel Preview pada cabang `feature/member-area-v3` juga menyajikan halaman ini di `/area/preview`. Data simulasi hanya berada di memori. Tidak ada permintaan API keluar, transaksi, login, unggahan, unduhan atau posting pada simulasi. Gunakan data contoh saja. Halaman ini tidak dihasilkan oleh build produksi.

## Sebelum rilis

Periksa di staging dengan akun khusus dan kredensial yang terpisah dari produksi. Konfirmasi alur login dari perangkat baru, upgrade dengan ID yang sama, izin kontak, pembacaan PDF privat dan integrasi sosial pada origin yang diizinkan. Periksa VoiceOver atau TalkBack, papan ketik virtual dan pemasangan PWA pada perangkat fisik. Materi kelas penuh memerlukan sumber resmi dari pemilik konten. Jangan gunakan tautan preview untuk akun produksi.
