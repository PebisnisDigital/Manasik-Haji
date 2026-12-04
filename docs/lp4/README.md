# HAJJI.DIGITAL LP4

LP4 adalah versi panorama dengan latar gameplay sepanjang halaman. Pembuka menampilkan pusat pendaftaran. Perjalanan berpindah ke Arafah, pelataran tawaf, Mina, District City, Sa’i, dan Gedung Oleh-Oleh. Adegan terakhir memperlihatkan rombongan jemaah virtual.

Referensi visual menentukan palet mint dan hijau, kartu krem berbingkai gelap, judul besar, dan urutan panorama yang terhubung dengan isi halaman. Ikon, logo, model karakter, kendaraan, dan lingkungan memakai aset HAJJI.DIGITAL. LP4 mempertahankan alur konten serta skrip checkout, harga, referral, dan masuk game dari LP3.

## Design system

UI/UX Pro Max 2.15.0 menghasilkan [design-system.md](design-system.md) melalui pencarian berikut.

```sh
python3 .agents/skills/ui-ux-pro-max/scripts/search.py \
  "visual-first educational 3D Hajj simulation adventure game landing page panoramic gameplay backgrounds illustrated emerald and mint storytelling accessible seniors Indonesian mobile" \
  --design-system --persist --motion 1 --density 4 -p "HAJJI LP4" -f markdown \
  --output-dir <direktori-kerja>
```

LP4 memakai rekomendasi storytelling berurutan dan tampilan yang tetap utuh di layar sentuh maupun saat pengurangan gerakan aktif. UI memakai DM Sans lokal, latar mint `#a8e6dc`, hijau `#14583b`, panel krem `#fff3ce`, dan CTA emas `#ffcf57`. Token implementasi ada di [landing.css](../../public/lp4-media/landing.css).

## Sumber visual

| Visual | Sumber |
| --- | --- |
| Loket desktop dan HP | Kamera QA atas fasad, loket, dan antrean dari `src/registrationHall.ts` dan `src/lobby.ts`, lingkungan pertokoan `src/buburMarket.ts`, dan bus `src/adventure/districtWorld.ts`. |
| Pemandu, rombongan, dan rute bus | Kamera QA memakai `src/adventure/districtWorld.ts`, `src/adventure/missionCity.ts`, dan `src/characters/HumanActors.ts`. Nama peserta dihilangkan. |
| Gedung Oleh-Oleh | Kamera QA terhadap gedung dan dekorasi dari `src/adventure/missionCity.ts` dan `src/adventure/citySouvenir.ts`. |
| Tawaf, Mina, Arafah, dan Sa’i | Cuplikan gameplay lokal yang sudah dipakai untuk LP2 atau LP3. |
| Affiliate, Komisi, dan Autojualan | Screenshot antarmuka aktual yang dibuat untuk LP3 dengan data contoh terisolasi. |

Panorama berupa WebP statis. Kamera, pencahayaan, dan warna langit disesuaikan dalam pengambilan gambar. Halaman tidak memuat runtime WebGL.

## Preview dan QA

```sh
npm run build
PORT=4184 node tools/lp4-preview.mjs
# Di shell lain, gunakan Chromium kompatibel dengan Playwright
LP_QA_VARIANT=4 LP_QA_CHROMIUM=/usr/bin/chromium node tools/landing-variant-qa.mjs
```

Mode mandiri memuat LP4 dan fixture pendaftaran dalam satu origin. Opsi `node tools/lp3-preview.mjs --with-lp4` melayani kedua versi pada host staging yang sama dengan halaman dan rute terpisah. Harga, kupon, pembayaran, dan masuk game pada preview hanya untuk pengujian dengan data fiktif. Uji Chromium mencakup panorama di desktop dan HP, ukuran dan pemuatan aset, urutan section, overflow, navigasi keyboard, galeri, koleksi, kalkulator, harga promo dan normal, kegagalan API, referral, dan checkout.
