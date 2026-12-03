type CalendarItem={title:string;destination:string|null;publish_date?:string|null};
const validDate=(s:string)=>/^\d{4}-\d{2}-\d{2}$/.test(s)&&!Number.isNaN(Date.parse(s))&&new Date(s+'T00:00:00Z').toISOString().slice(0,10)===s;
export function editorialDate(c:CalendarItem){if(c.destination!=='threads')return '';const s=c.publish_date??c.title.match(/\|\s*(\d{4}-\d{2}-\d{2})\s*\|/)?.[1]??'';return validDate(s)?s:'';}
export function calendarFilter(c:CalendarItem,filter:string){return !filter||editorialDate(c).startsWith(filter);}
export function calendarPanel(items:CalendarItem[],filter:string,onChange:(value:string)=>void){
 const counts=new Map<string,number>();for(const item of items){const date=editorialDate(item);if(date)counts.set(date,(counts.get(date)??0)+1);}
 if(!counts.size)return null;
 const dates=[...counts.keys()].sort(),months=[...new Set(dates.map(d=>d.slice(0,7)))];
 const today=new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Jakarta',year:'numeric',month:'2-digit'}).format(new Date()).slice(0,7);
 const wanted=filter.slice(0,7),month=months.includes(wanted)?wanted:months.includes(today)?today:months[0];
 const node=document.createElement('section');node.setAttribute('aria-label','Kalender konten Threads');node.style.cssText='padding:12px;margin:12px 0;border:1px solid #c9b16a;border-radius:12px;';
 const heading=document.createElement('strong');heading.textContent='Kalender konten Threads';node.append(heading);
 const controls=document.createElement('div');controls.style.cssText='display:flex;flex-wrap:wrap;gap:8px;align-items:center;margin:10px 0;';
 const sel=document.createElement('select');sel.setAttribute('aria-label','Bulan konten');for(const m of months){const o=document.createElement('option');o.value=m;o.textContent=new Intl.DateTimeFormat('id-ID',{month:'long',year:'numeric',timeZone:'UTC'}).format(new Date(m+'-01T00:00:00Z'));sel.append(o);}sel.value=month;sel.onchange=()=>onChange(sel.value);controls.append(sel);
 const all=document.createElement('button');all.type='button';all.textContent='Semua tanggal';all.onclick=()=>onChange('');all.setAttribute('aria-pressed',String(!filter));controls.append(all);node.append(controls);
 const grid=document.createElement('div');grid.style.cssText='display:grid;grid-template-columns:repeat(7,minmax(0,1fr));gap:4px;text-align:center;';
 for(const w of ['Sen','Sel','Rab','Kam','Jum','Sab','Min']){const x=document.createElement('small');x.textContent=w;grid.append(x);}
 const start=new Date(month+'-01T00:00:00Z'),offset=(start.getUTCDay()+6)%7,last=new Date(Date.UTC(start.getUTCFullYear(),start.getUTCMonth()+1,0)).getUTCDate();
 for(let i=0;i<offset;i++)grid.append(document.createElement('span'));
 for(let i=1;i<=last;i++){const date=month+'-'+String(i).padStart(2,'0'),n=counts.get(date)??0,b=document.createElement('button');b.type='button';b.textContent=String(i)+(n?' · '+n:'');b.title=date+' — '+n+' konten';b.setAttribute('aria-label',date+', '+n+' konten');b.setAttribute('aria-pressed',String(filter===date));b.disabled=!n;b.style.cssText='min-width:0;padding:7px 2px;font-size:12px;border-radius:6px;'+(filter===date?'background:#b69546;color:#fff;':'');b.onclick=()=>onChange(filter===date?month:date);grid.append(b);}
 node.append(grid);const status=document.createElement('small');status.style.cssText='display:block;margin-top:8px;';status.textContent=filter.length===10?filter+' · '+(counts.get(filter)??0)+' konten':filter?month+' · '+dates.filter(d=>d.startsWith(month)).length+' hari tersedia':'Semua tanggal · '+dates.length+' hari tersedia. Pilih tanggal untuk melihat konten.';node.append(status);return node;
}
