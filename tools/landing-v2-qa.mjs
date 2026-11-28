import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { MEMBER_GAME_PAGES } from './pwa-policy.mjs';

// Start `npm run dev:lp2 -- --port 4173` first. Uses synthetic data only.
const origin = 'http://localhost:4173';
const browser = await chromium.launch({ executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE });
try {
  for (const viewport of [
    { width: 1440, height: 900 },
    { width: 390, height: 844 },
    { width: 320, height: 740 },
  ]) {
    const context = await browser.newContext({ viewport, reducedMotion: 'reduce' });
    const page = await context.newPage();
    const traffic = [],
      errors = [];
    page.on('pageerror', (error) => errors.push(error.message));
    page.on('console', (msg) => {
      if (msg.type() === 'error') errors.push(msg.text());
    });
    page.on('request', (request) => traffic.push(request));
    const response = await page.goto(`${origin}/lp2`, { waitUntil: 'networkidle' });
    assert.equal(response.status(), 200);
    assert.equal(page.url(), `${origin}/lp2`);
    assert.equal(await page.locator('canvas').count(), 0);
    assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    assert.equal(await page.locator('#gallery-title').innerText(), 'Pelataran tawaf');
    for (const [name, level] of [['Mina', '04'], ['Arafah', '05'], ['Muzdalifah', '06'], ['Tawaf', '02']]) {
      const area = page.getByRole('button', { name, exact: true });
      await area.click();
      assert.equal(await area.getAttribute('aria-pressed'), 'true');
      assert.equal(await page.locator('.area-choice[aria-pressed="true"]').count(), 1);
      assert.equal(await page.locator('#gallery-level').textContent(), `Level ${level} / 12`);
      assert.equal(await page.locator('#gallery-mission').innerText(), await area.getAttribute('data-mission'));
      assert.equal(await page.locator('#gallery-title').innerText(), await area.getAttribute('data-title'));
      await page.locator('#gallery-image').evaluate((image) => image.decode());
    }
    assert(!traffic.some((req) => req.url().endsWith('.mp4')), 'Video should load on demand.');
    await page.locator('#open-trailer').click();
    await page.waitForFunction(() => document.querySelector('#game-film').currentTime > 0.2);
    assert.equal(Math.round(await page.locator('video').evaluate((film) => film.duration)), 12);
    await page.keyboard.press('Escape');
    await page.waitForFunction(() => document.querySelector('#game-film').paused);
    assert.equal(await page.locator('#trailer').isVisible(), false);
    assert.equal(await page.locator('#open-trailer').evaluate((el) => el === document.activeElement), true);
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
      await page.getByLabel('Email', { exact: true }).fill('peserta@example.invalid');
      await page.getByLabel('Nomor WhatsApp').fill('081200000000');
      await page.getByLabel('Kode kupon').fill('MAUHAJJI');
      await page.getByRole('button', { name: 'Terapkan' }).click();
      assert.equal(await page.locator('#total').innerText(), 'Rp75.000');
      await page.locator(`input[value="${method}"]`).check();
      await page.getByRole('button', { name: 'Lanjut ke simulasi' }).click();
      assert.equal(await page.locator('#magic-link').isVisible(), false);
      await page.locator('#confirm-payment').click();
      await page.locator('#verify-order').click();
      await page.getByRole('link', { name: 'Buka magic link demo' }).click();
      assert(await page.locator('#welcome').isVisible());
      await page.locator('#finish').click();
    }
    assert.deepEqual(errors, []);
    for (const request of traffic) {
      assert.equal(request.method(), 'GET');
      const url = new URL(request.url());
      assert.equal(url.origin, origin);
      assert(url.pathname === '/lp2' || url.pathname.startsWith('/lp2-media/'), url.pathname);
      assert.doesNotMatch(url.pathname, /three/i);
    }
    for (const route of ['/LP2', '/lp2/', '/landing-v2.html', '/index.html?ref=LP2']) {
      const alias = await page.goto(origin + route);
      assert.equal(alias.status(), 200);
      assert(await page.locator('#hero-title').isVisible());
    }
    for (const entry of MEMBER_GAME_PAGES) {
      const protectedPage = await context.request.head(`${origin}/${entry}`, { maxRedirects: 0 });
      assert.equal(protectedPage.status(), 303, entry);
      assert.equal(protectedPage.headers().location, '/index.html?member=required');
    }
    const affiliate = await context.request.get(`${origin}/contohmitra`, { maxRedirects: 0 });
    assert.equal(affiliate.headers().location, '/index.html?ref=CONTOHMITRA');
    await context.close();
    console.log(`LP2 ${viewport.width} × ${viewport.height}: UI, checkout, static assets and routes passed.`);
  }
} finally {
  await browser.close();
}
