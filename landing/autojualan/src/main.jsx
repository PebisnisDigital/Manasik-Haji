import media from './video.json'
import './preview.css'
import './branding.css'
import '../../../public/lp2-media/manual-invoice.css'
import './registration.css'

// Setiap bagian halaman dapat diedit terpisah di folder bagian.
const files = import.meta.glob(['./bagian/*.html', '!./bagian/12-fitur.html', '!./bagian/17-edit-motion.html', '!./bagian/13-seri.html'],{query:'?raw',import:'default',eager:true})
files['./bagian/01a-tentang-autojualan.html'] = `<section aria-labelledby="seri-judul" class="wadah seri aj-tentang" id="apa-itu-autojualan">
  <div class="seri-kartu">
    <figure class="seri-gambar"><img src="./lp3-media/autojualan-member-aktifkan.webp" alt="Ilustrasi menghubungkan WhatsApp atau Threads dari member area AUTOJUALAN" width="480" height="480" loading="lazy" decoding="async"><figcaption>Ilustrasi aktivasi kolam di member area</figcaption></figure>
    <div class="seri-isi">
      <h2 id="seri-judul">Apa Itu <span class="sorot">AUTOJUALAN?</span></h2>
      <p>AUTOJUALAN adalah sistem afiliasi untuk mempromosikan program AUTOJUALAN tanpa harus jualan sendiri.</p>
      <ul>
        <li><b>Siapkan kolamnya.</b> Pakai Status WhatsApp atau Threads, lalu hubungkan dari member area.</li>
        <li><b>Tim kami bantu jualannya.</b> Kami bantu urus konten promosi dan proses penjualan. Kamu nggak perlu bikin konten tiap hari atau mengejar calon pembeli.</li>
        <li><b>Dapat komisi dari link afiliasi.</b> Kalau ada yang beli lewat link afiliasi kamu dan transaksinya terverifikasi, kamu dapat komisi.</li>
      </ul>
    </div>
  </div>
  <div class="cta-seksi"><a class="btn btn-kuning" href="#beli">Daftar Sekarang →</a></div>
</section>`
files['./bagian/01b-alasan-ikut.html'] = `<section class="wadah aj-alasan" id="alasan-ikut" aria-labelledby="aj-alasan-title">
  <h2 id="aj-alasan-title">Alasan Kenapa <span class="sorot">Harus Ikutan</span></h2>
  <ul class="aj-alasan-list">
    <li><span class="aj-alasan-check" aria-hidden="true">✓</span><h3>Sekali Bayar</h3><p>Bayar sekali untuk ikut program.</p></li>
    <li><span class="aj-alasan-check" aria-hidden="true">✓</span><h3>Tanpa Langganan</h3><p>Nggak ada tagihan bulanan.</p></li>
    <li><span class="aj-alasan-check" aria-hidden="true">✓</span><h3>Tanpa Jualan Sendiri</h3><p>Fokus siapkan kolamnya. Tim kami bantu urus penjualan.</p></li>
    <li><span class="aj-alasan-check" aria-hidden="true">✓</span><h3>Tanpa Ngonten Tiap Hari</h3><p>Tim kami bantu siapkan dan jadwalkan konten promosinya.</p></li>
    <li><span class="aj-alasan-check" aria-hidden="true">✓</span><h3>Tanpa Ngejar Pembeli</h3><p>Kamu nggak perlu chat calon pembeli satu per satu.</p></li>
    <li class="aj-alasan-komisi"><span class="aj-alasan-check" aria-hidden="true">✓</span><h3>Komisi 30–50%</h3><p>Berlaku untuk penjualan yang memenuhi ketentuan program.</p></li>
    <li><span class="aj-alasan-check" aria-hidden="true">✓</span><h3>Bimbingan di Grup</h3><p>Ada tempat bertanya dan belajar bareng member lain.</p></li>
    <li><span class="aj-alasan-check" aria-hidden="true">✓</span><h3>Dibantu Sat Set</h3><p>Tim bantu kamu mulai dan aktifkan kolamnya.</p></li>
    <li><span class="aj-alasan-check" aria-hidden="true">✓</span><h3>Dibantu Closing</h3><p>Tim kami bantu proses penjualan sampai pembelian.</p></li>
    <li><span class="aj-alasan-check" aria-hidden="true">✓</span><h3>Pencairan Diurus Secepatnya</h3><p>Ajukan dari Dompet Komisi setelah saldo memenuhi syarat.</p></li>
  </ul>
  <div class="cta-seksi"><a class="btn btn-kuning" href="#beli">Daftar Sekarang →</a></div>
</section>
<style>
#landing .aj-alasan{text-align:center;padding-block:clamp(2.4rem,6vw,5rem)}
#landing #aj-alasan-title{margin:0 auto;font-size:clamp(1.9rem,4.4vw,3.7rem);line-height:1.09}
#landing .aj-alasan-list{display:grid;grid-template-columns:repeat(5,minmax(0,1fr));gap:.75rem;list-style:none;padding:0;margin:1.65rem 0 0;text-align:left}
#landing .aj-alasan-list li{display:block;min-width:0;padding:clamp(.8rem,1.6vw,1.2rem);border-radius:1rem;border:1px solid #3f3921;background:#191917}
#landing .aj-alasan-list li.aj-alasan-komisi{background:#292414;border-color:#c6a916}
#landing .aj-alasan-check{display:grid;place-items:center;width:1.55rem;height:1.55rem;border-radius:.4rem;background:#ffea00;color:#141400;font-size:.82rem;font-weight:900;margin-bottom:.6rem}
#landing .aj-alasan-list h3{color:#fff;font-size:clamp(.94rem,1.6vw,1.17rem);line-height:1.2;margin:0 0 .38rem}
#landing .aj-alasan-list li.aj-alasan-komisi h3{color:#ffea00}
#landing .aj-alasan-list p{color:#dfdfd9;font-size:.83rem;line-height:1.43;margin:0}
#landing .aj-alasan .cta-seksi{margin-top:1.25rem}
@media(max-width:920px){#landing .aj-alasan-list{grid-template-columns:repeat(2,minmax(0,1fr));gap:.55rem}}
@media(max-width:345px){#landing .aj-alasan-list li{padding:.62rem}}
</style>`
files['./bagian/12-fitur.html'] = `<div role="region" aria-labelledby="fitur-judul" class="wadah fitur-hidup aj-bonus-ai" id="fitur">
  <div class="fh-kepala">
    <span class="tangan">bonus buat member:</span>
    <h2 id="fitur-judul">8 Bonus <span class="sorot">Kelas AI</span></h2>
    <p>Belajar langkah demi langkah. Tiap kelas punya satu hasil yang bisa langsung kamu praktikkan.</p>
  </div>
  <div class="aj-bonus-ai-sections">
    <section class="aj-bonus-ai-section" id="kelas-ai-chatgpt-plus" aria-labelledby="kelas-ai-chatgpt-plus-judul">
      <div class="aj-bonus-ai-media"><img src="./lp3-media/kelas-ai-01-chatgpt-plus.webp" alt="" width="1280" height="720" sizes="(max-width: 680px) 92vw, 48vw" loading="lazy" decoding="async"></div>
      <div class="aj-bonus-ai-copy">
        <p class="aj-bonus-ai-label">Bonus 01</p>
        <h3 id="kelas-ai-chatgpt-plus-judul">Cara Dapat ChatGPT Plus Gratis?</h3>
        <p class="aj-bonus-ai-desc">Cek promo resmi dan syarat akun sebelum mengaktifkan ChatGPT Plus.</p>
        <a class="btn btn-kuning aj-bonus-ai-cta" href="#beli">Daftar Sekarang →</a>
      </div>
    </section>
    <section class="aj-bonus-ai-section is-reversed" id="kelas-ai-karyawan-chatgpt" aria-labelledby="kelas-ai-karyawan-chatgpt-judul">
      <div class="aj-bonus-ai-media"><img src="./lp3-media/kelas-ai-02-karyawan-chatgpt.webp" alt="" width="1280" height="720" sizes="(max-width: 680px) 92vw, 48vw" loading="lazy" decoding="async"></div>
      <div class="aj-bonus-ai-copy">
        <p class="aj-bonus-ai-label">Bonus 02</p>
        <h3 id="kelas-ai-karyawan-chatgpt-judul">Cara Bikin Karyawan AI Pake ChatGPT</h3>
        <p class="aj-bonus-ai-desc">Bikin asisten ChatGPT untuk tugas berulang, seperti menulis caption atau menyiapkan balasan pelanggan.</p>
        <a class="btn btn-kuning aj-bonus-ai-cta" href="#beli">Daftar Sekarang →</a>
      </div>
    </section>
    <section class="aj-bonus-ai-section" id="kelas-ai-web-membership" aria-labelledby="kelas-ai-web-membership-judul">
      <div class="aj-bonus-ai-media"><img src="./lp3-media/kelas-ai-03-web-membership.webp" alt="" width="1280" height="720" sizes="(max-width: 680px) 92vw, 48vw" loading="lazy" decoding="async"></div>
      <div class="aj-bonus-ai-copy">
        <p class="aj-bonus-ai-label">Bonus 03</p>
        <h3 id="kelas-ai-web-membership-judul">Cara Bikin Web Membership dengan Pembayaran Otomatis</h3>
        <p class="aj-bonus-ai-desc">Bikin halaman daftar, checkout, dan akses member yang terbuka setelah pembayaran terverifikasi.</p>
        <a class="btn btn-kuning aj-bonus-ai-cta" href="#beli">Daftar Sekarang →</a>
      </div>
    </section>
    <section class="aj-bonus-ai-section is-reversed" id="kelas-ai-baca-bales-email" aria-labelledby="kelas-ai-baca-bales-email-judul">
      <div class="aj-bonus-ai-media"><img src="./lp3-media/kelas-ai-04-baca-bales-email.webp" alt="" width="1280" height="720" sizes="(max-width: 680px) 92vw, 48vw" loading="lazy" decoding="async"></div>
      <div class="aj-bonus-ai-copy">
        <p class="aj-bonus-ai-label">Bonus 04</p>
        <h3 id="kelas-ai-baca-bales-email-judul">Baca &amp; Bales Email Dikerjain AI</h3>
        <p class="aj-bonus-ai-desc">Ringkas email masuk, pilah yang penting, dan siapkan draf balasan untuk kamu cek.</p>
        <a class="btn btn-kuning aj-bonus-ai-cta" href="#beli">Daftar Sekarang →</a>
      </div>
    </section>
    <section class="aj-bonus-ai-section" id="kelas-ai-ngonten-tiap-hari" aria-labelledby="kelas-ai-ngonten-tiap-hari-judul">
      <div class="aj-bonus-ai-media"><img src="./lp3-media/kelas-ai-05-ngonten-tiap-hari.webp" alt="" width="1280" height="720" sizes="(max-width: 680px) 92vw, 48vw" loading="lazy" decoding="async"></div>
      <div class="aj-bonus-ai-copy">
        <p class="aj-bonus-ai-label">Bonus 05</p>
        <h3 id="kelas-ai-ngonten-tiap-hari-judul">Cara Nyuruh AI Ngonten Terus Tiap Hari</h3>
        <p class="aj-bonus-ai-desc">Ubah satu ide jadi konten seminggu untuk WhatsApp, Threads, dan kanal lainnya.</p>
        <a class="btn btn-kuning aj-bonus-ai-cta" href="#beli">Daftar Sekarang →</a>
      </div>
    </section>
    <section class="aj-bonus-ai-section is-reversed" id="kelas-ai-berita-tiap-hari" aria-labelledby="kelas-ai-berita-tiap-hari-judul">
      <div class="aj-bonus-ai-media"><img src="./lp3-media/kelas-ai-06-berita-tiap-hari.webp" alt="" width="1280" height="720" sizes="(max-width: 680px) 92vw, 48vw" loading="lazy" decoding="async"></div>
      <div class="aj-bonus-ai-copy">
        <p class="aj-bonus-ai-label">Bonus 06</p>
        <h3 id="kelas-ai-berita-tiap-hari-judul">Nyuruh AI Kirimin Berita Tiap Hari</h3>
        <p class="aj-bonus-ai-desc">Atur ringkasan berita harian sesuai topik dan jam yang kamu pilih, lengkap dengan sumber.</p>
        <a class="btn btn-kuning aj-bonus-ai-cta" href="#beli">Daftar Sekarang →</a>
      </div>
    </section>
    <section class="aj-bonus-ai-section" id="kelas-ai-gambar-promosi" aria-labelledby="kelas-ai-gambar-promosi-judul">
      <div class="aj-bonus-ai-media"><img src="./lp3-media/kelas-ai-07-gambar-promosi.webp" alt="" width="1280" height="720" sizes="(max-width: 680px) 92vw, 48vw" loading="lazy" decoding="async"></div>
      <div class="aj-bonus-ai-copy">
        <p class="aj-bonus-ai-label">Bonus 07</p>
        <h3 id="kelas-ai-gambar-promosi-judul">Cara Nyuruh AI Buatin Gambar Promosi</h3>
        <p class="aj-bonus-ai-desc">Ubah foto produk dari HP jadi poster untuk Status WhatsApp dan feed Instagram.</p>
        <a class="btn btn-kuning aj-bonus-ai-cta" href="#beli">Daftar Sekarang →</a>
      </div>
    </section>
    <section class="aj-bonus-ai-section is-reversed" id="kelas-ai-artikel-carousel" aria-labelledby="kelas-ai-artikel-carousel-judul">
      <div class="aj-bonus-ai-media"><img src="./lp3-media/kelas-ai-08-artikel-carousel.webp" alt="" width="1280" height="720" sizes="(max-width: 680px) 92vw, 48vw" loading="lazy" decoding="async"></div>
      <div class="aj-bonus-ai-copy">
        <p class="aj-bonus-ai-label">Bonus 08</p>
        <h3 id="kelas-ai-artikel-carousel-judul">Suruh AI Ubah Artikel Jadi Carousel Instagram</h3>
        <p class="aj-bonus-ai-desc">Ringkas satu artikel jadi satu cover dan lima slide carousel yang siap diunggah.</p>
        <a class="btn btn-kuning aj-bonus-ai-cta" href="#beli">Daftar Sekarang →</a>
      </div>
    </section>
  </div>
</div>`
files['./bagian/12a-bonus-ebook.html'] = `<section class="wadah fitur-hidup aj-bonus-ebook" id="bonus-ebook" aria-labelledby="aj-bonus-ebook-title">
  <div class="fh-kepala">
    <span class="tangan">bonus tambahan:</span>
    <h2 id="aj-bonus-ebook-title">Bonus <span class="sorot">E-book</span></h2>
    <p>Dua panduan untuk jualan lewat WhatsApp dan mulai membangun pemasukan dari produk digital.</p>
  </div>
  <ul class="aj-bonus-ebook-grid" aria-label="Daftar bonus e-book">
    <li><img src="./lp3-media/bonus-ebook-whatsapp-sampul.png" alt="Sampul e-book Trik Jualan Efektif di WhatsApp" width="1122" height="1402" loading="lazy" decoding="async"></li>
    <li><img src="./lp3-media/bonus-ebook-passive-income-sampul.png" alt="Sampul e-book Rahasia Passive Income dari Produk Digital" width="1122" height="1402" loading="lazy" decoding="async"></li>
  </ul>
</section>`
const bonusAiStyle = document.createElement('style')
bonusAiStyle.id = 'autojualan-bonus-ai-style'
bonusAiStyle.textContent = `#landing #fitur #fitur-judul .sorot{color:#000!important;-webkit-text-fill-color:#000!important}
#landing .aj-bonus-ai-sections{display:grid;gap:clamp(1rem,2.6vw,2rem);margin:2rem auto 0}
#landing .aj-bonus-ai-section {
  display:grid;grid-template-columns:minmax(0,1.12fr) minmax(0,1fr);grid-template-areas:"media copy";align-items:center;
  gap:clamp(1rem,4.5vw,3.5rem);min-width:0;padding:clamp(.85rem,2.7vw,2.15rem);
  border:1px solid #3a381f;border-radius:clamp(1rem,2vw,1.5rem);background:#191917;color:#fff;text-align:left;
}
#landing .aj-bonus-ai-section.is-reversed{grid-template-columns:minmax(0,1fr) minmax(0,1.12fr);grid-template-areas:"copy media"}
#landing .aj-bonus-ai-media{grid-area:media;min-width:0;overflow:hidden;border:1px solid #65591d;border-radius:.85rem;background:#0b0b0b}
#landing .aj-bonus-ai-media img{display:block;width:100%;height:auto;aspect-ratio:16/9;object-fit:contain}
#landing .aj-bonus-ai-copy{grid-area:copy;min-width:0}
#landing .aj-bonus-ai-copy h3{font-size:clamp(1.35rem,3.1vw,2.5rem);color:#fff;line-height:1.12;margin:.45rem 0 .65rem;overflow-wrap:anywhere;text-align:left}
#landing .aj-bonus-ai-copy p{font-size:clamp(.88rem,1.5vw,1.05rem);color:#ddd;line-height:1.5;margin:0;text-align:left}
#landing .aj-bonus-ai-copy .aj-bonus-ai-label{color:#ffea00;font-size:.78rem;font-weight:850;text-transform:uppercase;letter-spacing:.06em}
#landing .aj-bonus-ai-cta{margin-top:1rem}
@media(max-width:680px){
  #landing .aj-bonus-ai-section,#landing .aj-bonus-ai-section.is-reversed{grid-template-columns:minmax(0,1fr);grid-template-areas:"media" "copy"}
  #landing .aj-bonus-ai-copy{padding:0 .15rem .2rem}
}
#landing .aj-bonus-ebook-grid {
  display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:clamp(.85rem,2.5vw,1.5rem);
  max-width:720px;margin:2rem auto 0;padding:0;list-style:none;
}
#landing .aj-bonus-ebook-grid li {min-width:0;margin:0;border:1px solid #3a381f;border-radius:1rem;overflow:hidden;background:#191917}
#landing .aj-bonus-ebook-grid img {display:block;width:100%;height:auto;aspect-ratio:1122/1402;object-fit:contain}
@media(max-width:470px){#landing .aj-bonus-ebook-grid{grid-template-columns:minmax(0,1fr);max-width:310px}}

`
document.head.append(bonusAiStyle)
// Keep the existing gallery media and accessible names, without its visible labels.
const galleryPart='./bagian/03-bukti.html'
files[galleryPart]=files[galleryPart]
 .replace(/<div class="crs-head">[\s\S]*?<\/div><\/div>(?=<div class="crs-track">)/g,'')
 .replace(/<div class="crs-cap"><div class="crs-no">[^<]*<\/div><div class="crs-title">[^<]*<\/div><\/div>/g,'')
 .replace(/<div class="crs-foot">[\s\S]*?<\/div>/g,'<div class="aj-gallery-controls"><button type="button" data-aj-gallery-toggle hidden style="display:none">Jeda slide</button></div>')
 .replace('Bikin video seperti ini →','SERAHKAN SAMA AUTOJUALAN →')
