// Only the existing authenticated free-account response can supply an upgrade
// identity. The checkout server still verifies the cookie, ID and identity.
export function contestCheckoutProfile(data, buyer) {
  const r = data?.registration;
  const name = typeof r?.name === 'string' ? r.name.trim() : '';
  const email = typeof r?.email === 'string' ? r.email.trim().toLowerCase() : '';
  const phone = typeof r?.phone === 'string' ? r.phone.replace(/[\s()-]/g, '') : '';
  if (!buyer || r?.id !== buyer || name.length < 2 || name.length > 60 ||
      !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 150 ||
      !/^(?:\+?62|0)8\d{7,12}$/.test(phone)) {
    throw Error('Buka Magic Link Kontes Anda untuk melanjutkan upgrade.');
  }
  return {identity:{name,email,phone},coupon:typeof data.coupon === 'string' ? data.coupon : ''};
}
export function canRecoverOwnReferral({profile,code,ref,error}) {
  return Boolean(profile && code === null && ref &&
    /^[A-Z0-9_-]{2,30}$/.test(profile.coupon) &&
    ['Link affiliate tidak aktif atau tidak valid.','Link affiliate tidak valid.'].includes(error?.message));
}
export function applyCheckoutIdentity(doc, identity) {
  for (const [id,key,autocomplete] of [
    ['full-name','name','name'],['email','email','email'],['whatsapp','phone','tel']
  ]) {
    const input=doc.getElementById(id);
    if(!input)continue;
    // Clear previously rendered private details when the authenticated profile
    // is no longer active, but don't overwrite an ordinary guest's input.
    if(identity)input.value=identity[key];
    else if(input.readOnly)input.value='';
    input.readOnly=Boolean(identity);
    input.autocomplete=identity?'off':autocomplete;
  }
  const notice=doc.getElementById('contest-checkout-account');
  if(notice)notice.hidden=!identity;
}
