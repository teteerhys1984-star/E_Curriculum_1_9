import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { createHash } from 'node:crypto';
const slug = 'grade8-unit1-lesson7';
const read = p => readFileSync(p, 'utf8');
const base = `assets/${slug}`;
const manifest = JSON.parse(read(`${base}/source-manifest.json`));
assert.equal(manifest.length, 10);
const sb = read(`${slug}-pupil-book.html`), wb = read(`${slug}-workbook.html`);
const pages = [50, 51, 52, 53, null, 55, 30, 31, 32, 33];
const sums = [];
for (const [i,e] of manifest.entries()) {
  assert.equal(e.upload, `image-${i+1}.png`);
  assert.equal(e.book, i < 6 ? 'Student’s Book' : 'Workbook');
  assert.equal(e.page, pages[i]);
  const data = readFileSync(e.file);
  assert.equal(data.subarray(0,8).toString('hex'), '89504e470d0a1a0a');
  assert.equal(data.readUInt32BE(16),e.width); assert.equal(data.readUInt32BE(20),e.height);
  assert.equal(data.length,e.bytes);
  assert.equal(createHash('sha256').update(data).digest('hex'),e.sha256);
  assert.ok((i<6?sb:wb).includes(e.file));
  assert.ok(!(i<6?wb:sb).includes(e.file), 'book allocation contamination');
  sums.push(`${e.sha256}  ${e.file}`);
}
assert.equal(read(`${base}/source-sha256.txt`),sums.join('\n')+'\n');
assert.equal(readdirSync(`${base}/source`).length,10);
for (const phrase of ['Faces','cardigans:','chatterbox:','Lou is','Ho-tel','Po-em','Chor-us','Ge-ne-ra-tion','inquisitive?','hysterical?','bossy?','rocket launcher','hand-made(5)','page number not visible']) assert.ok(sb.includes(phrase),phrase);
for (const phrase of ['Jyoti Amge','Sultan Kösen','Nilanshi Patel','190cm','Julia Robert','to place','(Narrow)','tracksuit','Keep in mind']) assert.ok(wb.includes(phrase),phrase);
for (const id of ['wb33-listen-a','wb33-listen-b']) {
 const chunk=wb.split(`id="${id}"`)[1].split('</form>')[0];
 assert.ok(!chunk.includes('data-practice-answer')); assert.ok(!chunk.includes('check-practice')); assert.ok(!chunk.includes('Show guidance'));
}
for (const [text,id] of [[sb,'sb52-grammar1-2']]) {
 const field=text.slice(0,text.indexOf(`id="${id}"`)).split('<fieldset').at(-1);
 assert.ok(!field.includes('data-practice-answer'));
}
const words=JSON.parse(read(`${base}/vocabulary-audit.json`));
assert.equal(words.filter(w=>w.kind==='printed').length,3);
assert.equal(new Set(words.map(w=>w.english.toLowerCase())).size,words.length);
assert.ok(words.every(w=>/[\u0600-\u06ff]/.test(w.arabic)&&w.source));
const vocabulary=read(`${slug}-vocabulary.html`);
assert.equal((vocabulary.match(/class="ar" lang="ar" dir="rtl"/g)||[]).length,words.length);
const test=read(`${slug}-test.html`);
assert.equal((test.match(/class="question"/g)||[]).length,14);
assert.equal((test.match(/data-objective=/g)||[]).length,14);
assert.equal((test.match(/type="radio"/g)||[]).length,42);
assert.ok(test.includes('id="answer-key" hidden'));
assert.ok(test.indexOf('</form>')<test.indexOf('id="teacher-gate"'));
for(const phrase of ['Doris','Lou','Amanda','Joe’s car','Sultan','Jyoti','Nilanshi','Anne,']) assert.ok(!test.includes(phrase), `copied source context ${phrase}`);
for(const suffix of ['','-pupil-book','-workbook','-vocabulary','-test']) {
 const text=read(`${slug}${suffix}.html`);
 assert.ok(text.includes('<html lang="en" dir="ltr">'));
 for(const other of ['','-pupil-book','-workbook','-vocabulary','-test']) assert.ok(text.includes(`${slug}${other}.html`));
 const ids=[...text.matchAll(/\bid="([^"]+)"/g)].map(m=>m[1]); assert.equal(new Set(ids).size,ids.length);
 for(const form of text.matchAll(/<form[^>]*>([\s\S]*?)<\/form>/g)) {
  assert.ok(form[1].includes('type="reset"'));
  for(const field of form[1].matchAll(/<textarea id="([^"]+)"/g)) assert.ok(form[1].includes(`for="${field[1]}"`));
 }
}
console.log(`PASS Grade 8 Lesson 7: ten originals (6 SB / 4 WB), source hashes, visible transcription, unscored audio/ambiguities, ${words.length} Arabic meanings, 14 original assessment items, response structure`);

const metadata=JSON.parse(read(`${base}/lesson-metadata.json`));
assert.deepEqual(metadata.studentBook.images,[1,2,3,4,5,6]);
assert.deepEqual(metadata.workbook.images,[7,8,9,10]);
assert.equal(metadata.audioSupplied,false);
assert.equal((sb.match(/class="practice-form"/g)||[]).length+(wb.match(/class="practice-form"/g)||[]).length+(vocabulary.match(/class="practice-form"/g)||[]).length,metadata.responseForms);
