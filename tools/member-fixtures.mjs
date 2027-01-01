// Synthetic, in-memory accounts used only by browser QA and the isolated preview.
export function fixture(tier = 'free') {
  const paid = tier === 'paid',
    pending = tier === 'pending';
  const id = 'HJ-123456ABCDEF',
    name = 'Rina Putri';
  const registration = {
    id,
    name,
    avatar: 'female',
    access_suspended: false,
    program: paid || pending ? 'hajj' : 'affiliate_only',
    status: paid ? 'approved' : pending ? 'pending' : 'affiliate_only',
    email: 'rina@example.test',
  };
  let profile = { id, display_name: name, city: '', contact_email: '', contact_phone: '', version: '1' };
  const session = {
    registration,
    memberAreaAccess: paid ? 'paid' : 'affiliate_only',
    contestRegistration: { status: 'registered', product: 'contest_50juta' },
  };
  const affiliate = {
    member_id: id,
    member_name: name,
    eligible: true,
    enabled: true,
    code: 'RINA-DEMO',
    coupon_code: 'RINA-DEMO',
    parent_coupon_code: 'HEMAT',
    parent_coupons: [{ code: 'HEMAT', discount: 10000 }],
    commission_percent: paid ? 50 : 30,
    contest_enabled: true,
    contest_code: 'RINA-DEMO',
    wallet: { earned: 375000, available: 225000, paid: 150000, reserved: 0, shortfall: 0 },
    withdrawals: [{ id: 'w1', status: 'paid', amount: 150000, created_at: '2026-12-21T04:00:00Z' }],
    can_save_bank: true,
    can_withdraw: paid,
    payout_enabled: true,
    payout_minimum: 50000,
    payout_inbox: { unread: 0, items: [] },
  };
  const network = [
    {
      name: 'Dita',
      contest: '2026-12-19',
      sale: { state: 'approved', amount: 150000, commission: paid ? 75000 : 45000, date: '2026-12-22' },
    },
    {
      name: 'Budi',
      sale: { state: 'pending', date: '2026-12-26', amount: 150000, commission: 0 },
      contest: null,
    },
  ];
  return function respond(url, d = {}) {
    if (url === '/api/registration') return session;
    if (url === '/api/registration/member-profile') {
      if (Object.keys(d).length) {
        if (d.version !== profile.version) return { error: 'Profil sudah berubah.' };
        if (d.display_name.trim().length < 2) return { error: 'Periksa nama tampilan dan kota.' };
        profile = { ...d, id, version: String(Number(profile.version) + 1) };
      }
      return { profile: { ...profile } };
    }
    if (url === '/api/registration/affiliate')
      return d.view === 'direct-network' ? { network } : { affiliate };
    if (url === '/api/registration/affiliate-bank-save') {
      affiliate.bank_profile_saved = true;
      if (paid)
        affiliate.bank_profile = {
          bank: d.bank,
          holder: d.holder,
          masked_account: '•••• ' + d.account.slice(-4),
          updated_at: '2026-12-27T01:00:00Z',
        };
      return { affiliate };
    }
    if (url === '/api/registration/affiliate-save') {
      if (d.kind === 'coupon') affiliate.coupon_code = d.code;
      else affiliate.code = d.code;
      return { affiliate };
    }
    if (paid && url === '/api/threads?action=status')
      return { status: 'connected', platform: 'threads', accountId: 'fixture', username: 'rina_demo' };
    if (paid && url === '/api/threads?action=auto-status')
      return {
        enabled: true,
        affiliate_ready: true,
        code_ready: true,
        coupon_ready: true,
        parent_ready: true,
        codes_locked: false,
        packages: [],
      };
    return { error: 'Tindakan ini hanya tersedia di akun asli.' };
  };
}
