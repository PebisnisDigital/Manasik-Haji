import {rest} from './commercialApi.ts';
type Snapshot={settings:{enabled:boolean;group_url:string;event_label:string};total:number;direct:number;referred:number;checkout:number;paid:number;leads:{name:string;email:string;phone:string;source_code:string;direct:boolean;created_at:string;status:string;commission:number}[]};
export function mountKulwaAdmin(){
 const form=document.getElementById('kulwaAdminForm') as HTMLFormElement,status=document.getElementById('kulwaAdminStatus')!,list=document.getElementById('kulwaAdminLeads')!,totals=document.getElementById('kulwaAdminTotals')!;
 const field=(n:string)=>form.elements.namedItem(n) as HTMLInputElement;
 const submit=form.querySelector('button')!;let active=false,epoch=0,busy=false,settingsLoaded=false,timer:ReturnType<typeof setInterval>|undefined;
 const refresh=document.createElement('button');refresh.type='button';refresh.className='secondary';refresh.textContent='Muat ulang peserta';refresh.disabled=true;totals.after(refresh);
 const sync=document.createElement('p');sync.className='muted';sync.setAttribute('role','status');refresh.after(sync);
 function visible(){return active&&!document.hidden&&!document.getElementById('kulwa')?.hidden;}
 async function load(op='get',data:object={},participantsOnly=false){if(busy)return;const e=epoch;busy=true;refresh.disabled=true;submit.disabled=true;if(!participantsOnly)status.textContent='Memuat…';try{const d=await rest<Snapshot>('rpc/hajji_kulwa_admin',{auth:true,method:'POST',body:{op,data}});if(!active||e!==epoch)return;
 if(!participantsOnly){field('group_url').value=d.settings.group_url;field('event_label').value=d.settings.event_label;field('enabled').checked=d.settings.enabled;settingsLoaded=true;}
 totals.textContent=d.total+' pendaftar ('+d.direct+' langsung · '+d.referred+' affiliate) · '+d.checkout+' checkout · '+d.paid+' lunas. Maksimum 200 data terbaru ditampilkan.';
 list.replaceChildren();for(const r of d.leads){const card=document.createElement('article');card.className='proof-admin-item';const h=document.createElement('strong');h.textContent=r.name+' · '+(r.direct?'Langsung / pusat':r.source_code);const p=document.createElement('p');p.textContent=r.email+' · '+r.phone;const v=document.createElement('p');v.textContent=(r.status==='approved'?'Lunas':r.status==='lead'?'Peserta KULWA':'Belum lunas')+' · '+new Date(r.created_at).toLocaleString('id-ID',{timeZone:'Asia/Jakarta'})+' WIB';card.append(h,p,v);list.append(card);}if(!d.leads.length)list.textContent='Belum ada peserta KULWA.';
 sync.textContent='Terakhir diperbarui: '+new Date().toLocaleTimeString('id-ID',{timeZone:'Asia/Jakarta'})+' WIB';if(!participantsOnly)status.textContent=op==='save'?'Pengaturan tersimpan.':'';
 }catch(e2){if(active&&e===epoch){const msg=e2 instanceof Error?e2.message:'Gagal memuat.';if(participantsOnly)sync.textContent='Gagal memperbarui peserta: '+msg;else status.textContent=msg;}}finally{if(e===epoch){busy=false;if(active){submit.disabled=!settingsLoaded;refresh.disabled=false;}}}}
 form.onsubmit=e=>{e.preventDefault();if(!active||busy||!settingsLoaded)return;void load('save',{group_url:field('group_url').value.trim(),event_label:field('event_label').value.trim(),enabled:field('enabled').checked});};
 refresh.onclick=()=>{if(active)void load('get',{},settingsLoaded);};
 return {start(){active=true;if(timer===undefined)timer=setInterval(()=>{if(visible()&&!busy)void load('get',{},settingsLoaded);},15000);return load('get',{},settingsLoaded);},stop(){active=false;epoch++;busy=false;settingsLoaded=false;if(timer!==undefined){clearInterval(timer);timer=undefined;}refresh.disabled=true;submit.disabled=true;sync.textContent='';list.replaceChildren();totals.textContent='';status.textContent='';form.reset();}};
}
