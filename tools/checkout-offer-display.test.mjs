import assert from 'node:assert/strict';
import test from 'node:test';
import { renderCheckoutOffer } from '../src/checkoutOfferDisplay.js';

function fixture() {
  const amountNodes = ['normal', 'promo', 'saving', 'percent', 'promo'].map(amount => ({ dataset: { amount }, textContent: '—' }));
  const badge = { hidden: true }, caption = { textContent: 'Memuat harga…' };
  const root = { querySelectorAll: selector => {
    if (selector === '[data-amount]') return amountNodes;
    if (selector === '[data-aj-quote-discount]') return [badge];
    if (selector === '[data-aj-quote-caption]') return [caption];
    throw Error(selector);
  }};
  return { root, amountNodes, badge, caption };
}
test('validated quote renders payable total in every promo slot, with real saving', () => {
  const {root, amountNodes, badge, caption} = fixture();
  assert.equal(renderCheckoutOffer(root, {amount: 200000}, {amount: 102000, discount: 98000, code: 'TEST'}), true);
  assert.deepEqual(amountNodes.map(node => node.textContent), ['Rp200.000','Rp102.000','Rp98.000','−49%','Rp102.000']);
  assert.equal(badge.hidden, false);
  assert.match(caption.textContent, /Kupon otomatis/);
});
test('zero discount hides the crossed-out normal price and saving', () => {
  const {root, amountNodes, badge, caption} = fixture();
  renderCheckoutOffer(root, {amount: 150000}, {amount: 150000, discount: 0});
  assert.equal(badge.hidden, true);
  assert.equal(amountNodes[1].textContent, 'Rp150.000');
  assert.equal(caption.textContent, 'Harga pendaftaran');
});
test('missing quote clears previous prices and removes discount claim', () => {
  const {root, amountNodes, badge, caption} = fixture();
  renderCheckoutOffer(root, {amount: 200000}, {amount: 100000, discount: 100000});
  assert.equal(renderCheckoutOffer(root, null, null), false);
  assert.deepEqual(amountNodes.map(node => node.textContent), ['—','—','—','—','—']);
  assert.equal(badge.hidden, true);
  assert.match(caption.textContent, /Harga belum tersedia/);
});
