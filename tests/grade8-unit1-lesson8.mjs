import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { createHash } from 'node:crypto';
const slug = 'grade8-unit1-lesson8';
const read = p => readFileSync(p, 'utf8');
const base = `assets/${slug}`;
const manifest = JSON.parse(read(`${base}/source-manifest.json`));
assert.equal(manifest.length, 13);
const sb = read(`${slug}-pupil-book.html`), wb = read(`${slug}-workbook.html`);
const pages = [56, 57, 58, 59, 60, 61, 62, 63, 64, 34, 35, 36, 37];
const sums = [];
for (const [i, e] of manifest.entries()) {
  assert.equal(e.upload, `image-${i + 1}.png`);
  assert.equal(e.book, i < 9 ? 'Student’s Book' : 'Workbook');
  assert.equal(e.page, pages[i]);
  const data = readFileSync(e.file);
  assert.equal(data.subarray(0, 8).toString('hex'), '89504e470d0a1a0a');
  assert.equal(data.readUInt32BE(16), e.width);
  assert.equal(data.readUInt32BE(20), e.height);
  assert.equal(data.length, e.bytes);
  assert.equal(createHash('sha256').update(data).digest('hex'), e.sha256);
  assert.ok((i < 9 ? sb : wb).includes(e.file));
  assert.ok(!(i < 9 ? wb : sb).includes(e.file), 'book allocation contamination');
  sums.push(`${e.sha256}  ${e.file}`);
}
assert.equal(read(`${base}/source-sha256.txt`), sums.join('\n') + '\n');
assert.equal(readdirSync(`${base}/source`).length, 13);

for (const phrase of [
  'Fashion Around the World',
  'etc.Today’s',
  'permeate</strong>to affect',
  'term" fashion".',
  'poet’s mode',
  'afastival',
  'Mathematics Geometry',
  'The Arrogant Rose',
  'remainded quiet',
  'to you classmates',
  'Project 4'
]) {
  assert.ok(sb.includes(phrase), phrase);
}
for (const phrase of [
  'Fashionable Animals',
  'Doctor Bear',
  'rabbits in boots',
  'casualties:',
  'things.The',
  'e.g.the',
  '“ending in “e',
  'With a short vowel',
  'Keep in mind'
]) {
  assert.ok(wb.includes(phrase), phrase);
}

for (const [text, id] of [
  [sb, 'sb59-listen-a'],
  [sb, 'sb59-listen-b'],
  [wb, 'wb37-listen-a'],
  [wb, 'wb37-listen-b']
]) {
  const chunk = text.split(`id="${id}"`)[1].split('</form>')[0];
  assert.ok(!chunk.includes('data-practice-answer'), `${id}: listening must stay unscored`);
  assert.ok(!chunk.includes('check-practice'), `${id}: listening must not show check button`);
  assert.ok(!chunk.includes('Show guidance'), `${id}: listening must not fabricate guidance`);
}

for (const [text, id] of [
  [sb, 'sb59-syllables'],
  [wb, 'wb35-reading-a-4']
]) {
  if (id === 'sb59-syllables') {
    const chunk = text.split(`id="${id}"`)[1].split('</form>')[0];
    assert.ok(!chunk.includes('data-practice-answer'), `${id}: ambiguous syllable table must stay unscored`);
  } else {
    const field = text.slice(0, text.indexOf(`id="${id}"`)).split('<fieldset').at(-1);
    assert.ok(!field.includes('data-practice-answer'), `${id}: ambiguous WB item 4 must stay unscored`);
  }
}

const words = JSON.parse(read(`${base}/vocabulary-audit.json`));
assert.equal(words.filter(w => w.kind === 'printed').length, 12);
assert.equal(new Set(words.map(w => w.english.toLowerCase())).size, words.length);
assert.ok(words.every(w => /[\u0600-\u06ff]/.test(w.arabic) && w.source));
const vocabulary = read(`${slug}-vocabulary.html`);
assert.equal((vocabulary.match(/class="ar" lang="ar" dir="rtl"/g) || []).length, words.length);

const test = read(`${slug}-test.html`);
assert.equal((test.match(/class="question"/g) || []).length, 14);
assert.equal((test.match(/data-objective=/g) || []).length, 14);
assert.equal((test.match(/type="radio"/g) || []).length, 42);
assert.ok(test.includes('id="answer-key" hidden'));
assert.ok(test.indexOf('</form>') < test.indexOf('id="teacher-gate"'));
for (const phrase of ['Lucas', 'Lily', 'Ben ', 'Jim ', 'Angela', 'Ronaldo', 'Laura', 'Peter', 'Katie', 'Anne', 'Doctor Bear', 'Arrogant Rose', 'sparrow', 'raccoon']) {
  assert.ok(!test.includes(phrase), `copied source context ${phrase}`);
}

for (const suffix of ['', '-pupil-book', '-workbook', '-vocabulary', '-test']) {
  const text = read(`${slug}${suffix}.html`);
  assert.ok(text.includes('<html lang="en" dir="ltr">'));
  for (const other of ['', '-pupil-book', '-workbook', '-vocabulary', '-test']) {
    assert.ok(text.includes(`${slug}${other}.html`));
  }
  const ids = [...text.matchAll(/\bid="([^"]+)"/g)].map(m => m[1]);
  assert.equal(new Set(ids).size, ids.length);
  for (const form of text.matchAll(/<form[^>]*>([\s\S]*?)<\/form>/g)) {
    assert.ok(form[1].includes('type="reset"'));
    for (const field of form[1].matchAll(/<textarea id="([^"]+)"/g)) {
      assert.ok(form[1].includes(`for="${field[1]}"`));
    }
  }
}

const metadata = JSON.parse(read(`${base}/lesson-metadata.json`));
assert.deepEqual(metadata.studentBook.images, [1, 2, 3, 4, 5, 6, 7, 8, 9]);
assert.deepEqual(metadata.workbook.images, [10, 11, 12, 13]);
assert.equal(metadata.audioSupplied, false);
assert.equal(
  (sb.match(/class="practice-form"/g) || []).length +
    (wb.match(/class="practice-form"/g) || []).length +
    (vocabulary.match(/class="practice-form"/g) || []).length,
  metadata.responseForms
);
console.log(`PASS Grade 8 Lesson 8: thirteen originals (9 SB / 4 WB), source hashes, visible transcription, unscored audio/ambiguities, ${words.length} Arabic meanings, 14 original assessment items, ${metadata.responseForms} response forms`);
