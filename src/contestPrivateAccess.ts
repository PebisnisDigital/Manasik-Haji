import './contestPrivateAccess.css';
import {timeoutSignal} from './requestTimeout.ts';
const el=<K extends keyof HTMLElementTagNameMap>(tag:K,text?:string)=>{const e=document.createElement(tag);if(text!==undefined)e.textContent=text;return e;};
const validGroup=(value:unknown):value is string=>typeof value==='string'&&/^https:\/\/chat\.whatsapp\.com\/[A-Za-z0-9]{16,64}$/.test(value);
const validMagic=(value:unknown):value is string=>typeof value==='string'&&/^\/member-area\?access=1&affiliate=1#token=[a-f0-9]{64}$/.test(value);
export function mountContestPrivateAccess(root:HTMLElement,options:{showGroup?:boolean;autoIssue?:boolean}={}){
 root.className='contestPrivatePanel';root.replaceChildren();
 const title=el('h2','Akses pribadi'),desc=el('p','Simpan Magic Link untuk pindah HP atau browser. Berlaku 30 hari, sekali pakai; akses di browser lama akan berakhir. Jangan bagikan link ini.');
 const generate=el('button','Buat Magic Link');generate.type='button';generate.className='contestPrivateButton';
 const copy=el('button','Salin Magic Link');copy.type='button';copy.className='contestPrivateButton';copy.hidden=true;
 const field=el('input');field.type='text';field.readOnly=true;field.autocomplete='off';field.spellcheck=false;field.hidden=true;field.setAttribute('aria-label','Magic Link pribadi');
 const status=el('p');status.setAttribute('role','status');status.className='contestPrivateStatus';
 root.append(title,desc,generate,field,copy,status);
 let busy=false,privateHref='';
 field.onclick=()=>field.select();
 generate.onclick=async()=>{
  if(busy)return;
  if(privateHref&&!confirm('Buat link baru? Magic Link sebelumnya langsung tidak berlaku.'))return;
  busy=true;generate.disabled=true;status.textContent='Menyiapkan link pribadi…';
  try{
   const res=await fetch('/api/registration/affiliate-magic-issue',{method:'POST',credentials:'same-origin',cache:'no-store',headers:{'Content-Type':'application/json'},body:'{}',signal:timeoutSignal(10000)});
   const data=await res.json();
   if(!res.ok||!validMagic(data.href))throw Error(data.error||'Magic Link belum tersedia.');
   privateHref=new URL(data.href,location.origin).href;field.value=privateHref;field.hidden=copy.hidden=false;
   generate.textContent='Buat link baru';status.textContent='Simpan link ini secara pribadi. Link pembeli berbeda dari Magic Link.';
  }catch(e){status.textContent=e instanceof Error?e.message:'Koneksi terputus. Coba lagi.';}
  finally{busy=false;generate.disabled=false;}
 };
 copy.onclick=async()=>{try{await navigator.clipboard.writeText(privateHref);status.textContent='Magic Link disalin. Simpan sendiri.';}catch{field.focus();field.select();status.textContent='Salin tautan dari kolom di atas.';}};
 if(options.showGroup){
  const group=el('a','Gabung Grup 50 Juta');group.className='contestPrivateGroup';group.target='_blank';group.rel='noopener noreferrer';group.hidden=true;
  const groupStatus=el('p');groupStatus.setAttribute('role','status');
  const retry=el('button','Muat link grup');retry.type='button';retry.className='contestPrivateButton';
  root.prepend(group,groupStatus,retry);
  const load=async()=>{retry.disabled=true;group.hidden=true;group.removeAttribute('href');groupStatus.textContent='Memeriksa akses grup…';try{
   const res=await fetch('/api/registration/contest-group',{credentials:'same-origin',cache:'no-store',signal:timeoutSignal(10000)});const data=await res.json();
   if(!res.ok||!validGroup(data.url))throw Error('Link grup belum tersedia.');
   group.href=data.url;group.hidden=false;groupStatus.textContent='';retry.hidden=true;
  }catch{groupStatus.textContent='Link grup belum tersedia. Coba lagi.';retry.hidden=false;}finally{retry.disabled=false;}};
  retry.onclick=()=>void load();void load();
 }
 if(options.autoIssue)generate.click();
}