const galleryStyle=document.createElement('style')
galleryStyle.textContent=`
 #bukti .crs-track{scrollbar-width:none}
 #bukti .crs-track[data-aj-rolling]{display:block!important;overflow:hidden!important;scroll-snap-type:none!important;scroll-behavior:auto!important;padding:0}
 #bukti .aj-slide-rail{display:flex;align-items:stretch;gap:16px;width:max-content;will-change:transform}
 #bukti .aj-slide-rail>.crs-card{flex:0 0 auto;width:clamp(158px,22vw,240px);scroll-snap-align:none}
 #bukti .crs-track::-webkit-scrollbar{display:none}
 #bukti .aj-gallery-controls{text-align:right;margin:.4rem 0 0}
 #bukti [data-aj-gallery-toggle]{appearance:none;background:transparent;color:inherit;font:inherit;font-size:.8rem;border:1px solid #6b672b;border-radius:999px;padding:.25rem .65rem;cursor:pointer}
 #bukti [data-aj-gallery-toggle]:focus-visible{outline:2px solid #ffea00;outline-offset:3px}
`
document.head.append(galleryStyle)
const dailyGalleryPart='./bagian/07-gaya-terbaru.html'
files[dailyGalleryPart]=files[dailyGalleryPart]
 .replace("gaya baru tiap minggu:","Update Konten Setiap Hari")
 .replace("Gaya terbaru, <span class=\"sorot\">update setiap minggu</span>","Konten terbaru, <span class=\"sorot\">update setiap Pagi, Siang, Sore, Malam</span>")
 .replace("Cocok buat mengejar monetisasi: tiap video tampil beda, channel-mu nggak monoton. Ketuk untuk tonton contohnya.","Jadwal promosi berjalan di empat waktu: pagi, siang, sore, dan malam. Ketuk kartu untuk melihat contoh videonya.")
 .replace("Mulai bikin video →","AKTIFKAN AUTOJUALANMU")
 .replace(/<button aria-label="Geser ke (?:kiri|kanan)" class="gt-panah gt-(?:kiri|kanan)" type="button">[^<]*<\/button>\s*/g,'')
