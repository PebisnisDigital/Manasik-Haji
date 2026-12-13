// Pure eligibility gate. Use only server-verified, current state and persisted consent.
export function pushEligibility(subscriber, account, category) {
 if (!subscriber || subscriber.enabled !== true || subscriber.permission !== 'granted') return false;
 if (!account || !['visitor','pending','reported','approved'].includes(account.status)) return false;
 const linked = subscriber.accountId != null && subscriber.accountId === account.id && account.verified === true;
 const visitor = account.status === 'visitor' && subscriber.accountId == null && account.id == null;
 if (!linked && !visitor) return false;
 switch(category) {
  case 'membership-marketing':
   return subscriber.marketingConsent === true && (visitor || ['pending','reported'].includes(account.status));
  case 'checkout-followup':
   return linked && subscriber.marketingConsent === true && account.status === 'pending';
  case 'transaction':
   return linked && subscriber.transactionConsent === true && account.status !== 'visitor';
  case 'member':
   return linked && subscriber.memberConsent === true && account.status === 'approved';
  case 'affiliate':
   return linked && subscriber.affiliateConsent === true && account.affiliateActive === true;
  default: return false;
 }
}
