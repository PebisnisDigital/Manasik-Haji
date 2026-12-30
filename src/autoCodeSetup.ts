import {timeoutSignal} from './requestTimeout.ts';
export type CodeStatus={affiliate_ready?:boolean;code_ready?:boolean;coupon_ready?:boolean;parent_ready?:boolean;codes_locked?:boolean;code_edit_after?:string|null;coupon_edit_after?:string|null};
type ParentCoupon={code:string;discount:number;kind:'fixed'|'percent';value:number};
type Affiliate={basePrice?:number;code:string;coupon_code?:string;parent_coupon_code?:string|null;parent_coupons?:ParentCoupon[];eligible:boolean;enabled:boolean};
export const personalCode=(value:string)=>/^[A-Z0-9][A-Z0-9-]{2,29}$/.test(value)&&!value.startsWith('HJ-');
export function missingCodes(s:CodeStatus){return {affiliate:!s.code_ready,coupon:!s.coupon_ready||!s.parent_ready};}
export function codeSetupBlocked(s:CodeStatus,now=Date.now()){
 const m=missingCodes(s);
 return s.codes_locked===true||(m.affiliate&&Date.parse(s.code_edit_after??'')>now)||(m.coupon&&Date.parse(s.coupon_edit_after??'')>now);
}
async function affiliateRequest(action='affiliate',data:object={}):Promise<Affiliate>{
 const r=await fetch('/api/registration/'+action,{method:'POST',credentials:'same-origin',cache:'no-store',headers:{'Content-Type':'application/json'},body:JSON.stringify(data),signal:timeoutSignal(12000)});
 const d=await r.json();if(!r.ok||!d.affiliate)throw Error(d.error||'Pengaturan affiliate belum tersedia. Buka Magic Link pribadi jika sesi berakhir.');return {...d.affiliate,basePrice:d.ticket?.amount};
}
export function createAutoCodeSetup(getStatus:()=>Promise<CodeStatus>,onReady:()=>void,onClose:()=>void){
 const root=document.createElement('section');root.className='autoCodeSetup';root.hidden=true;let generation=0;let draft:{code:string;coupon:string;parent:string}|undefined;
 const make=(label:string,cls='')=>{const b=document.createElement('button');b.type='button';b.textContent=label;b.className=cls;return b;};
 const hide=()=>{generation++;draft=undefined;root.hidden=true;root.replaceChildren();};
 async function open(message=''){
  const id=++generation;root.hidden=false;root.replaceChildren();
  const title=document.createElement('strong');title.textContent='Misi 1: Siapkan kode jualan';
  const note=document.createElement('p');note.setAttribute('role','status');note.textContent=message||'Memuat pengaturan kode…';
  const back=make('Kembali');back.onclick=()=>{hide();onClose();};root.append(title,note,back);
  root.scrollIntoView({block:'nearest'});
  try{
   const [a,s]=await Promise.all([affiliateRequest(),getStatus()]);if(id!==generation)return;
   if(s.affiliate_ready){hide();onReady();return;}
   if(!a.eligible||!a.enabled)throw Error('Affiliate belum aktif. Hubungi admin jika tiket sudah lunas.');
   if(codeSetupBlocked(s))throw Error('Kode masih terkunci. Tunggu masa penguncian selesai atau hubungi admin jika paket AUTOJUALAN belum selesai.');
   const m=missingCodes(s),form=document.createElement('form');form.className='autoCodeForm';
   const field=(label:string,value:string,disabled:boolean,placeholder:string)=>{
    const l=document.createElement('label');l.textContent=label;const i=document.createElement('input');i.type='text';i.value=value;i.disabled=disabled;i.required=!disabled;i.maxLength=30;i.placeholder=placeholder;i.autocomplete='off';i.autocapitalize='characters';i.spellcheck=false;l.append(i);form.append(l);return i;
   };
   const code=field('Kode affiliate (nama link jualan Anda)',s.code_ready?a.code:(draft?.code??''),!m.affiliate,'Contoh: BUNDA25');
   const link=document.createElement('p');link.className='autoCodePreview';const preview=()=>{const v=code.value.trim().toUpperCase();link.textContent=personalCode(v)?'Link jualan: autojualan.biz.id/'+v.toLowerCase():'Link jualan dibuat otomatis setelah kode diisi.';};code.addEventListener('input',preview);preview();form.append(link);
   const coupon=field('Kode kupon (kode diskon pembeli)',s.coupon_ready?a.coupon_code??'':(draft?.coupon??''),!m.coupon,'Contoh: HEMAT25');
   const parentLabel=document.createElement('label');parentLabel.textContent='Kupon induk (sumber potongan harga)';const parent=document.createElement('select');parent.required=m.coupon;parent.disabled=!m.coupon;
   const parents=a.parent_coupons??[];parent.add(new Option('Pilih kupon induk aktif',''));for(const p of parents)parent.add(new Option(p.code+' · '+(p.kind==='percent'?p.value+'%':('Rp'+p.discount.toLocaleString('id-ID'))),p.code));
   parent.value=parents.some(p=>p.code===draft?.parent)?draft!.parent:parents.some(p=>p.code===a.parent_coupon_code)?a.parent_coupon_code!:parents.length===1?parents[0]!.code:'';parentLabel.append(parent);form.append(parentLabel);
   const estimate=document.createElement('p');
   const showPrice=()=>{
    const selected=parents.find(p=>p.code===parent.value);
    estimate.textContent=selected&&Number.isSafeInteger(selected.discount)&&selected.discount>=0?
     'Potongan Rp'+selected.discount.toLocaleString('id-ID')+(a.basePrice&&Number.isSafeInteger(a.basePrice)&&a.basePrice>selected.discount?' · Harga setelah diskon Rp'+(a.basePrice-selected.discount).toLocaleString('id-ID'):''):'';
   };
   parent.onchange=showPrice;showPrice();form.append(estimate);
   if(!a.basePrice){
    void fetch('/api/registration',{credentials:'omit',cache:'no-store',signal:timeoutSignal(8000)}).then(r=>r.ok?r.json():null).then(d=>{if(id===generation){a.basePrice=d?.ticket?.amount;showPrice();}}).catch(()=>{});
   }
   if(m.affiliate||!s.coupon_ready){
    const suggest=make('Pakai saran kode','autoSecondary');
    suggest.onclick=()=>{
     const suffix=Array.from(crypto.getRandomValues(new Uint8Array(6)),n=>'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'[n%32]).join('');
     if(m.affiliate)code.value='TOKO'+suffix;
     if(!s.coupon_ready)coupon.value='HEMAT'+suffix;
     if(!parent.value&&parents.some(p=>p.code==='MAUCUAN'))parent.value='MAUCUAN';
     preview();showPrice();suggest.textContent='Buat saran lain';
     note.textContent='Cek saran di bawah. Ketersediaan kode diperiksa saat disimpan.';
    };
    form.prepend(suggest);
   }
   const policy=document.createElement('p');policy.textContent='Pastikan kode benar. Perubahan kode dibatasi sekali per 30 hari dan kode terkunci sampai seluruh konten AUTOJUALAN terbit.';form.append(policy);
   const save=make('Simpan & lanjutkan','autoCodeCTA');save.type='submit';form.append(save);back.before(form);note.textContent=message||'Gunakan saran atau isi dua kode berbeda, 3–30 huruf, angka atau tanda hubung. Kode yang sudah aktif tetap dipakai.';
   form.onsubmit=async e=>{
    e.preventDefault();if(id!==generation||save.disabled)return;
    const c=code.value.trim().toUpperCase(),v=coupon.value.trim().toUpperCase(),p=parent.value;
    if((m.affiliate&&!personalCode(c))||(m.coupon&&!personalCode(v))){note.textContent='Kode harus 3–30 karakter (huruf, angka, tanda hubung), bukan kode default HJ-.';return;}
    if(m.coupon&&!parents.some(x=>x.code===p)){note.textContent='Pilih kupon induk aktif.';return;}
    if((m.affiliate||!s.coupon_ready)&&c===v){note.textContent='Gunakan kode affiliate dan kode kupon yang berbeda.';return;}
    if(!confirm('Simpan kode ini? Setelah disimpan, perubahan kode dikunci selama 30 hari.'))return;
    draft={code:c,coupon:v,parent:p};
    save.disabled=true;back.disabled=true;code.disabled=coupon.disabled=parent.disabled=true;note.textContent='Menyimpan kode…';
    try{
     const fresh=await getStatus();if(id!==generation)return;
     if(fresh.affiliate_ready){hide();onReady();return;}
     if(codeSetupBlocked(fresh))throw Error('Kode sedang terkunci. Periksa status terbaru.');
     const need=missingCodes(fresh);
     if(need.affiliate){if(!m.affiliate)throw Error('Data affiliate berubah. Periksa kembali.');await affiliateRequest('affiliate-save',{code:c,kind:'affiliate'});}
     if(id!==generation)return;
     if(need.coupon){if(!m.coupon)throw Error('Data kupon berubah. Periksa kembali.');await affiliateRequest('affiliate-save',{code:v,kind:'coupon',parent_coupon_code:p});}
     if(id!==generation)return;
     const done=await getStatus();if(id!==generation)return;
     if(!done.affiliate_ready)throw Error('Kode belum lengkap. Periksa kembali isian.');
     hide();onReady();
    }catch(e){if(id===generation)void open((e instanceof Error?e.message:'Penyimpanan belum berhasil.')+' Periksa kembali kode yang belum tersimpan.');}
   };
  }catch(e){if(id!==generation)return;note.textContent=e instanceof Error?e.message:'Pengaturan kode belum tersedia.';const retry=make('Coba Lagi','autoCodeCTA');retry.onclick=()=>void open();back.before(retry);}
 }
 return {root,open,hide};
}