const dailyGalleryStyle=document.createElement('style')
dailyGalleryStyle.textContent=`
 #gaya-terbaru .gt-daftar{scrollbar-width:none}
 #gaya-terbaru .gt-daftar::-webkit-scrollbar{display:none}
 #gaya-terbaru .gt-carousel[data-aj-stepped]{overflow:hidden}
 #gaya-terbaru .gt-carousel[data-aj-stepped] .gt-daftar{
  display:flex!important;gap:13px;overflow:visible!important;width:max-content;
  max-width:none;scroll-snap-type:none!important;will-change:transform;padding-inline:0
 }
 #gaya-terbaru .gt-carousel[data-aj-stepped] .gt-daftar>li{
  width:clamp(148px,19vw,200px);flex:0 0 clamp(148px,19vw,200px)
 }
`
document.head.append(dailyGalleryStyle)
const sections=Object.keys(files).sort().map(k=>files[k])
const one=(s,p=document)=>p.querySelector(s)
const all=(s,p=document)=>[...p.querySelectorAll(s)]
const root=one('#landing')
root.innerHTML=sections.shift()+'<main id="atas">'+sections.slice(0,-1).join('')+'</main>'+sections.at(-1)
// Checkout loads independently of the video controls.
import('../../../src/lp2Checkout.js').catch(() => {
 one('#checkout-status').textContent='Formulir belum siap. Muat ulang halaman untuk mencoba lagi.'
})
const reduced=matchMedia('(prefers-reduced-motion:reduce)').matches
// Date reflects the latest successful refresh, never the visitor's calendar alone.
async function renderAutofillViews(){
 const badge=one('[data-autojualan-view-badge]')
 if(!badge)return
 const number=one('[data-autojualan-view-number]',badge),label=one('[data-autojualan-view-label]',badge)
 try{
  const response=await fetch('/api/autojualan-views',{signal:AbortSignal.timeout(6500)})
  if(!response.ok)return
  const {views,measuredAt,measuredPosts,initialScanComplete,initialCheckedPosts,initialTrackedPosts}=await response.json()
  const time=new Date(measuredAt)
  if(!Number.isSafeInteger(views)||views<0||!Number.isSafeInteger(measuredPosts)||measuredPosts<1||!measuredAt||!Number.isFinite(+time))return
  const format=new Intl.NumberFormat('id-ID')
  const day=new Intl.DateTimeFormat('id-ID',{timeZone:'Asia/Jakarta',day:'numeric',month:'long',year:'numeric'}).format(time)
  label.textContent=initialScanComplete===false&&Number.isSafeInteger(initialCheckedPosts)&&Number.isSafeInteger(initialTrackedPosts)
   ?'views terverifikasi sejauh ini · '+format.format(initialCheckedPosts)+'/'+format.format(initialTrackedPosts)+' posting diperiksa'
   :'views terverifikasi dari konten AUTOJUALAN · diperbarui '+day
  badge.setAttribute('aria-label',format.format(views)+' '+label.textContent)
  badge.hidden=false
  badge.style.removeProperty('display')
  number.textContent=format.format(views)
  if(reduced||views<=1||typeof IntersectionObserver!=='function')return
  number.textContent='1'
  const observer=new IntersectionObserver(([entry])=>{
   if(!entry.isIntersecting)return
   observer.disconnect()
   let start
   function step(now){
    start??=now
    const progress=Math.min(1,(now-start)/1600)
    number.textContent=format.format(1+Math.floor((views-1)*(1-(1-progress)**3)))
    if(progress<1)requestAnimationFrame(step)
   }
   requestAnimationFrame(step)
  },{threshold:.2})
  observer.observe(badge)
 }catch{} // No made-up total when history is unavailable.
}
void renderAutofillViews()

