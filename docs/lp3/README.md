# HAJJI.DIGITAL LP3

LP3 mengikuti 14 section LP2 dan menyisipkan Autojualan setelah Affiliate. LP3 memakai layanan checkout, promo, kupon, dan masuk game yang sama. Tampilan formulir, pemulihan penawaran referral, dan event funnel diaktifkan khusus untuk LP3. Tidak ada tarif aktif yang disalin dari mockup. Kalkulator affiliate menerima asumsi harga bersih dan tarif dari pengguna karena tarif aktif tersedia di dashboard member.

## Design system

UI/UX Pro Max 2.15.0 dijalankan dengan perintah berikut. Output asli disimpan di [design-system.md](design-system.md).

```sh
python3 .agents/skills/ui-ux-pro-max/scripts/search.py \
  "Islamic hajj educational 3D simulation game landing page visual-first emotional storytelling accessible senior mobile low-poly white gold emerald" \
  --design-system --persist --motion 1 --density 4 -p "HAJJI LP3" -f markdown \
  --output-dir <direktori-kerja>
```

Versi terpasang belum memiliki flag `--tokens`. Token implementasi LP3 ada di `:root` pada [landing.css](../../public/lp3-media/landing.css). Mockup menentukan ivory `#fffaf0`, hijau `#07513d`, emas `#ffd34a`, dan merah `#931c28`. LP3 memakai satu font DM Sans dari aset lokal LP2. Panduan generator diterapkan pada kontras, ukuran teks dan target sentuh, fokus keyboard, pengurangan animasi, keterbacaan, dan navigasi.

## Asal visual

| Aset LP3 | Sumber |
| --- | --- |
| Panorama loket desktop dan mobile | Komposisi kamera QA dengan gedung, dua loket, antrean, motor, dan pedagang dari `src/registrationHall.ts`, `src/lobby.ts`, `src/lobbyGround.ts` dan `src/buburMarket.ts`. Bus menggunakan `src/adventure/districtWorld.ts`. Videotron menampilkan cuplikan tawaf lama dari LP2. |
| Pak Husen, Bu Salma dan kartu audiens | Render aset asli `src/characters/HumanActors.ts` dan geometri karakter asli. Kartu audiens memakai pose dan kombinasi karakter khusus LP3. |
| District City dan Gedung Oleh-Oleh | Render kamera QA dari `src/adventure/districtWorld.ts`, `src/adventure/missionCity.ts` dan `src/adventure/citySouvenir.ts`. |
| Miqat, Sa’i, Aqabah, Tahallul dan Tasyrik | Tangkap lokal dari versi game pada checkout repo. Kartu Hady dan dam menggunakan cuplikan kawasan terkait. |
| Ka’bah/tawaf, Mina, Arafah dan Muzdalifah | Cuplikan asli yang sudah tersedia di `public/lp2-media/`. Cuplikan area tawaf juga dipakai untuk Ifadah dan Wada’. |
| Affiliate dan Autojualan | Cuplikan UI asli melalui `affiliate.html` dan `src/memberThreads.ts`, dengan permintaan jaringan diisolasi dan balasan sintetis. Gabungan potongan panel Affiliate dan Komisi memperlihatkan kode, tautan, pembeli dan saldo demo. |
| Ikon dan logo | Ikon garis LP2 dan beberapa ikon pelengkap LP3. Logo memakai `public/lp2-media/hajji-logo.png`. |

Nama peserta tidak diambil dari gambar referensi maupun akun asli. Komposisi mempertahankan panorama loket, tombol emas, lima pintasan, blok bahaya merah, solusi hijau, galeri, dan Gedung Oleh-Oleh dari mockup utama. Gambar gameplay menjadi acuan pakaian, proporsi karakter low-poly, pagar dan material gedung. Di HP, panorama dan salinan hero disusun vertikal agar teks tetap terbaca.

## Preview dan QA

Server preview `node tools/lp3-preview.mjs` hanya melayani LP3, aset yang dibutuhkan, screenshot QA dan fixture checkout lokal. Header serta meta halaman memakai noindex. Preview tidak membutuhkan konfigurasi database, pembayaran, akun member, Autojualan, atau kredensial production.

```sh
npm run build
PORT=4183 node tools/lp3-preview.mjs
# Di shell lain, gunakan Chromium kompatibel dengan Playwright
LP3_QA_CHROMIUM=/usr/bin/chromium node tools/landing-v3-qa.mjs
```

Uji regresi konversi memakai balasan sintetis untuk kegagalan referral, formulir, QRIS, transfer, dan akses setelah verifikasi.

```sh
LP_QA_CHROMIUM=/usr/bin/chromium node tools/landing-v3-conversion-qa.mjs
```

## Pengukuran konversi

Event browser LP3 memakai identitas acak per sesi tab, posisi CTA, kategori perangkat, dan tag kampanye yang lolos validasi. Kode referral disimpan sebagai hash berkunci untuk pengelompokan. Formulir, nomor WhatsApp peserta, email, referensi bank, dan tautan akses tidak masuk ke data funnel.

[SQL funnel LP3](../hajji-lp3-funnel.sql) bersifat opsional. Uji SQL di database terpisah sebelum mengaktifkan `LP3_FUNNEL_ENABLED=1` pada runtime API. Preview Railway memakai fixture dan tidak menyimpan event. Aktivasi funnel menggunakan tabel terpisah dan view yang membaca status pembayaran. View menghasilkan satu `purchase` per pendaftaran teratribusi dengan QRIS non-uji yang sukses atau transfer yang disetujui admin, termasuk saat peserta menutup halaman sebelum pembayaran selesai. Nilai IDR menggunakan harga tiket sesudah diskon. Biaya penyedia pembayaran tidak masuk ke nilai tersebut.

Untuk rekap, kelompokkan sesi berdasarkan `landing_view` pada `hajji_ticket_private.lp3_events` dan gabungkan dengan `hajji_ticket_private.lp3_funnel` melalui `visit`. Gunakan pengunjung unik per langkah, dan hitung pendaftaran berbayar dari `transaction_id` unik pada event `purchase`. Gunakan jendela pelaporan yang sama untuk membandingkan perangkat, kampanye, dan referral.

QA Chromium memeriksa 1440, 768, 390, 360 dan 320 px. Pemeriksaan mencakup rute dan query referral, semua 15 section, 12 level, 23 oleh-oleh, 15 alasan affiliate, keyboard dan fokus, harga promo dan normal, kegagalan API, kupon, pilihan bayar, masuk game, pembatasan transaksi preview, aset, serta overflow. Ukuran awal hasil emulasi berada di bawah 1 MB. QA memakai emulasi desktop/tablet/HP dan fixture transaksi.
