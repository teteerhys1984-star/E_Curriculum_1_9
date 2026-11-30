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

  const scored = {
    'pupil-book': {
      'sb42-match': ['c', 'd', 'a', 'e', 'b'],
      'sb41-adverbs': ['brilliantly', 'certainly', 'humbly', 'successfully'],
      'sb47-choose': ['a', 'b', 'c', 'c']
    },
    workbook: {
      'wb25-write': ['Why', 'Who', 'When', 'What', 'Where'],
      'wb27-match': ['b', 'd', 'c', 'a'],
      'wb28-choose': ['are going to attend', 'have you known', 'doesn’t eat', 'haven’t finished']
    },
    vocabulary: {
      'vocab-practice': ['convenient', 'unique', 'trade', 'worldwide', 'message']
    }
  };

  for (const [suffix, forms] of Object.entries(scored)) {
    await page.goto(`${origin}grade8-unit1-lesson6-${suffix}.html`);
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), `${suffix} overflow`);
    for (const [id, answers] of Object.entries(forms)) {
      const controls = page.locator(`#${id} input[name], #${id} select[name], #${id} textarea[name]`);
      assert.equal(await controls.count(), answers.length, id);
      const unlabeled = await controls.evaluateAll(els => els.filter(el => !el.labels?.length && !el.getAttribute('aria-label')).map(el => el.id));
      assert.deepEqual(unlabeled, [], `${id} unlabeled`);
      for (let i = 0; i < answers.length; i++) {
        await controls.nth(i).evaluate((el, value) => {
          el.value = value;
          el.dispatchEvent(new Event('input', { bubbles: true }));
          el.dispatchEvent(new Event('change', { bubbles: true }));
        }, answers[i]);
      }
      await page.locator(`#${id} .check-practice`).evaluate(el => el.click());
      assert.match(await page.locator(`#${id} .practice-feedback`).innerText(), new RegExp(`^${answers.length} of ${answers.length}`), id);
      await page.reload();
      assert.equal(await controls.first().inputValue(), answers[0], `${id} restored`);
      await page.locator(`#${id} button[type=reset]`).evaluate(el => el.click());
      await page.waitForTimeout(30);
      assert.equal(await controls.first().inputValue(), '', `${id} reset`);
    }
  }

  await page.goto(`${origin}grade8-unit1-lesson6-pupil-book.html`);
  assert.equal(await page.locator('#sb43-listen .check-practice').count(), 0);
  await page.locator('#sb43-writing-1').evaluate(el => { el.value = 'My biography draft'; el.dispatchEvent(new Event('input', { bubbles: true })); });
  const model = page.locator('#sb43-writing details[data-writing-kind="open"]');
  await model.locator('summary').evaluate(el => el.click());
  assert.match(await model.innerText(), /Mark Eliot Zuckerberg/);
  assert.doesNotMatch(await model.innerText(), /Teacher guidance|answer key/i);
  assert.equal(await page.locator('#sb43-writing-1').inputValue(), 'My biography draft');
  await page.locator('#sb43-writing button[type=reset]').evaluate(el => el.click());
  await page.waitForTimeout(30);
  assert.equal(await page.locator('#sb43-writing-1').inputValue(), '');
  assert.equal(await page.locator('#sb42-match-1').inputValue(), '', 'reset stays inside one activity');

  const audit = JSON.parse(fs.readFileSync(path.join(root, 'assets/grade8-unit1-lesson6/vocabulary-audit.json'), 'utf8'));
  await page.goto(`${origin}grade8-unit1-lesson6-vocabulary.html`);
  const rendered = await page.locator('table tbody tr').evaluateAll(rows => rows.map(row => ({
    english: row.cells[0].textContent.trim(),
    arabic: row.cells[1].textContent.trim(),
    dir: row.cells[1].getAttribute('dir'),
    lang: row.cells[1].getAttribute('lang')
  })));
  assert.equal(rendered.length, audit.length);
  for (const item of audit) {
    assert.ok(rendered.some(row => row.english === item.english && row.arabic === item.arabic && row.dir === 'rtl' && row.lang === 'ar'), item.english);
  }

  for (const width of [320, 768, 1366]) {
    await page.setViewportSize({ width, height: 844 });
    for (const suffix of ['', '-pupil-book', '-workbook', '-vocabulary', '-test']) {
      await page.goto(`${origin}grade8-unit1-lesson6${suffix}.html`);
      const buttons = page.locator('.content-nav-links button');
      const count = await buttons.count();
      for (let i = 0; i < count; i++) {
        await buttons.nth(i).click();
        assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), `${suffix} step ${i + 1} width ${width}`);
      }
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), `${suffix} width ${width}`);
    }
  }

  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(`${origin}grade8-unit1-lesson6-test.html`);
  assert.equal(await page.locator('#answer-key').isVisible(), false);
  await page.locator('#teacher-password').fill('wrong');
  await page.locator('#unlock-teacher').click();
  assert.equal(await page.locator('#answer-key').isVisible(), false);
  const keys = ['a', 'b', 'c', 'b', 'a', 'b', 'b', 'c', 'b', 'a', 'a', 'b', 'a', 'c'];
  for (let i = 1; i <= 14; i++) {
    await page.locator('.question').nth(i - 1).locator(`input[value="${keys[i - 1]}"]`).evaluate(el => el.click());
  }
  await page.locator('#quiz button[type=submit]').evaluate(el => el.click());
  assert.match(await page.locator('#quiz-result').innerText(), /Score: 14 \/ 14/);
  await page.reload();
  assert.match(await page.locator('#quiz-result').innerText(), /Score: 14 \/ 14/);
  await page.locator('#teacher-password').fill('somer173');
  await page.locator('#unlock-teacher').click();
  assert.equal(await page.locator('#answer-key').isVisible(), true);
  await page.locator('#close-teacher').click();
  assert.equal(await page.locator('#answer-key').isVisible(), false);
  assert.deepEqual(errors, []);
  console.log('PASS Grade 8 Lesson 6 browser: scored forms, writing sample, vocabulary RTL, viewports, 14/14 test and teacher gate');
} finally {
  await browser?.close();
  await new Promise(resolve => server.close(resolve));
}
