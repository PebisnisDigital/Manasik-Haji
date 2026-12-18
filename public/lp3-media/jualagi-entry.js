(() => {
 const iframe=document.querySelector('#jualagi-frame');
 if(!iframe?.dataset.checkoutUrl)return;
 const checkout=new URL(iframe.dataset.checkoutUrl,location.href);
 const ref=new URLSearchParams(location.search).get('ref');
 if(ref&&/^[a-z0-9][a-z0-9-]{2,29}$/i.test(ref)&&!/^lp[123]$/i.test(ref))checkout.searchParams.set('ref',ref);
 addEventListener('message',event=>{
   if(event.source===iframe.contentWindow&&event.origin==='null'&&event.data==='hajji-review-start-checkout')location.assign(checkout.href);
 });
})();
