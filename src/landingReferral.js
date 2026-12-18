// Checkout reads the browser URL, not the internal server rewrite.
export function landingReferral(location) {
  const slug = location.pathname.match(/^\/([a-z0-9][a-z0-9-]{2,29})\/?$/i)?.[1]?.toLowerCase();
  // The shared checkout also runs on LP2 and LP3. These are pages, not affiliate codes.
  if (slug && !/^lp[123]$/.test(slug) && slug !== 'landing-autojualan' && !slug.startsWith('hj-')) return slug.toUpperCase();
  return new URLSearchParams(location.search).get('ref')?.trim().toUpperCase() || '';
}
