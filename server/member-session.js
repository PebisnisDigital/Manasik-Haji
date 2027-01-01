export function readMemberCookie(request) {
  const values = (request.headers.get('cookie') ?? '')
    .split(';')
    .map((x) => x.trim())
    .filter((x) => x.startsWith('manasik_registration='))
    .map((x) => x.slice('manasik_registration='.length));
  return values.length === 1 && /^[a-f0-9]{64}$/.test(values[0]) ? values[0] : null;
}
export async function verifyMember(secret, env = process.env, fetcher = fetch) {
  if (!secret) return 'denied';
  const url = env.VITE_SUPABASE_URL,
    key = env.VITE_SUPABASE_PUBLISHABLE_KEY,
    cap = env.HAJJI_TICKET_GATEWAY;
  if (!url || !key || !cap) return 'unavailable';
  try {
    const response = await fetcher(url.replace(/\/$/, '') + '/rest/v1/rpc/hajji_ticket_gateway', {
      method: 'POST',
      headers: { apikey: key, 'Content-Type': 'application/json' },
      body: JSON.stringify({ k: cap, op: 'get', secret, ip: 'member-page', data: {} }),
      cache: 'no-store',
      signal: AbortSignal.timeout(7000),
    });
    if (!response.ok) return 'unavailable';
    const data = await response.json(),
      r = data.registration;
    if (data.error) return 'unavailable';
    if (data.memberAreaAccess === 'admin' && r === null) return 'admin';
    if (
      r?.access_suspended === false &&
      data.memberAreaAccess === 'affiliate_only' &&
      ((r.status === 'affiliate_only' && r.program === 'affiliate_only') ||
        (['pending', 'reported'].includes(r.status) &&
          ['hajj', 'umrah'].includes(r.program) &&
          data.contestRegistration?.status === 'registered' &&
          data.contestRegistration?.product === 'contest_50juta'))
    )
      return 'affiliate_only';
    return (data.memberAreaAccess === undefined || data.memberAreaAccess === 'paid') &&
      r?.status === 'approved' &&
      r.access_suspended === false &&
      ['hajj', 'umrah'].includes(r.program)
      ? 'approved'
      : 'denied';
  } catch {
    return 'unavailable';
  }
}
