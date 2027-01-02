/** Perangkat menyimpan hanya tujuan publik + kode referral yang tervalidasi, bukan kredensial. */
export type PublicStage = 'lp' | 'contest';
export type PublicEntry = { stage: PublicStage; ref: string };
export type LaunchAuth = 'approved' | 'affiliate_only' | 'admin' | 'denied' | 'unavailable';
const entryKey = 'autojualan:app-entry-v1';
const memberKey = 'autojualan:app-member-seen-v1';
export const standaloneSeenKey = 'autojualan:app-standalone-seen-v1';
const reservedSlugs = new Set(['lp1','lp2','lp3','index','landing-v2','landing-v3','landing-autojualan','home-jualagi','autojualan-lp','autojualan-lp2','jualagi-reference','checkout','affiliate','affiliasi','member-area','member-city','member-lite','admin','studio','account','autojualan','akses-member','kontes','50juta','kontes50juta','panduan50juta','daftar-affiliate','kulwa','materikulwa','bankkonten','district','manasik','player','game','api','offline','verify']);
export function safeReferral(value: unknown): string {
  if (typeof value !== 'string') return '';
  const code = value.trim().toUpperCase();
  return /^[A-Z0-9][A-Z0-9-]{2,29}$/.test(code) && !reservedSlugs.has(code.toLowerCase()) && !code.startsWith('HJ-') ? code : '';
}
export function publicEntry(stage: PublicStage, url: URL): PublicEntry {
  // Existing funnels prefer the explicit short path over the query parameter.
  const path = stage === 'contest' ? url.pathname.match(/^\/50juta\/([a-z0-9][a-z0-9-]{2,29})\/?$/i) : url.pathname.match(/^\/([a-z0-9][a-z0-9-]{2,29})\/?$/i);
  const explicit = safeReferral(path?.[1]);
  return { stage, ref: explicit || safeReferral(url.searchParams.get('ref')) };
}
export function parsePublicEntry(value: string | null): PublicEntry | null {
  try {
    const data = JSON.parse(value || 'null');
    if (!data || !['lp', 'contest'].includes(data.stage)) return null;
    return {stage: data.stage, ref: safeReferral(data.ref)};
  } catch { return null; }
}
/** Never let a plain re-open erase the saved ref; an explicit new funnel ref is intentional. */
export function nextPublicEntry(previous: PublicEntry | null, current: PublicEntry): PublicEntry {
  const ref = current.ref || (previous?.stage === current.stage ? previous.ref : '');
  return {stage: current.stage, ref: safeReferral(ref)};
}
export function entryHref(entry: PublicEntry): string {
  const ref = safeReferral(entry.ref);
  return entry.stage === 'contest' ? '/50juta' + (ref ? '/' + ref.toLowerCase() : '') : '/' + (ref ? '?ref=' + encodeURIComponent(ref) : '');
}
export function readPublicEntry(stage?: PublicStage): PublicEntry | null {
  try {
    const data = parsePublicEntry(localStorage.getItem(stage ? entryKey+'-'+stage : entryKey));
    return data && (!stage || stage===data.stage) ? data : null;
  } catch { return null; }
}
export function rememberPublicEntry(entry: PublicEntry): void {
  try {
    const next = JSON.stringify(nextPublicEntry(readPublicEntry(entry.stage) ?? readPublicEntry(), entry));
    localStorage.setItem(entryKey+'-'+entry.stage,next);
    localStorage.setItem(entryKey,next);
  } catch {}
}
export function hasMemberHint(): boolean {
  try { return localStorage.getItem(memberKey) === '1'; } catch { return false; }
}
export function rememberVerifiedMember(): void {
  try { localStorage.setItem(memberKey, '1'); } catch {}
}
export function clearMemberHint(): void {
  try { localStorage.removeItem(memberKey); } catch {}
}
export function hasStandaloneLaunch(): boolean {
  try { return localStorage.getItem(standaloneSeenKey) === '1'; } catch { return false; }
}
export function rememberStandaloneLaunch(): void {
  try { localStorage.setItem(standaloneSeenKey, '1'); } catch {}
}
export function clearStandaloneLaunch(): void {
  try { localStorage.removeItem(standaloneSeenKey); } catch {}
}
/** Only the plain icon entry gets redirected, never a private handoff, campaign link or checkout. */
export function isDefaultLaunch(url: URL, stage: PublicStage): boolean {
  return !url.search && !url.hash && (stage === 'lp' ? url.pathname === '/' : url.pathname === '/50juta');
}
export function chooseLaunchTarget(args: {
  standalone: boolean; stage: PublicStage; url: URL; saved: PublicEntry | null; memberHint: boolean; access: LaunchAuth;
}): string | null {
  if (!args.standalone || !isDefaultLaunch(args.url, args.stage)) return null;
  if (args.access === 'approved' || args.access === 'affiliate_only') return '/member-area';
  // A device hint can suggest the existing login page but cannot authorize an account.
  if (args.stage === 'lp' && args.memberHint && args.access === 'denied') return '/member-area?access=1';
  if (args.stage === 'lp' && args.saved) {
    const target = entryHref(args.saved);
    if (target !== args.url.pathname + args.url.search) return target;
  }
  return null;
}

/** A public follow-up notification reopens its funnel without dropping a prior referral. */
export function pushReferralTarget(url: URL, stage: PublicStage, saved: PublicEntry | null): string | null {
  if (url.hash || url.searchParams.get('aj-push') !== '1' || [...url.searchParams.keys()].some(k=>k!=='aj-push')) return null;
  if ((stage==='lp' ? url.pathname!=='/' : url.pathname!=='/50juta') || saved?.stage!==stage) return null;
  const ref = safeReferral(saved.ref);
  if (!ref) return null;
  return stage==='lp' ? '/?aj-push=1&ref='+encodeURIComponent(ref) : '/50juta/'+ref.toLowerCase()+'?aj-push=1';
}

/** An explicit upgrade must not be mistaken for an installed app's icon launch.
 * Android can request Chrome through a user-clicked intent; if unavailable,
 * the fallback is still the checkout, never the member dashboard.
 * Pending invoices keep their current session for payment verification.
 */
export function upgradeDestination(args: {pending: boolean; standalone: boolean; userAgent: string; origin: string}): {href: string; target: '_self' | '_blank'} {
  if (args.pending) return {href: '/?resume-payment=1', target: '_self'};
  const path = '/?open-checkout=1';
  const web = new URL(path, args.origin);
  if (args.standalone && /Android/i.test(args.userAgent) && web.origin === 'https://autojualan.biz.id') {
    return {
      href: 'intent://'+web.host+web.pathname+web.search+'#Intent;scheme=https;action=android.intent.action.VIEW;category=android.intent.category.BROWSABLE;package=com.android.chrome;S.browser_fallback_url='+encodeURIComponent(web.href)+';end',
      target: '_self',
    };
  }
  return {href: path, target: args.standalone ? '_blank' : '_self'};
}
