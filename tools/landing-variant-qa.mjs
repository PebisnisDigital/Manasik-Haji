import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import path from 'node:path';
import { chromium } from 'playwright';

const version = Number(process.env.LP_QA_VARIANT ?? 3);
const routePath = '/lp' + version;
const upperPath = routePath.toUpperCase();
const base = process.env.LP_QA_URL ?? process.env.LP3_QA_URL ?? 'http://127.0.0.1:' + (4180 + version);
const output = process.env.LP_QA_OUTPUT ?? process.env.LP3_QA_OUTPUT ?? 'qa-output/lp' + version;
await mkdir(output, { recursive: true });
const browser = await chromium.launch({
  executablePath: process.env.LP_QA_CHROMIUM || process.env.LP3_QA_CHROMIUM || undefined,
  args: ['--no-sandbox'],
});
const variants = [
  ['desktop', 1440, 900], ['tablet', 768, 1024],
  ['mobile', 390, 844], ['mobile-sempit', 320, 720], ['mobile-360', 360, 800],
];
const sections = [
  'beranda', 'problem', 'bahaya', 'solusi', 'kendala', 'tentang', 'game', 'oleh-oleh',
  'affiliate', 'autojualan', 'untuk-siapa', 'cara-main', 'harga', 'faq', 'mulai',
];

async function verifyLayout(name, width, height) {
  const context = await browser.newContext({
    viewport: { width, height },
    isMobile: width < 620,
    hasTouch: width < 620,
    serviceWorkers: 'block',
    reducedMotion: 'reduce',
  });
  try {
    const page = await context.newPage();
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    page.on('console', message => {
      if (message.type() === 'error') errors.push(message.text());
    });
    page.on('response', response => {
      if (response.status() >= 400) errors.push(response.status() + ' ' + response.url());
    });
    const response = await page.goto(base + routePath, { waitUntil: 'networkidle' });
    assert.equal(response?.status(), 200);
    assert.match(response.headers()['x-robots-tag'] ?? '', /noindex/);
    assert.equal(await page.locator('h1').count(), 1);
    assert.deepEqual(await page.locator('main section[id]').evaluateAll(nodes => nodes.map(node => node.id)), sections);
    await page.waitForFunction(() => document.querySelector('.offer-prices strong').textContent === 'Rp150.000');
    const startBytes = await page.evaluate(() =>
      [performance.getEntriesByType('navigation')[0], ...performance.getEntriesByType('resource')]
        .filter(Boolean).reduce((n, entry) => n + entry.transferSize, 0));
    assert(startBytes > 0 && startBytes <= 1_000_000, name + ' initial transfer ' + startBytes);
    await page.evaluate(async () => {
      await document.fonts.ready;
      for (const image of document.images) image.loading = 'eager';
      await Promise.all([...document.images].map(image => image.decode().catch(() => {})));
    });
    assert.equal(await page.evaluate(() => [...document.images].filter(img => !img.naturalWidth).map(img => img.src).join(', ')), '');
    assert(await page.evaluate(() => document.documentElement.scrollWidth === innerWidth), name + ' main document overflow');
    assert(await page.locator('.sticky-actions .btn').evaluateAll(buttons => buttons.every(button => button.offsetHeight >= 44 && button.offsetWidth >= 44)));
    assert.equal(await page.evaluate(() => document.querySelector('canvas')), null);
    if (version === 4) {
      const backgrounds = await page.locator('.hero-art img, .scene-photo').evaluateAll(images =>
        images.map(image => ({
          url: image.currentSrc,
          fit: getComputedStyle(image).objectFit,
          height: image.getBoundingClientRect().height,
        })));
      assert.equal(backgrounds.length, 14);
      assert(new Set(backgrounds.map(image => image.url)).size >= 8, 'varied gameplay backgrounds');
      assert(backgrounds.every(image => image.fit === 'cover' && image.height >= 225), 'visible landscape layers');
      const heroName = width <= 620 ? '/lp4-media/loket-mobile.webp' : '/lp4-media/loket.webp';
      assert(backgrounds[0].url.endsWith(heroName), 'viewport-specific hero');
    }
    await page.screenshot({ path: path.join(output, name + '.jpg'), fullPage: true, type: 'jpeg', quality: 86 });
    if (name === 'desktop' || name === 'mobile') {
      await page.screenshot({ path: path.join(output, name + '-above-fold.jpg'), type: 'jpeg', quality: 90 });
    }

    const gallery = page.locator('#level-gallery');
    assert.equal(await gallery.locator('li').count(), 12);
    await page.getByRole('button', { name: 'Level berikutnya' }).click();
    assert(await gallery.evaluate(node => node.scrollLeft > 0));
    await page.getByRole('button', { name: 'Level sebelumnya' }).click();
    assert(await gallery.evaluate(node => node.scrollLeft < 2));
    await page.getByRole('button', { name: 'Level berikutnya' }).focus();
    await page.keyboard.press('Tab');
    assert.equal(await page.evaluate(() => document.activeElement.id), 'level-gallery');
    assert.equal(await gallery.evaluate(node => getComputedStyle(node).outlineStyle), 'solid');

    const collection = page.locator('#koleksi');
    const categories = collection.locator('summary');
    assert.equal(await categories.count(), 5);
    for (const category of await categories.all()) await category.click();
    assert.equal(await collection.locator('details[open] li:visible').count(), 23);
    assert.equal(await collection.locator('details[open] .coming:visible').count(), 12);
    await page.getByText('Semua 15 alasan jadi affiliate', { exact: true }).click();
    assert.equal(await page.locator('.reasons li:visible').count(), 15);
    await page.locator('#commission-base').fill('200000');
    await page.locator('#commission-rate').fill('25');
    assert.deepEqual(await page.locator('[data-sales]').allTextContents(), ['Rp50.000','Rp250.000','Rp500.000','Rp1.000.000']);
    await page.locator('#commission-rate').fill('105');
    assert.deepEqual(await page.locator('[data-sales]').allTextContents(), ['—','—','—','—']);
    await page.locator('#faq summary').first().focus();
    await page.keyboard.press('Enter');
    assert.equal(await page.locator('#faq details[open]').count(), 1);
    assert(await page.evaluate(() => matchMedia('(prefers-reduced-motion: reduce)').matches));
    assert(await page.evaluate(() => document.documentElement.scrollWidth === innerWidth), name + ' expanded document overflow');
    assert.deepEqual(errors, [], name + ' console/network errors');
    console.log(width + '×' + height + ' · ' + startBytes + ' bytes initial transfer · layouts and interactive sections passed');
  } finally {
    await context.close();
  }
}

