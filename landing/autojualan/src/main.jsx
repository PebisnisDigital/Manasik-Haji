import media from './video.json'
import './preview.css'
import './branding.css'

// Setiap bagian halaman dapat diedit terpisah di folder bagian.
const files = import.meta.glob('./bagian/*.html',{query:'?raw',import:'default',eager:true})
const sections=Object.keys(files).sort().map(k=>files[k])
const one=(s,p=document)=>p.querySelector(s)
const all=(s,p=document)=>[...p.querySelectorAll(s)]
const root=one('#landing')
root.innerHTML=sections.shift()+'<main id="atas">'+sections.slice(0,-1).join('')+'</main>'+sections.at(-1)
const reduced=matchMedia('(prefers-reduced-motion:reduce)').matches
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
function updateTrack(){
 all('.crs-prev').forEach(b=>b.disabled=track.scrollLeft<3)
 all('.crs-next').forEach(b=>b.disabled=track.scrollLeft+track.clientWidth>=track.scrollWidth-3)
 all('.crs-pos').forEach(pos=>pos.textContent=String(Math.round(track.scrollLeft/stride(track))+1).padStart(2,'0')+' / '+media.demo.length)
}
track.onscroll=updateTrack
for(const [key,n] of [['prev',-1],['next',1]])all('.crs-'+key).forEach(b=>b.onclick=()=>track.scrollBy({left:n*stride(track),behavior:'smooth'}))
let activeCard
function stopCard(){
 if(!activeCard)return
 const v=one('video',activeCard)
 v.pause();v.remove();one('.crs-play',activeCard).hidden=false
 activeCard.setAttribute('aria-pressed','false');activeCard=null
}
all('.crs-card').forEach((card,i)=>card.onclick=()=>{
 const was=activeCard===card;stopCard();if(was)return
 const v=document.createElement('video')
 v.src=media.demo[i].src;v.playsInline=true
 one('.crs-media',card).append(v);one('.crs-play',card).hidden=true
 card.setAttribute('aria-pressed','true');activeCard=card
 v.onended=stopCard;v.addEventListener('silence',stopCard)
 focusSound(v)
})
new IntersectionObserver(([e])=>{if(!e.isIntersecting)stopCard()}).observe(track)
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
for(const [selector,items] of [['#monet',media.gaya],['#gaya-terbaru',media.baru]]){
 const wrap=one(selector)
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
const language=one('.mb-video'), template=one('.vbox',language).cloneNode(true)
function renderLanguage(i){
 const item=media.bahasa[i],el=template.cloneNode(true)
 clearClips(language);language.replaceChildren(el);language.setAttribute('aria-label',item.judul)
 const ket=document.createElement('small');ket.textContent=item.ket
 one('.mb-ket').replaceChildren(item.judul,ket)
 setupClip(el,item)
}
tabs('#bahasa',renderLanguage);renderLanguage(0)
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
const featureRow=one('.fh-jalur')
let feature=12
function moveFeature(n,behavior='smooth'){
 feature=n
 featureRow.scrollTo({left:stride(featureRow)*feature,behavior})
}
const featureNav=navbar(one('#fitur'),12,0,i=>moveFeature(feature+((i-feature%12+18)%12-6)))
let featureTimer
featureRow.onscroll=()=>{
 clearTimeout(featureTimer)
 featureTimer=setTimeout(()=>{
  const i=Math.round(featureRow.scrollLeft/stride(featureRow))
  feature=i%12+12
  featureNav.mark(feature)
  if(i!==feature)moveFeature(feature,'instant')
 },120)
}
moveFeature(12,'instant')
if(!reduced)setInterval(()=>{
 const box=featureRow.getBoundingClientRect()
 if(box.top>0&&box.bottom<innerHeight&&!featureRow.matches(':hover,:focus-within')&&!document.hidden)featureNav.move(feature+1)
},4800)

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
const editRow=one('.emg-jalur'),editCards=all('.emg-kartu')
const stage=one('.emg-panggung').cloneNode(true),passive=one('.emg-pasif').cloneNode(true)
const editNav=navbar(one('#edit-motion'),5,0,renderEdit)
function renderEdit(n){
 clearClips(editRow)
 editRow.style.setProperty('--emg-i',n)
 one('.emg-judul-contoh').textContent=media.edits[n].nama
 editCards.forEach((card,i)=>{
  const item=media.edits[i],active=n===i
  const box=(active?stage:passive).cloneNode(true)
  card.classList.toggle('emg-kartu-aktif',active);card.replaceChildren(box)
  all('.emg-video',box).forEach((video,j)=>{
   const path=item.prefix+(j?'sebelum':'sesudah')
   if(!active){video.src=path+'.jpg';return}
   video.poster=path+'.jpg';video.src=path+'.mp4';video.muted=true;observe.observe(video)
  })
  if(!active){
   box.setAttribute('aria-label','Lihat contoh: '+item.nama)
   box.onclick=()=>editNav.move(i);return
  }
  const slider=one('input',box),button=one('button',box),[after,before]=all('video',box)
  slider.setAttribute('aria-label','Geser untuk membandingkan sebelum dan sesudah Edit Motion: '+item.nama)
  function change(pct){
   slider.value=Math.round(Math.min(100,Math.max(0,pct)))
   box.style.setProperty('--emg-pos',slider.value+'%')
   one('.emg-chip-kiri',box).style.opacity=slider.value<24?0:1
   one('.emg-chip-kanan',box).style.opacity=slider.value>76?0:1
  }
  function drag(ev){const rect=box.getBoundingClientRect();change(100*(ev.clientX-rect.left)/rect.width)}
  slider.oninput=()=>change(slider.value)
  box.onpointerdown=e=>{if(!button.contains(e.target)){box.setPointerCapture(e.pointerId);drag(e)}}
  box.onpointermove=e=>{if(box.hasPointerCapture(e.pointerId))drag(e)}
  after.ontimeupdate=()=>{if(before.readyState>=2&&Math.abs(before.currentTime-after.currentTime)>.16)before.currentTime=after.currentTime}
  function editSound(on){
   if(on){focusSound(after);play(before)}else after.muted=true
   button.setAttribute('aria-pressed',String(on))
   button.setAttribute('aria-label',on?'Matikan suara':'Nyalakan suara')
  }
  after.addEventListener('silence',()=>editSound(false))
  button.onclick=()=>editSound(after.muted)
 })
}
renderEdit(0)
addEventListener('resize',()=>{updateTrack();moveFeature(feature,'instant');centerLong()})
updateTrack()

// Tidak ada pengiriman data dan tidak ada akun atau pembayaran yang dibuat.
const form=one('#beli form')
const status=document.createElement('div')
status.className='simulasi';status.setAttribute('role','status')
function notice(message){status.textContent=message;form.append(status);status.scrollIntoView({block:'nearest'})}
form.onchange=()=>all('.beli-channel').forEach(el=>el.toggleAttribute('data-on',one('input',el).checked))
form.onsubmit=e=>{
 e.preventDefault()
 const method=one('input[type=radio]:checked',form).value==='va'?'transfer bank':'QRIS'
 notice('Simulasi '+method+' selesai. Tidak ada transaksi atau data yang dikirim.')
}
one('[data-preview]').onclick=e=>{e.preventDefault();notice('Kontak WhatsApp belum dihubungkan pada versi pratinjau ini.')}
if(location.hash)requestAnimationFrame(()=>document.getElementById(location.hash.slice(1))?.scrollIntoView())