const play=v=>v.play().catch(()=>{})
const observe=new IntersectionObserver(entries=>{
 for(const entry of entries){
  const v=entry.target
  if(entry.isIntersecting && !reduced && !one('.gt-lapis')){
   if(v.dataset.local && !v.getAttribute('src'))v.src=v.dataset.local
   play(v)
  }else if(!entry.isIntersecting && !document.fullscreenElement){
   v.pause()
   if(!v.muted)v.dispatchEvent(new Event('silence'))
  }
 }
},{threshold:.08})
function focusSound(v){
 all('video').forEach(other=>{
  if(other!==v&&!other.muted){other.dispatchEvent(new Event('silence'));other.muted=true}
 })
 v.muted=false
 play(v)
}
const hero=one('.hero-demo video'), sound=one('.hero-demo-suara')
hero.muted=true
observe.observe(hero)
function speak(on){
 if(on){if(hero.muted)hero.currentTime=0;focusSound(hero)}
 else hero.muted=true
 sound.setAttribute('aria-pressed',String(on))
 sound.lastChild.nodeValue=on?'Matikan suara':'Putar dengan suara'
}
sound.onclick=()=>speak(hero.muted)
hero.addEventListener('silence',()=>speak(false))
hero.ontimeupdate=()=>one('.hero-demo-progres span').style.transform='scaleX('+(hero.currentTime/hero.duration||0)+')'
one('.hero-demo-penuh').onclick=()=>{
 speak(true);hero.controls=true
 if(hero.requestFullscreen)hero.requestFullscreen().catch(()=>{})
 else hero.webkitEnterFullscreen?.()
}
document.addEventListener('fullscreenchange',()=>{hero.controls=document.fullscreenElement===hero})
function stride(row){return row.children[1].offsetLeft-row.children[0].offsetLeft}
const track=one('.crs-track')
let activeCard,galleryPaused=false,galleryAnimation=null,galleryRail=null
const galleryToggle=one('[data-aj-gallery-toggle]')
const galleryCards=all('.crs-card',track)
function syncGalleryMotion(){
 if(!galleryAnimation)return
 if(galleryPaused||activeCard||document.hidden||track.matches(':has(:focus-visible)'))galleryAnimation.pause()
 else galleryAnimation.play()
}
function startGalleryMotion(){
 if(galleryRail||galleryCards.length<2||typeof track.animate!=='function')return
 galleryRail=document.createElement('div')
 galleryRail.className='aj-slide-rail'
 track.setAttribute('data-aj-rolling','')
 track.scrollLeft=0
 galleryCards.forEach(card=>galleryRail.append(card))
 let seam
 galleryCards.slice(0,8).forEach((card,index)=>{
  const copy=card.cloneNode(true)
  copy.setAttribute('aria-hidden','true')
  copy.tabIndex=-1
  copy.onclick=()=>playGalleryCard(copy,index)
  if(!seam)seam=copy
  galleryRail.append(copy)
 })
 track.append(galleryRail)
 function rebuild(){
  const distance=seam.offsetLeft-galleryCards[0].offsetLeft
  if(distance<=0)return
  const previous=galleryAnimation?.currentTime??0
  galleryAnimation?.cancel()
  galleryAnimation=galleryRail.animate([{transform:'translate3d(0,0,0)'},{transform:'translate3d(-'+distance+'px,0,0)'}],
   {duration:distance/(track.clientWidth<560?.135:.175),iterations:Infinity,easing:'linear'})
  galleryAnimation.currentTime=previous
  syncGalleryMotion()
 }
 rebuild()
 if(typeof ResizeObserver==='function')new ResizeObserver(rebuild).observe(track)
 track.addEventListener('focusin',event=>{
  const card=event.target.closest('.crs-card')
  if(galleryAnimation&&card?.matches(':focus-visible')){
   const elapsed=(card.offsetLeft-galleryCards[0].offsetLeft)/(track.clientWidth<560?.135:.175)
   galleryAnimation.currentTime=Math.max(0,elapsed);syncGalleryMotion()
  }
 })
 track.addEventListener('focusout',()=>requestAnimationFrame(syncGalleryMotion))
 document.addEventListener('visibilitychange',syncGalleryMotion)
}
if(galleryToggle&&typeof track.animate==='function'){
 galleryToggle.hidden=false
 galleryToggle.style.removeProperty('display')
 galleryToggle.textContent=reduced?'Jalankan slide':'Jeda slide'
 galleryToggle.onclick=()=>{
  if(!galleryRail){startGalleryMotion();galleryPaused=false}
  else galleryPaused=!galleryPaused
  galleryToggle.textContent=galleryPaused?'Jalankan slide':'Jeda slide'
  syncGalleryMotion()
 }
}
if(!reduced)startGalleryMotion()
function stopCard(){
 if(!activeCard)return
 const v=one('video',activeCard)
 v.pause();v.remove();one('.crs-play',activeCard).hidden=false
 activeCard.setAttribute('aria-pressed','false');activeCard=null;syncGalleryMotion()
}
function playGalleryCard(card,i){
 const was=activeCard===card;stopCard();if(was)return
 const v=document.createElement('video')
 v.src=media.demo[i%galleryCards.length].src;v.playsInline=true
 one('.crs-media',card).append(v);one('.crs-play',card).hidden=true
 card.setAttribute('aria-pressed','true');activeCard=card
 v.onended=stopCard;v.addEventListener('silence',stopCard)
 focusSound(v);syncGalleryMotion()
}
galleryCards.forEach((card,i)=>card.onclick=()=>playGalleryCard(card,i))
new IntersectionObserver(([e])=>{if(!e.isIntersecting)stopCard()},{threshold:0}).observe(track)
const counter=one('.dv-angka')
const count=Number(counter.textContent.replaceAll('.',''))
const countIO=new IntersectionObserver(([e])=>{
 if(!e.isIntersecting)return
 countIO.disconnect()
 const start=performance.now()
 function draw(t){const p=Math.min(1,Math.max(0,(t-start)/1450));counter.textContent=Math.round(count*(1-(1-p)**3)).toLocaleString('id-ID');if(p<1)requestAnimationFrame(draw)}
 if(!reduced)requestAnimationFrame(draw)
})
countIO.observe(counter)
const motionIO=new IntersectionObserver(entries=>entries.forEach(({target,isIntersecting})=>{
 target.toggleAttribute(target.matches('.dv')?'data-jalan':'data-main',isIntersecting&&!reduced)
}))
all('.dv,.pawai').forEach(el=>motionIO.observe(el))
function showMovie(data,trigger){
 const modal=document.createElement('div')
 modal.className='gt-lapis';modal.setAttribute('role','dialog');modal.setAttribute('aria-modal','true')
 modal.innerHTML='<div class="gt-lapis-isi"><video controls autoplay playsinline></video><div class="gt-lapis-bawah"><div><b></b><small></small></div><button>Tutup</button></div></div>'
 one('b',modal).textContent=data.nama;one('small',modal).textContent=data.judul
 const v=one('video',modal);v.src=data.penuh;v.poster=data.poster
 root.append(modal);document.body.style.overflow='hidden'
 const close=()=>{v.pause();modal.remove();document.body.style.overflow='';trigger.focus({preventScroll:true})}
 modal.onclick=e=>{if(e.target===modal)close()}
 modal.onkeydown=e=>{if(e.key==='Escape')close()}
 one('button',modal).onclick=close;one('button',modal).focus();focusSound(v)
}
function initDailyGallery(wrap,items){
 const list=one('.gt-daftar',wrap),viewport=one('.gt-carousel',wrap)
 const cards=Array.from(list.children)
 const activate=(el,i)=>{
  const button=one('.gt-kartu',el)
  if(button&&items[i])button.onclick=()=>showMovie(items[i],button)
 }
 cards.forEach(activate)
 if(reduced||cards.length<2||typeof list.animate!=='function')return
 viewport.setAttribute('data-aj-stepped','')
 let seam,animation,visible=false
 cards.slice(0,8).forEach((card,i)=>{
  const clone=card.cloneNode(true)
  clone.setAttribute('aria-hidden','true')
  one('.gt-kartu',clone).tabIndex=-1
  const v=one('video',clone)
  if(v)v.removeAttribute('src')
  activate(clone,i)
  if(!seam)seam=clone
  list.append(clone)
 })
 const dwell=1500
 function sync(){
  if(!animation)return
  if(!visible||document.hidden||one('.gt-lapis')||list.matches(':has(:focus-visible)'))animation.pause()
  else animation.play()
 }
 function rebuild(){
  const width=seam.offsetLeft-cards[0].offsetLeft
  if(width<=0)return
  const time=animation?.currentTime??0
  animation?.cancel()
  animation=list.animate([{transform:'translate3d(0,0,0)'},{transform:'translate3d(-'+width+'px,0,0)'}],{
   duration:cards.length*dwell,iterations:Infinity,easing:'steps('+cards.length+', end)'
  })
  animation.currentTime=time
  sync()
 }
 list.addEventListener('focusin',event=>{
  const item=event.target.closest('li'),i=cards.indexOf(item)
  if(animation&&i>=0&&event.target.matches(':focus-visible')){animation.currentTime=i*dwell;sync()}
 })
 list.addEventListener('focusout',()=>requestAnimationFrame(sync))
 document.addEventListener('visibilitychange',sync)
 new IntersectionObserver(([entry])=>{visible=entry.isIntersecting;sync()},{threshold:.06}).observe(viewport)
 new MutationObserver(sync).observe(root,{childList:true})
 rebuild()
 if(typeof ResizeObserver==='function')new ResizeObserver(rebuild).observe(viewport)
}
for(const [selector,items] of [['#monet',media.gaya],['#gaya-terbaru',media.baru]]){
 const wrap=one(selector)
 if(selector==='#gaya-terbaru'){initDailyGallery(wrap,items);continue}
 all('.gt-kartu',wrap).forEach((card,i)=>{
  observe.observe(one('video',card));card.onclick=()=>showMovie(items[i],card)
 })
 const list=one('.gt-daftar',wrap)
 all('.gt-panah',wrap).forEach((b,i)=>b.onclick=()=>list.scrollBy({left:(i?1:-1)*stride(list),behavior:'smooth'}))
}
function tabs(section,fn){
 const buttons=all(section+' [role=tab]')
 buttons.forEach((b,i)=>{
  b.onclick=()=>{
   buttons.forEach(btn=>{btn.setAttribute('aria-selected',String(b===btn));btn.tabIndex=b===btn?0:-1})
   fn(i)
  }
  b.onkeydown=e=>{
   if(!['ArrowRight','ArrowLeft'].includes(e.key))return
   e.preventDefault()
   const next=buttons[(i+(e.key==='ArrowRight'?1:-1)+buttons.length)%buttons.length]
   next.focus();next.click()
  }
 })
}
function setupClip(box,clip){
 const v=one('video',box),img=one('img',box)
 img.src=clip.poster;img.removeAttribute('srcset')
 v.dataset.local=clip.src;v.muted=true
 const title=clip.judul||clip.title
 box.setAttribute('aria-label','Ketuk untuk nyalakan suara: '+title)
 v.onplaying=()=>{box.classList.remove('buffering');v.classList.add('on')}
 v.onwaiting=()=>box.classList.add('buffering')
 function setSound(on){
  if(on){if(!v.getAttribute('src'))v.src=clip.src;v.currentTime=0;focusSound(v)}else v.muted=true
  box.classList.toggle('loud',on);one('.vchip span',box).textContent=on?'Suara aktif':'ketuk'
  box.setAttribute('aria-label',(on?'Matikan suara: ':'Ketuk untuk nyalakan suara: ')+title)
 }
 v.addEventListener('silence',()=>setSound(false))
 box.onclick=()=>setSound(v.muted)
 observe.observe(v)
}
function clearClips(parent){all('video',parent).forEach(v=>{v.pause();observe.unobserve(v)})}
const topics=one('#tp-panel'),sample=one('.tp-kartu').cloneNode(true)
function renderTopics(i){
 clearClips(topics);topics.replaceChildren()
 const group=media.topik[i];topics.setAttribute('aria-labelledby','tp-tab-'+group.id)
 group.videos.forEach(clip=>{
  const figure=sample.cloneNode(true)
  one('figcaption b',figure).textContent=clip.title
  one('figcaption small',figure).textContent=clip.style+' · '+clip.dur
  topics.append(figure);setupClip(one('.vbox',figure),clip)
 })
 topics.scrollLeft=0
}
tabs('#topik',renderTopics);renderTopics(0)

