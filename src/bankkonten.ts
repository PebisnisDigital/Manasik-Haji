const params=new URLSearchParams(location.search);
// Existing admin and embedded/paid schedule library behavior remains intact.
if(params.get('admin')==='1'||params.get('embedded')==='1'||params.get('jadwal')==='1'){
  void import('./bankkontenLegacy.ts');
}else{
  void import('./promotionBank.ts').then(m=>m.mountPromotionBank());
}
