import { createHash } from 'node:crypto';
import { lp3Event, writeLp3Funnel } from '../server/lp3Funnel.mjs';

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'POST') return res.status(405).end();
  if (req.headers.origin !== 'https://' + req.headers.host ||
      !String(req.headers['content-type']).startsWith('application/json')) return res.status(403).end();

  let data;
  try {
    const raw = typeof req.body === 'string' ? req.body : JSON.stringify(req.body ?? {});
    if (raw.length > 512) return res.status(413).end();
    data = lp3Event(JSON.parse(raw));
  } catch {
    return res.status(400).end();
  }
  if (!data) return res.status(400).end();
  if (process.env.LP3_FUNNEL_ENABLED !== '1') return res.status(204).end();

  const { referral, ...event } = data;
  const secret = process.env.HAJJI_TICKET_GATEWAY ?? '';
  const referral_key = referral ? createHash('sha256').update(secret).update(':ref:').update(referral).digest('hex') : undefined;
  const address = String(req.headers['x-vercel-forwarded-for'] ?? 'unknown').split(',')[0];
  const bucket = createHash('sha256')
    .update(secret)
    .update(new Date().toISOString().slice(0, 10))
    .update(address)
    .digest('hex');
  const saved = await writeLp3Funnel('event', { ...event, referral_key, bucket });
  return res.status(saved ? 204 : 503).end();
}