async function verifyCheckout() {
  const context = await browser.newContext({ serviceWorkers: 'block' });
  try {
    const page = await context.newPage();
    const quoteRequests = [];
    page.on('request', request => {
      if (request.url().endsWith('/api/registration/coupon')) quoteRequests.push(request.postDataJSON());
    });
    await page.goto(base + upperPath + '/?ref=MITRA-DEMO');
    assert.equal(new URL(page.url()).pathname, upperPath);
    assert.equal(new URL(page.url()).searchParams.get('ref'), 'MITRA-DEMO');
    await page.waitForFunction(() => document.querySelector('.offer-prices strong').textContent === 'Rp150.000');
    assert.deepEqual(quoteRequests[0], { reward_ref: 'MITRA-DEMO' });

    await page.locator('[data-checkout]').first().click();
    await page.locator('#order-form').waitFor();
    assert.equal(await page.locator('#total').textContent(), 'Rp150.000');
    assert.equal(await page.locator('#method option').count(), 2);
    if (version === 3) await page.locator('.coupon-options summary').click();
    await page.locator('#coupon').fill('INVALID');
    await page.locator('#apply-coupon').click();
    await page.waitForFunction(() => document.querySelector('#checkout-status').textContent.includes('kupon demo') || document.querySelector('#checkout-status').textContent.includes('Kupon demo'));
    await page.locator('#coupon').fill('DEMO10');
    await page.locator('#apply-coupon').click();
    await page.waitForFunction(() => document.querySelector('#total').textContent === 'Rp270.000');
    await page.locator('#method').selectOption('qris');
    assert.equal(await page.locator('#method').inputValue(), 'qris');
    await page.locator('#full-name').fill('Peserta Uji');
    await page.locator('#email').fill('peserta@example.invalid');
    await page.locator('#whatsapp').fill('081200000000');
    await page.getByRole('button', { name: 'Lanjut ke pembayaran' }).click();
    await page.waitForFunction(() => document.querySelector('#checkout-status').textContent.includes('Ini preview desain.'));
    assert.equal(await page.locator('#invoice').isVisible(), false);
    await page.keyboard.press('Escape');
    assert.equal(await page.locator('#checkout').isVisible(), false);
    await page.locator('#open-member-login').click();
    await page.locator('#member-name').fill('Peserta Uji');
    await page.locator('#member-email').fill('peserta@example.invalid');
    await page.locator('#member-phone').fill('081200000000');
    await page.locator('#member-submit').click();
    await page.locator('#member-link-area').waitFor();
    assert.match(await page.locator('#member-login-status').textContent(), /belum dapat diverifikasi/);
    assert.equal(await page.locator('#member-register').isVisible(), true);
    await page.locator('#close-member-login').click();

    await page.route('**/api/registration/coupon', route => route.fulfill({ status: 400, json: { error: 'No promotion fixture' } }));
    await page.goto(base + routePath, { waitUntil: 'networkidle' });
    assert.equal(await page.locator('.offer-prices strong').textContent(), 'Rp300.000');
    assert.equal(await page.locator('.discount').isVisible(), false);

    await page.route('**/api/registration', route => route.fulfill({ status: 503, json: { error: 'Harga belum tersedia.' } }));
    await page.reload({ waitUntil: 'networkidle' });
    assert.equal(await page.locator('.offer-prices strong').textContent(), '—');
    await page.locator('[data-checkout]').first().click();
    await page.locator('#retry-settings').waitFor();
    assert.equal(await page.locator('#order-form').isVisible(), false);
    assert.equal(await page.locator('#checkout-status').textContent(), 'Harga belum tersedia.');
    console.log('Referral, active/no promo, failure/retry, coupon totals, methods, member lookup, and disabled real payment passed');
  } finally {
    await context.close();
  }
}

try {
  for (const alias of [routePath, upperPath, routePath + '/', '/landing-v' + version + '.html']) {
    const response = await fetch(base + alias + '?ref=MITRA-DEMO');
    assert.equal(response.status, 200, alias);
    assert.match(await response.text(), /Jelajahi 12 level manasik 3D/);
    assert.equal(new URL(response.url).searchParams.get('ref'), 'MITRA-DEMO');
  }
  const otherVersion = version === 4 ? 3 : 4;
  const other = await fetch(base + '/lp' + otherVersion);
  if (process.env.LP_QA_SHARED === '1') {
    assert.equal(other.status, 200);
    assert.match(await other.text(), /Jelajahi 12 level manasik 3D/);
  } else {
    assert.equal(other.status, 404, 'other design on isolated preview');
  }
  for (const route of ['/lp2', '/district.html', '/bankkonten', '/api/threads']) {
    assert.equal((await fetch(base + route)).status, 404, route + ' on isolated preview');
  }
  for (const [name, width, height] of variants) await verifyLayout(name, width, height);
  await verifyCheckout();
} finally {
  await browser.close();
}
