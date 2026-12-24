export function initTheme(root) {
 const button=root.querySelector('.aj-theme-toggle');
 if (!button) return;
 const html=document.documentElement;
 const key='autojualan:theme';
 const setTheme=(value,persist=false)=>{
  const day=value==='day';
  html.dataset.ajTheme=day?'day':'night';
  const meta=document.querySelector('meta[name="theme-color"]');
  if(meta)meta.content=day?'#ffffff':'#0a0a0a';
  button.setAttribute('aria-pressed',String(day));
  button.title=day?'Aktifkan Mode Malam':'Aktifkan Mode Siang';
  if(persist){try{localStorage.setItem(key,html.dataset.ajTheme)}catch{}}
 };
 let initial=html.dataset.ajTheme;
 try{const saved=localStorage.getItem(key);initial=saved==='day'?'day':'night'}catch{}
 setTheme(initial);
 button.addEventListener('click',()=>setTheme(html.dataset.ajTheme==='day'?'night':'day',true));
 window.addEventListener('storage',event=>{if(event.key===key||event.key===null)setTheme(event.newValue==='day'?'day':'night')});
}
