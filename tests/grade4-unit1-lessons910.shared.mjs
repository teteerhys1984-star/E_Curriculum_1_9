/* Shared static validator for Grade 4 Unit 1 Lessons 9 and 10.
   It mirrors the rigor of the Lessons 7–8 validator while pinning this pair's own source
   allocation, printed defects, writing audits and independent tests. */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { validateCropAssets } from './grade4-unit1-lessons56.shared.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = file => fs.readFileSync(path.join(root, file), 'utf8');
const json = file => JSON.parse(read(file));
const sha = bytes => crypto.createHash('sha256').update(bytes).digest('hex');
const plain = value => String(value).replace(/<[^>]*>/g, '').replace(/&amp;/g, '&').replace(/&lt;/g, '<')
  .replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;|&#x27;/gi, "'").replace(/\s+/g, ' ').trim();

const SOURCES = {
  9: [
    { n: 1, bytes: 785487, w: 771, h: 1026, page: 30, book: 'pupil-book', hash: '48bb77737eafe269d41c973c8681c232baef10a86a65f82fb85b4cc83c0d194c' },
    { n: 2, bytes: 777827, w: 763, h: 1039, page: 31, book: 'pupil-book', hash: '3f06105086765e40ca2b8cb4917be77de63285c234e2a980dc33b73cd3babe2f' },
    { n: 3, bytes: 462531, w: 753, h: 1047, page: 32, book: 'pupil-book', hash: '73bafee73093d29ad72ab5e932cd9efbfc1228af367c2d82677c62af40a60fb2' },
    { n: 4, bytes: 385874, w: 768, h: 1045, page: 31, book: 'workbook', hash: 'b2c8fa2c9b5a444ad43632538daf83ac46b1371b50c22d1cfa24470908f9a2ef' },
    { n: 5, bytes: 317099, w: 765, h: 1018, page: 32, book: 'workbook', hash: '46962cdb851cd0c95e5129a40910f80bd41573836fc45b0eca0f11448b61df2a' },
    { n: 6, bytes: 143357, w: 747, h: 1029, page: 33, book: 'workbook', hash: '1098a92ad3a8447a0a85b96188b574d5113c7b462f16339057cfac136cd4ad43' }
  ],
  10: [
    { n: 7, bytes: 704235, w: 757, h: 1059, page: 33, book: 'pupil-book', hash: 'facf68662af80dfed507b236818e81a51ed2d2b1f8da51e36bc7ae940a6e4fd1' },
    { n: 8, bytes: 427653, w: 747, h: 1021, page: 34, book: 'pupil-book', hash: '10e0816c4264a1916a2fd41da8c809dbbe6a7b1c30c4b5ac56a4a24d6c0886d5' },
    { n: 9, bytes: 452277, w: 765, h: 1047, page: 35, book: 'pupil-book', hash: '439a1ae38462da3b002e8edd2cc0b16f157f1400b7d2e161110a4d3d5944f6cc' },
    { n: 10, bytes: 310660, w: 763, h: 1042, page: 36, book: 'pupil-book', hash: 'f5b42aa56777cd8f50f5c4c12a7532e04b6981b58e01eb755455ca74ed4dc759' },
    { n: 11, bytes: 287934, w: 747, h: 1015, page: 37, book: 'pupil-book', hash: '76012becc7c71566b1f7041e4b3d57bf5ac984cf4a4fedbf2b2d6adaf42c4a4f' },
    { n: 12, bytes: 496933, w: 768, h: 1000, page: 38, book: 'pupil-book', hash: '46da783f750395ecad3aa325301cd46de3d68fba71d25392c3cf52836c622a2b' },
    { n: 13, bytes: 282931, w: 760, h: 1050, page: 34, book: 'workbook', hash: '5b2c199e067681e345c3895dab6d682e9eaa0a605e2b8a159cd517c11042f6b8' },
    { n: 14, bytes: 247781, w: 748, h: 1006, page: 35, book: 'workbook', hash: '12ec57e0f31b1a9600261ac0389e9cc97b627969d95265390b59cfee3524be8b' },
    { n: 15, bytes: 203692, w: 759, h: 1009, page: 36, book: 'workbook', hash: '98dd9e182a65a11243a82a69eaae431bad39b77ca82e60f194ce3a9243dce469' },
    { n: 16, bytes: 257473, w: 742, h: 1039, page: 37, book: 'workbook', hash: '24b93f6a1a967fc228a690d16c8b1f2caf7597445372ad596a7f615dac62f158' },
    { n: 17, bytes: 247083, w: 742, h: 1042, page: 38, book: 'workbook', hash: '9ecbb4fc43dbfc9921713beb47abe5fdcb8382b3f5eba3a56173a3269cdb3f59' }
  ]
};

