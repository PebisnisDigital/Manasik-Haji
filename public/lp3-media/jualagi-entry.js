(() => {
  const iframe = document.querySelector('#jualagi-frame');
  if (!iframe?.dataset.checkoutUrl) return;
  const checkout = new URL(iframe.dataset.checkoutUrl, location.href);
  if (checkout.origin !== location.origin) return;

  const visit = new URLSearchParams(location.search);
  const ref = visit.get('ref');
  if (ref && /^[a-z0-9][a-z0-9-]{2,29}$/i.test(ref) && !/^lp[123]$/i.test(ref)) {
    checkout.searchParams.set('ref', ref);
  }
  for (const [key, value] of visit) {
    if (/^utm_[a-z_]+$/i.test(key) || /^(?:fbclid|gclid|ttclid|msclkid)$/i.test(key)) {
      checkout.searchParams.set(key, value.slice(0, 500));
    }
  }

  const dialog = document.querySelector('#checkout');
  const trigger = document.querySelector('#autojualan-checkout-trigger');
  const status = document.querySelector('#checkout-status');
  let revision = 0;
  let checkoutModule;
  dialog?.addEventListener('close', () => {
    revision++;
    iframe.focus({preventScroll: true});
  });
  const close = document.querySelector('#close-checkout');
  if (close) close.onclick = () => dialog.close();

  addEventListener('message', async event => {
    if (event.source !== iframe.contentWindow || event.origin !== 'null' || event.data !== 'hajji-review-start-checkout') return;
    if (dialog?.open || dialog?.hasAttribute('aria-busy')) return;
    if (!dialog || !trigger || !status || typeof dialog.showModal !== 'function') {
      location.assign(checkout.href);
      return;
    }
    const attempt = ++revision;
    try {
      status.textContent = 'Mengambil harga dan metode pembayaran…';
      dialog.setAttribute('data-inline-checkout-pending', '');
      dialog.showModal();
      checkoutModule ||= import('../lp2-media/checkout.js?v=20261220-fast-checkout');
      await checkoutModule;
      if (attempt !== revision || !dialog.open) return;
      trigger.click();
      if (dialog.hasAttribute('data-inline-checkout-pending')) throw new Error('Checkout not ready');
    } catch {
      if (attempt === revision) location.assign(checkout.href);
    }
  });
})();
