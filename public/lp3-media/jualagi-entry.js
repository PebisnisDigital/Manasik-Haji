(() => {
 const iframe=document.querySelector('#jualagi-frame'),dialog=document.querySelector('#product-notice'),go=document.querySelector('#go-checkout'),button=document.querySelector('#checkout-notice');
 if(!iframe||!dialog||!go||!button)return;
 const checkout=new URL(go.getAttribute('href'),location.href);
 const ref=new URLSearchParams(location.search).get('ref');
 if(ref&&/^[a-z0-9][a-z0-9-]{2,29}$/i.test(ref)&&!/^lp[123]$/i.test(ref))checkout.searchParams.set('ref',ref);
 go.href=checkout.href;
 const open=()=>{if(!dialog.open)dialog.showModal();};
 button.addEventListener('click',open);
 addEventListener('message',event=>{if(event.source===iframe.contentWindow&&event.origin==='null'&&event.data==='hajji-review-start-checkout')open();});
})();