const PANELS = { 9: { 'pupil-book': 3, workbook: 3 }, 10: { 'pupil-book': 6, workbook: 5 } };

function pngDimensions(bytes, label) {
  assert.ok(bytes.length >= 24 && bytes.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10])), `${label}: invalid PNG`);
  return [bytes.readUInt32BE(16), bytes.readUInt32BE(20)];
}

export function validateLesson(lesson) {
  assert.ok([9, 10].includes(lesson));
  const base = `grade4-unit1-lesson${lesson}`;
  const expected = SOURCES[lesson];
  const manifest = json(`assets/${base}/source-manifest.json`);
  assert.deepEqual(manifest.images.map(image => image.uploadIndex), expected.map(source => source.n), 'upload allocation');
  const byNumber = new Map(expected.map(source => [source.n, source]));
  for (const image of manifest.images) {
    const source = byNumber.get(image.uploadIndex);
    assert.ok(source, `${image.uploadIndex}: unexpected upload`);
    const bytes = fs.readFileSync(path.join(root, image.file));
    assert.equal(bytes.length, source.bytes, `${image.file}: byte count`);
    assert.equal(bytes.length, image.bytes, `${image.file}: manifest byte count`);
    assert.equal(sha(bytes), source.hash, `${image.file}: preserved SHA-256`);
    assert.equal(image.sha256, source.hash, `${image.file}: manifest SHA-256`);
    assert.deepEqual(pngDimensions(bytes, image.file), [source.w, source.h], `${image.file}: dimensions`);
    assert.equal(image.width, source.w); assert.equal(image.height, source.h);
    assert.equal(image.lesson, lesson); assert.equal(image.book, source.book); assert.equal(image.sourcePage, source.page);
    assert.ok(image.originalFile === `image-${source.n}.png` && image.allocationNote);
  }
  const crops = json(`assets/${base}/crops-manifest.json`);
  const lessonHtml = ['', '-pupil-book', '-workbook', '-vocabulary', '-test'].map(suffix => read(`${base}${suffix}.html`)).join('\n');
  validateCropAssets({ manifest: crops, cropsDirectory: path.join(root, `assets/${base}/crops`), rootDirectory: root, sourceImages: manifest.images, lessonHtml });

  const audit = json(`docs/${base}/vocabulary-audit.json`);
  assert.equal(audit.lesson, lesson);
  assert.equal(audit.title, lesson === 9 ? 'Giving Directions' : 'My Computer');
  assert.equal(audit.review.status, 'complete');
  assert.equal(audit.imageAudit.length, expected.length);
  assert.equal(audit.entries.length, audit.totals.allEntries);
  assert.ok(audit.review.sourceDefects.length > 0, 'source defects are recorded');
  const categories = { printed: 0, additional: 0, expression: 0 };
  const ids = new Set(); const terms = new Set();
  for (const entry of audit.entries) {
    assert.ok(entry.id && entry.term && entry.meaning && entry.example, `${entry.id}: incomplete entry`);
    assert.ok(!ids.has(entry.id) && !terms.has(entry.term.toLocaleLowerCase('en')), `${entry.term}: duplicate entry`);
    assert.match(entry.meaning, /\p{Script=Arabic}/u, `${entry.id}: Arabic gloss`);
    assert.ok(entry.sourceImages.length && entry.sourceImages.every(number => expected.some(source => source.n === number)));
    assert.ok(['printed', 'additional', 'expression'].includes(entry.category));
    ids.add(entry.id); terms.add(entry.term.toLocaleLowerCase('en')); categories[entry.category]++;
  }
  assert.deepEqual(audit.totals, { ...categories, allEntries: audit.entries.length });
  const sourceByNumber = new Map(manifest.images.map(image => [image.uploadIndex, image]));
  for (const imageAudit of audit.imageAudit) {
    const source = sourceByNumber.get(imageAudit.imageNumber);
    assert.ok(source);
    assert.equal(imageAudit.sourceFile, source.file); assert.equal(imageAudit.sourceSha256, source.sha256);
    assert.equal(imageAudit.book, source.book); assert.equal(imageAudit.sourcePage, source.sourcePage);
    for (const [category, key] of [['printed', 'printedVocabulary'], ['additional', 'additionalVocabulary'], ['expression', 'usefulExpressions']]) {
      const wanted = audit.entries.filter(entry => entry.category === category && entry.sourceImages.includes(imageAudit.imageNumber)).map(entry => entry.id).sort();
      assert.deepEqual([...imageAudit[key]].sort(), wanted, `${key} for image ${imageAudit.imageNumber}`);
      assert.equal(imageAudit.counts[category], wanted.length);
    }
    assert.equal(imageAudit.arabicTranslationConfirmed, true); assert.ok(imageAudit.excludedContent);
  }
  const vocab = read(`${base}-vocabulary.html`);
  const rows = [...vocab.matchAll(/<tr data-entry-id="([^"]+)"[^>]*>([\s\S]*?)<\/tr>/g)];
  assert.equal(rows.length, audit.entries.length);
  assert.equal(new Set(rows.map(row => row[1])).size, rows.length);
  for (const [, id, row] of rows) {
    const entry = audit.entries.find(item => item.id === id);
    assert.ok(entry, `${id}: audit row`);
    const cells = [...row.matchAll(/<td\b[^>]*>([\s\S]*?)<\/td>/g)].map(cell => plain(cell[1]));
    assert.equal(cells.length, 4);
    assert.equal(cells[0], entry.term); assert.equal(cells[1], entry.meaning); assert.equal(cells[2], entry.example);
    assert.ok(row.includes('class="ar" lang="ar" dir="rtl"'));
  }
  for (const category of ['printed', 'additional', 'expression']) {
    const section = vocab.match(new RegExp(`<section class="panel" id="vocab-${category}">([\\s\\S]*?)<\\/section>`))?.[1];
    assert.ok(section, `vocab-${category} section`);
    assert.equal((section.match(/<tr data-entry-id=/g) || []).length, categories[category]);
  }

  const files = [`${base}.html`, `${base}-pupil-book.html`, `${base}-workbook.html`, `${base}-vocabulary.html`, `${base}-test.html`];
  for (const file of files) {
    const html = read(file);
    assert.match(html, /<html lang="en" dir="ltr">/);
    assert.match(html, /<main class="wrap">/);
    assert.ok(html.includes(`data-lesson-nav="${base}"`), `${file}: lesson nav key`);
    assert.ok(html.includes('design-system.css') && html.includes('grade4-unit1-lesson910.css'));
    assert.ok(!/localhost|127\.0\.0\.1|<audio\b/i.test(html), `${file}: forbidden local or audio reference`);
    if (file !== `${base}.html`) {
      assert.ok(html.includes('lesson-content-navigation.js'), `${file}: shared navigation`);
      assert.equal((html.match(/class="section-link"/g) || []).length, 5, `${file}: five section links`);
      for (const suffix of ['', '-pupil-book', '-workbook', '-vocabulary', '-test']) assert.ok(html.includes(`${base}${suffix}.html`), `${file}: link ${suffix}`);
    }
  }
  const menu = read(`${base}.html`);
  assert.equal((menu.match(/class="card"/g) || []).length, 4, 'hub has four section cards plus itself');
  assert.ok(!menu.includes('lesson-content-navigation.js'), 'hub must not load step navigation');

  for (const [book, prefix] of [['pupil-book', 'pb'], ['workbook', 'wb']]) {
    const html = read(`${base}-${book}.html`);
    const count = PANELS[lesson][book];
    const bookExpected = expected.filter(source => source.book === book);
    assert.equal(bookExpected.length, count, `${book}: allocation size`);
    assert.deepEqual([...html.matchAll(new RegExp(`<section class="panel" id="${prefix}-(\\d+)"`, 'g'))].map(match => Number(match[1])),
      Array.from({ length: count }, (_, index) => index + 1), `${book}: ordered panels`);
    const images = [...html.matchAll(/<img class="source-scan" src="([^"]+)"/g)].map(match => match[1]);
    assert.equal(images.length, count, `${book}: a scan per panel`);
    assert.equal((html.match(/class="source-transcription"/g) || []).length, count, `${book}: transcription for every scan`);
    for (const source of bookExpected) assert.ok(html.includes(`src="${sourceByNumber.get(source.n).file}"`), `${book}: image ${source.n}`);
    const activityIds = [...html.matchAll(/data-writing-activity="([^"]+)"/g)].map(match => match[1]);
    assert.ok(activityIds.length > 0, `${book}: writing practice present`);
    assert.equal(new Set(activityIds).size, activityIds.length, `${book}: unique writing activity ids`);
    for (const id of activityIds) assert.ok(html.includes(`data-writing-activity="${id}"`) && html.includes('data-writing-reset'), `${id}: reset control`);
    // Every activity must either publish one labelled model or declare an explicit exception.
    const segments = html.split('<div class="writing-activity" data-writing-activity="').slice(1);
    assert.equal(segments.length, activityIds.length, `${book}: activity segments`);
    for (const segment of segments) {
      const id = segment.slice(0, segment.indexOf('"'));
      const body = segment.slice(0, segment.indexOf('</section>'));
      const exceptions = (body.match(/data-writing-exception/g) || []).length;
      const models = (body.match(/data-student-model/g) || []).length;
      assert.ok((exceptions === 0 && models === 1) || (exceptions === 1 && models === 0), `${id}: one labelled model or one disclosed exception`);
      if (exceptions === 0) assert.match(body, /not an official|illustrative|inferred|printed|image-derived|comparison|answers vary/i, `${id}: labelled model`);
    }
  }

  const pb = read(`${base}-pupil-book.html`); const wb = read(`${base}-workbook.html`);
  const PHOTOS = {
    9: [
      [30, 'Go straight on. Turn left. It is on the right.', 'Cross'],
      [31, 'My house is in the east of the city, next to the post office.', 'Sama lives'],
      [32, 'careful when you cross the road.', 'Go past the supermarket.']
    ],
    10: [
      [33, 'Maha is sending an email.', 'case'],
      [34, 'My father is surfing the Net.', 'playing with a doll'],
      [35, 'I’m reading a book.', 'Wednesday'],
      [36, 'He loves reading books.', 'You are here'],
      [37, 'The library is', 'Euphrates'],
      [38, 'She goes to the library.', 'I play the piano.']
    ]
  };
  for (const [page, phrase] of PHOTOS[lesson]) {
    const panels = [...pb.matchAll(/<section class="panel" id="pb-(\d+)">([\s\S]*?)<\/section>/g)];
    const panel = panels.find(match => match[2].includes(`page ${page}`));
    assert.ok(panel, `Pupil’s Book page ${page} panel`);
    assert.ok(plain(panel[2]).includes(phrase), `Pupil’s Book page ${page}: printed phrase preserved (${phrase})`);
  }
  assert.equal((pb.match(/class="source-scan"/g) || []).length, PANELS[lesson]['pupil-book']);
  assert.equal((wb.match(/class="source-scan"/g) || []).length, PANELS[lesson].workbook);
  if (lesson === 9) {
    assert.ok(pb.includes('Sama lives') && /printed without its number|missing printed item number|without its number/.test(pb), 'missing printed item number disclosed');
    assert.ok(wb.includes('Turn left Then turn right'), 'printed missing full stop preserved');
    assert.ok(wb.includes('Maanlo'), 'printed Maanlo preserved');
    assert.ok(/no (audio|recording)|not supplied|was not supplied/i.test(pb) && /not supplied|audio-dependent/i.test(wb), 'audio limitation disclosed');
    assert.ok(/self-answering|already names its destination/i.test(wb), 'self-answering 4b disclosed');
  } else {
    assert.ok(wb.includes('I am Tom') && wb.includes('Mike is (surfing – reading) the Net'), 'Tom/Mike mismatch preserved');
    assert.ok(/Mike does not appear|name Mike is printed|prints “I am Tom.” but then names “Mike”/i.test(wb), 'Tom/Mike mismatch disclosed');
    assert.ok(/do not match|does not match their printed sentences/i.test(wb), 'picture mismatch disclosed');
    assert.ok(pb.includes('Wednesday') && pb.includes('sandwich') && pb.includes('butcher'), 'pronunciation words preserved');
    assert.ok(/no recording|was not supplied|not supplied/i.test(pb) && /was not supplied/i.test(wb), 'audio limitation disclosed');
    assert.ok(wb.includes('Crossword') || /crossword/i.test(wb), 'crossword exception present');
  }

  const readiness = json('docs/english-curriculum-audit/writing-readiness.json');
  const record = readiness.audited[base];
  assert.ok(record && Number.isInteger(record.activityCount), `${base}: writing readiness record`);
  assert.ok(fs.existsSync(path.join(root, record.inventory)), `${base}: inventory exists`);
  assert.ok(record.exceptions.length > 0 && record.exceptions.length <= record.activityCount);
  for (const exception of record.exceptions) {
    assert.ok(["Pupil's Book", 'Workbook'].includes(exception.book));
    assert.ok(exception.page > 0 && exception.reason && exception.handling);
    assert.ok(fs.existsSync(path.join(root, exception.evidence)), `${exception.evidence}: local evidence`);
  }
  const checklist = read(`docs/${base}/source-checklist.md`);
  const inventory = read(record.inventory);
  for (const source of expected) assert.ok(checklist.includes(source.hash), `checklist pins image ${source.n}`);
  assert.ok(inventory.includes('Total writing activities'));
  const inventoryCount = Number(inventory.match(/\*\*Total writing activities: (\d+)\.\*\*/)[1]);
  assert.equal(inventoryCount, record.activityCount, 'inventory total agrees with the readiness record');
  assert.equal(record.exceptions.length, record.activityCount, 'every audited writing activity documents its exception');

  const quiz = json(`tests/${base}.quiz.json`); const test = read(`${base}-test.html`);
  assert.equal(quiz.lesson, base); assert.equal(quiz.policy, 'independent-lesson-test-v1');
  assert.equal(quiz.totalQuestions, 12); assert.equal(quiz.questions.length, 12);
  assert.equal(new Set(quiz.questions.map(question => question.id)).size, 12);
  assert.equal(new Set(quiz.questions.map(question => question.number)).size, 12);
  assert.ok(quiz.questions.every(question => quiz.objectives.includes(question.objective) && question.objectiveLabel && question.evidence));
  assert.deepEqual([...new Set(quiz.questions.map(question => question.objective))].sort(), [...quiz.objectives].sort(), 'every declared objective is assessed');
  assert.ok(quiz.questions.filter(question => ['short-answer', 'sentence-construction'].includes(question.format))
    .every(question => question.accepted?.includes(question.correct) && question.wrongSample && !question.accepted.includes(question.wrongSample)));
  assert.equal((test.match(/<section class="question"/g) || []).length, 12);
  assert.match(test, /id="answer-guide" hidden/); assert.match(test, /id="teacher-key"/);
  assert.match(test, /id="reset-test"/); assert.match(test, /id="check-answers"/); assert.match(test, /id="test-save-status"/);
  for (const question of quiz.questions) {
    const block = test.match(new RegExp(`<section class="question" id="${question.id}"([^>]*)>([\\s\\S]*?)<\\/section>`));
    assert.ok(block, `${question.id}: test block`);
    assert.ok(block[1].includes(`data-objective="${question.objective}"`));
    assert.ok(block[1].includes(`data-correct="${String(question.correct).replaceAll('&', '&amp;').replaceAll('"', '&quot;')}"`), `${question.id}: correct value`);
    const heading = plain(block[2].match(/<h2[^>]*>([\s\S]*?)<\/h2>/)?.[1]).replace(/^\d+\.\s*/, '');
    assert.equal(heading, question.prompt, `${question.id}: prompt agreement`);
    if (question.options) assert.deepEqual([...block[2].matchAll(/<label class="option"[^>]*>([\s\S]*?)<\/label>/g)].map(option => plain(option[1])), question.options);
    if (question.stimulus) assert.ok(quiz.stimuli.some(stimulus => stimulus.id === question.stimulus));
  }
  assert.deepEqual([...new Set(quiz.questions.map(question => question.stimulus).filter(Boolean))].sort(), quiz.stimuli.map(stimulus => stimulus.id).sort());
  for (const stimulus of quiz.stimuli) {
    assert.ok(!test.includes('assets/grade4-unit1'), `${stimulus.id}: no textbook asset in test`);
    assert.ok(/original|fictional|independent|only for this assessment/i.test(stimulus.description), `${stimulus.id}: original stimulus`);
    if (stimulus.rows) {
      assert.ok(stimulus.headers.length > 1 && stimulus.rows.every(row => row.length === stimulus.headers.length));
      assert.ok(test.includes(`id="stimulus-${stimulus.id}"`));
    } else assert.ok(stimulus.text && test.includes(`id="stimulus-${stimulus.id}"`));
  }
  const inventoryPages = lesson === 9 ? [31, 32, 33] : [33, 34, 35, 36, 37, 38];
  for (const page of inventoryPages) assert.ok(inventory.includes(`| ${page} |`), `inventory records printed page ${page}`);
  const textbookPhrases = lesson === 9
    ? ['Excuse me! How can I get to the hospital?', 'Go straight on. Turn left. It is on the right.', 'Could you tell me how to get there, please?']
    : ['Maha is sending an email.', 'No, he isn’t. He’s taking a shower.', 'Sami is reading a book.'];
  for (const phrase of textbookPhrases) assert.ok(!test.includes(phrase), `Test must not copy: ${phrase}`);
  const optionText = quiz.questions.flatMap(question => (question.options || []).concat(question.correct));
  for (const anchor of lesson === 9 ? ['Al Hamra', 'Maanlo', 'Main Street'] : ['Wednesday', 'butcher', 'Sami is reading']) {
    assert.ok(!optionText.some(value => String(value).includes(anchor)), `Test must not reuse printed anchor: ${anchor}`);
  }

  assert.ok(read('lessons.html').includes(`${base}.html`));
  assert.ok(read('index.html').includes(`${base}.html`));
  assert.ok(read('teacher-resources.html').includes(`${base}.html`));
  assert.ok(read('platform-shell.js').includes(`'${base}': { grade: 4, unit: 1, lesson: ${lesson},`));
  assert.match(read('round-tests.html'), /curriculum\.gradeSummary\(grade\)/);

  const books = expected.filter(source => source.book === 'pupil-book').length;
  console.log(`PASS Grade 4 Unit 1 Lesson ${lesson}: 5 pages; ${expected.length} byte-identical scans (${books} Pupil’s Book, ${expected.length - books} Workbook); ` +
    `${audit.totals.allEntries} audited entries (${categories.printed}/${categories.additional}/${categories.expression}); ` +
    `${record.activityCount} writing activities with ${record.exceptions.length} documented exceptions; 12 independent mapped test items.`);
}
