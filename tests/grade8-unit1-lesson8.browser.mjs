import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import http from 'node:http';
import { createRequire } from 'node:module';
import { chromium } from 'playwright';

const require = createRequire(import.meta.url);
const root = process.cwd();
const server = http.createServer((req, res) => {
  const file = path.resolve(root, '.' + decodeURIComponent(new URL(req.url, 'http://localhost').pathname));
  if (!file.startsWith(root + path.sep) || !fs.existsSync(file) || !fs.statSync(file).isFile()) {
    res.writeHead(404); res.end(); return;
  }
  const mime = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.woff2': 'font/woff2' };
  res.writeHead(200, { 'Content-Type': mime[path.extname(file)] || 'application/octet-stream' });
  fs.createReadStream(file).pipe(res);
});
await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
const origin = `http://127.0.0.1:${server.address().port}/`;
let browser;
try {
  const pkg = require('@sparticuz/chromium');
  const dir = path.resolve(path.dirname(require.resolve('@sparticuz/chromium')), '..');
  const libs = await pkg.inflate(path.join(dir, 'bin', 'al2023.tar.br'));
  pkg.setupLambdaEnvironment(path.join(libs, 'lib'));
  browser = await chromium.launch({ headless: true, executablePath: await pkg.default.executablePath(), args: pkg.default.args });
  const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  page.on('console', message => { if (message.type() === 'error') errors.push(message.text()); });
  page.on('response', response => {
    if (response.url().startsWith(origin) && response.status() >= 400) errors.push(`${response.status()} ${response.url()}`);
  });

  const slug = 'grade8-unit1-lesson8';
  const scored = {
    'pupil-book': {
      'sb57-b': ['identity', 'concerned', 'influence', 'glamour'],
      'sb58-vocabulary': ['fashionable', 'designer', 'confidence', 'aware', 'tradition'],
      'sb58-grammar-b': ['busiest', 'taller', 'best', 'faster', 'youngest', 'older'],
      'sb61-geometry-a': ['acute', '90°', '180°', 'exactly 180°', 'an acute angle'],
      'sb61-geometry-b': ['straight angle', 'acute angle', 'obtuse angle', 'right angle'],
      'sb63-match': ['d', 'f', 'g', 'c', 'a', 'e', 'b'],
      'sb63-tf': ['False', 'True', 'False', 'True']
    },
    workbook: {
      'wb35-reading-a': ['False', 'True', 'True', 'unscored item 4'],
      'wb35-vocab-a': ['fit', 'casualties', 'effect', 'envious', 'consequences', 'ignorant'],
      'wb35-vocab-b': ['of', 'off', 'about', 'to', 'in'],
      'wb36-grammar-a': ['the fastest', 'the biggest', 'the worst', 'the most beautiful', 'the best'],
      'wb36-grammar-b': ['the cleverest', 'the highest', 'the youngest', 'the richest', 'the most boring']
    },
    vocabulary: {
      'vocab-practice': ['permeate', 'arrogant', 'envious', 'obtuse angle']
    }
  };

  let responseForms = 0;
  for (const suffix of ['pupil-book', 'workbook', 'vocabulary']) {
    await page.goto(`${origin}${slug}-${suffix}.html`);
    const ids = await page.locator('form.practice-form').evaluateAll(els => els.map(el => el.id));
    for (const id of ids) {
      const field = page.locator(`#${id} textarea`).first();
      await field.evaluate(el => { el.value = 'My saved draft'; el.dispatchEvent(new Event('input', { bubbles: true })); });
      const guidance = page.locator(`#${id} details.practice-guidance`);
      if (await guidance.count()) {
        await guidance.evaluate(el => { el.open = true; });
        assert.equal(await field.inputValue(), 'My saved draft');
      }
      await page.reload();
      assert.equal(await field.inputValue(), 'My saved draft', `${id}: persistence`);
      await field.evaluate(el => { el.value += ' edited'; el.dispatchEvent(new Event('input', { bubbles: true })); });
      assert.match(await page.locator(`#${id} [data-progress]`).innerText(), /Saved in this browser/);
      const other = ids.find(x => x !== id);
      if (other) await page.locator(`#${other} textarea`).first().evaluate(el => { el.value = 'Keep other activity'; el.dispatchEvent(new Event('input', { bubbles: true })); });
      await page.locator(`#${id} button[type=reset]`).evaluate(el => el.click());
      await page.waitForTimeout(20);
      assert.equal(await field.inputValue(), '');
      if (other) assert.equal(await page.locator(`#${other} textarea`).first().inputValue(), 'Keep other activity');
      responseForms++;
    }
    for (const [id, answers] of Object.entries(scored[suffix])) {
      const fields = page.locator(`#${id} textarea`);
      assert.equal(await fields.count(), answers.length);
      for (let i = 0; i < answers.length; i++) {
        await fields.nth(i).evaluate((el, value) => { el.value = value; el.dispatchEvent(new Event('input', { bubbles: true })); }, answers[i]);
      }
      await page.locator(`#${id} .check-practice`).evaluate(el => el.click());
      const n = await page.locator(`#${id} [data-practice-answer]`).count();
      assert.match(await page.locator(`#${id} .practice-feedback`).innerText(), new RegExp(`^${n} of ${n}`));
      await page.locator(`#${id} [data-practice-answer] textarea`).first().evaluate(el => { el.value = 'incorrect'; el.dispatchEvent(new Event('input', { bubbles: true })); });
      await page.locator(`#${id} .check-practice`).evaluate(el => el.click());
      assert.match(await page.locator(`#${id} .practice-feedback`).innerText(), new RegExp(`^${n - 1} of ${n}`));
    }
    assert.deepEqual(await page.locator('textarea').evaluateAll(els => els.filter(el => !el.labels.length).map(el => el.id)), []);
  }

  await page.goto(`${origin}${slug}-vocabulary.html`);
  const meanings = JSON.parse(fs.readFileSync(`assets/${slug}/vocabulary-audit.json`, 'utf8'));
  for (const item of meanings) assert.equal(await page.locator('td.ar').filter({ hasText: item.arabic }).count() >= 1, true, item.english);
  assert.ok(await page.locator('td.ar').evaluateAll(els => els.every(el => el.lang === 'ar' && el.dir === 'rtl' && getComputedStyle(el).direction === 'rtl')));

  for (const width of [320, 390, 768, 1366]) {
    await page.setViewportSize({ width, height: 844 });
    for (const suffix of ['', '-pupil-book', '-workbook', '-vocabulary', '-test']) {
      await page.goto(`${origin}${slug}${suffix}.html`);
      const buttons = page.locator('.content-nav-links button');
      const n = await buttons.count();
      if (suffix) assert.ok(n > 0);
      for (let i = 0; i < n; i++) {
        await buttons.nth(i).click();
        await page.locator('details.g8l8-source').evaluateAll(els => els.forEach(el => { el.open = true; }));
        assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), `${suffix} step ${i} @ ${width}`);
      }
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), `${suffix} @ ${width}`);
    }
  }

  fs.mkdirSync(`test-results/${slug}`, { recursive: true });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(`${origin}${slug}-workbook.html`);
  await page.locator('.content-nav-links button').last().click();
  await page.screenshot({ path: `test-results/${slug}/workbook-writing-mobile.png`, fullPage: true });

  await page.goto(`${origin}${slug}-test.html#teacher-gate`);
  await page.locator('#teacher-password').fill('wrong');
  await page.locator('#unlock-teacher').click();
  assert.equal(await page.locator('#answer-key').isVisible(), false);
  const keys = ['c', 'b', 'a', 'c', 'b', 'a', 'c', 'b', 'a', 'b', 'c', 'a', 'b', 'c'];
  for (let i = 0; i < 14; i++) await page.locator('.question').nth(i).locator(`input[value=${keys[i]}]`).evaluate(el => el.click());
  await page.locator('#quiz button[type=submit]').evaluate(el => el.click());
  assert.match(await page.locator('#quiz-result').innerText(), /Score: 14 \/ 14/);
  await page.reload();
  assert.match(await page.locator('#quiz-result').innerText(), /Score: 14 \/ 14/);
  await page.locator('#teacher-password').fill('somer173');
  await page.locator('#unlock-teacher').click();
  assert.equal(await page.locator('#answer-key').isVisible(), true);
  await page.locator('#close-teacher').click();
  assert.equal(await page.locator('#answer-key').isVisible(), false);
  await page.locator('#quiz button[type=reset]').evaluate(el => el.click());
  await page.waitForTimeout(30);
  await page.reload();
  assert.equal(await page.locator('#quiz input:checked').count(), 0);
  assert.equal(await page.locator('#quiz-result').innerText(), '');

  await page.addInitScript(() => { Storage.prototype.setItem = function () { throw new Error('denied'); }; });
  await page.goto(`${origin}${slug}-workbook.html`);
  await page.locator('#wb37-writing-1').evaluate(el => { el.value = 'Unsaved'; el.dispatchEvent(new Event('input', { bubbles: true })); });
  assert.match(await page.locator('#wb37-writing [data-progress]').innerText(), /storage is unavailable/);
  assert.deepEqual(errors, []);
  console.log(`PASS Lesson 8 browser: ${responseForms} response forms editing/reveal/persistence/isolated reset; all scored practice; ${meanings.length} RTL meanings; all steps at four widths; test 14/14, reload/reset, teacher gate and storage denial`);
} finally {
  await browser?.close();
  await new Promise(resolve => server.close(resolve));
}
