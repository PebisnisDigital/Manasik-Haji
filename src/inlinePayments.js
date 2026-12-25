// The gateway is the source of truth for both account details and enabled methods.
export function paymentOptions(ticket) {
  const result = [];
  if (ticket.manual_enabled) {
    const banks = ticket.bank_options ?? [{ ...ticket, id: 'primary' }];
    for (const item of banks) {
      if (!item?.id || !item.bank || !item.account || !item.holder) continue;
      result.push({
        value: 'bank:' + item.id, label: item.bank,
        account: String(item.account).trim(), holder: item.holder,
      });
    }
  }
  if (ticket.qris_enabled && !ticket.qris_test) {
    result.push({ value: 'qris', label: 'QRIS' });
  }
  return result;
}

export function renderPayments(ticket, selected, onSelect) {
  const el = id => document.getElementById(id);
  const choices = paymentOptions(ticket);
  const list = el('payment-options'), logos = el('payment-logos');
  list.replaceChildren();
  logos.replaceChildren();
  const current = choices.find(item => item.value === selected) ?? choices[0];
  el('payment-methods').hidden = !current;
  const select = item => {
    onSelect(item?.value ?? '');
    el('payment-note').textContent = item?.value === 'qris'
      ? 'Kode QRIS untuk tagihanmu akan tampil setelah pendaftaran.'
      : 'Tunggu tagihan muncul sebelum transfer.';
  };
  const bankMark = item => {
    const brand = item.label.toLowerCase().replace(/^bank\s+/, '').trim();
    if (!['bca', 'mandiri', 'bri', 'bni', 'qris'].includes(brand)) return null;
    const img = document.createElement('img');
    img.alt = '';
    img.src = '/landing/bayar/' + brand + '.svg';
    const mark = document.createElement('span');
    mark.className = 'aj-mark';
    mark.append(img);
    return mark;
  };
  // Only the main homepage opts into a native dropdown. The LP2 radio list stays intact.
  if (list.dataset.picker === 'dropdown') {
    const picker = document.createElement('select');
    picker.id = 'payment-select';
    picker.name = 'payment';
    picker.required = true;
    picker.setAttribute('aria-label', 'Pilih metode pembayaran');
    picker.disabled = !current;
    for (const item of choices) {
      const option = document.createElement('option');
      option.value = item.value;
      const hasDuplicate = choices.filter(choice => choice.label === item.label).length > 1;
      option.textContent = hasDuplicate && item.account
        ? item.label + ' · ' + item.holder + ' (…' + item.account.slice(-4) + ')'
        : item.label;
      picker.append(option);
      const mark = bankMark(item);
      if (mark) logos.append(mark);
    }
    picker.value = current?.value ?? '';
    picker.onchange = () => select(choices.find(item => item.value === picker.value));
    list.append(picker);
    select(current);
    return;
  }
  for (const item of choices) {
    const label = document.createElement('label');
    label.className = 'beli-channel';
    const input = document.createElement('input');
    input.type = 'radio';
    input.name = 'payment';
    input.required = true;
    input.value = item.value;
    input.checked = item === current;
    input.onchange = () => { if (input.checked) select(item); };
    const indicator = document.createElement('span');
    indicator.className = 'beli-radio';
    const text = document.createElement('span');
    text.className = 'aj-bank';
    const bank = document.createElement('strong');
    bank.textContent = item.label;
    const detail = document.createElement('span');
    detail.textContent = item.account ? 'a.n. ' + item.holder : 'Scan lewat aplikasi bank atau dompet digital';
    text.append(bank);
    if (item.account) {
      const number = document.createElement('b');
      number.textContent = item.account;
      text.append(number);
    }
    text.append(detail);
    label.append(input, indicator, text);
    const mark = bankMark(item);
    if (mark) {
      label.append(mark);
      logos.append(mark.cloneNode(true));
    }
    list.append(label);
  }
  select(current);
}

// Compare only the selected payment method. A change in display order is harmless.
export function checkoutSnapshot(ticket, quote, selected) {
  const option = paymentOptions(ticket).find(item => item.value === selected);
  return JSON.stringify([ticket.amount, quote.code, quote.amount, option]);
}
