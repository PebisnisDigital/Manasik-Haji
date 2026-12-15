import {rest} from './commercialApi.ts';
import {timeoutSignal} from './requestTimeout.ts';
type Content={id:string;title:string;category:string;destination:string;body:string;media_url?:string|null;media_type?:string|null};
type Bank={contents:Content[];affiliate_link?:string|null;member_key?:string};
const $=<T extends HTMLElement=HTMLElement>(id:string)=>document.getElementById(id) as T;
const el=<K extends keyof HTMLElementTagNameMap>(tag:K,value?:string)=>{const n=document.createElement(tag);if(value!==undefined)n.textContent=value;return n;};
const btn=(label:string,fn:()=>void)=>{const b=el('button',label);b.type='button';b.onclick=fn;return b;};
const admin=new URLSearchParams(location.search).get('admin')==='1';
const embedded=window.parent!==window&&new URLSearchParams(location.search).get('embedded')==='1'&&!admin;
if(embedded){document.body.classList.add('bankEmbedded');
 const tools=document.querySelector<HTMLElement>('.tools')!;const extra=el('details');extra.className='bankExtraFilters';extra.append(el('summary','Filter tambahan'));for(const id of ['day','category']){const label=$(id).closest('label');if(label)extra.append(label);}tools.append(extra);
 const style=el('style');style.textContent='.bankEmbedded .platforms{grid-template-columns:repeat(2,minmax(0,1fr))}.bankEmbedded .platforms b{font-size:18px}.bankEmbedded .bankExtraFilters{grid-column:1/-1;font-size:12px}.bankEmbedded .bankExtraFilters summary{cursor:pointer;color:#72521b}.bankEmbedded .bankExtraFilters label{display:block;margin-top:8px}.bankEmbedded .contentCard{padding:12px}.bankEmbedded .contentCard .actions{flex-wrap:wrap}.bankEmbedded .contentCard .actions button{flex:1 1 100%}';document.head.append(style);
}
const destinations=[['threads','Threads'],['wa_status','Status WA']];
let data:Bank={contents:[]},selected='threads',limit=20,seq=0,toastTimer:number|undefined;
const search=$<HTMLInputElement>('search'),day=$<HTMLSelectElement>('day'),category=$<HTMLSelectElement>('category');
for(let i=1;i<=30;i++){const o=el('option','Hari '+i);o.value=String(i);day.append(o);}
$('adminBack').hidden=!admin;
function toast(t:string){$('toast').textContent=t;if(toastTimer!==undefined)clearTimeout(toastTimer);toastTimer=window.setTimeout(()=>{$('toast').textContent='';},3500);}
async function copy(t:string){try{await navigator.clipboard.writeText(t);toast('Berhasil disalin.');return true;}catch{const a=el('textarea');a.value=t;a.style.position='fixed';a.style.opacity='0';document.body.append(a);a.select();const ok=document.execCommand('copy');a.remove();toast(ok?'Berhasil disalin.':'Salin teks secara manual.');return ok;}}
function safeUrl(s:string){try{const u=new URL(s);return u.protocol==='https:'?u.href:null;}catch{return null;}}
function share(c:Content){if(c.destination==='threads'){window.open('https://www.threads.com/intent/post?text='+encodeURIComponent(c.body),'_blank','noopener,noreferrer');return;}if(navigator.share&&!embedded){void navigator.share({text:c.body}).catch(e=>{if(e?.name!=='AbortError')toast('Bagikan gagal. Gunakan tombol Salin.');});}else window.open('https://wa.me/?text='+encodeURIComponent(c.body),'_blank','noopener,noreferrer');}
function render(){const p=$('platforms');p.replaceChildren();for(const [id,name] of destinations){const b=btn('',()=>{selected=id;limit=20;render();});b.setAttribute('aria-pressed',String(selected===id));b.append(el('b',String(data.contents.filter(c=>c.destination===id).length)),el('span',name));p.append(b);}
 const term=search.value.trim().toLocaleLowerCase('id');const rows=data.contents.filter(c=>c.destination===selected&&(!category.value||c.category===category.value)&&(!day.value||Number(c.title.match(/^[HSG](\d{2})\s*\//)?.[1])===Number(day.value))&&(!term||(c.title+' '+c.body).toLocaleLowerCase('id').includes(term)));
 $('count').textContent=rows.length+' konten ditemukan';const host=$('cards');host.replaceChildren();
 for(const c of rows.slice(0,limit)){const a=el('article');a.className='contentCard';const body=el('p',c.body);body.className='copy';a.append(body);const media=c.media_url?safeUrl(c.media_url):null;if(media){const link=el('a',c.media_type==='video'?'Buka video ↗':'Buka gambar ↗');link.className='media';link.href=media;link.target='_blank';link.rel='noopener noreferrer';a.append(link);}
 const unresolved=/\{\{[^}]+\}\}/.test(c.body);const actions=el('div');actions.className='actions';const b=btn('Salin teks',()=>void copy(c.body));b.className='primary';const s=btn(c.destination==='threads'?'Buka Threads':'Bagikan WA',()=>share(c));b.disabled=s.disabled=unresolved;a.append(actions);actions.append(b,s);if(unresolved)a.append(el('small','Lengkapi kode affiliate atau minta admin memperbaiki template sebelum dibagikan.'));host.append(a);}
 if(!rows.length)host.append(el('p','Belum ada konten yang cocok. Coba ubah filter.'));
 $('more').hidden=rows.length<=limit;$('copyLink').hidden=!data.affiliate_link;
}
async function load(){const id=++seq;$('notice').textContent='Memuat bank konten…';$('workspace').hidden=true;$('locked').hidden=true;$('cards').replaceChildren();data={contents:[]};try{let d:Bank;if(admin)d=await rest<Bank>('rpc/hajji_autojualan_admin',{auth:true,method:'POST',body:{op:'bank-content',data:{}}});else{const r=await fetch('/api/threads?action=bank-content',{method:'POST',credentials:'same-origin',cache:'no-store',headers:{'Content-Type':'application/json'},body:'{}',signal:timeoutSignal(15000)});const j=await r.json();if(!r.ok)throw Object.assign(Error(j.error||'Akses belum tersedia.'),{status:r.status});d=j;}if(id!==seq)return;if(!Array.isArray(d.contents))throw Error('Data konten belum tersedia.');data=d;$('notice').textContent='';$('workspace').hidden=false;render();}catch(e){if(id!==seq)return;$('notice').textContent='';$('locked').hidden=false;$('lockTitle').textContent=admin?'Akses admin diperlukan':'Bank konten belum dapat dibuka';$('lockText').textContent=e instanceof Error?e.message:'Buka ulang menggunakan magic link member.';}}
search.oninput=day.onchange=category.onchange=()=>{limit=20;render();};$('more').onclick=()=>{limit+=20;render();};$('retry').onclick=$('refresh').onclick=()=>void load();$('copyLink').onclick=()=>{if(data.affiliate_link)void copy(data.affiliate_link);};window.addEventListener('pageshow',e=>{if(e.persisted)void load();});void load();
