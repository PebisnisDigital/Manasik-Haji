import media from './video.json'
import './preview.css'
import './branding.css'
import './manual-invoice.css'
import './registration.css'

// Setiap bagian halaman dapat diedit terpisah di folder bagian.
const files = import.meta.glob('./bagian/*.html',{query:'?raw',import:'default',eager:true})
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
 .replace(/<div class="crs-foot">[\s\S]*?<\/div>/g,'')
 .replace('Bikin video seperti ini →','SERAHKAN SAMA AUTOJUALAN →')
// Build both matching runs with the section markup. This keeps the marquee
// independent of Web Animations / ResizeObserver and later script execution.
files[galleryPart]=files[galleryPart].replace(/<div class="crs-track">([\s\S]*?)<\/button><\/div>/,
 (_,cards)=>{
  const original=cards+'</button>'
  const duplicate=original.replace(/<button /g,'<button aria-hidden="true" tabindex="-1" ')
  return '<div class="crs-track" data-aj-rolling><div class="aj-slide-rail"><div class="aj-slide-set">'+original+'</div><div class="aj-slide-set aj-slide-copy" aria-hidden="true">'+duplicate+'</div></div></div>'
 })
const galleryStyle=document.createElement('style')
galleryStyle.textContent=`
 @keyframes aj-proof-loop{from{transform:translate3d(0,0,0)}to{transform:translate3d(-50%,0,0)}}
 #landing #bukti .crs-track{scrollbar-width:none}
 #landing #bukti .crs-track[data-aj-rolling]{display:block!important;overflow:hidden!important;scroll-snap-type:none!important;scroll-behavior:auto!important;padding:0}
 #landing #bukti .aj-slide-rail{
  display:inline-flex!important;width:max-content!important;max-width:none!important;
  align-items:stretch;will-change:transform;
  animation:aj-proof-loop 27.794s linear infinite!important;animation-play-state:running!important
 }
 #landing #bukti .aj-slide-set{display:flex;flex:0 0 auto;align-items:stretch}
 #landing #bukti .aj-slide-set>.crs-card{
  box-sizing:border-box;flex:0 0 240px;width:240px;margin-right:16px;scroll-snap-align:none
 }
 #landing #bukti .crs-track::-webkit-scrollbar{display:none}
 @media(max-width:1000px){
  #landing #bukti .aj-slide-rail{animation-duration:23.451s!important}
  #landing #bukti .aj-slide-set>.crs-card{flex-basis:200px;width:200px}
 }
 @media(max-width:600px){
  #landing #bukti .aj-slide-rail{animation-duration:24.489s!important}
  #landing #bukti .aj-slide-set>.crs-card{flex-basis:158px;width:158px}
 }
 @media(prefers-reduced-motion:reduce){
  #landing #bukti[data-aj-system-motion] .crs-track[data-aj-rolling]{overflow-x:auto!important}
  #landing #bukti[data-aj-system-motion] .aj-slide-rail{animation:none!important;transform:none!important}
  #landing #bukti[data-aj-system-motion] .aj-slide-copy{display:none!important}
 }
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
import('./memberLogin.js').catch(() => {
  for (const link of all('[data-member-login]')) link.href = '/akses-member.html?tujuan=autojualan'
})
// Checkout loads independently of the video controls.
import('../../../src/checkout.js').catch(() => {
 one('#checkout-status').textContent='Formulir belum siap. Muat ulang halaman untuk mencoba lagi.'
})

// All prominent enrollment buttons share the same destination, including the sticky header.
const enrollment=one('#harga',root)
const enrollmentTitle=one('#harga h2',root)
const enrollmentForm=one('#beli',root)
enrollmentTitle?.setAttribute('tabindex','-1')
const headerCta=one('.nav .kanan a.btn',root)
if(headerCta){
  headerCta.setAttribute('href','#harga')
  // Full motion is limited to the header and the reasons grid.
  const setting=new URLSearchParams(location.search).get('animasi')
  const key='autojualan:header-motion'
  let fullMotion=setting==='aktif'
  try{
    if(fullMotion)localStorage.setItem(key,'aktif')
    else if(setting==='otomatis')localStorage.removeItem(key)
    else fullMotion=localStorage.getItem(key)==='aktif'
  }catch{
    // The explicit choice still works on this visit if storage is blocked.
  }
  headerCta.classList.toggle('aj-full-motion',fullMotion)
}
const motionPreference=matchMedia('(prefers-reduced-motion:reduce)')
// Seeing the price section is not the same as starting to fill in the form.
if(headerCta&&enrollmentForm){
  enrollmentForm.addEventListener('focusin',()=>headerCta.classList.add('aj-resting'))
  enrollmentForm.addEventListener('focusout',()=>headerCta.classList.remove('aj-resting'))
}
for(const link of all('a.btn[href="#beli"], a.btn[href="#harga"]',root)){
  link.classList.add('aj-enroll-cta')
  link.setAttribute('href','#harga')
  const arrow=document.createElement('span')
  arrow.className='aj-enroll-arrow'
  arrow.setAttribute('aria-hidden','true')
  if(link===headerCta){
    const face=document.createElement('span')
    face.className='aj-header-face'
    face.append('Daftar Sekarang ',arrow)
    link.replaceChildren(face)
  }else{
    link.replaceChildren('Daftar Sekarang ',arrow)
  }
}
// Keep a single moving highlight, in reading order. On short screens skip
// cards outside the viewport rather than spending several turns off screen.
const reasons=one('#alasan-ikut',root)
if(reasons){
  const cards=all('.aj-alasan-list li',reasons)
  reasons.classList.toggle('aj-full-motion',headerCta?.classList.contains('aj-full-motion')??false)
  const visible=new Set()
  let current=null,waiting=false
  function showReason(next){
    const previous=current
    previous?.classList.remove('aj-highlight')
    current=next
    waiting=false
    if(!next)return
    const from=previous&&visible.has(previous)?previous:next
    next.style.setProperty('--from-x',(from.offsetLeft-next.offsetLeft)+'px')
    next.style.setProperty('--from-y',(from.offsetTop-next.offsetTop)+'px')
    next.style.setProperty('--from-height',String(from.offsetHeight/next.offsetHeight))
    next.classList.toggle('aj-next-row',from.offsetTop!==next.offsetTop)
    next.classList.add('aj-highlight')
  }
  function syncReasons(){
    if(document.hidden)showReason(null)
    else if(!visible.has(current))showReason(cards.find(card=>visible.has(card))??null)
  }
  reasons.addEventListener('animationend',event=>{
    if(event.target!==current||event.animationName!=='aj-reason-turn')return
    const onScreen=cards.filter(card=>visible.has(card))
    if(onScreen.length>1)showReason(onScreen[(onScreen.indexOf(current)+1)%onScreen.length])
    else waiting=true
  })
  if(typeof IntersectionObserver==='function'){
    const observer=new IntersectionObserver(entries=>{
      for(const {target,intersectionRatio} of entries){
        if(intersectionRatio>=.5)visible.add(target)
        else if(intersectionRatio<.25)visible.delete(target)
      }
      syncReasons()
      if(visible.size>1&&waiting)showReason(cards.find(card=>visible.has(card)&&card!==current))
    },{rootMargin:'-104px 0px 0px',threshold:[.25,.5]})
    cards.forEach(card=>observer.observe(card))
    document.addEventListener('visibilitychange',syncReasons)
  }else{
    cards.forEach(card=>visible.add(card))
    syncReasons()
  }
}

function syncEnrollmentOffset(){
  const nav=one('.nav .bar',root), strip=one('.promo-strip',root)
  const offset=Math.ceil((nav?.getBoundingClientRect().height||0)+(strip?.getBoundingClientRect().height||0))+20
  enrollment?.style.setProperty('--aj-enroll-offset',offset+'px')
  return offset
}
syncEnrollmentOffset()
addEventListener('resize',syncEnrollmentOffset,{passive:true})
let enrollmentFlash
function showEnrollment(){
  if(location.hash!=='#harga')history.pushState(null,'','#harga')
  const offset=syncEnrollmentOffset()
  const field=one('#full-name',enrollmentForm)
  const showName=field?.getClientRects().length && !one('#checkout-status',enrollmentForm)?.textContent.trim()
  // Keep the price in view when it fits, but leave room for the first input on short screens.
  const headingTop=enrollmentTitle.getBoundingClientRect().top-offset
  const minScroll=showName?field.getBoundingClientRect().bottom+28-innerHeight:headingTop
  const compact=minScroll>headingTop
  const delta=compact?Math.max(minScroll,one('.kartu-harga',enrollment).getBoundingClientRect().top-offset):headingTop
  const focusTarget=compact?one('#dialog-title',enrollmentForm):enrollmentTitle
  const animate=!motionPreference.matches && typeof enrollment.animate==='function'
  // Only glide the last part of the journey on this very long page.
  const glide=animate?Math.sign(delta)*Math.min(64,Math.abs(delta)):0
  window.scrollTo({top:scrollY+delta,behavior:'instant'})
  focusTarget?.focus({preventScroll:true})
  if(!animate)return
  enrollment.animate([{transform:'translateY('+glide+'px)'},{transform:'translateY(0)'}],{duration:240,easing:'ease-out'})
  enrollmentFlash?.cancel()
  if(showName)enrollmentFlash=field.animate([
    {outline:'0px solid #ffea00'},{outline:'5px solid #ffea00',offset:.22},
    {outline:'5px solid #ffea00',offset:.66},{outline:'0px solid transparent'}
  ],{duration:1000,delay:140})
}
let pressing=false
root.addEventListener('click',event=>{
  if(event.defaultPrevented||event.button!==0||event.metaKey||event.ctrlKey||event.shiftKey||event.altKey)return
  const button=event.target.closest?.('a.aj-enroll-cta, a.promo-strip[href="#harga"]')
  if(!button||!enrollment||!enrollmentTitle||!enrollmentForm)return
  event.preventDefault()
  if(pressing)return
  if(motionPreference.matches||!button.classList.contains('aj-enroll-cta'))return showEnrollment()
  // A quick tap can start and end between frames. Hold the press through the next paint.
  pressing=true
  button.classList.add('aj-pressed')
  setTimeout(()=>button.classList.remove('aj-pressed'),90)
  setTimeout(()=>{
    pressing=false
    showEnrollment()
  },175)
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
  if(entry.isIntersecting && !reduced && !one('.gt-lapis') && !v.dataset.userPaused){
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
const hero=one('.hero-demo video'),heroCenterPlay=one('.aj-hero-center-play')
let heroIntro=true
hero.muted=true
hero.defaultMuted=true
if(reduced){hero.autoplay=false;hero.pause()}
// Keep the native controls; the prominent initial play affordance starts the
// intended narrated experience. No scroll or observer can override a user pause.
function syncHeroCenterPlay(){
 const fullscreen=document.fullscreenElement===hero||hero.webkitDisplayingFullscreen
 heroCenterPlay.hidden=Boolean(fullscreen||(!heroIntro&&!hero.paused))
 const label=heroIntro?'Putar video dari awal dengan suara':'Lanjutkan video'
 heroCenterPlay.setAttribute('aria-label',label)
 heroCenterPlay.title=label
}
heroCenterPlay.onclick=()=>{
 const startFromBeginning=heroIntro
 heroIntro=false
 if(startFromBeginning){
  try{hero.currentTime=0}catch{}
  focusSound(hero)
 }else play(hero)
 syncHeroCenterPlay()
 hero.focus({preventScroll:true})
}
function engageHeroNative(){
 heroIntro=false
 syncHeroCenterPlay()
}
hero.addEventListener('pointerdown',engageHeroNative)
hero.addEventListener('keydown',engageHeroNative)
hero.addEventListener('play',syncHeroCenterPlay)
hero.addEventListener('pause',syncHeroCenterPlay)
hero.addEventListener('silence',()=>{hero.muted=true})
hero.addEventListener('volumechange',()=>{
 if(!hero.muted){
  heroIntro=false
  all('video').forEach(other=>{
   if(other!==hero&&!other.muted){other.dispatchEvent(new Event('silence'));other.muted=true}
  })
 }
 syncHeroCenterPlay()
})
document.addEventListener('fullscreenchange',syncHeroCenterPlay)
hero.addEventListener('webkitbeginfullscreen',syncHeroCenterPlay)
hero.addEventListener('webkitendfullscreen',syncHeroCenterPlay)
syncHeroCenterPlay()
function stride(row){return row.children[1].offsetLeft-row.children[0].offsetLeft}
const track=one('#bukti .crs-track')
let activeCard
const galleryCards=all('.crs-card',track)
const originalCount=all('.aj-slide-set:not(.aj-slide-copy) .crs-card',track).length
// The marquee is always on by default, as explicitly requested. An explicit
// animasi=otomatis visit still offers a system-motion-sensitive alternative.
if(new URLSearchParams(location.search).get('animasi')==='otomatis'){
 one('#bukti',root).setAttribute('data-aj-system-motion','')
}
function stopCard(){
 if(!activeCard)return
 const v=one('video',activeCard)
 v.pause();v.remove();one('.crs-play',activeCard).hidden=false
 activeCard.setAttribute('aria-pressed','false');activeCard=null
}
function playGalleryCard(card,i){
 const was=activeCard===card;stopCard();if(was)return
 const v=document.createElement('video')
 v.src=media.demo[i%originalCount].src;v.playsInline=true
 one('.crs-media',card).append(v);one('.crs-play',card).hidden=true
 card.setAttribute('aria-pressed','true');activeCard=card
 v.onended=stopCard;v.addEventListener('silence',stopCard)
 focusSound(v)
}
galleryCards.forEach((card,i)=>card.onclick=()=>playGalleryCard(card,i))
new IntersectionObserver(([e])=>{if(!e.isIntersecting)stopCard()},{threshold:0}).observe(track)
const counter=one('#sudah-dibuat [data-aj-distribution-count]')
const count=Number(counter?.dataset.ajDistributionCount)
if(counter&&Number.isSafeInteger(count)&&count>1&&!reduced&&typeof IntersectionObserver==='function'){
 const format=new Intl.NumberFormat('id-ID')
 const countIO=new IntersectionObserver(([e])=>{
  if(!e.isIntersecting)return
  countIO.disconnect()
  counter.textContent='1'
  const start=performance.now()
  function draw(t){
   const p=Math.min(1,Math.max(0,(t-start)/1450))
   counter.textContent=format.format(1+Math.floor((count-1)*(1-(1-p)**3)))
   if(p<1)requestAnimationFrame(draw)
  }
  requestAnimationFrame(draw)
 },{threshold:.25})
 countIO.observe(counter)
}
const motionIO=new IntersectionObserver(entries=>entries.forEach(({target,isIntersecting})=>{
 target.toggleAttribute('data-jalan',isIntersecting&&!reduced)
}))
all('.dv').forEach(el=>motionIO.observe(el))
// Measure one set including its trailing gap. Repeat only enough cards to
// keep the viewport covered when the animation wraps back to its start.
const formats=one('#gaya',root)
if(formats){
  const speed=Number(formats.dataset.pixelsPerSecond)||500
  const fullMotion=headerCta?.classList.contains('aj-full-motion')
  let inView=true
  function syncFormats(){
    formats.toggleAttribute('data-running',inView&&!document.hidden&&(!motionPreference.matches||fullMotion))
  }
  for(const rail of all('.pawai .jalur',formats)){
    const originals=[...rail.children]
    if(!originals.length)continue
    const viewport=rail.parentElement
    function fillRail(){
      const gap=parseFloat(getComputedStyle(rail).columnGap)||0
      const width=originals[0].getBoundingClientRect().width+gap
      if(!width)return
      const distance=originals.length*width
      const total=originals.length+Math.ceil(viewport.clientWidth/width)+1
      while(rail.children.length<total){
        const copy=originals[rail.children.length%originals.length].cloneNode(true)
        copy.setAttribute('aria-hidden','true')
        rail.append(copy)
      }
      while(rail.children.length>total)rail.lastElementChild.remove()
      rail.style.setProperty('--loop-offset',-distance+'px')
      rail.style.setProperty('--loop-duration',distance/speed+'s')
    }
    fillRail()
    if(typeof ResizeObserver==='function')new ResizeObserver(fillRail).observe(viewport)
    else addEventListener('resize',fillRail,{passive:true})
  }
  motionPreference.addEventListener?.('change',syncFormats)
  document.addEventListener('visibilitychange',syncFormats)
  new IntersectionObserver(([entry])=>{
    inView=entry.isIntersecting
    syncFormats()
  }).observe(formats)
  syncFormats()
}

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
// One instance per video. Each card re-enters on the right only after it
// has fully cleared the left edge, keeping the loop and tab order distinct.
function initTopicGallery(){
  const panel=one('#tp-panel')
  const template=one('#tp-card').content
  const byId=new Map(media.topik.flatMap(group=>group.videos.map(clip=>[clip.id,clip])))
  const ids=['edu-langit-biru','edu-minyak-air','ac-dingin','sains-senja',
    'borobudur','gorengan','gigi','charger','cvt','edu-since-for']
  const cards=ids.map((id,index)=>{
    const clip=byId.get(id)
    const card=template.firstElementChild.cloneNode(true)
    const button=one('button',card)
    if(id==='ac-dingin'){
      // Approved reconstructed testimonial: static original PNG, not a video.
      const image=one('img',card)
      image.src='/landing/newlp/testi-nadira.png'
      image.alt='Rekonstruksi testimoni Nadira yang disetujui member'
      image.width=1086
      image.height=2048
      image.style.cssText='display:block;width:100%;height:auto;aspect-ratio:9/16;object-fit:contain;object-position:center;background:transparent'
      button.replaceWith(image)
      one('figcaption b',card).textContent='Nadira • Rekonstruksi testimoni yang disetujui member'
      one('figcaption small',card).remove()
    }else{
      one('img',card).src=clip.poster
      one('figcaption b',card).textContent=clip.title
      one('figcaption small',card).textContent=clip.style+' · '+clip.dur
      button.setAttribute('aria-label','Putar video: '+clip.title)
      button.onclick=()=>showMovie({nama:clip.title,judul:clip.style+' · '+clip.dur,penuh:clip.src,poster:clip.poster},button)
    }
    card.style.setProperty('--slot',index+1-ids.length)
    panel.append(card)
    return card
  })
  const speed=Number(panel.dataset.pixelsPerSecond)
  const fullMotion=headerCta?.classList.contains('aj-full-motion')
  function layout(){
    const gap=parseFloat(getComputedStyle(panel).columnGap)
    const step=cards[0].getBoundingClientRect().width+gap
    const distance=step*cards.length
    panel.style.setProperty('--start-x',distance-step+'px')
    panel.style.setProperty('--end-x',-step+'px')
    panel.style.setProperty('--step-time',step/speed+'s')
    panel.style.setProperty('--lap-time',distance/speed+'s')
    const slide=(!motionPreference.matches||fullMotion)&&distance-step>=panel.clientWidth
    panel.toggleAttribute('data-slide',slide)
  }
  layout()
  if(typeof ResizeObserver==='function')new ResizeObserver(layout).observe(panel)
  else addEventListener('resize',layout,{passive:true})
  motionPreference.addEventListener?.('change',layout)
  new IntersectionObserver(([entry])=>panel.toggleAttribute('data-in-view',entry.isIntersecting)).observe(panel)
}
initTopicGallery()

if(location.hash)requestAnimationFrame(()=>document.getElementById(location.hash.slice(1))?.scrollIntoView())
