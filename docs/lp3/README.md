# HAJJI.DIGITAL LP3

LP3 mengikuti 14 section LP2 dan menyisipkan Autojualan setelah Affiliate. Data checkout, promo, kupon, dan masuk game memakai skrip LP2 dengan DOM khusus LP3. Tidak ada tarif aktif yang disalin dari mockup. Kalkulator affiliate menerima asumsi harga bersih dan tarif dari pengguna karena tarif aktif tersedia di dashboard member.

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

QA Chromium memeriksa 1440, 768, 390, 360 dan 320 px. Pemeriksaan mencakup rute dan query referral, semua 15 section, 12 level, 23 oleh-oleh, 15 alasan affiliate, keyboard dan fokus, harga promo dan normal, kegagalan API, kupon, pilihan bayar, masuk game, pembatasan transaksi preview, aset, serta overflow. Ukuran awal hasil emulasi berada di bawah 1 MB. QA memakai emulasi desktop/tablet/HP dan fixture transaksi.