function navbar(wrap,total,initial,go){
 const dots=one('.navc-titik',wrap)
 let position=initial
 const mark=n=>{
  position=(n+total)%total
  all('button',dots).forEach((b,i)=>{
   b.classList.toggle('navc-on',i===position)
   if(i===position)b.setAttribute('aria-current','true')
   else b.removeAttribute('aria-current')
  })
 }
 const move=n=>{mark(n);go(position)}
 all('.navc-panah',wrap).forEach((b,i)=>b.onclick=()=>move(position+(i?1:-1)))
 all('button',dots).forEach((b,i)=>b.onclick=()=>move(i))
 mark(initial)
 return {mark,move}
}
const longWrap=one('#vp-panel'),longRow=one('.tlp-rel'),slide=one('.tlp-slide').cloneNode(true)
const watch=one('.tlp-putar').cloneNode(true)
let centerLong
function renderLong(index){
 const items=index?media.cerita:media.gerak
 one('.vp-detail b').textContent=index?'Cocok untuk cerita bergambar, komik penjelas, dan ilustrasi sejarah.':'Cocok untuk legenda, sejarah, dan kisah islami.'
 all('.vp-tab').forEach((t,i)=>t.classList.toggle('vp-tab-on',i===index))
 longWrap.setAttribute('aria-labelledby',index?'vp-tab-cerita':'vp-tab-gerak')
 longRow.setAttribute('aria-label',index?'Cerita bergambar':'Contoh video panjang Mode Thinking')
 clearClips(longRow);longRow.replaceChildren()
 let current=-1
 const dots=one('.navc-titik',longWrap);dots.replaceChildren()
 const slides=items.map((clip,i)=>{
  const el=slide.cloneNode(true),b=document.createElement('button')
  const label=(i+1)+' dari '+items.length+': '+clip.judul
  el.setAttribute('aria-label',label);b.setAttribute('aria-label','Video '+label);dots.append(b)
  one('img',el).src=clip.poster;one('.tlp-chip',el).textContent=clip.genre||clip.gaya
  one('.tlp-dur',el).textContent=clip.dur
  longRow.append(el)
  el.onclick=e=>{if(current!==i)nav.move(i);else if(!e.target.closest('video'))startMovie(i)}
  return el
 })
 const nav=navbar(longWrap,items.length,1,i=>select(i,true))
 function startMovie(i){
  const holder=one('.tlp-layar',slides[i])
  if(one('video',holder))return
  const v=document.createElement('video');v.src=items[i].src;v.controls=true;v.playsInline=true
  watch.remove();holder.append(v);holder.classList.add('is-playing');focusSound(v)
  v.addEventListener('silence',()=>v.pause())
  v.onended=()=>{v.remove();holder.classList.remove('is-playing');holder.append(watch)}
 }
 function select(n,scroll,behavior='smooth'){
  if(n!==current){
   all('video',longRow).forEach(v=>{v.pause();v.parentElement.classList.remove('is-playing');v.remove()})
   current=n;nav.mark(n)
   slides.forEach((el,i)=>el.classList.toggle('tlp-on',i===n))
   one('.tlp-layar',slides[n]).append(watch)
   const clip=items[n];one('.tlp-judul').textContent=clip.judul
   one('.tlp-gaya').textContent=[clip.genre,'gaya '+clip.gaya,clip.dur,'16:9'].filter(Boolean).join(' · ')
  }
  if(scroll)longRow.scrollTo({left:n*stride(longRow),behavior})
 }
 centerLong=()=>select(current,true,'instant')
 longRow.onscrollend=()=>select(Math.max(0,Math.min(items.length-1,Math.round(longRow.scrollLeft/stride(longRow)))),false)
 select(1,true,'instant')
}
renderLong(0);tabs('#cerita-panjang',renderLong)
addEventListener('resize',()=>{updateTrack();moveFeature(feature,'instant');centerLong()})
updateTrack()


if(location.hash)requestAnimationFrame(()=>document.getElementById(location.hash.slice(1))?.scrollIntoView())
