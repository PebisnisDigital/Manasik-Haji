import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { MEMBER_GAME_PAGES } from './pwa-policy.mjs';

// Start `npm run dev:lp2 -- --port 4173` first. Uses synthetic data only.
const origin = process.env.LP2_QA_ORIGIN || 'http://localhost:4173';
const browser = await chromium.launch({
  executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE,
});
try {
  for (const viewport of [
    { width: 1440, height: 900 },
    { width: 390, height: 844 },
    { width: 320, height: 740 },
  ]) {
    const context = await browser.newContext({
      viewport,
      reducedMotion: 'reduce',
    });
    const page = await context.newPage();
    const traffic = [],
      errors = [];
    page.on('pageerror', (error) => errors.push(error.message));
    page.on('console', (msg) => {
      if (msg.type() === 'error') errors.push(msg.text());
    });
    page.on('request', (request) => traffic.push(request));
    // Stateful fixtures keep all payment and identity requests inside this browser test.
    const ticket = {
      amount: 500000,
      enabled: true,
      manual_enabled: true,
      qris_enabled: true,
      qris_test: false,
      bank: 'Bank Uji',
      account: 'DEMO',
      holder: 'Peserta Uji',
      bank_options: [{ id: 'primary', bank: 'Bank Uji' }],
    };
    let registration = null,
      qris = null;
    await page.route('**/api/registration**', async (route) => {
      const req = route.request(),
        op = new URL(req.url()).pathname.split('/')[3] || '',
        body = req.postDataJSON();
      const data = { ticket, registration, qris };
      if (op === 'coupon')
        data.coupon = { code: 'MAUHAJJI', discount: 425000, amount: 75000 };
      else if (op === 'lookup') data.lookup = registration ? 'verified' : 'new';
      else if (!op && req.method() === 'POST') {
        assert.equal(body.expected_amount, 75000);
        assert.equal(body.coupon, 'MAUHAJJI');
        assert.equal(body.consent, true);
        registration = {
          ...body,
          id: 'HJ-000000000001',
          amount: 75000,
          status: 'pending',
          payment_method: body.method,
        };
      } else if (op === 'report') {
        assert.equal(registration.payment_method, 'transfer');
        registration.status = 'reported';
      } else if (op === 'qris-create')
        qris = {
          status: 'pending',
          is_test: false,
          amount: 75000,
          total_amount: 75000,
        };
      else if (op === 'qris-check') registration.status = 'approved';
      else if (op === 'magic-link') {
        assert.equal(registration.status, 'approved');
        data.href = origin + '/index.html?access=1#token=' + 'a'.repeat(64);
      }
      await route.fulfill({ json: { ...data, registration, qris } });
    });
    const response = await page.goto(`${origin}/lp2`, {
      waitUntil: 'networkidle',
    });
    assert.equal(response.status(), 200);
    assert.equal(page.url(), `${origin}/lp2`);
    assert.equal(await page.locator('canvas').count(), 0);
    assert(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    );
    assert.equal(
      await page.locator('#gallery-title').innerText(),
      'Pelataran tawaf',
    );
    for (const [name, level] of [
      ['Mina', '04'],
      ['Arafah', '05'],
      ['Muzdalifah', '06'],
      ['Tawaf', '02'],
    ]) {
      const area = page.getByRole('button', { name, exact: true });
      await area.click();
      assert.equal(await area.getAttribute('aria-pressed'), 'true');
      assert.equal(
        await page.locator('.area-choice[aria-pressed="true"]').count(),
        1,
      );
      assert.equal(
        await page.locator('#gallery-level').textContent(),
        `Level ${level} / 12`,
      );
      assert.equal(
        await page.locator('#gallery-mission').innerText(),
        await area.getAttribute('data-mission'),
      );
      assert.equal(
        await page.locator('#gallery-title').innerText(),
        await area.getAttribute('data-title'),
      );
      await page.locator('#gallery-image').evaluate((image) => image.decode());
    }
    assert(
      !traffic.some((req) => req.url().endsWith('.mp4')),
      'Video should load on demand.',
    );
    await page.locator('#open-trailer').click();
    await page.waitForFunction(
      () => document.querySelector('#game-film').currentTime > 0.2,
    );
    assert.equal(
      Math.round(await page.locator('video').evaluate((film) => film.duration)),
      12,
    );
    await page.keyboard.press('Escape');
    await page.waitForFunction(
      () => document.querySelector('#game-film').paused,
    );
    assert.equal(await page.locator('#trailer').isVisible(), false);
    assert.equal(
      await page
        .locator('#open-trailer')
        .evaluate((el) => el === document.activeElement),
      true,
    );
    await page.getByRole('link', { name: 'Jelajahi 12 level' }).click();
    await page.locator('.chapter summary').nth(1).click();
    assert.equal(await page.locator('.chapter li').count(), 12);
    if (viewport.width < 640) {
      await page
        .locator('.chapter')
        .nth(1)
        .evaluate((el) => el.scrollIntoView({ block: 'start' }));
      await page.locator('#sticky button').click();
      await page.keyboard.press('Escape');
    }
    await page.locator('.nav-cta').click();
    for (const method of ['qris', 'transfer']) {
      await page.locator('#harga [data-checkout]').click();
      await page.getByLabel('Nama lengkap').fill('Peserta Contoh');
      await page
        .getByLabel('Email', { exact: true })
        .fill('peserta@example.invalid');
      await page.getByLabel('Nomor WhatsApp').fill('081200000000');
      await page.getByLabel('Kode kupon').fill('MAUHAJJI');
      await page.getByRole('button', { name: 'Terapkan' }).click();
      await page.locator('#total').filter({hasText:'Rp75.000'}).waitFor();
      await page
        .locator('#method')
        .selectOption(method === 'qris' ? 'qris' : 'bank:primary');
      await page.getByRole('button', { name: 'Lanjut ke pembayaran' }).click();
      assert.equal(
        await page.getByRole('link', { name: 'Buka akses member' }).count(),
        0,
      );
      if (method === 'qris')
        await page.getByRole('button', { name: 'Periksa status QRIS' }).click();
      else {
        await page.getByLabel('Referensi transfer').fill('DEMO-123');
        await page.getByRole('button', { name: 'Saya sudah transfer' }).click();
        await page
          .getByText('Transfer sudah dilaporkan.', { exact: false })
          .waitFor();
        assert.equal(
          await page
            .getByRole('button', { name: 'Tampilkan magic link' })
            .count(),
          0,
        );
        registration.status = 'approved'; // Separate administrator action in the fixture.
        await page
          .getByRole('button', { name: 'Periksa status pembayaran' })
          .click();
      }
      await page.getByRole('button', { name: 'Tampilkan magic link' }).click();
      await page.getByRole('link', { name: 'Buka akses member' }).waitFor();
      await page.locator('#close-checkout').click();
      registration = qris = null;
    }
    assert.deepEqual(errors, []);
    for (const request of traffic) {
      const url = new URL(request.url());
      assert.equal(url.origin, origin);
      if (!url.pathname.startsWith('/api/registration'))
        assert.equal(request.method(), 'GET');
      assert.doesNotMatch(url.pathname, /three/i);
    }
    for (const route of [
      '/LP2',
      '/lp2/',
      '/landing-v2.html',
      '/index.html?ref=LP2',
    ]) {
      const alias = await page.goto(origin + route);
      assert.equal(alias.status(), 200);
      assert(await page.locator('#hero-title').isVisible());
    }
    for (const entry of MEMBER_GAME_PAGES) {
      const protectedPage = await context.request.head(`${origin}/${entry}`, {
        maxRedirects: 0,
      });
      assert.equal(protectedPage.status(), 303, entry);
      assert.equal(
        protectedPage.headers().location,
        '/index.html?member=required',
      );
    }
    const affiliate = await context.request.get(`${origin}/contohmitra`, {
      maxRedirects: 0,
    });
    assert.equal(affiliate.headers().location, '/index.html?ref=CONTOHMITRA');
    await context.close();
    console.log(
      `LP2 ${viewport.width} × ${viewport.height}: UI, checkout, static assets and routes passed.`,
    );
  }
} finally {
  await browser.close();
}
