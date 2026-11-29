// In-browser simulation only; no network requests and no stored personal information.
const el=id=>document.getElementById(id),dialog=el('checkout'),form=el('order-form'),invoice=el('invoice'),status=el('checkout-status'),coupon=el('coupon'),method=el('method');
const money=n=>'Rp'+n.toLocaleString('id-ID');let discount=425000;
function total(){el('base').textContent=money(500000);el('discount').textContent=money(discount);el('total').textContent=money(500000-discount);}
const amounts={normal:money(500000),promo:money(75000),saving:money(425000),percent:'−85%'};
document.querySelectorAll('[data-amount]').forEach(n=>n.textContent=amounts[n.dataset.amount]||'—');
document.querySelectorAll('[data-promo-nudge]').forEach(n=>n.hidden=false); // Fixed synthetic preview offer.
function open(){if(dialog.open)return;form.reset();discount=425000;coupon.value='DEMO';method.replaceChildren(new Option('QRIS (simulasi)','qris'),new Option('Transfer bank (simulasi)','bank'));total();form.hidden=false;invoice.hidden=true;el('retry-settings').hidden=true;status.textContent='PREVIEW: gunakan data fiktif. Tidak ada pembayaran asli.';el('dialog-title').textContent='Daftar akses manasik';dialog.showModal();}
for(const b of document.querySelectorAll('[data-checkout]'))b.addEventListener('click',open);
el('close-checkout').onclick=()=>dialog.close();
dialog.addEventListener('close',()=>{form.reset();invoice.replaceChildren();form.hidden=true;invoice.hidden=true;});
el('apply-coupon').onclick=()=>{const code=coupon.value.trim().toUpperCase();discount=code==='DEMO'||code==='MAUHAJJI'?425000:0;total();status.textContent=discount?'Kupon simulasi diterapkan.':'Kode demo tidak dikenali.';};
function node(tag,text){const n=document.createElement(tag);n.textContent=text;return n;}
form.onsubmit=e=>{e.preventDefault();form.hidden=true;invoice.hidden=false;invoice.replaceChildren(node('h3','Tagihan simulasi'),node('p',method.value==='qris'?'QRIS simulasi — tidak ada kode pembayaran asli.':'Transfer simulasi — tidak ada nomor rekening asli.'),node('strong',money(500000-discount)));status.textContent='Tidak ada transaksi atau data member yang dibuat.';const b=node('button','Simulasikan pembayaran berhasil');b.type='button';b.className='btn primary full';b.onclick=()=>{invoice.replaceChildren(node('h3','Simulasi pembayaran berhasil!'),node('p','Pada production, akses member diberikan setelah pembayaran terverifikasi.'));status.textContent='Simulasi selesai.';};invoice.append(b);};
