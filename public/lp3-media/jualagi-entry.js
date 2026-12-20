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
  const loading = document.querySelector('#checkout-loading');
  let opening = false;
  let checkoutModule;
  dialog?.addEventListener('close', () => iframe.focus({preventScroll: true}));

  addEventListener('message', async event => {
    if (event.source !== iframe.contentWindow || event.origin !== 'null' || event.data !== 'hajji-review-start-checkout') return;
    if (opening || dialog?.open || dialog?.hasAttribute('aria-busy')) return;
    if (!dialog || !trigger || typeof dialog.showModal !== 'function') {
      location.assign(checkout.href);
      return;
    }
    opening = true;
    loading.hidden = false;
    try {
      checkoutModule ||= import('../lp2-media/checkout.js?v=20261218-autojualan-sales');
      await checkoutModule;
      trigger.click();
      if (!dialog.open) throw new Error('Checkout not available inline');
    } catch {
      location.assign(checkout.href);
    } finally {
      loading.hidden = true;
      opening = false;
    }
  });
})();
