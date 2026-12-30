DO $guard$ BEGIN IF (SELECT md5(prosrc) FROM pg_proc WHERE oid='hajji_ticket_private.autojualan_member(text,text,jsonb)'::regprocedure)<>'6fb601df5dd71e55e30b90a0bb8170a4' OR (SELECT md5(prosrc) FROM pg_proc WHERE oid='hajji_ticket_private.autojualan_live(hajji_ticket_private.autojualan_plan)'::regprocedure)<>'5814f371e271405a9bd65db723a6ab07' OR (SELECT md5(prosrc) FROM pg_proc WHERE oid='public.hajji_autojualan_worker(text,text,jsonb)'::regprocedure)<>'6c479a147ea1f66dea721dce6359a2e7' THEN RAISE EXCEPTION 'Review latest DB functions before Instagram migration'; END IF; END $guard$;
-- Instagram activation: only explicit per-member 30-day permission; no schedule is created by this migration.
ALTER TABLE hajji_ticket_private.autojualan_campaigns DROP CONSTRAINT autojualan_campaigns_platform_check, ADD CONSTRAINT autojualan_campaigns_platform_check CHECK(platform IN ('both','threads','whatsapp','instagram')), DROP CONSTRAINT autojualan_campaigns_destination_check, ADD CONSTRAINT autojualan_campaigns_destination_check CHECK(destination IN ('legacy','threads','wa_group','wa_status','instagram'));
ALTER TABLE hajji_ticket_private.autojualan_plan DROP CONSTRAINT autojualan_plan_platform_check, ADD CONSTRAINT autojualan_plan_platform_check CHECK(platform IN ('threads','whatsapp','instagram')), ADD COLUMN ig_keyword text, ADD COLUMN ig_dm text, ADD COLUMN ig_identity_snapshot text;
CREATE TABLE hajji_ticket_private.instagram_reels_bank(day_number int PRIMARY KEY CHECK(day_number BETWEEN 1 AND 30),title text UNIQUE NOT NULL,media_url text UNIQUE NOT NULL,caption text NOT NULL,keyword text NOT NULL,dm text NOT NULL);
ALTER TABLE hajji_ticket_private.instagram_reels_bank ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON hajji_ticket_private.instagram_reels_bank FROM public,anon,authenticated;
INSERT INTO hajji_ticket_private.instagram_reels_bank VALUES
(1,'AJ-IG-001','https://www.dropbox.com/scl/fi/j7hcoqjqnkqd6y3765138/AJ-IG-001.mp4?rlkey=ygzik4nlv0euovk4uvpqfdzhi&st=4vvxvjx1&raw=1','Hari sepi bisa jadi kesempatan mengecek respons, hambatan dan cara menjelaskan. Tidak perlu panik menghabiskan modal untuk mengejar satu transaksi.

Mau link daftar gratis Kontes 50 Juta? Komentar MENTAL, nanti link dikirim lewat DM.','MENTAL','Belajar bisnis secara bertahap, sesuai ritme masing-masing.

Daftar gratis Kontes 50 Juta: {{LINK_AFFILIATE_MEMBER}}

Link ini merupakan link affiliate. Hasil usaha tiap peserta berbeda.'),
(2,'AJ-IG-002','https://www.dropbox.com/scl/fi/wrqmtkl7403vmnh6m3oay/AJ-IG-002.mp4?rlkey=rgoukyme3q3qprdi4p3kqatrc&st=q4dp8waa&raw=1','Kita belajar promosi dan affiliate, lalu praktek dengan target yang terukur. Penghasilan tidak dijamin; hasil bergantung penjualan dan usaha nyata.

Tertarik ikut Kontes 50 Juta? Komentar KONTES untuk minta link daftar gratis lewat DM.','KONTES','Ini info Kontes 50 Juta yang kamu minta.

Daftar gratis Kontes 50 Juta: {{LINK_AFFILIATE_MEMBER}}

Link ini merupakan link affiliate. Hasil usaha tiap peserta berbeda.'),
(3,'AJ-IG-003','https://www.dropbox.com/scl/fi/utxxfnypzl9e9is0c27u2/AJ-IG-003.mp4?rlkey=wkki87mrysopd0czwodo26zh0&st=9ib9t9fj&raw=1','Coba beri AI tujuan, konteks, target pengguna dan format hasil. Contohnya: buat ringkasan 3 tips untuk ibu rumah tangga, dengan bahasa sederhana.

Mau info Kontes 50 Juta? Tulis PROMPT di komentar untuk minta link daftar gratis melalui DM.','PROMPT','Kalau mau belajar teknologi dan bisnis digital, mulai dari sini.

Daftar gratis Kontes 50 Juta: {{LINK_AFFILIATE_MEMBER}}

Link ini merupakan link affiliate. Hasil usaha tiap peserta berbeda.'),
(4,'AJ-IG-004','https://www.dropbox.com/scl/fi/zr0yerex2dz2t8qzhstm1/AJ-IG-004.mp4?rlkey=e803g9kmyxqy7svhiox9bky2n&st=11lx6fn7&raw=1','Klik bukan transaksi. Cek apakah pembelian benar-benar valid, syarat terpenuhi, dan pembayaran dikonfirmasi. Jangan menyebut klik sebagai komisi.

Kalau mau belajar bisnis bareng di Kontes 50 Juta, ketik CUAN untuk minta link pendaftaran gratis via DM.','CUAN','Mau belajar menghitung target usaha dengan realistis? Mulai dari sini.

Daftar gratis Kontes 50 Juta: {{LINK_AFFILIATE_MEMBER}}

Link ini merupakan link affiliate. Hasil usaha tiap peserta berbeda.'),
(5,'AJ-IG-005','https://www.dropbox.com/scl/fi/msq3onon61s0hvucvkivt/AJ-IG-005.mp4?rlkey=xdc51pj1u6jkhrgg23045a5v7&st=huuttoyo&raw=1','Target besar boleh. Tapi kemajuan awal bisa berupa satu percobaan atau satu pelanggan yang benar-benar terbantu. Ukur apa yang bisa dikendalikan.

Ketik SEMANGAT di komentar kalau mau link pendaftaran gratis Kontes 50 Juta lewat DM.','SEMANGAT','Semangat! Kalau mau belajar bisnis bareng, cek ini.

Daftar gratis Kontes 50 Juta: {{LINK_AFFILIATE_MEMBER}}

Link ini merupakan link affiliate. Hasil usaha tiap peserta berbeda.'),
(6,'AJ-IG-006','https://www.dropbox.com/scl/fi/28tubj0ohoeny5ent8r49/AJ-IG-006.mp4?rlkey=qwryhzd1iht90s0r3htx4pjx0&st=p2prljjv&raw=1','Persentase komisi bukan satu-satunya pertimbangan. Periksa kualitas penawaran, harga, aturan komisi, serta pengalaman pembeli.

Mau link daftar gratis Kontes 50 Juta? Komentar AFFILIATE, nanti link dikirim lewat DM.','AFFILIATE','Ini tempat mengenal affiliate dan belajar promosi.

Daftar gratis Kontes 50 Juta: {{LINK_AFFILIATE_MEMBER}}

Link ini merupakan link affiliate. Hasil usaha tiap peserta berbeda.'),
(7,'AJ-IG-007','https://www.dropbox.com/scl/fi/6p767u7431i9gxwjyf638/AJ-IG-007.mp4?rlkey=d33oabdid28ozyohvkld0tizk&st=c5j7qkxi&raw=1','Urgensi palsu bisa merusak kepercayaan. Pakai tenggat nyata hanya jika memang ada ketentuan dan benar-benar berlaku.

Tertarik belajar dan praktek affiliate? Komentar TRUST untuk mendapatkan link daftar gratis Kontes 50 Juta lewat DM.','TRUST','Yuk belajar promosi dengan membangun kepercayaan.

Daftar gratis Kontes 50 Juta: {{LINK_AFFILIATE_MEMBER}}

Link ini merupakan link affiliate. Hasil usaha tiap peserta berbeda.'),
(8,'AJ-IG-008','https://www.dropbox.com/scl/fi/vlru5l14xy59cwzw8w4ra/AJ-IG-008.mp4?rlkey=jkodtwon7ih1ixil9d5vpew9k&st=njj98n0r&raw=1','Uang masuk belum tentu semuanya milik kita. Sisihkan biaya, cadangan, dan kewajiban sebelum menghitung uang yang bisa dipakai.

Mau info Kontes 50 Juta? Tulis CUAN di komentar untuk minta link daftar gratis melalui DM.','CUAN','Mau belajar menghitung target usaha dengan realistis? Mulai dari sini.

Daftar gratis Kontes 50 Juta: {{LINK_AFFILIATE_MEMBER}}

Link ini merupakan link affiliate. Hasil usaha tiap peserta berbeda.'),
(9,'AJ-IG-009','https://www.dropbox.com/scl/fi/ftxq5o31e0vu08rwq5cgu/AJ-IG-009.mp4?rlkey=o7i4vht1rrd8dhzpwlhjzhy7h&st=5r47p119&raw=1','Punya kegiatan rumah atau pekerjaan utama? Sisihkan waktu yang realistis untuk belajar bisnis. Kontes gratis bisa jadi salah satu titik mulai.

Pengen ikut belajar bisnis lewat Kontes 50 Juta? Ketik MULAI di komentar untuk menerima link daftar gratis via DM.','MULAI','Yuk mulai dari langkah kecil dulu.

Daftar gratis Kontes 50 Juta: {{LINK_AFFILIATE_MEMBER}}

Link ini merupakan link affiliate. Hasil usaha tiap peserta berbeda.'),
(10,'AJ-IG-010','https://www.dropbox.com/scl/fi/t226kb744vi95wmqfui15/AJ-IG-010.mp4?rlkey=0bscur2zmwgkuysw16hxhrdsb&st=lg4g9wtd&raw=1','Tambahkan batas hasil: tiga langkah, satu contoh, tanpa jargon. Pertanyaan yang jelas biasanya lebih membantu daripada meminta semuanya sekaligus.

Ketik PROMPT di komentar kalau mau link pendaftaran gratis Kontes 50 Juta lewat DM.','PROMPT','Kalau mau belajar teknologi dan bisnis digital, mulai dari sini.

Daftar gratis Kontes 50 Juta: {{LINK_AFFILIATE_MEMBER}}

Link ini merupakan link affiliate. Hasil usaha tiap peserta berbeda.'),
(11,'AJ-IG-011','https://www.dropbox.com/scl/fi/ekxrs5z0zr5rvmfc43d0q/AJ-IG-011.mp4?rlkey=13vpepbwjwiv7n09692duw94l&st=quxn0ptl&raw=1','Mulai dengan bahasa sendiri. Kalau hasilnya belum pas, katakan bagian mana yang kurang dan minta contoh yang lebih dekat dengan kehidupanmu.

Kalau mau belajar bisnis bareng di Kontes 50 Juta, ketik MULAI untuk minta link pendaftaran gratis via DM.','MULAI','Nggak perlu menunggu serba siap. Ini langkah awalnya.

Daftar gratis Kontes 50 Juta: {{LINK_AFFILIATE_MEMBER}}

Link ini merupakan link affiliate. Hasil usaha tiap peserta berbeda.'),
(12,'AJ-IG-012','https://www.dropbox.com/scl/fi/n6yn1qwj01gnz4erjzxys/AJ-IG-012.mp4?rlkey=xa0ichu6frn62o4eg4txt4ll9&st=bmg7v4w5&raw=1','Jawaban yang meyakinkan belum tentu benar. Untuk data, harga, aturan, dan kutipan, minta sumber lalu buka sumbernya sendiri.

Ketik CEKAI di komentar kalau mau link pendaftaran gratis Kontes 50 Juta lewat DM.','CEKAI','Belajar pakai AI harus dibarengi cek fakta dan kualitas.

Daftar gratis Kontes 50 Juta: {{LINK_AFFILIATE_MEMBER}}

Link ini merupakan link affiliate. Hasil usaha tiap peserta berbeda.'),
(13,'AJ-IG-013','https://www.dropbox.com/scl/fi/h6dzvfew8kbbeqdq5f4wt/AJ-IG-013.mp4?rlkey=es1qcmimfhm0l3z013p4g63z2&st=1kwpe0im&raw=1','Gunakan pengalaman pembeli yang benar-benar terjadi dan sudah memberi izin. Jangan mengarang hasil, jumlah penjualan atau percakapan palsu.

Mau link daftar gratis Kontes 50 Juta? Komentar TRUST, nanti link dikirim lewat DM.','TRUST','Yuk belajar promosi dengan membangun kepercayaan.

Daftar gratis Kontes 50 Juta: {{LINK_AFFILIATE_MEMBER}}

Link ini merupakan link affiliate. Hasil usaha tiap peserta berbeda.'),
(14,'AJ-IG-014','https://www.dropbox.com/scl/fi/vaihajnltztyavgi78blb/AJ-IG-014.mp4?rlkey=ejxc1rp4y0awd8te71c37q002&st=liyffdo9&raw=1','Kontes 50 Juta gratis buat yang ingin mengenal affiliate, belajar promosi dan mencoba langkah bisnis. Targetnya aspirasi, bukan jaminan hasil.

Pengen ikut belajar bisnis lewat Kontes 50 Juta? Ketik GABUNG di komentar untuk menerima link daftar gratis via DM.','GABUNG','Ini link untuk gabung Kontes 50 Juta.

Daftar gratis Kontes 50 Juta: {{LINK_AFFILIATE_MEMBER}}

Link ini merupakan link affiliate. Hasil usaha tiap peserta berbeda.'),
(15,'AJ-IG-015','https://www.dropbox.com/scl/fi/ku2blynvy5kqp77koq7kk/AJ-IG-015.mp4?rlkey=3la3d4ulh2k5leon6xt2bqr5l&st=apgkz18u&raw=1','Banyak keterampilan mengatur rumah tangga bisa jadi bekal usaha: mengelola waktu, anggaran, dan kebutuhan orang. Mulai sesuai kemampuan, bukan tekanan.

Mau info Kontes 50 Juta? Tulis MULAI di komentar untuk minta link daftar gratis melalui DM.','MULAI','Nggak perlu menunggu serba siap. Ini langkah awalnya.

Daftar gratis Kontes 50 Juta: {{LINK_AFFILIATE_MEMBER}}

Link ini merupakan link affiliate. Hasil usaha tiap peserta berbeda.'),
(16,'AJ-IG-016','https://www.dropbox.com/scl/fi/2pzfcw7guqueave6f0lev/AJ-IG-016.mp4?rlkey=zuotieou9z19cjqz44m51dsu6&st=a9tztrzb&raw=1','Bicara jujur tentang manfaat dan batasan produk. Affiliate yang baik bukan orang yang paling keras berpromosi, tapi membantu orang memilih.

Kalau mau belajar bisnis bareng di Kontes 50 Juta, ketik MENTAL untuk minta link pendaftaran gratis via DM.','MENTAL','Belajar bisnis secara bertahap, sesuai ritme masing-masing.

Daftar gratis Kontes 50 Juta: {{LINK_AFFILIATE_MEMBER}}

Link ini merupakan link affiliate. Hasil usaha tiap peserta berbeda.'),
(17,'AJ-IG-017','https://www.dropbox.com/scl/fi/wjkv4yxinrgwakwfnjum3/AJ-IG-017.mp4?rlkey=j0qsm8c7y1ezdqnjhluyg5phr&st=p41743ia&raw=1','Setelah dapat hasil bagus, simpan versi final dan tulis apa langkah berikutnya. Jangan biarkan ide berharga terkubur di riwayat percakapan.

Ketik SISTEM di komentar kalau mau link pendaftaran gratis Kontes 50 Juta lewat DM.','SISTEM','Ini jalur awal belajar bisnis yang lebih terarah.

Daftar gratis Kontes 50 Juta: {{LINK_AFFILIATE_MEMBER}}

Link ini merupakan link affiliate. Hasil usaha tiap peserta berbeda.'),
(18,'AJ-IG-018','https://www.dropbox.com/scl/fi/e0mh5vj0sgtfrfqbdhx46/AJ-IG-018.mp4?rlkey=0yjnc73nfxis8jml1lijiho8k&st=rmdzg3fs&raw=1','Misal komisi hipotetis Rp50 ribu per penjualan valid. Untuk Rp1 juta perlu 20 penjualan, sebelum memperhitungkan biaya. Ini latihan, bukan tarif atau hasil nyata.

Mau link daftar gratis Kontes 50 Juta? Komentar CUAN, nanti link dikirim lewat DM.','CUAN','Mau belajar menghitung target usaha dengan realistis? Mulai dari sini.

Daftar gratis Kontes 50 Juta: {{LINK_AFFILIATE_MEMBER}}

Link ini merupakan link affiliate. Hasil usaha tiap peserta berbeda.'),
(19,'AJ-IG-019','https://www.dropbox.com/scl/fi/r7s69e8q8076i9h6pb3jl/AJ-IG-019.mp4?rlkey=gws4ksqlgph64g7utjlsp6nps&st=my2q71dm&raw=1','Kontes 50 Juta mengarah pada belajar bisnis digital dan praktek affiliate. Baca detail dan ketentuannya di halaman pendaftaran gratis.

Kalau mau info dan link daftar gratis Kontes 50 Juta, tulis INFO di komentar. Linknya dikirim lewat DM.','INFO','Ini halaman informasi program dan pendaftarannya.

Daftar gratis Kontes 50 Juta: {{LINK_AFFILIATE_MEMBER}}

Link ini merupakan link affiliate. Hasil usaha tiap peserta berbeda.'),
(20,'AJ-IG-020','https://www.dropbox.com/scl/fi/h0lf0cha6vdfy2imixpaa/AJ-IG-020.mp4?rlkey=x5bmgl4yyehm5v07olbjpues2&st=o0tq917w&raw=1','Kalau ditanya harga, jawab harga yang berlaku dahulu. Setelah itu baru jelaskan manfaat atau syarat penting. Jangan bikin orang tambah bingung.

Mau info Kontes 50 Juta? Tulis CLOSING di komentar untuk minta link daftar gratis melalui DM.','CLOSING','Kalau mau belajar menghadapi pertanyaan pembeli, mulai dari sini.

Daftar gratis Kontes 50 Juta: {{LINK_AFFILIATE_MEMBER}}

Link ini merupakan link affiliate. Hasil usaha tiap peserta berbeda.'),
(21,'AJ-IG-021','https://www.dropbox.com/scl/fi/igvayiaf1zuhpgrt6feoc/AJ-IG-021.mp4?rlkey=7d4ip5qit8s677hbjt5j8gqqi&st=tuhbhg1c&raw=1','Kalau modal terbatas, jangan langsung habiskan untuk alat. Catat kebutuhan utama, uji satu penawaran kecil, dan sisakan dana cadangan.

Tertarik belajar dan praktek affiliate? Komentar BISNIS untuk mendapatkan link daftar gratis Kontes 50 Juta lewat DM.','BISNIS','Yuk mulai belajar bisnis digital dari kebutuhan yang nyata.

Daftar gratis Kontes 50 Juta: {{LINK_AFFILIATE_MEMBER}}

Link ini merupakan link affiliate. Hasil usaha tiap peserta berbeda.'),
(22,'AJ-IG-022','https://www.dropbox.com/scl/fi/s7nvxyro3t0pfabwbzt0g/AJ-IG-022.mp4?rlkey=8snd010r2czjz9oxf9vgfd0u4&st=wpemb2mu&raw=1','Pakai data contoh tanpa nomor rekening atau identitas. Minta AI mengelompokkan pengeluaran, lalu cocokkan kembali hasilnya dengan catatan asli.

Mau info Kontes 50 Juta? Tulis AI di komentar untuk minta link daftar gratis melalui DM.','AI','Yuk kenali cara memanfaatkan teknologi untuk bisnis.

Daftar gratis Kontes 50 Juta: {{LINK_AFFILIATE_MEMBER}}

Link ini merupakan link affiliate. Hasil usaha tiap peserta berbeda.'),
(23,'AJ-IG-023','https://www.dropbox.com/scl/fi/to9c4o1x8qpa580vxvufq/AJ-IG-023.mp4?rlkey=pkbzwtmgqu1d10ey9xqfmrfp1&st=6y0b5cbn&raw=1','Minta AI memberi alasan kenapa satu opsi cocok untuk kebutuhanmu. Bandingkan dua atau tiga pilihan, jangan menumpuk puluhan yang tidak akan dipakai.

Kalau mau belajar bisnis bareng di Kontes 50 Juta, ketik FOKUS untuk minta link pendaftaran gratis via DM.','FOKUS','Yuk belajar menentukan langkah bisnis yang cocok.

Daftar gratis Kontes 50 Juta: {{LINK_AFFILIATE_MEMBER}}

Link ini merupakan link affiliate. Hasil usaha tiap peserta berbeda.'),
(24,'AJ-IG-024','https://www.dropbox.com/scl/fi/nmlxk22t0vhr12lz7ymx7/AJ-IG-024.mp4?rlkey=le5kkd1ricrtjfytm9drg7mcd&st=kn6mx4l3&raw=1','Kalau masih bingung istilah affiliate dan link promosi, tidak perlu malu. Daftar Kontes 50 Juta gratis dan mulai memahami dasarnya.

Pengen ikut belajar bisnis lewat Kontes 50 Juta? Ketik MAU di komentar untuk menerima link daftar gratis via DM.','MAU','Siap! Ini link yang kamu minta.

Daftar gratis Kontes 50 Juta: {{LINK_AFFILIATE_MEMBER}}

Link ini merupakan link affiliate. Hasil usaha tiap peserta berbeda.'),
(25,'AJ-IG-025','https://www.dropbox.com/scl/fi/arrga2rsdvix6drqqmthi/AJ-IG-025.mp4?rlkey=439s1dthi009qp3f982zfs3yu&st=4cc7sc1m&raw=1','Pakai skenario fiktif. Minta AI berperan sebagai calon pembeli yang ragu lalu evaluasi jawaban kita. Jangan masukkan data pelanggan asli tanpa izin.

Mau link daftar gratis Kontes 50 Juta? Komentar CLOSING, nanti link dikirim lewat DM.','CLOSING','Kalau mau belajar menghadapi pertanyaan pembeli, mulai dari sini.

Daftar gratis Kontes 50 Juta: {{LINK_AFFILIATE_MEMBER}}

Link ini merupakan link affiliate. Hasil usaha tiap peserta berbeda.'),
(26,'AJ-IG-026','https://www.dropbox.com/scl/fi/asuawza2mch6xobdh1nho/AJ-IG-026.mp4?rlkey=4c91dojqp9oqumvdebui6w29q&st=6ia2ipfx&raw=1','Claude dan ChatGPT sama-sama dapat membantu pekerjaan berbasis bahasa. Coba satu tugas yang sama, nilai akurasi dan gaya hasilnya, lalu pilih yang cocok.

Tertarik belajar dan praktek affiliate? Komentar CLAUDE untuk mendapatkan link daftar gratis Kontes 50 Juta lewat DM.','CLAUDE','Kalau tertarik belajar AI untuk bisnis, cek program ini.

Daftar gratis Kontes 50 Juta: {{LINK_AFFILIATE_MEMBER}}

Link ini merupakan link affiliate. Hasil usaha tiap peserta berbeda.'),
(27,'AJ-IG-027','https://www.dropbox.com/scl/fi/jp5dj3ehspwqkwmpage3h/AJ-IG-027.mp4?rlkey=rgz8vns6cd03k5vma67skkr0y&st=j23rga9m&raw=1','Belajar bisnis tidak harus sekaligus. Mulai dari satu langkah hari ini. Kalau mau mengenal affiliate dan Kontes 50 Juta, pendaftarannya gratis.

Kalau mau info dan link daftar gratis Kontes 50 Juta, tulis KONTES di komentar. Linknya dikirim lewat DM.','KONTES','Ini info Kontes 50 Juta yang kamu minta.

Daftar gratis Kontes 50 Juta: {{LINK_AFFILIATE_MEMBER}}

Link ini merupakan link affiliate. Hasil usaha tiap peserta berbeda.'),
(28,'AJ-IG-028','https://www.dropbox.com/scl/fi/93ks74wj8ixfweuh05czm/AJ-IG-028.mp4?rlkey=es9xqkrk8llh7bzlps0y8mflj&st=er6futoc&raw=1','Kecanggihan alat harus dibuktikan lewat hasil yang berguna. Coba satu tugas kecil, ukur waktu dan kualitasnya, bukan percaya klaim iklan begitu saja.

Kalau mau belajar bisnis bareng di Kontes 50 Juta, ketik CEKAI untuk minta link pendaftaran gratis via DM.','CEKAI','Belajar pakai AI harus dibarengi cek fakta dan kualitas.

Daftar gratis Kontes 50 Juta: {{LINK_AFFILIATE_MEMBER}}

Link ini merupakan link affiliate. Hasil usaha tiap peserta berbeda.'),
(29,'AJ-IG-029','https://www.dropbox.com/scl/fi/qu8vd8m4q3wnzs51o6e6m/AJ-IG-029.mp4?rlkey=g6spj14fj5pteu6eu89skca0g&st=0cq9qj18&raw=1','Membagikan link ke sembarang orang bisa mengganggu. Pilih audiens yang relevan, beri alasan mengapa produk berguna dan hormati aturan komunitas.

Ketik KOLAM di komentar kalau mau link pendaftaran gratis Kontes 50 Juta lewat DM.','KOLAM','Yuk belajar membangun audiens untuk promosi yang relevan.

Daftar gratis Kontes 50 Juta: {{LINK_AFFILIATE_MEMBER}}

Link ini merupakan link affiliate. Hasil usaha tiap peserta berbeda.'),
(30,'AJ-IG-030','https://www.dropbox.com/scl/fi/re94wrdfgj3s7z16aa839/AJ-IG-030.mp4?rlkey=90sqr3paa7bqraua577ej946t&st=l3izlr6j&raw=1','Mulai dari mendengar, menulis jawaban sederhana, dan belajar menjelaskan manfaat. Jualan bukan soal paling cerewet.

Mau link daftar gratis Kontes 50 Juta? Komentar JUALAN, nanti link dikirim lewat DM.','JUALAN','Ini link untuk belajar promosi dan jualan.

Daftar gratis Kontes 50 Juta: {{LINK_AFFILIATE_MEMBER}}

Link ini merupakan link affiliate. Hasil usaha tiap peserta berbeda.');
CREATE OR REPLACE FUNCTION hajji_ticket_private.autojualan_member(rid text, op text, data jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare m record; t record; b record; cfg hajji_ticket_private.autojualan_settings; dest text; slots jsonb; cid uuid; d date:=(now() at time zone 'Asia/Jakarta')::date+1; n int; ix int; rendered text; stamp timestamptz; total int:=0; actual int; expected int; targets jsonb; sig text; prefix text; affiliate_ready boolean; code_ready boolean; coupon_ready boolean; parent_ready boolean; code_until timestamptz; coupon_until timestamptz;
begin
 perform pg_advisory_xact_lock(pg_catalog.hashtextextended(rid,48172));
 select * into cfg from hajji_ticket_private.autojualan_settings where id;
 select coalesce(a.code~'^[A-Z0-9][A-Z0-9-]{2,29}$' and a.code not like 'HJ-%',false),coalesce(a.coupon_code~'^[A-Z0-9][A-Z0-9-]{2,29}$' and a.coupon_code not like 'HJ-%',false),exists(select 1 from hajji_ticket_private.promo_coupons pc where pc.code=a.parent_coupon_code and pc.enabled),a.code_changed_at+interval '30 days',a.coupon_changed_at+interval '30 days'
 into code_ready,coupon_ready,parent_ready,code_until,coupon_until from hajji_ticket_private.affiliate_members a where a.registration_id=rid and a.active and a.approved_at is not null;
 affiliate_ready:=coalesce(code_ready and coupon_ready and parent_ready,false);
 if op='auto-status' then
  return jsonb_build_object('enabled',hajji_ticket_private.autojualan_allowed(rid),'pilot',not cfg.auto_enabled and cfg.pilot_registration_id=rid,'affiliate_ready',affiliate_ready,'code_ready',coalesce(code_ready,false),'coupon_ready',coalesce(coupon_ready,false),'parent_ready',coalesce(parent_ready,false),'codes_locked',hajji_ticket_private.autojualan_codes_locked(rid),'code_edit_after',code_until,'coupon_edit_after',coupon_until,'packages',coalesce((select jsonb_agg(to_jsonb(z) order by z.start_date,z.target_id) from (select c.id,c.auto_target_id target_id,c.destination,c.dispatch_state,c.start_date,c.duration,count(p.id) total,count(p.id) filter(where p.delivery_state in ('scheduled','publishing','published')) accepted,count(p.id) filter(where p.delivery_state='published') published,count(p.id) filter(where p.delivery_state='draft') queued,count(p.id) filter(where p.delivery_state in ('failed','uncertain','sending','cancelling')) issues,count(p.id) filter(where p.delivery_state='cancelled') cancelled from hajji_ticket_private.autojualan_campaigns c left join hajji_ticket_private.autojualan_plan p on p.campaign_id=c.id where c.auto_registration_id=rid and c.auto_closed_at is null group by c.id)z),'[]'::jsonb));
 elsif op='auto-stop' then
  if data->>'confirm' is distinct from 'true' then raise exception 'Konfirmasi penghentian diperlukan.';end if;
  update hajji_ticket_private.autojualan_campaigns set dispatch_state='paused' where auto_registration_id=rid;
  update hajji_ticket_private.autojualan_plan p set delivery_state='cancelled',delivery_note='Izin otomatis dicabut sebelum dikirim.',delivery_updated_at=now() from hajji_ticket_private.autojualan_campaigns c where c.id=p.campaign_id and c.auto_registration_id=rid and p.delivery_state='draft';
  perform hajji_ticket_private.autojualan_wake();
  return jsonb_build_object('ok',true);
 elsif op<>'auto-activate' then raise exception 'Operasi otomatis tidak dikenal.';end if;
 if not hajji_ticket_private.autojualan_allowed(rid) then raise exception 'AUTOJUALAN otomatis belum diaktifkan oleh admin.';end if;
 if data->>'consent' is distinct from 'true' then raise exception 'Persetujuan publikasi 30 hari diperlukan.';end if;
 select x.*,r.name,coalesce(a.coupon_code,a.code,r.id) coupon,a.parent_coupon_code,a.code AS affiliate_code,case when a.code is null or a.code like 'HJ-%' then 'https://autojualan.biz.id/index.html?ref='||r.id else 'https://autojualan.biz.id/'||lower(a.code) end link into m from hajji_ticket_private.threads_connections x join hajji_ticket_private.registrations r on r.id=x.registration_id join hajji_ticket_private.affiliate_members a on a.registration_id=r.id join hajji_ticket_private.promo_coupons pc on pc.code=a.parent_coupon_code and pc.enabled where x.registration_id=rid and x.status='connected' and x.account_id~'^[a-f0-9]{24}$' and x.consent_at is not null and r.status='approved' and not r.access_suspended and a.active and a.approved_at is not null and exists(select 1 from hajji_ticket_private.referral_settings where id and enabled);
 if not found then raise exception 'Koneksi atau kupon affiliate belum siap.';end if;
 if exists(select 1 from hajji_ticket_private.autojualan_campaigns where auto_registration_id=rid and auto_closed_at is null) then return jsonb_build_object('ok',true,'already',true);end if;
 if not affiliate_ready then raise exception 'Lengkapi dan simpan kode affiliate serta kode kupon pribadi dan pilih kupon induk aktif sebelum mengaktifkan AUTOJUALAN.';end if;
 if exists(select 1 from hajji_ticket_private.autojualan_plan where registration_id=rid and schedule_at>now() and delivery_state not in ('cancelled','failed')) then raise exception 'Ada jadwal lama. Hubungi admin untuk menghindari duplikasi.';end if;
 if m.platform='instagram' then
  if data->>'ig_publication_consent' is distinct from 'true' or data->>'expected_account' is distinct from m.account_id or data->'target_ids' is distinct from '["reels"]'::jsonb or m.provider_identity is null or m.provider_identity!~'^instagram:[a-f0-9]{64}$' then raise exception 'Izin publikasi 30 Reels dan akun Instagram yang tepat diperlukan.';end if;
  if not exists(select 1 from hajji_ticket_private.affiliate_aliases a where a.registration_id=rid and a.code=m.affiliate_code) or m.affiliate_code='50JUTA' or not hajji_ticket_private.affiliate_referral_eligible(rid) then raise exception 'Link affiliate Kontes belum siap.';end if;
  if (select count(*) from hajji_ticket_private.instagram_reels_bank)<>30 then raise exception 'Bank 30 Reels belum lengkap.';end if;
  insert into hajji_ticket_private.autojualan_campaigns(name,platform,start_date,duration,threads_daily,whatsapp_daily,actor,destination,daily_times,dispatch_state,approved_at,auto_registration_id,auto_target_id)
  values(left('AUTO · '||m.name||' · Instagram Reels',120),'instagram',d,30,1,1,null,'instagram','["19:00"]'::jsonb,'approved',now(),rid,'reels') returning id into cid;
  for b in select * from hajji_ticket_private.instagram_reels_bank order by day_number loop
   stamp=((d+b.day_number-1)+time '19:00') at time zone 'Asia/Jakarta';
   insert into hajji_ticket_private.autojualan_plan(campaign_id,registration_id,member_name,platform,target_id,target_name,content_title,body,media_url,media_type,schedule_at,account_snapshot,consent_snapshot,coupon_snapshot,parent_snapshot,link_snapshot,ig_keyword,ig_dm,ig_identity_snapshot)
   values(cid,rid,m.name,'instagram','reels','Instagram Reels',b.title,b.caption,b.media_url,'video',stamp,m.account_id,m.consent_at,m.coupon,m.parent_coupon_code,m.link,b.keyword,replace(b.dm,'{{LINK_AFFILIATE_MEMBER}}','https://autojualan.biz.id/50juta/'||m.affiliate_code),m.provider_identity);
  end loop;
  perform hajji_ticket_private.autojualan_wake();
  return jsonb_build_object('ok',true,'created',30);
 end if;
 targets=case when m.platform='threads' then '[{"id":"feed","name":"Threads Feed","type":"feed"}]'::jsonb else m.targets end;
 if data->'target_ids' is null or jsonb_typeof(data->'target_ids')<>'array' then raise exception 'Konfirmasi daftar tujuan diperlukan.';end if;
 select coalesce(jsonb_agg(v->>'id' order by v->>'id'),'[]'::jsonb) into targets from jsonb_array_elements(targets) v where (m.platform='threads' and v->>'id'='feed') or (m.platform='whatsapp' and (v->>'type'='status' and v->>'id'='status' or v->>'type'='group' and v->>'id' like '%@g.us'));
 if jsonb_array_length(targets)=0 or targets is distinct from (select coalesce(jsonb_agg(v order by v),'[]'::jsonb) from jsonb_array_elements_text(data->'target_ids') v) then raise exception 'Tujuan berubah atau belum dipilih. Muat ulang lalu konfirmasi.';end if;
 for t in select v->>'id' id,v->>'name' name,v->>'type' type from jsonb_array_elements(case when m.platform='threads' then '[{"id":"feed","name":"Threads Feed","type":"feed"}]'::jsonb else m.targets end) v where targets ? (v->>'id') loop
  dest=case when m.platform='threads' then 'threads' when t.id='status' then 'wa_status' else 'wa_group' end;
  slots=case dest when 'threads' then cfg.threads_times when 'wa_status' then cfg.status_times else cfg.group_times end;
  prefix=case dest when 'threads' then 'H' when 'wa_status' then 'S' else 'G' end;
  expected=case dest when 'threads' then 150 when 'wa_status' then 120 else 60 end;
  if jsonb_array_length(slots)<>expected/30 then raise exception 'Frekuensi otomatis harus 5 Threads, 4 Status, atau 2 Grup per hari untuk paket ini.';end if;
  select count(*) into actual from hajji_ticket_private.autojualan_content where destination=dest and not archived and title~('^'||prefix||'(0[1-9]|[12][0-9]|30) / ');
  if actual<>expected then raise exception 'Paket konten % belum lengkap (% dari %).',dest,actual,expected;end if;
  insert into hajji_ticket_private.autojualan_campaigns(name,platform,start_date,duration,threads_daily,whatsapp_daily,actor,destination,daily_times,dispatch_state,approved_at,auto_registration_id,auto_target_id) values(left('AUTO · '||m.name||' · '||t.name,120),m.platform,d,30,case when dest='threads' then 5 else 1 end,case when dest='wa_group' then 2 else 1 end,null,dest,slots,'approved',now(),rid,t.id) returning id into cid;
  ix=0;n=jsonb_array_length(slots);
  for b in select * from hajji_ticket_private.autojualan_content where destination=dest and not archived and title~('^'||prefix||'(0[1-9]|[12][0-9]|30) / ') order by title loop
   if substring(b.title,2,2)::integer<>ix/n+1 then raise exception 'Urutan konten % tidak lengkap.',dest;end if;
   rendered=replace(replace(replace(b.body,'{{NAMA_MEMBER}}',m.name),'{{KODE_KUPON}}',m.coupon),'{{LINK_AFFILIATE}}',m.link);
   rendered=replace(rendered,'{{LINK_KULWA}}',case when m.link~'^https://autojualan[.]biz[.]id/[a-z0-9][a-z0-9-]{2,29}$' then replace(m.link,'https://autojualan.biz.id/','https://autojualan.biz.id/kulwa/') else '{{LINK_KULWA}}' end);
   if position('{{LINK_KULWA}}' in rendered)>0 then raise exception 'Kode affiliate KULWA belum valid.';end if;
   if m.platform='threads' and length(rendered)>500 then raise exception 'Konten Threads terlalu panjang setelah personalisasi.';end if;
   stamp=((d+ix/n)+(slots->>(ix%n))::time) at time zone 'Asia/Jakarta';
   insert into hajji_ticket_private.autojualan_plan(campaign_id,registration_id,member_name,platform,target_id,target_name,content_title,body,media_url,media_type,schedule_at,account_snapshot,consent_snapshot,coupon_snapshot,parent_snapshot,link_snapshot) values(cid,rid,m.name,m.platform,t.id,left(t.name,150),b.title,rendered,b.media_url,b.media_type,stamp,m.account_id,m.consent_at,m.coupon,m.parent_coupon_code,m.link);
   ix=ix+1;total=total+1;
  end loop;
 end loop;
 perform hajji_ticket_private.autojualan_wake();
 return jsonb_build_object('ok',true,'created',total);
end $function$
;
CREATE OR REPLACE FUNCTION hajji_ticket_private.autojualan_live(p hajji_ticket_private.autojualan_plan)
 RETURNS boolean
 LANGUAGE sql
 STABLE
 SET search_path TO ''
AS $function$
 select exists(select 1 from hajji_ticket_private.threads_connections x join hajji_ticket_private.registrations r on r.id=x.registration_id join hajji_ticket_private.affiliate_members a on a.registration_id=r.id join hajji_ticket_private.promo_coupons pc on pc.code=a.parent_coupon_code and pc.enabled where x.registration_id=p.registration_id and r.status='approved' and not r.access_suspended and x.status='connected' and x.platform=p.platform and x.account_id=p.account_snapshot and x.consent_at=p.consent_snapshot and a.active and a.approved_at is not null and coalesce(a.coupon_code,a.code,r.id)=p.coupon_snapshot and a.parent_coupon_code=p.parent_snapshot and (case when a.code is null or a.code like 'HJ-%' then 'https://autojualan.biz.id/index.html?ref='||r.id else 'https://autojualan.biz.id/'||lower(a.code) end)=regexp_replace(p.link_snapshot,'^https://hajji[.]digital/','https://autojualan.biz.id/') and exists(select 1 from hajji_ticket_private.referral_settings where id and enabled) and (p.platform='instagram' and p.target_id='reels' and p.media_type='video' and p.ig_keyword is not null and p.ig_dm is not null and p.ig_identity_snapshot=x.provider_identity and exists(select 1 from hajji_ticket_private.affiliate_aliases ca where ca.registration_id=p.registration_id and ca.code=a.code and p.ig_dm like '%https://autojualan.biz.id/50juta/'||ca.code||chr(10)||'%') or p.platform='threads' and p.target_id='feed' or p.platform='whatsapp' and exists(select 1 from jsonb_array_elements(x.targets) v where v->>'id'=p.target_id and ((v->>'type'='status' and p.target_id='status') or (v->>'type'='group' and p.target_id like '%@g.us')))));
$function$
;
CREATE OR REPLACE FUNCTION public.hajji_autojualan_worker(k text, op text, data jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare p hajji_ticket_private.autojualan_plan; c hajji_ticket_private.autojualan_campaigns; t text:=data->>'ticket'; n text:=data->>'nonce'; x text:=data->>'state'; sid text:=data->>'schedule_id'; kind text; conn hajji_ticket_private.threads_connections; rid text;
begin
 if k is null or length(k)<>64 or not exists(select 1 from hajji_ticket_private.settings where id and gateway_hash<>'' and gateway_hash=hajji_ticket_private.hash(k)) or t is null or t!~'^[a-f0-9]{64}$' then raise exception 'Forbidden' using errcode='42501';end if;
 if op='open' then
  update hajji_ticket_private.autojualan_worker_lease set opened=true,heartbeat=now() where id and token_hash=hajji_ticket_private.hash(t) and expires_at>now() and not opened;
  if not found then raise exception 'Lease invalid' using errcode='42501';end if;
  return jsonb_build_object('ok',true);
 end if;
 if not exists(select 1 from hajji_ticket_private.autojualan_worker_lease where id and opened and token_hash=hajji_ticket_private.hash(t) and expires_at>now()) then raise exception 'Lease invalid' using errcode='42501';end if;
 if op in ('lead-next','lead-verify','lead-finish') then return hajji_ticket_private.lead_factory_worker_op(op,data);end if;
 if op='release' then
  update hajji_ticket_private.autojualan_worker_lease set token_hash=null,expires_at=null,opened=false,heartbeat=now() where id and token_hash=hajji_ticket_private.hash(t);return jsonb_build_object('ok',true);
 elsif op='disconnect-result' then
  rid=data->>'registration_id';
  perform pg_advisory_xact_lock(pg_catalog.hashtextextended(rid,48172));
  select * into conn from hajji_ticket_private.threads_connections where registration_id=rid for update;
  if conn.status is distinct from 'disconnecting' or conn.disconnect_requested_at is null or conn.account_id is distinct from data->>'account_id' or n is null or conn.disconnect_nonce is distinct from n then raise exception 'Invalid disconnect claim';end if;
  if data->>'removed'='true' then
   -- The provider confirms the account no longer exists. Preserve known published history.
   update hajji_ticket_private.autojualan_plan q set delivery_state=case when q.delivery_state in ('publishing','uncertain','sending','cancelling') and q.schedule_at<=now() then 'uncertain' else 'cancelled' end,delivery_note='Akun dihapus dari Repliz; status publikasi yang sudah berjalan mungkin belum diketahui.',bridge_nonce=null,delivery_updated_at=now()
   where q.registration_id=rid and q.account_snapshot=conn.account_id and q.delivery_state in ('draft','scheduled','publishing','uncertain','sending','cancelling');
   update hajji_ticket_private.autojualan_campaigns set dispatch_state='paused',auto_closed_at=now() where auto_registration_id=rid and auto_closed_at is null;
   delete from hajji_ticket_private.threads_connections where registration_id=rid and account_id=conn.account_id and disconnect_nonce=n;
  else
   update hajji_ticket_private.threads_connections set disconnect_nonce=null,disconnect_retry_at=now()+interval '5 minutes',disconnect_note=left(coalesce(data->>'note','Repliz belum mengonfirmasi pencabutan.'),200) where registration_id=rid;
  end if;
  return jsonb_build_object('ok',true);
 elsif op='next' then
  -- Do not remove an account while a schedule API write may still be in flight.
  select a.* into conn from hajji_ticket_private.threads_connections a where a.status='disconnecting' and a.disconnect_requested_at is not null and coalesce(a.disconnect_retry_at,'epoch')<=now() and a.account_id~'^[a-f0-9]{24}$' and not exists(select 1 from hajji_ticket_private.autojualan_plan q where q.registration_id=a.registration_id and q.delivery_state in ('sending','cancelling') and coalesce(q.delivery_updated_at,now())>now()-interval '5 minutes') order by a.disconnect_requested_at limit 1;
  if found then
   perform pg_advisory_xact_lock(pg_catalog.hashtextextended(conn.registration_id,48172));
   select * into conn from hajji_ticket_private.threads_connections where registration_id=conn.registration_id for update;
   if conn.status='disconnecting' and conn.disconnect_requested_at is not null and coalesce(conn.disconnect_retry_at,'epoch')<=now() and not exists(select 1 from hajji_ticket_private.autojualan_plan q where q.registration_id=conn.registration_id and q.delivery_state in ('sending','cancelling') and coalesce(q.delivery_updated_at,now())>now()-interval '5 minutes') then
    if n is null or n!~'^[a-f0-9]{64}$' then raise exception 'Nonce invalid';end if;
    update hajji_ticket_private.threads_connections set disconnect_nonce=n,disconnect_retry_at=now()+interval '2 minutes' where registration_id=conn.registration_id;
    return jsonb_build_object('kind','disconnect','registration_id',conn.registration_id,'account_id',conn.account_id,'platform',conn.platform);
   end if;
  end if;
  update hajji_ticket_private.autojualan_plan q set delivery_state='uncertain',delivery_note='Worker terputus; periksa Repliz, jangan kirim ulang.',delivery_updated_at=now() from hajji_ticket_private.autojualan_campaigns a where a.id=q.campaign_id and a.auto_registration_id is not null and q.delivery_state in ('sending','cancelling') and q.delivery_updated_at<now()-interval '2 minutes';
  update hajji_ticket_private.autojualan_campaigns a set dispatch_state='paused' where a.auto_registration_id is not null and a.dispatch_state='approved' and (not hajji_ticket_private.autojualan_allowed(a.auto_registration_id) or exists(select 1 from hajji_ticket_private.autojualan_plan q where q.campaign_id=a.id and q.delivery_state in ('draft','scheduled','sending','publishing') and not hajji_ticket_private.autojualan_live(q)));
  update hajji_ticket_private.autojualan_plan q set delivery_state='cancelled',delivery_note='Paket dihentikan sebelum pengiriman.',delivery_updated_at=now() from hajji_ticket_private.autojualan_campaigns a where a.id=q.campaign_id and a.auto_registration_id is not null and a.dispatch_state='paused' and q.delivery_state='draft';
  update hajji_ticket_private.autojualan_plan q set delivery_state='failed',delivery_note='Waktu jadwal lewat sebelum pengiriman.',delivery_updated_at=now() from hajji_ticket_private.autojualan_campaigns a where a.id=q.campaign_id and a.auto_registration_id is not null and q.delivery_state='draft' and q.schedule_at<now()+interval '15 minutes';
  select q.* into p from hajji_ticket_private.autojualan_plan q join hajji_ticket_private.autojualan_campaigns a on a.id=q.campaign_id where a.auto_registration_id is not null and ((a.dispatch_state='paused' and q.delivery_state='scheduled' and q.repliz_id is not null) or (q.delivery_state in ('scheduled','publishing') and q.schedule_at<now() and q.repliz_id is not null and coalesce(q.delivery_updated_at,'epoch')<now()-interval '5 minutes') or (a.dispatch_state='approved' and q.delivery_state='draft' and q.schedule_at between now()+interval '15 minutes' and now()+interval '31 days' and not exists(select 1 from hajji_ticket_private.autojualan_plan z where z.campaign_id=a.id and z.delivery_state in ('uncertain','sending','cancelling','failed') and z.schedule_at>now()))) order by case when a.dispatch_state='paused' and q.delivery_state='scheduled' then 0 when q.delivery_state='draft' then 1 else 2 end,q.schedule_at,q.id limit 1;
  if not found then return jsonb_build_object('empty',true);end if;
  perform pg_advisory_xact_lock(pg_catalog.hashtextextended(p.registration_id,48172));
  select * into p from hajji_ticket_private.autojualan_plan where id=p.id for update;
  select * into c from hajji_ticket_private.autojualan_campaigns where id=p.campaign_id for update;
  if c.dispatch_state='paused' and p.delivery_state='scheduled' then kind='cancel';
  elsif p.delivery_state in ('scheduled','publishing') and p.schedule_at<now() then kind='sync';
  elsif c.dispatch_state='approved' and p.delivery_state='draft' and hajji_ticket_private.autojualan_live(p) and hajji_ticket_private.autojualan_allowed(p.registration_id) then kind='submit';
  else return jsonb_build_object('empty',true);end if;
  if n is null or n!~'^[a-f0-9]{64}$' then raise exception 'Nonce invalid';end if;
  if kind='submit' then
   if exists(select 1 from hajji_ticket_private.autojualan_plan z where z.id<>p.id and z.account_snapshot=p.account_snapshot and z.target_id=p.target_id and z.delivery_state in ('sending','uncertain','scheduled','publishing','published','cancelling') and (z.schedule_at=p.schedule_at or (z.body=p.body and (z.schedule_at at time zone 'Asia/Jakarta')::date=(p.schedule_at at time zone 'Asia/Jakarta')::date))) or (select count(*) from hajji_ticket_private.autojualan_plan z where z.id<>p.id and z.account_snapshot=p.account_snapshot and z.target_id=p.target_id and z.delivery_state in ('sending','uncertain','scheduled','publishing','published','cancelling') and (z.schedule_at at time zone 'Asia/Jakarta')::date=(p.schedule_at at time zone 'Asia/Jakarta')::date)>=(case when p.platform='instagram' then 1 when p.platform='threads' then 5 when p.target_id='status' then 4 else 2 end) then update hajji_ticket_private.autojualan_plan set delivery_state='failed',delivery_note='Konflik jadwal / batas harian.',delivery_updated_at=now() where id=p.id;return jsonb_build_object('empty',true);end if;
  end if;
  update hajji_ticket_private.autojualan_plan set delivery_state=case kind when 'submit' then 'sending' when 'cancel' then 'cancelling' else delivery_state end,bridge_nonce=n,delivery_updated_at=now() where id=p.id;
  return jsonb_build_object('id',p.id,'kind',kind,'account_id',p.account_snapshot,'platform',p.platform,'target_id',p.target_id,'target_name',p.target_name,'schedule_at',p.schedule_at,'body',p.body,'media_url',p.media_url,'media_type',p.media_type,'ig_keyword',p.ig_keyword,'ig_dm',p.ig_dm,'ig_identity_snapshot',p.ig_identity_snapshot,'schedule_id',p.repliz_id,'first_for_target',not exists(select 1 from hajji_ticket_private.autojualan_plan z where z.campaign_id=p.campaign_id and z.delivery_state in ('scheduled','publishing','published')));
 end if;
 select * into p from hajji_ticket_private.autojualan_plan where id=(data->>'id')::uuid;
 if not found then raise exception 'Schedule not found';end if;
 perform pg_advisory_xact_lock(pg_catalog.hashtextextended(p.registration_id,48172));
 select * into p from hajji_ticket_private.autojualan_plan where id=p.id for update;
 select * into c from hajji_ticket_private.autojualan_campaigns where id=p.campaign_id;
 if c.auto_registration_id is null or n is null or p.bridge_nonce is distinct from n then raise exception 'Invalid worker claim';end if;
 if op='verify' then return jsonb_build_object('ok',p.delivery_state='sending' and c.dispatch_state='approved' and hajji_ticket_private.autojualan_live(p) and hajji_ticket_private.autojualan_allowed(p.registration_id));end if;
 if op<>'finish' or x is null then raise exception 'Invalid worker action';end if;
 if p.delivery_state='sending' and (x not in ('scheduled','failed','uncertain','cancelled') or (x='scheduled' and (sid is null or sid!~'^[a-f0-9]{24}$'))) then raise exception 'Invalid submission result';end if;
 if p.delivery_state='cancelling' and x not in ('cancelled','uncertain','publishing','published','failed') then raise exception 'Invalid cancellation result';end if;
 if p.delivery_state in ('scheduled','publishing') and x not in ('scheduled','publishing','published','failed','uncertain') then raise exception 'Invalid sync result';end if;
 if p.delivery_state not in ('sending','cancelling','scheduled','publishing') then raise exception 'Invalid delivery state';end if;
 update hajji_ticket_private.autojualan_plan set delivery_state=x,repliz_id=case when p.delivery_state='sending' and x in ('scheduled','uncertain') and sid~'^[a-f0-9]{24}$' then sid else repliz_id end,delivery_note=left(data->>'note',300),bridge_nonce=null,delivery_updated_at=now() where id=p.id;
 return jsonb_build_object('ok',true);
end $function$
;

