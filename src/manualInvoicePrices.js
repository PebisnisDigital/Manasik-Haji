// Use the stored invoice, never today's price, for an existing order.
export function manualInvoicePrices(registration) {
  const total = registration.amount;
  if (!Number.isSafeInteger(total) || total <= 0) throw Error('Nominal tagihan belum tersedia. Hubungi admin sebelum transfer.');
  const discount = registration.discount;
  const normal = Number.isSafeInteger(discount) && discount >= 0 && Number.isSafeInteger(total + discount) ? total + discount : null;
  return { total, normal };
}
