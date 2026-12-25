// Presentation only. The checkout gateway validates the ticket and quote before calling this function.
// Do not substitute a guessed/default price when a quote is unavailable.
const money = n => 'Rp' + n.toLocaleString('id-ID');

export function renderCheckoutOffer(root, ticket, offer, unavailableCaption = 'Harga belum tersedia. Muat ulang penawaran.') {
  const ready = !!ticket && !!offer;
  const discounted = ready && offer.discount > 0;
  const amounts = ready ? {
    normal: money(ticket.amount),
    promo: money(offer.amount),
    saving: money(offer.discount),
    percent: '−' + Math.round((100 * offer.discount) / ticket.amount) + '%',
  } : {};
  for (const node of root.querySelectorAll('[data-amount]')) {
    node.textContent = amounts[node.dataset.amount] ?? '—';
  }
  for (const node of root.querySelectorAll('[data-aj-quote-discount]')) {
    node.hidden = !discounted;
  }
  for (const node of root.querySelectorAll('[data-aj-quote-caption]')) {
    node.textContent = ready ? (discounted ? 'Kupon otomatis sudah dihitung' : 'Harga pendaftaran') : unavailableCaption;
  }
  return ready;
}
