import { readFileSync } from 'node:fs';
const bank = JSON.parse(readFileSync(new URL('../content/autojualan-v3-kulwa.json', import.meta.url), 'utf8'));
export const kulwaContentBank = bank;
// Match the code accepted by the public /kulwa/:code route and landing parser.
const KULWA_CODE = /^[a-z0-9][a-z0-9-]{2,29}$/i;
const TOKEN = '{{link_kulwa}}';
const URL_OR_DOMAIN = /https?:\/\/|www\.|hajji\.digital/i;
export function renderKulwaContent(id, context = {}) {
  const post = bank.rows.find(r => r.id === id);
  if (!post) throw new Error('Unknown content ID');
  const { affiliateCode, verifiedAccountMapping, groupPermission } = context;
  if (post.channel === 'wa_group' && groupPermission !== true) throw new Error('Group permission required');
  const tokens = post.body.split(TOKEN).length - 1;
  if (URL_OR_DOMAIN.test(post.body)) throw new Error('Unapproved link');
  if (post.stage !== 'lead') {
    if (tokens || post.requiresAffiliateLink) throw new Error('Link outside invitation');
    return { ...post, topic: '' };
  }
  if (tokens !== 1 || !post.requiresAffiliateLink) throw new Error('Invitation requires exactly one link');
  if (verifiedAccountMapping !== true || typeof affiliateCode !== 'string' || !KULWA_CODE.test(affiliateCode)) throw new Error('Verified affiliate code required');
  const body = post.body.replace(TOKEN, 'https://hajji.digital/kulwa/' + encodeURIComponent(affiliateCode));
  if (post.channel === 'threads' && [...body].length > 500) throw new Error('Threads text exceeds limit');
  return { ...post, body, topic: '' };
}
