import {rest} from './commercialApi.ts';
type Snapshot={settings:{enabled:boolean;group_url:string;event_label:string};total:number;direct:number;referred:number;checkout:number;paid:number;leads:{name:string;email:string;phone:string;source_code:string;direct:boolean;created_at:string;status:string;commission:number}[]};
export function mountKulwaAdmin(){
 const form=document.getElementById('kulwaAdminForm') as HTMLFormElement,status=document.getElementById('kulwaAdminStatus')!,list=document.getElementById('kulwaAdminLeads')!,totals=document.getElementById('kulwaAdminTotals')!;
 const field=(n:string)=>form.elements.namedItem(n) as HTMLInputElement;
 const submit=form.querySelector('button')!;let active=false,epoch=0;
 async function load(op='get',data:object={}){const e=epoch;submit.disabled=true;status.textContent='Memuat…';try{const d=await rest<Snapshot>('rpc/hajji_kulwa_admin',{auth:true,method:'POST',body:{op,data}});if(!active||e!==epoch)return;
 field('group_url').value=d.settings.group_url;field('event_label').value=d.settings.event_label;field('enabled').checked=d.settings.enabled;
 totals.textContent=d.total+' pendaftar ('+d.direct+' langsung · '+d.referred+' affiliate) · '+d.checkout+' checkout · '+d.paid+' lunas. Maksimum 200 data terbaru ditampilkan.';
 list.replaceChildren();for(const r of d.leads){const card=document.createElement('article');card.className='proof-admin-item';const h=document.createElement('strong');h.textContent=r.name+' · '+(r.direct?'Langsung / pusat':r.source_code);const p=document.createElement('p');p.textContent=r.email+' · '+r.phone;const v=document.createElement('p');v.textContent=(r.status==='approved'?'Lunas':r.status==='lead'?'Peserta KULWA':'Belum lunas')+' · '+new Date(r.created_at).toLocaleString('id-ID');card.append(h,p,v);list.append(card);}if(!d.leads.length)list.textContent='Belum ada peserta KULWA.';
 status.textContent=op==='save'?'Pengaturan tersimpan.':'';
 }catch(e2){if(active&&e===epoch)status.textContent=e2 instanceof Error?e2.message:'Gagal memuat.';}finally{if(active&&e===epoch)submit.disabled=false;}}
 form.onsubmit=e=>{e.preventDefault();if(!active)return;void load('save',{group_url:field('group_url').value.trim(),event_label:field('event_label').value.trim(),enabled:field('enabled').checked});};
 return {start(){active=true;return load();},stop(){active=false;epoch++;list.replaceChildren();totals.textContent='';status.textContent='';form.reset();}};
}
