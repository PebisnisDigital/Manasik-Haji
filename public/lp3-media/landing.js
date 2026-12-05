const base = document.querySelector('#commission-base');
const rate = document.querySelector('#commission-rate');
const results = document.querySelectorAll('[data-sales]');
const rupiah = new Intl.NumberFormat('id-ID');

function renderCommission() {
  const valid = base.value !== '' && rate.value !== '' && base.validity.valid && rate.validity.valid;
  const rateBasisPoints = Math.round(Number(rate.value) * 100);
  const commission = Math.floor(Number(base.value) * rateBasisPoints / 10000);
  for (const result of results) {
    result.textContent = valid ? 'Rp' + rupiah.format(commission * Number(result.dataset.sales)) : '—';
  }
}

if(base&&rate){base.addEventListener('input',renderCommission);rate.addEventListener('input',renderCommission);}


/* The feature strip is rendered in HTML. JS only assists keyboard navigation. */
(function(){
 var nav=document.querySelector('.pillars'),viewport=nav&&nav.querySelector('.pillar-viewport');
 if(!viewport)return;
 viewport.addEventListener('focusin',function(event){
  if(event.target.matches&&event.target.matches('a:focus-visible')){
   nav.classList.add('is-keyboard');
   var r=event.target.getBoundingClientRect(),bounds=viewport.getBoundingClientRect();
   if(r.left<bounds.left)viewport.scrollLeft+=r.left-bounds.left;
   else if(r.right>bounds.right)viewport.scrollLeft+=r.right-bounds.right;
  }
 });
 viewport.addEventListener('focusout',function(event){
  if(!viewport.contains(event.relatedTarget)){nav.classList.remove('is-keyboard');viewport.scrollLeft=0;}
 });
})();
