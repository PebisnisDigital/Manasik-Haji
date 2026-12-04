import assert from 'node:assert/strict';
import { chromium } from 'playwright';

const origin = process.env.LP_QA_URL ?? 'http://127.0.0.1:4183';
const browser = await chromium.launch({
  executablePath: process.env.LP_QA_CHROMIUM || undefined,
  args: ['--no-sandbox'],
});
const ticket = {
  amount: 300000, enabled: true, manual_enabled: true, qris_enabled: true,
  bank: 'Bank Uji', account: '12345678', holder: 'Rekening Uji',
  bank_options: [{ id: 'demo', bank: 'Bank Uji' }],
};
const chosen = { code: 'MITRA-DEMO', amount: 150000, discount: 150000, referrer_id: 'mitra-fixture' };
const contact = { '#full-name': 'Peserta Uji', '#email': 'qa@example.invalid', '#whatsapp': '081234567890' };

async function scenario(kind) {
  const page = await browser.newPage({ viewport: { width: 320, height: 720 }, isMobile: true, hasTouch: true });
  const calls = [];
  const events = [];
  let recover = false;
  let registration;
  await page.addInitScript(() => {
    window.lp3Events = [];
    document.addEventListener('lp3-checkout', ({ detail }) => window.lp3Events.push(detail));
  });
  await page.route('**/*', async route => {
    const request = route.request();
    const url = new URL(request.url());
    if (url.origin !== origin) return route.abort();
    if (url.pathname === '/api/lp3-funnel') {
      events.push(request.postDataJSON());
      return route.fulfill({ status: 204 });
    }
    if (url.pathname === '/lp3') {
      const response = await route.fetch();
      return route.fulfill({ response, body: (await response.text()).replace(' data-lp3-preview', '') });
    }
    const match = url.pathname.match(/^\/api\/registration(\/.*)?$/);
    if (!match) return route.continue();
    const action = match[1] ?? (request.method() === 'GET' ? '/get' : '/create');
    calls.push(action);
    const send = (json, status = 200) => route.fulfill({ status, json });
    switch (action) {
      case '/get': return send({ ticket, registration });
      case '/coupon': {
        const body = request.postDataJSON();
        if (kind === 'transfer' || recover || kind === 'qris' && body.code === chosen.code) {
          return send({ ticket, coupon: chosen });
        }
        return send({ error: 'Penawaran belum tersedia.' }, 503);
      }
      case '/lookup': return send({ lookup: 'new' });
      case '/create': {
        assert.equal(request.postDataJSON().coupon, chosen.code);
        assert.equal(request.postDataJSON().expected_amount, chosen.amount);
        assert.match(request.headers()['x-lp3-visit'], /^[a-f0-9-]{36}$/);
        registration = { id: 'HJ-000000000001', name: 'Peserta Uji', amount: chosen.amount, status: 'pending', payment_method: kind };
        return send({ ticket, registration });
      }
      case '/qris-create': return send({
        ticket, registration, qris: { status: 'pending', is_test: false, total_amount: 150000,
          qr_image: 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jPioAAAAASUVORK5CYII=' },
      });
      case '/qris-check':
        registration.status = 'approved';
        return send({ ticket, registration });
      case '/report':
        registration.status = 'reported';
        return send({ ticket, registration });
      case '/magic-link':
        return send({ registration, href: '/index.html?access=1#token=' + 'a'.repeat(64) });
      default:
        throw Error('Unmocked checkout action ' + action);
    }
  });

  try {
    await page.goto(origin + '/lp3?ref=MITRA-DEMO&utm_source=whatsapp&utm_campaign=manasik');
    await page.locator('.hero [data-placement=hero]').click();
    assert.equal(new URL(page.url()).hash, '#harga');
    await page.locator('[data-placement=price]').click();
    const form = page.locator('#order-form');
    const submit = form.getByRole('button', { name: 'Lanjut ke pembayaran' });
    await form.waitFor();
    const footer = await submit.boundingBox();
    assert(footer.y + footer.height <= 720, 'Checkout CTA must be within reach at 320px before typing');
    await page.locator('#full-name').fill(contact['#full-name']);
    if (kind === 'pending') {
      assert.equal(await submit.isDisabled(), true);
      assert.equal(await page.locator('[data-hero-price]').isVisible(), false);
      assert.equal(calls.includes('/create'), false);
      recover = true;
      await page.locator('#retry-settings').click();
      await page.waitForFunction(() => !document.querySelector('#order-form [type=submit]').disabled);
      assert.equal(await page.locator('#full-name').inputValue(), contact['#full-name']);
      assert.equal(await page.locator('#total').textContent(), 'Rp150.000');
      return;
    }
    assert.equal(await page.locator('[data-hero-price] strong').textContent(), 'Rp150.000');
    await page.locator('#close-checkout').click();
    await page.locator('[data-placement=price]').click();
    await form.waitFor();
    assert.equal(await page.locator('#full-name').inputValue(), contact['#full-name']);
    await page.locator('#email').fill(contact['#email']);
    await page.locator('#whatsapp').fill('1234567890');
    await submit.click();
    assert.equal(await page.locator('#whatsapp').getAttribute('aria-invalid'), 'true');
    assert.equal(calls.includes('/lookup'), false);
    await page.locator('#whatsapp').fill(contact['#whatsapp']);
    if (kind === 'qris') await page.locator('#method').selectOption('qris');
    await submit.click();
    if (kind === 'qris') {
      await page.getByText('Bayar dari HP ini', { exact: false }).waitFor();
      await page.getByRole('button', { name: 'Periksa status QRIS' }).click();
    } else {
      await page.getByLabel('Referensi transfer').fill('UJI-123456');
      await page.getByRole('button', { name: 'Saya sudah transfer' }).click();
      await page.getByText('Transfer sudah dilaporkan.', { exact: false }).waitFor();
      assert(await page.getByRole('link', { name: 'Kirim bukti ke admin WhatsApp' }).isVisible());
      registration.status = 'approved';
      await page.getByRole('button', { name: 'Periksa status pembayaran' }).click();
    }
    await page.getByRole('button', { name: 'Siapkan tautan masuk game' }).click();
    await page.getByRole('link', { name: 'Buka akses game' }).waitFor();
    const clientEvents = await page.evaluate(() => window.lp3Events.map(data => data.event));
    assert(clientEvents.includes('payment_initiated'));
    if (kind === 'transfer') assert(clientEvents.includes('payment_reported'));
    const sent = JSON.stringify(events);
    assert(events.some(event => event.event === 'landing_view' && event.source === 'whatsapp'));
    assert(events.some(event => event.event === 'cta_click' && event.placement === 'hero'));
    assert(events.some(event => event.event === 'begin_checkout'));
    assert(!/qa@example.invalid|081234567890|UJI-123456|Peserta Uji|"purchase"/.test(sent));
  } finally {
    if (process.env.LP_CRO_QA_SCREENSHOT && kind === 'pending') {
      await page.screenshot({ path: process.env.LP_CRO_QA_SCREENSHOT });
    }
    await page.close();
  }
}

try {
  for (const kind of ['pending', 'qris', 'transfer']) {
    await scenario(kind);
    console.log('LP3 · ' + kind + ' · passed');
  }
} finally {
  await browser.close();
}
