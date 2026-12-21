import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { materializeCheckout } from './materialize-autojualan-checkout.mjs';

const read = path => readFileSync(new URL(path, import.meta.url), 'utf8');
const home = read('../public/home-jualagi.html');
const checkout = read('../public/landing-autojualan.html');

test('homepage uses a single up-to-date copy of the sales checkout', () => {
  assert.equal(materializeCheckout(home, checkout), home);
  assert.equal((home.match(/<dialog id="checkout"/g) || []).length, 1);
  assert.match(home, /data-member-destination="autojualan"/);
  assert.doesNotMatch(home, /<iframe\b/i);
  assert.match(home, /AJ_NATIVE_CONTENT_START/);
  assert.match(home, /data-checkout-url="\.\/landing-autojualan.html\?open-checkout=1"/);
  assert.doesNotMatch(home, /<dialog id="member-login"/);
});

test('missing or duplicate checkout fails the build instead of shipping incomplete markup', () => {
  assert.throws(() => materializeCheckout(home, ''), /Expected one/);
  assert.throws(() => materializeCheckout(home, checkout + checkout), /Expected one/);
  assert.throws(() => materializeCheckout('', checkout), /Expected one/);
});
