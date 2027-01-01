// Run after npm run build. No request leaves this synthetic browser context.
import { chromium } from 'playwright';
import assert from 'node:assert/strict';
import { mkdirSync } from 'node:fs';
import { fixture } from './member-fixtures.mjs';
const dir = 'qa-output/member-area',
  url = 'https://qa.example.test/member-area';
mkdirSync(dir, { recursive: true });
const browser = await chromium.launch({ executablePath: process.env.CHROME_BIN || '/usr/bin/chromium' });
try {
  for (const tier of ['free', 'paid', 'pending']) {
    const context = await browser.newContext({
      reducedMotion: 'reduce',
      colorScheme: tier === 'paid' ? 'dark' : 'light',
      serviceWorkers: 'block',
      permissions: ['clipboard-write', 'clipboard-read'],
    });
    const p = await context.newPage();
    p.setDefaultTimeout(3800);
    const errors = [],
      calls = [],
      resources = [];
    let respond = fixture(tier),
      failProfile = false,
      failBank = false,
      slow = false,
      long = false;
    p.on('pageerror', (e) => errors.push(e.message));
    p.on('dialog', (d) => d.accept());
    await context.route('**/*', async (route) => {
      const req = route.request(),
        u = new URL(req.url()),
        path = u.pathname;
      if (u.origin !== 'https://qa.example.test') return route.abort();
      if (path.startsWith('/api/')) {
        calls.push(path + u.search);
        const body = req.postDataJSON() || {};
        if (path === '/api/registration/logout') return route.fulfill({ json: { signedOut: true } });
        if (failProfile && path.endsWith('/member-profile') && body.version)
          return route.fulfill({ status: 409, json: { error: 'Profil sudah berubah.' } });
        if (failBank && path.endsWith('bank-save'))
          return route.fulfill({ status: 409, json: { error: 'Bank tidak valid' } });
        if (slow && path.endsWith('/affiliate')) await new Promise((r) => setTimeout(r, 550));
        const d = respond(path + u.search, body);
        if (long && d.affiliate) d.affiliate.wallet.available = 123456789012;
        if (long && d.profile) d.profile.display_name = 'Namayangpanjangsekalitanpaspasi'.repeat(2);
        if (long && d.registration) d.registration.name = 'Namayangpanjangsekalitanpaspasi'.repeat(2);
        return route.fulfill({ status: d.error ? 403 : 200, json: d });
      }
      if (path === '/') return route.fulfill({ body: 'Signed out', contentType: 'text/html' });
      resources.push(path);
      return route.fulfill({ path: path === '/member-area' ? 'dist/member-area.html' : 'dist' + path });
    });
    const screenshot = (label) => p.screenshot({ path: dir + '/' + tier + '-' + label + '.png' });
    const page = async (id) => {
      await p.evaluate((id) => (location.hash = id), id);
      await p.waitForFunction(
        () =>
          document.querySelector('main h1') && !document.querySelector('main').innerText.startsWith('Memuat'),
      );
      await p.waitForTimeout(45);
    };
    const size = async (label) => {
      const result = await p.evaluate(() => ({
        width: document.documentElement.scrollWidth,
        client: innerWidth,
        small: [...document.querySelectorAll('a,button,input,select')]
          .filter((x) => x.getClientRects().length && (x.offsetHeight < 48 || x.offsetWidth < 48))
          .map((x) => x.outerHTML.slice(0, 80)),
      }));
      assert.equal(result.width, result.client, label);
      assert.deepEqual(result.small, [], label + ' targets ' + result.small);
    };
    await p.goto(url);
    await p.locator('.balance strong').waitFor();
    const fontLoaded = await p.evaluate(async () => {
      await document.fonts.ready;
      return [...document.fonts].some((face) => face.family.includes('DM Sans') && face.status === 'loaded');
    });
    assert(fontLoaded, 'Member font did not load');
    assert.equal(await p.locator('#rate').innerText(), tier === 'paid' ? 'AUTOJUALAN 50%' : 'Affiliate 30%');
    const checkBrand = async (paid) => {
      const brand = p.locator('aside .word');
      const name = paid ? 'AUTOJUALAN' : 'Kontes 50Juta';
      assert.equal(await brand.innerText(), name);
      assert.equal(await brand.getAttribute('aria-label'), name + ' beranda');
      assert.equal(await brand.getAttribute('href'), '#home');
      assert.equal(await brand.locator('img').count(), paid ? 1 : 0);
      if (paid) assert.equal(await brand.locator('img').getAttribute('src'), '/pwa-icon-192.png');
    };
    await checkBrand(tier === 'paid');
    assert.deepEqual(await p.locator('nav span').allTextContents(), [
      'Home',
      'Kelas AI',
      'Ebook Bisnis',
      'Game',
      'Profile',
    ]);
    assert(
      !resources.some((x) => /three-|kelas-ai|library-cover|game-bonus|cityEngine|cityGameFeatures/.test(x)),
    );
    await p.keyboard.press('Tab');
    assert(await p.evaluate(() => document.activeElement.matches(':focus-visible')));
    for (const [w, h] of tier === 'pending'
      ? [[390, 844]]
      : [
          [320, 700],
          [360, 800],
          [390, 844],
          [430, 932],
          [768, 1024],
          [1024, 768],
          [1366, 768],
          [844, 390],
        ]) {
      await p.setViewportSize({ width: w, height: h });
      for (const t of ['home', 'kelas', 'ebook', 'game', 'profile']) {
        await page(t);
        await size(w + ' ' + t);
        if (t === 'home' && h >= 700 && w < 900) {
          const labelsFit = await p
            .locator('nav span')
            .evaluateAll((labels) =>
              labels.every((el) => el.clientHeight <= Math.ceil(parseFloat(getComputedStyle(el).lineHeight))),
            );
          assert(labelsFit, 'Keep bottom navigation labels on one line at ' + w);
          const bottom = await p.locator('.services').evaluate((el) => el.getBoundingClientRect().bottom);
          const navTop = await p.locator('nav').evaluate((el) => el.getBoundingClientRect().top);
          assert(bottom + 8 <= navTop, 'Home should fit above bottom navigation at ' + w);
        }
        if (t === 'kelas') assert.equal(await p.locator('.classes button').count(), 8);
        if (t === 'ebook') assert.equal(await p.locator('.books button').count(), 27);
        if (t === 'home') await checkBrand(tier === 'paid');
        if (t === 'home' || [390, 1366].includes(w)) await screenshot(t + '-' + w);
      }
    }
    await page('game');
    for (const [width, height] of [
      [320, 480],
      [320, 568],
      [360, 640],
      [375, 667],
      [390, 844],
      [430, 932],
      [480, 320],
      [568, 320],
      [667, 375],
      [844, 390],
      [915, 412],
      [768, 1024],
      [1366, 768],
    ]) {
      await p.setViewportSize({ width, height });
      await p.evaluate(
        () => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))),
      );
      await size('game ' + width);
      const bounds = await p.evaluate(() => ({
        height: document.documentElement.scrollHeight,
        last: document.querySelector('.gameActions').getBoundingClientRect().bottom,
        limit: innerWidth >= 900 ? innerHeight : document.querySelector('nav').getBoundingClientRect().top,
      }));
      assert(
        bounds.height <= height && bounds.last < bounds.limit,
        'Game needs scrolling at ' + width + 'x' + height + ' ' + JSON.stringify(bounds),
      );
      if (width === 568 || width === 360) await screenshot('game-' + width + 'x' + height);
    }
    assert(!resources.some((x) => /three-|cityEngine|cityGameFeatures|district-/.test(x)));
    await p.setViewportSize({ width: 390, height: 844 });
    if (tier !== 'paid') {
      for (const [t, selector] of [
        ['home', '[data-action=whatsapp]'],
        ['kelas', '.classes button'],
        ['ebook', '.books button'],
        ['game', '.game button'],
      ]) {
        await page(t);
        await p.locator(selector).first().click();
        await p.locator('dialog[open] .ajUpgradeCta').waitFor();
        if (t === 'home') await screenshot('locked');
        await p.keyboard.press('Escape');
        await p.locator('dialog[open]').waitFor({ state: 'hidden' });
      }
      assert(!calls.some((x) => /threads|member-lesson|library-download/.test(x)));
    } else {
      await page('home');
      await p.locator('[data-action=threads]').click();
      await p.locator('.autojualanContent').waitFor();
      await p.getByRole('button', { name: 'Aktifkan Autojualan' }).waitFor();
      await screenshot('threads');
      await p.keyboard.press('Escape');
      assert(!calls.some((x) => x.includes('threads') && !x.endsWith('status')));
    }
    await page('home');
    assert.deepEqual(await p.locator('.quick a').allTextContents(), ['Link Affiliasi', 'Jaringan', 'Komisi']);
    assert.equal(await p.locator('.quick > *').count(), 3);
    assert.doesNotMatch(await p.locator('main').innerText(), /Cairkan|Atur kode|Salin link/i);
    await p.getByRole('link', { name: 'Link Affiliasi', exact: true }).click();
    await p.getByRole('heading', { name: 'Link Affiliasi' }).waitFor();
    await p.getByRole('button', { name: 'Salin link', exact: true }).click();
    await p.locator('#toast').waitFor();
    assert.equal(
      await p.evaluate(() => navigator.clipboard.readText()),
      'https://autojualan.biz.id/rina-demo',
    );
    const invite = p.getByRole('button', { name: 'Salin link Kontes 50 Juta' });
    assert.equal(await invite.count(), tier === 'paid' ? 1 : 0);
    if (tier === 'paid') {
      await invite.click();
      await p.waitForFunction(
        async () => (await navigator.clipboard.readText()) === 'https://autojualan.biz.id/50juta/RINA-DEMO',
      );
    }
    await p.getByRole('link', { name: 'Kembali ke HOME' }).click();
    await p.getByRole('link', { name: 'Komisi', exact: true }).click();
    await p.getByRole('link', { name: 'Cairkan komisi' }).click();
    await p.getByRole('heading', { name: 'Pencairan', exact: true }).waitFor();
    if (tier === 'paid') {
      await p.getByRole('button', { name: 'Tarik semua saldo' }).click();
      assert.equal(await p.locator('input[name=amount]').inputValue(), '225000');
    } else {
      await p.getByText(/Verifikasi identitas ke admin/).waitFor();
    }
    await page('jaringan');
    await p.locator('.drRow').first().waitFor();
    await p.locator('.drFilter').selectOption('waiting');
    assert.equal(await p.locator('.drRow').count(), 1);
    await p.locator('.drSearch').fill('Dita');
    assert.equal(await p.locator('.drRow').count(), 0);
    for (const id of ['cara', 'income', 'promosi', 'tugas']) {
      await p.goto(url + '?view=' + id);
      await p.locator('.balance strong').waitFor();
      assert.equal(p.url(), url);
      await page(id);
      assert.equal(await p.locator('.services .row').count(), 4);
      assert.doesNotMatch(await p.locator('main').innerText(), /Cara Kerja|Passive Income/i);
    }
    for (const id of ['komisi', 'rekening', 'cairkan', 'notifikasi', 'link', 'jaringan']) {
      await page(id);
      await size(id);
      if (tier !== 'pending') await screenshot(id);
      if (id === 'link') {
        const inputSize = await p
          .locator('input[name=code]')
          .first()
          .evaluate((el) => getComputedStyle(el).fontSize);
        assert.equal(inputSize, '16px');
        await p.locator('#samples summary').click();
        const example = await p.locator('#samples p').first().innerText();
        assert.match(example, /autojualan\.biz\.id\/rina-demo/);
        await p.locator('#samples button').first().click();
        await p.locator('#toast').waitFor();
        assert.equal(await p.evaluate(() => navigator.clipboard.readText()), example);
      }
      if (id === 'cairkan') assert.equal(await p.locator('form').count(), tier === 'paid' ? 1 : 0);
    }
    await page('rekening');
    await p.locator('[name=bank]').fill('Bank Uji');
    await p.locator('[name=holder]').fill('Rina');
    await p.locator('[name=account]').fill('1234567890');
    failBank = true;
    await p.locator('form button').click();
    await p.getByText('Bank tidak valid').waitFor();
    assert.equal(await p.locator('[name=account]').inputValue(), '1234567890');
    failBank = false;
    await p.locator('form button').click();
    await p.getByText('Rekening tersimpan.', { exact: true }).first().waitFor();
    assert(!(await p.locator('main').innerText()).includes('1234567890'));
    await page('home');
    await p.locator('nav a[href="#game"]').click();
    await p.locator('.game').waitFor();
    await p.goBack();
    await p.locator('.balance strong').waitFor();
    await page('profile');
    await p.locator('.editProfile').click();
    const editor = p.locator('.profileForm');
    await screenshot('edit-profile');
    await editor.locator('[name=display_name]').fill('Dina Putri');
    await editor.locator('[name=city]').fill('Solo');
    await editor.locator('[name=contact_phone]').fill('0812 3456 7890');
    await editor.locator('[name=contact_email]').fill('dina@example.test');
    failProfile = true;
    await editor.locator('button').click();
    await editor.getByRole('alert').waitFor();
    assert.equal(await editor.locator('[name=city]').inputValue(), 'Solo');
    failProfile = false;
    await editor.locator('button').click();
    await p.getByText('Profil tersimpan.').waitFor();
    await p.reload();
    await p.getByText('Halo, Dina!').waitFor();
    await p.locator('.editProfile').click();
    assert.equal(await editor.locator('[name=contact_phone]').inputValue(), '081234567890');
    assert.equal(await editor.locator('[name=contact_email]').inputValue(), 'dina@example.test');
    assert.equal(await editor.locator('[name=city]').inputValue(), 'Solo');
    await p.keyboard.press('Escape');
    await p.locator('[data-action=identity]').click();
    await p.getByText('Rina Putri', { exact: true }).waitFor();
    await p.keyboard.press('Escape');
    await page('home');
    await p.setViewportSize({ width: 320, height: 720 });
    slow = true;
    long = true;
    await p.reload({ waitUntil: 'domcontentloaded' });
    await p.getByText('Memuat saldo komisi…').waitFor();
    assert(!(await p.locator('main').innerText()).includes('Rp0'));
    await p.locator('.balance strong').waitFor();
    slow = false;
    await p.addStyleTag({ content: ':root{font-size:200%!important}' });
    for (const id of ['home', 'ebook', 'kelas', 'game', 'profile', 'rekening']) {
      await page(id);
      await size('large ' + id);
      if (id === 'home') await screenshot('large');
    }
    if (tier === 'pending') {
      respond = fixture('paid');
      long = false;
      await p.reload();
      await p.locator('#rate').getByText('AUTOJUALAN 50%').waitFor();
      await page('home');
      assert.equal(await p.locator('#rate').innerText(), 'AUTOJUALAN 50%');
      await checkBrand(true);
    }
    await page('profile');
    await p.locator('.memberLogout').click();
    await p.waitForURL('https://qa.example.test/');
    assert(calls.includes('/api/registration/logout'));
    assert.deepEqual(errors, []);
    console.log(tier, 'passed', calls.length, 'simulated calls');
    await context.close();
  }
} finally {
  await browser.close();
}
