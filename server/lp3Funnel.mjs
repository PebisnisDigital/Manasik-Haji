const visits = /^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/;
const placements = new Set(['header', 'hero', 'about', 'game', 'price', 'closing', 'sticky']);
const stages = new Set(['quote', 'settings', 'validation', 'registration', 'payment', 'payment_display', 'report']);
const methods = new Set(['transfer', 'qris']);

export const validLp3Visit = (value) => typeof value === 'string' && visits.test(value);

export function lp3Event(input) {
  if (!input || !validLp3Visit(input.visit)) return null;
  const base = { visit: input.visit, event: input.event };
  switch (input.event) {
    case 'landing_view': {
      if (!['mobile', 'wide'].includes(input.device)) return null;
      const event = { ...base, device: input.device };
      if (typeof input.referral === 'string' && /^[A-Z0-9][A-Z0-9-]{2,29}$/.test(input.referral) && !/\d{8}/.test(input.referral)) event.referral = input.referral;
      for (const field of ['source', 'medium', 'campaign']) {
        const value = input[field];
        if (typeof value === 'string' && /^[a-z][a-z0-9_-]{0,47}$/.test(value) && !/\d{6}/.test(value)) event[field] = value;
      }
      return event;
    }
    case 'cta_click':
      return placements.has(input.placement) ? { ...base, placement: input.placement } : null;
    case 'begin_checkout':
    case 'signup_form_started':
      return base;
    case 'payment_initiated':
      return methods.has(input.method) ? { ...base, method: input.method } : null;
    case 'payment_reported':
      return input.method === 'transfer' ? { ...base, method: input.method } : null;
    case 'checkout_error':
      return stages.has(input.stage) ? { ...base, stage: input.stage } : null;
    default:
      return null;
  }
}

export async function writeLp3Funnel(op, data, client = fetch) {
  if (process.env.LP3_FUNNEL_ENABLED !== '1') return false;
  const { VITE_SUPABASE_URL: url, VITE_SUPABASE_PUBLISHABLE_KEY: key, HAJJI_TICKET_GATEWAY: cap } = process.env;
  if (!url || !key || !cap) return false;
  try {
    const response = await client(url.replace(/\/$/, '') + '/rest/v1/rpc/hajji_lp3_funnel', {
      method: 'POST',
      headers: { apikey: key, 'Content-Type': 'application/json' },
      body: JSON.stringify({ k: cap, op, data }),
      signal: AbortSignal.timeout(700),
    });
    return response.ok;
  } catch {
    return false;
  }
}
