import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { createHash } from 'node:crypto';

const base = 'assets/grade8-unit1-lesson6';
const entries = JSON.parse(readFileSync(`${base}/source-manifest.json`, 'utf8'));
assert.equal(entries.length, 17);
const checksums = [];
for (const [index, entry] of entries.entries()) {
  const n = index + 1;
  const student = n <= 9;
  const page = student ? 39 + n : 12 + n;
  const file = `${base}/source/${student ? 'student-book' : 'workbook'}-page-${page}.png`;
  assert.equal(entry.upload, `image-${n}.png`);
  assert.equal(entry.book, student ? 'Student’s Book' : 'Workbook');
  assert.equal(entry.page, page);
  assert.equal(entry.file, file);
  const data = readFileSync(file);
  assert.equal(data.subarray(0, 8).toString('hex'), '89504e470d0a1a0a');
  assert.equal(data.readUInt32BE(16), entry.width);
  assert.equal(data.readUInt32BE(20), entry.height);
  assert.equal(data.length, entry.bytes);
  const hash = createHash('sha256').update(data).digest('hex');
  assert.equal(entry.sha256, hash);
  checksums.push(`${hash}  ${file}`);
}
assert.equal(readFileSync(`${base}/source-sha256.txt`, 'utf8'), checksums.join('\n') + '\n');
assert.deepEqual(readdirSync(`${base}/source`).sort(), entries.map(e => e.file.split('/').at(-1)).sort());

const sb = readFileSync('grade8-unit1-lesson6-pupil-book.html', 'utf8');
const wb = readFileSync('grade8-unit1-lesson6-workbook.html', 'utf8');
const vocab = readFileSync('grade8-unit1-lesson6-vocabulary.html', 'utf8');
const test = readFileSync('grade8-unit1-lesson6-test.html', 'utf8');
const hub = readFileSync('grade8-unit1-lesson6.html', 'utf8');

for (const n of [1, 2, 3, 4, 5, 6, 7, 8, 9]) {
  assert.ok(sb.includes(`student-book-page-${39 + n}.png`), `Student’s Book missing image ${n}`);
  assert.ok(!wb.includes(`student-book-page-${39 + n}.png`), `Workbook must not use Student’s Book image ${n}`);
}
for (const n of [10, 11, 12, 13, 14, 15, 16, 17]) {
  assert.ok(wb.includes(`workbook-page-${12 + n}.png`), `Workbook missing image ${n}`);
  assert.ok(!sb.includes(`workbook-page-${12 + n}.png`), `Student’s Book must not use Workbook image ${n}`);
}

for (const phrase of [
  'Dreams can come true',
  'Vocabulary: related to journeys',
  'Buy now with one click',
  'brothers2 / sisters2/',
  '2010,Time',
  'JEP F EVX JPJB SBJN QB QNE?',
  'As soon asI heard',
  'actress,so',
  'Welcome to Camp Lomond'
]) assert.ok(sb.includes(phrase), `Student’s Book missing printed phrase: ${phrase}`);

for (const phrase of [
  'Messenger is used to be',
  'set flight',
  'sentence.The subject must be a thing.',
  'were  you late',
  'you  buy'
]) assert.ok(wb.includes(phrase), `Workbook missing printed phrase: ${phrase}`);

for (const id of ['sb43-listen', 'wb25-listen', 'wb29-listen']) {
  const html = id.startsWith('sb') ? sb : wb;
  const chunk = html.slice(html.indexOf(`id="${id}"`), html.indexOf('</form>', html.indexOf(`id="${id}"`)));
  assert.ok(!chunk.includes('check-practice'), `${id} must not be scored`);
  assert.ok(!chunk.includes('data-practice-answer'), `${id} must not publish a listening answer`);
}
assert.ok(sb.includes('MAY L AND MYMO COME TO TEA?'));
assert.ok(sb.includes('No intended message has been invented') || sb.includes('no intended message'));
assert.ok(wb.includes('does not give a calendar date') || wb.includes('Do not add one'));

assert.equal((test.match(/class="question"/g) || []).length, 14);
assert.ok(test.includes('id="teacher-gate"'));
assert.ok(test.indexOf('</form>') < test.indexOf('id="teacher-gate"'));
for (const copied of ['Jeff Bezos', 'Sally Henshaw', 'Zuckerberg', 'Águeda', 'Julie thinks', 'Loch Lomond', 'Amazon’s business']) {
  assert.ok(!test.includes(copied), `Lesson Test copies textbook material: ${copied}`);
}
assert.match(test, /not secure authentication/);
assert.match(test, /published page source/);

const words = JSON.parse(readFileSync(`${base}/vocabulary-audit.json`, 'utf8'));
assert.equal(words.filter(x => x.kind === 'printed').length, 35);
assert.equal(words.filter(x => x.kind === 'additional').length, 71);
assert.equal(new Set(words.map(x => x.english.toLowerCase())).size, words.length);
assert.ok(words.every(x => /[\u0600-\u06ff]/.test(x.arabic)));
assert.equal((vocab.match(/class="ar" lang="ar" dir="rtl"/g) || []).length, words.length);
const outside = vocab.replace(/class="ar" lang="ar" dir="rtl"[^>]*>[^<]*/g, '').replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, '');
assert.ok(!/[\u0600-\u06ff]/.test(outside), 'Arabic leaked outside marked cells');

assert.ok(hub.includes('Dream and Reality'));
assert.ok(hub.includes('data-nav-page="menu"'));
assert.ok(!hub.includes('lesson-content-navigation.js'));
for (const file of [hub, sb, wb, vocab, test]) {
  assert.match(file, /<html lang="en" dir="ltr">/);
  for (const section of ['', '-pupil-book', '-workbook', '-vocabulary', '-test']) {
    assert.ok(file.includes(`grade8-unit1-lesson6${section}.html`));
  }
}

console.log('PASS Grade 8 Lesson 6 source allocation (17 originals), transcription, listening limits, vocabulary and independent test');
