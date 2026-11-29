// All main-section headlines, except the existing rotating H1.
// Play once on entry; no controls, no hidden content, no animation in dialogs.
(() => {
 const headings=document.querySelectorAll('main section h2');
 if(!headings.length||!('IntersectionObserver' in window))return;
 const observer=new IntersectionObserver((entries,watcher)=>{
  for(const entry of entries){
   if(!entry.isIntersecting)continue;
   const heading=entry.target;
   watcher.unobserve(heading);
   heading.classList.add('section-impact-hit');
   heading.addEventListener('animationend',()=>heading.classList.remove('section-impact-hit'),{once:true});
  }
 },{threshold:.2});
 for(const heading of headings)observer.observe(heading);
})();
