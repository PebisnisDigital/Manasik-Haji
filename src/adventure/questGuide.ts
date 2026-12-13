export type QuestLevel={number:number;title:string;done:boolean;available:boolean;saved:boolean};
export type QuestSuggestion={number:number|null;kind:'claim'|'resume'|'start'|'bonus'|'complete'|'blocked';label:string;detail:string};
export function recommendQuest(levels:readonly QuestLevel[],stars:readonly number[],options:{hajj:boolean;bonusReady:boolean;preview?:boolean}):QuestSuggestion{
 const ordered=[...levels].sort((a,b)=>a.number-b.number);
 const missing=options.hajj&&!options.preview?ordered.find(l=>l.done&&l.available&&!stars.includes(l.number)):undefined;
 if(missing)return {number:missing.number,kind:'claim',label:'Ambil bintang Level '+missing.number,detail:'Temui penjaga Gedung '+missing.number+' · '+missing.title+'.'};
 const next=ordered.find(l=>l.available&&!l.done);
 if(next)return {number:next.number,kind:next.saved?'resume':'start',label:(next.saved?'Lanjutkan':'Mulai')+' Level '+next.number,detail:next.title+' · '+(next.saved?'Lanjutkan checkpoint yang tersimpan.':'Datangi gedung dan ikuti arahan pembimbing.')};
 if(ordered.length&&ordered.every(l=>l.done)){
  if(options.hajj&&options.bonusReady)return {number:13,kind:'bonus',label:'Ambil oleh-oleh',detail:'Temui Pak Rahmat di Gedung Oleh-Oleh.'};
  return {number:null,kind:'complete',label:'Perjalanan selesai',detail:'Seluruh level selesai. Hadiah mengikuti ketentuan akses.'};
 }
 return {number:null,kind:'blocked',label:'Periksa progres',detail:'Buka peta dan periksa level sebelumnya.'};
}
export function questLevelLabel(level:QuestLevel,stars:readonly number[],hajj:boolean,preview=false){
 if(level.done)return hajj&&!preview?(stars.includes(level.number)?'★ Bintang diterima':'Selesai · ambil bintang'):'Selesai';
 if(!level.available)return 'Terkunci · selesaikan level '+(level.number-1);
 return level.saved?'Lanjutkan checkpoint':'Mulai level';
}
export function questHudHint(context:{entering:boolean;leaving:boolean;queue:number|null;building:number|null;vehicle:string|null;prompt:string;suggestion:QuestSuggestion;target:number;title:string}){
 if(context.entering)return 'Memasuki gedung…';
 if(context.leaving)return 'Keluar lewat pintu gedung…';
 if(context.building!==null)return context.queue===0?'Giliran Anda · dekati penjaga':'Antrean Gedung '+context.building+' · '+(context.queue??0)+' orang di depan';
 if(context.prompt)return context.prompt;
 if(context.vehicle)return 'Kemudikan '+context.vehicle+' menuju Gedung '+context.target;
 if(context.suggestion.number===context.target)return context.suggestion.detail;
 if(context.suggestion.kind==='complete'&&context.target!==13)return 'Perjalanan selesai · buka peta untuk memilih latihan.';
 return 'Ikuti peta menuju '+context.title+'.';
}
