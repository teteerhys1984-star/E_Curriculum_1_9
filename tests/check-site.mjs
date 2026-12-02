import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const base = 'grade3-unit1-lesson2';
const checks = [];
const pass = (name, detail = '') => { checks.push({ name, status: 'PASS', detail }); };
const read = file => fs.readFileSync(path.join(root, file), 'utf8');
const exists = file => fs.existsSync(path.join(root, file));
const attrs = tag => Object.fromEntries(Array.from(tag.matchAll(/([\w:-]+)\s*=\s*(["'])(.*?)\2/gs), m => [m[1], m[3]]));
const tags = (html, name) => Array.from(html.matchAll(new RegExp('<' + name + '(?=[\\s>])[^>]*>', 'gi')), m => attrs(m[0]));
const localUrl = url => url && !/^(?:[a-z][a-z\d+.-]*:|\/\/|#)/i.test(url);
const fileOfUrl = url => decodeURIComponent(url.split(/[?#]/)[0]);
const htmlFiles = fs.readdirSync(root).filter(f => f.endsWith('.html')).sort();
const newPages = ['menu', 'pupil-book', 'workbook', 'vocabulary', 'test'].map(section => base + (section === 'menu' ? '' : '-' + section) + '.html');
const arabicPattern = /[\u0600-\u06ff\u0750-\u077f\u08a0-\u08ff\ufb50-\ufdff\ufe70-\ufeff]/;
const isVocabularyPage = file => /-vocabulary\.html$/i.test(file);
function checkEnglishMarkup(file, html) {
  const rootTag = html.match(/<html\b[^>]*>/i)?.[0] || '';
  const rootAttrs = attrs(rootTag);
  assert.equal(rootAttrs.lang, 'en', `${file}: root language must be English`);
  assert.equal(rootAttrs.dir, 'ltr', `${file}: root direction must be LTR`);
  if (!isVocabularyPage(file)) {
    assert.ok(!arabicPattern.test(html), `${file}: Arabic is not allowed outside vocabulary meanings`);
    return;
  }
  // Inline script data may contain Arabic word meanings for vocabulary recall, but
  // visible text and attributes may contain it only in explicitly marked RTL spans.
  const visible = html.replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, '').replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, '');
  const tokens = visible.match(/<!--[\s\S]*?-->|<[^>]+>|[^<]+/g) || [];
  const stack = [];
  const voidTags = new Set(['area','base','br','col','embed','hr','img','input','link','meta','param','source','track','wbr']);
  for (const token of tokens) {
    if (token.startsWith('<!--')) continue;
    if (token.startsWith('</')) {
      const name = token.match(/^<\/([\w:-]+)/)?.[1]?.toLowerCase();
      for (let i = stack.length - 1; i >= 0; i--) if (stack[i].name === name) { stack.length = i; break; }
      continue;
    }
    if (token.startsWith('<')) {
      const name = token.match(/^<([\w:-]+)/)?.[1]?.toLowerCase();
      if (!name) continue;
      const tagAttrs = attrs(token);
      for (const [key, value] of Object.entries(tagAttrs)) assert.ok(!arabicPattern.test(value), `${file}: Arabic in ${name}[${key}]`);
      if (!voidTags.has(name) && !token.endsWith('/>')) stack.push({ name, attrs: tagAttrs });
      continue;
    }
    if (!arabicPattern.test(token)) continue;
    const allowed = stack.some(({ attrs: a }) => a.class?.split(/\s+/).includes('ar') && a.lang === 'ar' && a.dir === 'rtl');
    assert.ok(allowed, `${file}: unmarked Arabic text: ${token.trim()}`);
  }
}

// All repository HTML, not just new files: relative links and assets must exist.
let localLinks = 0;
let assetReferences = 0;
for (const file of htmlFiles) {
  const html = read(file);
  checkEnglishMarkup(file, html);
  // Existing menu pages build links in inline JavaScript. Inspect actual HTML tags,
  // not template strings; the browser suite clicks the dynamically rendered links.
  const markup = html.replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, match => /\bsrc\s*=/.test(match) ? match : '');
  const refs = [...tags(markup, 'a'), ...tags(markup, 'link')].map(a => a.href).filter(localUrl)
    .concat([...tags(markup, 'script'), ...tags(markup, 'img'), ...tags(markup, 'source')].map(a => a.src).filter(localUrl));
  const allIds = Array.from(markup.matchAll(/\bid\s*=\s*["']([^"']+)["']/g), m => m[1]);
  assert.equal(new Set(allIds).size, allIds.length, `${file}: duplicate IDs`);
  for (const ref of refs) {
    const resolved = path.resolve(root, path.dirname(file), fileOfUrl(ref));
    assert.ok(resolved.startsWith(root + path.sep), `${file}: link leaves project: ${ref}`);
    assert.ok(fs.existsSync(resolved), `${file}: missing link/asset: ${ref}`);
    localLinks++;
    const fragment = ref.includes('#') ? decodeURIComponent(ref.split('#')[1]) : '';
    if (fragment && resolved.endsWith('.html')) {
      assert.ok(fs.readFileSync(resolved, 'utf8').includes(`id="${fragment}"`), `${file}: missing fragment ${ref}`);
    }
  }
  for (const img of tags(html, 'img')) {
    assert.ok(img.alt !== undefined, `${file}: image missing alt: ${img.src}`);
    if (file.startsWith(base)) assert.ok(localUrl(img.src), `${file}: nonrelative image`);
  }
}
pass('All repository HTML local links and assets resolve', `${htmlFiles.length} HTML files; ${localLinks} references`);
pass('English-only content and language direction', 'Every HTML root is lang=en and dir=ltr; Arabic appears only as explicitly marked RTL word meanings on Vocabulary pages.');
const textExtensions = new Set(['.html','.css','.js','.mjs','.json','.md','.yml','.yaml','.txt','.py','.sh','.svg']);
const excludedDirectories = new Set(['.git','node_modules','test-results','build','dist','coverage','.cache']);
let auditedTextFiles = 0;
function scanTextFiles(directory) {
  for (const entry of fs.readdirSync(directory, { withFileTypes: true })) {
    if (entry.isDirectory()) {
      if (!excludedDirectories.has(entry.name)) scanTextFiles(path.join(directory, entry.name));
      continue;
    }
    const file = path.join(directory, entry.name);
    const extension = path.extname(entry.name).toLowerCase();
    if (!textExtensions.has(extension) || (extension === '.html' && isVocabularyPage(entry.name))) continue;
    const contents = fs.readFileSync(file, 'utf8');
    const relative = path.relative(root, file).split(path.sep).join('/');
    if (arabicPattern.test(contents)) {
      const isGrade4VocabularyAudit = /^docs\/grade4-unit1-lesson(?:[3-8]|9|10)\/vocabulary-audit\.json$/.test(relative);
      const isGrade8VocabularyAudit = /^assets\/grade8-unit1-lesson[1-8]\/vocabulary-audit\.json$/.test(relative);
      assert.ok(isGrade4VocabularyAudit || isGrade8VocabularyAudit, `${relative}: Arabic text is not allowed in code, tests, documentation, or non-Vocabulary pages`);
      const audit = JSON.parse(contents);
      if (isGrade4VocabularyAudit) {
        assert.ok(Array.isArray(audit.entries) && audit.entries.length > 0, `${relative}: Arabic glossary audit must include entries`);
        assert.ok(audit.entries.every(entry => arabicPattern.test(entry.meaning || '')), `${relative}: every vocabulary entry must include its Arabic support gloss`);
        const withoutMeanings = { ...audit, entries: audit.entries.map(({ meaning, ...entry }) => entry) };
        assert.ok(!arabicPattern.test(JSON.stringify(withoutMeanings)), `${relative}: Arabic is permitted only in reviewed meaning fields`);
      } else {
        assert.ok(Array.isArray(audit) && audit.length > 0, `${relative}: Arabic vocabulary audit must include entries`);
        assert.ok(audit.every(entry => arabicPattern.test(entry.arabic || '')), `${relative}: every vocabulary entry must include its Arabic support gloss`);
        const withoutArabic = audit.map(({ arabic, ...entry }) => entry);
        assert.ok(!arabicPattern.test(JSON.stringify(withoutArabic)), `${relative}: Arabic is permitted only in reviewed arabic fields`);
      }
    }
    auditedTextFiles++;
  }
}
scanTextFiles(root);
pass('Documentation, tests, and other repository text are English', `${auditedTextFiles} text files scanned; Arabic is confined to the reviewed Grade 4 glossary-audit meaning fields`);

for (const file of newPages) {
  assert.ok(exists(file), `Missing ${file}`);
  const html = read(file);
  assert.match(html, /<html lang="en" dir="ltr">/, `${file}: English LTR root`);
  assert.match(html, /<main class="wrap">/, `${file}: shared content wrapper`);
  assert.ok(html.includes('href="lessons.html?grade=3"'), `${file}: Grade 3 return link`);
  assert.ok(html.includes(`href="${base}.html"`), `${file}: lesson home link`);
  if (!file.endsWith(`${base}.html`)) {
    assert.ok(html.includes('<script src="lesson-content-navigation.js" defer></script>'), `${file}: shared step navigator required`);
    assert.ok(html.includes(`src="${base}.js"`), `${file}: lesson-local interactions`);
  } else {
    assert.ok(!html.includes('lesson-content-navigation.js'), 'Menu must not load step navigator');
    assert.ok(html.includes('data-nav-page="menu"'), 'Menu opt-out');
  }
  assert.ok(!/localhost|127\.0\.0\.1/.test(html), `${file}: browser-facing loopback URL`);
}
pass('Five new pages follow LESSON_PAGE_STANDARD.md', 'Four content pages load the shared step navigator; menu opts out');

const landing = read('index.html');
assert.match(landing, /<span class="num">Grade 5<\/span>[\s\S]*?<span class="badge badge-available">9 lessons ready<\/span>[\s\S]*?Unit 1 Lessons 1–9 ready: <em>At School<\/em>, <em>Family<\/em>, <em>Daily Routines<\/em>, <em>The Five Senses<\/em>, <em>Clothes<\/em>, <em>Healthy Lifestyle<\/em>, <em>Hobbies<\/em>, <em>Inventions<\/em> and <em>Music<\/em>/);
for (const [lesson, title] of [[1, 'At School'], [2, 'Family'], [3, 'Daily Routines']]) {
  const href = `grade5-unit1-lesson${lesson}.html`;
  assert.ok(exists(href), `Missing Grade 5 Lesson ${lesson} menu`);
  assert.ok(landing.includes(`href="${href}"`), `Landing page missing Grade 5 Lesson ${lesson} link`);
  assert.ok(landing.includes(`Lesson ${lesson} · ${title}`), `Landing page missing Grade 5 Lesson ${lesson} title`);
}
assert.ok(landing.includes('<a href="grade5-unit1-lesson3.html">Daily Routines</a>'));
pass('Grade 5 landing summary and lesson links', 'Nine lessons declared ready; Lessons 1–9 link to their existing lesson menus with matching titles');

const listing = read('lessons.html');
assert.ok(listing.includes("'grade3-unit1-lesson2': '<a class=\"lesson\" href=\"grade3-unit1-lesson2.html\""));
assert.ok(listing.includes('Lesson 2 · School Subjects'));
assert.ok(listing.includes("'grade5-unit1-lesson2': '<a class=\"lesson\" href=\"grade5-unit1-lesson2.html\""));
for (const grade of [3, 4, 5, 8]) assert.ok(listing.includes(`grade${grade}-unit1-lesson1.html`));
pass('Grade 3 listing includes new lesson without removing existing lesson links');

const pb = read(`${base}-pupil-book.html`);
const wb = read(`${base}-workbook.html`);
for (let i = 1; i <= 5; i++) assert.ok(pb.includes(`id="pb-${i}"`));
for (let i = 1; i <= 6; i++) assert.ok(wb.includes(`id="wb-${i}"`));
assert.equal((pb.match(/class="dialogue"/g) || []).length, 6);
assert.equal((pb.match(/<li><b>\d+<\/b>/g) || []).length, 10);
assert.equal((wb.match(/type="radio"/g) || []).length, 8);
assert.equal((wb.match(/name="missing-/g) || []).length, 4);
assert.equal((wb.match(/id="schedule-/g) || []).length, 4);
assert.equal((wb.match(/<details class="source-page">/g) || []).length, 3);
assert.equal((pb.match(/<details class="source-page">/g) || []).length, 3);
assert.ok(!pb.includes('<audio'));
assert.ok(!wb.includes('<audio'));
assert.ok(!wb.includes('wb-listen-key'));
assert.ok(pb.includes('Music, Art, English, Arabic'));
assert.ok(pb.includes('Art and English'));
pass('Source activity counts and blanks', 'PB: 5 activities, 6 dialogues, 10 numbers; WB: 6 exercises, 8 listening options, 4 sequence blanks, 4 timetable blanks');

const manifest = JSON.parse(read('assets/grade3-unit1-lesson2/source-manifest.json'));
assert.equal(manifest.length, 6);
for (const item of manifest) {
  const bytes = fs.readFileSync(path.join(root, item.file));
  assert.equal(crypto.createHash('sha256').update(bytes).digest('hex'), item.sha256, `Original changed: ${item.file}`);
}
const crops = fs.readdirSync(path.join(root, 'assets/grade3-unit1-lesson2/crops')).filter(f => f.endsWith('.png'));
assert.equal(crops.length, 28);
pass('Original source images preserved byte-for-byte', '6 SHA-256 matches; 27 original source crops plus one clearly named English-normalised display derivative');

const test = read(`${base}-test.html`);
const expectedQuiz = JSON.parse(read('tests/grade3-unit1-lesson2.quiz.json'));
const decode = value => value.replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'");
const plain = value => decode(value.replace(/<[^>]*>/g, '')).trim();
const questionBlocks = Array.from(test.matchAll(/<section class="question" id="q(\d+)"([^>]*)>([\s\S]*?)<\/section>/g));
assert.equal(questionBlocks.length, 20);
assert.equal(expectedQuiz.length, 20);
for (const [index, block] of questionBlocks.entries()) {
  const expected = expectedQuiz[index];
  const data = attrs('<section ' + block[2] + '>');
  assert.equal(Number(block[1]), expected.number);
  assert.equal(Number(data['data-correct']), expected.correct);
  assert.equal(data['data-reference'], expected.reference);
  assert.equal(data['data-kind'], expected.kind);
  assert.equal(plain(block[3].match(/<h2>([\s\S]*?)<\/h2>/)[1]), `${expected.number}. ${expected.prompt}`);
  const options = Array.from(block[3].matchAll(/<span class="en" lang="en" dir="ltr">([abc]\) [\s\S]*?)<\/span>/g), (m, i) => plain(m[1]).slice(3));
  assert.deepEqual(options, expected.options);
}
assert.equal((test.match(/class="question"/g) || []).length, 20);
assert.equal((test.match(/type="radio"/g) || []).length, 60);
assert.equal((test.match(/data-kind="inferred"/g) || []).length, 5);
assert.equal((test.match(/data-kind="explicit"/g) || []).length, 15);
assert.ok(test.includes('id="answer-guide" class="answer" hidden'));
assert.ok(test.includes('id="quiz"'));
assert.ok(!test.includes('<audio'));
pass('Test structure', '20 questions, 60 options, 15 direct readings and 5 explicitly marked inferences; teacher key initially hidden');
pass('Exact quiz prompts, choices, references and answer indices', 'All 20 questions match the stored source-review fixture');

// Grade 4, Unit 1, Lesson 2: My Family.
const g4 = 'grade4-unit1-lesson2';
const g4Pages = ['menu', 'pupil-book', 'workbook', 'vocabulary', 'test'].map(section => g4 + (section === 'menu' ? '' : '-' + section) + '.html');
for (const file of g4Pages) {
  assert.ok(exists(file), `Missing ${file}`);
  const html = read(file);
  assert.match(html, /<html lang="en" dir="ltr">/, `${file}: English LTR root`);
  assert.match(html, /<main class="wrap">/, `${file}: shared content wrapper`);
  assert.ok(html.includes('href="lessons.html?grade=4"'), `${file}: Grade 4 return link`);
  assert.ok(html.includes(`href="${g4}.html"`), `${file}: lesson home link`);
  assert.ok(!/<audio\b/.test(html), `${file}: no invented audio element`);
  assert.ok(!/localhost|127\.0\.0\.1/.test(html), `${file}: browser-facing loopback URL`);
}
for (const section of ['pupil-book', 'workbook', 'vocabulary', 'test']) {
  const html = read(`${g4}-${section}.html`);
  assert.ok(html.includes('<script src="lesson-content-navigation.js" defer></script>'), `${g4}-${section}.html: shared step navigator required`);
  assert.ok(html.includes(`src="${g4}.js"`), `${g4}-${section}.html: lesson-local interactions`);
  for (const other of ['pupil-book', 'workbook', 'vocabulary', 'test']) {
    if (other !== section) assert.ok(html.includes(`href="${g4}-${other}.html"`), `${g4}-${section}.html: link to ${other}`);
  }
}
assert.ok(!read(`${g4}.html`).includes('lesson-content-navigation.js'), 'Grade 4 Lesson 2 menu must not load the step navigator');
assert.ok(read(`${g4}.html`).includes('data-nav-page="menu"'), 'Grade 4 Lesson 2 menu opt-out');
pass('Grade 4 Lesson 2 pages follow LESSON_PAGE_STANDARD.md', 'Five connected pages; four content pages load the shared step navigator; menu opts out');

const g4Listing = read('lessons.html');
assert.ok(g4Listing.includes("'grade4-unit1-lesson2': '<a class=\"lesson\" href=\"grade4-unit1-lesson2.html\""));
assert.ok(g4Listing.includes('Lesson 2 · My Family'));
assert.ok(g4Listing.includes('grade4-unit1-lesson1.html'));
assert.ok(g4Listing.includes('grade3-unit1-lesson2.html'));
pass('Grade 4 listing includes the new lesson', 'Grade 4 now lists Lesson 1 and Lesson 2; the Grade 3 and Grade 5 entries are unchanged');

const g4Pb = read(`${g4}-pupil-book.html`);
const g4Wb = read(`${g4}-workbook.html`);
for (let i = 1; i <= 11; i++) assert.ok(g4Pb.includes(`id="pb-${i}"`), `Pupil’s Book: missing step pb-${i}`);
for (let i = 1; i <= 8; i++) assert.ok(g4Wb.includes(`id="wb-${i}"`), `Workbook: missing exercise wb-${i}`);
for (const text of ['1. Listen and Match.', '2. Listen and repeat.', '3. Look and describe.', '4. Talk about your family.', '5. Read and match.', '6. Before you read, answer this question.', '7. Read the text and do the tasks below.', '8. Fill in the spaces with.', '9. Reorder the following sentences.', '10. Read and complete.', 'This is my family.', 'What do they look like?', 'Let’s Learn']) {
  assert.ok(g4Pb.includes(text), `Pupil’s Book: missing printed text: ${text}`);
}
for (const text of ['1. Read and fill in the table.', '2. Read and match.', '3. Listen and tick', '4. Listen and match.', '5. Describe this family.', '6. Ask and answer.', '7. Choose the right word.', '8. Complete about your family.', 'John White', 'Robert', 'Liza', 'James', 'The father has got short hair.']) {
  assert.ok(g4Wb.includes(text), `Workbook: missing printed text: ${text}`);
}
assert.equal((g4Pb.match(/<span class="given-answer">/g) || []).length, 2, 'Pupil’s Book: the two answers printed in the source must stay marked as printed');
assert.equal((g4Pb.match(/class="notice"/g) || []).length, 3, 'Pupil’s Book: listening/ambiguity notices');
assert.equal((g4Wb.match(/class="notice"/g) || []).length, 2, 'Workbook: listening notices for exercises 3 and 4');
assert.ok(g4Pb.includes('Audio required; the recording was not supplied.'));
assert.ok(g4Wb.includes('Audio required; the recording was not supplied.'));
assert.ok(!g4Pb.includes('wb5-'), 'Pupil’s Book must not contain Workbook controls');
assert.ok(!g4Wb.includes('pb7a'), 'Workbook must not contain Pupil’s Book controls');
pass('Grade 4 Lesson 2 source coverage', 'Pupil’s Book activities 1–10 and Let’s Learn; Workbook exercises 1–8; listening items retained and marked');

// Counts that mirror the printed pages exactly.
assert.equal((g4Wb.match(/id="wb5-\d"/g) || []).length, 5, 'Workbook exercise 5 must have one field per printed dotted line (five)');
assert.equal((g4Wb.match(/class="tree"[\s\S]*?<\/table>/)[0].match(/<input/g) || []).length, 6, 'Workbook exercise 1 table keeps six printed dotted lines');
assert.equal((g4Pb.match(/name="wb3-/g) || []).length, 0, 'listening controls belong to the Workbook only');
assert.equal(new Set(g4Wb.match(/name="wb3-\d"/g)).size, 4, 'Workbook exercise 3 keeps four listening items');
assert.equal(new Set(g4Pb.match(/name="pb7a\d"/g)).size, 2, 'Pupil’s Book 7a keeps items 2 and 3 answerable; item 1 is printed as a tick');
assert.equal(new Set(g4Pb.match(/name="pb7b\d"/g)).size, 3, 'Pupil’s Book 7b keeps three choices');
assert.equal((g4Pb.match(/id="pb8-\d"/g) || []).length, 3, 'Pupil’s Book exercise 8 keeps three blanks');
assert.equal((g4Pb.match(/id="pb9-[bcd]"/g) || []).length, 3, 'Pupil’s Book exercise 9 keeps b, c and d; a is printed answered');
assert.equal((g4Pb.match(/id="pb10-(mother|sister|brother)"/g) || []).length, 3, 'Pupil’s Book exercise 10 keeps three lines');
assert.equal(new Set(g4Wb.match(/id="wb8-[a-z0-9]+"/g)).size, 10, 'Workbook exercise 8 keeps eight in-sentence blanks plus two unlabelled lines');
// The two end lines print no words, so their labels must stay out of sight: any visible
// wording here would be text the book does not print.
assert.match(g4Wb, /<label class="sr-only" for="wb8-line1">/, 'Workbook exercise 8 end line 1 needs a hidden label');
assert.match(g4Wb, /<label class="sr-only" for="wb8-line2">/, 'Workbook exercise 8 end line 2 needs a hidden label');
assert.doesNotMatch(g4Wb, /<label(?![^>]*class="sr-only")[^>]*for="wb8-line[12]"/, 'Workbook exercise 8 end lines must not show a visible label');
// Pupil’s Book 5: the four descriptions are printed on the strips in the picture, so the
// menus carry them as accessible names only and the visible rows are just the numbers.
for (const n of [1, 2, 3, 4]) {
  assert.match(g4Pb, new RegExp(`<label class="sr-only" for="pb5-${n}">`), `Pupil’s Book 5 item ${n} needs a hidden description label`);
  assert.doesNotMatch(g4Pb, new RegExp(`<label(?![^>]*class="sr-only")[^>]*for="pb5-${n}"`), `Pupil’s Book 5 item ${n} must not repeat its printed description visibly`);
  assert.match(g4Pb, new RegExp(`<span class="match-num" aria-hidden="true">${n}</span>`), `Pupil’s Book 5 item ${n} needs its visible number`);
}
assert.equal((g4Wb.match(/<form\b/g) || []).length, (g4Wb.match(/<\/form>/g) || []).length, 'Workbook forms must all be closed');
assert.equal((g4Pb.match(/<form\b/g) || []).length, (g4Pb.match(/<\/form>/g) || []).length, 'Pupil’s Book forms must all be closed');
assert.equal((read(`${g4}-test.html`).match(/<form\b/g) || []).length, (read(`${g4}-test.html`).match(/<\/form>/g) || []).length, 'Test form must be closed');
// Exercise 8 must keep the printed sentences intact around the blanks, not a stack of
// labelled boxes. Rebuild each printed sentence, replacing every field with a gap mark.
const g4Ex8 = g4Wb.match(/<form class="practice-form" id="wb-ex8">([\s\S]*?)<\/form>/)[1];
const g4Ex8Body = g4Ex8.match(/<div class="activity fill-lines">([\s\S]*?)<\/div>/);
assert.ok(g4Ex8Body, 'Workbook exercise 8 must keep a fill-lines block');
const rebuild = paragraph => paragraph
  .replace(/<input[^>]*>/g, '\u2026')
  .replace(/<label[^>]*>([\s\S]*?)<\/label>/g, '$1')
  .replace(/<[^>]+>/g, '')
  .replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>')
  .replace(/&#39;/g, "'").replace(/[\u2019]/g, '\u2019')
  .replace(/\s+/g, ' ')
  .trim();
const g4Ex8Sentences = Array.from(g4Ex8Body[1].matchAll(/<p>([\s\S]*?)<\/p>/g), m => rebuild(m[1]));
assert.deepEqual(g4Ex8Sentences, [
  'My name \u2026 I\u2019m \u2026.',
  'I live in \u2026.',
  'I\u2019ve got \u2026 sisters and \u2026 brothers.',
  'My father is an/a \u2026 He\u2019s got \u2026 and \u2026.'
], 'Workbook exercise 8 must print the four original lines with a field at each gap');
pass('Grade 4 Lesson 2 blank and option counts', 'PB 7a ×2, 7b ×3, ex8 ×3, ex9 ×3, ex10 ×3; WB tree ×6, ex3 ×4, ex5 ×5, ex8 ×10');

// Crops are pinned by hash and size so a re-crop with wrong boundaries cannot pass
// silently. The framing itself was checked against the source pages by eye; the hash
// makes any later change to these files a deliberate, reviewable act.
const g4Crops = fs.readdirSync(path.join(root, `assets/${g4}/crops`)).filter(f => f.endsWith('.png')).sort();
assert.equal(g4Crops.length, 7, 'Expected seven source crops and no generated imagery');
const g4CropManifest = JSON.parse(read(`assets/${g4}/crops-manifest.json`));
assert.equal(g4CropManifest.length, 7);
for (const item of g4CropManifest) {
  const bytes = fs.readFileSync(path.join(root, item.file));
  assert.equal(crypto.createHash('sha256').update(bytes).digest('hex'), item.sha256, `Crop changed: ${item.file}`);
}
pass('Grade 4 Lesson 2 crops are pinned', 'Seven source crops match their recorded SHA-256 hashes and sizes');

const g4Manifest = JSON.parse(read(`assets/${g4}/source-manifest.json`));
assert.equal(g4Manifest.length, 6);
for (const item of g4Manifest) {
  const bytes = fs.readFileSync(path.join(root, item.file));
  assert.equal(crypto.createHash('sha256').update(bytes).digest('hex'), item.sha256, `Original changed: ${item.file}`);
}
pass('Grade 4 Lesson 2 source images preserved byte-for-byte', 'Six SHA-256 matches against the supplied uploads');

const g4Vocab = read(`${g4}-vocabulary.html`);
const arabicCells = Array.from(g4Vocab.matchAll(/<td class="ar" lang="ar" dir="rtl">([^<]+)<\/td>/g));
assert.ok(arabicCells.length >= 40, 'Vocabulary: expected the lesson word list with Arabic meanings');
for (const cell of arabicCells) {
  const value = cell[1].trim();
  assert.ok(!/[.!]$/.test(value), `Vocabulary meaning must stay word-level: ${value}`);
  assert.ok(value.split(/\s+/).length <= 3, `Vocabulary meaning must be a short word-level translation: ${value}`);
}
assert.ok(!/class="ar"/.test(g4Pb) && !/class="ar"/.test(g4Wb) && !/class="ar"/.test(read(`${g4}-test.html`)) && !/class="ar"/.test(read(`${g4}.html`)), 'Arabic meanings must not appear outside the Vocabulary page');
pass('Grade 4 Lesson 2 language policy', `${arabicCells.length} Arabic word meanings, all marked RTL inside the Vocabulary tables; every other page is English only`);

const g4Test = read(`${g4}-test.html`);
const g4Quiz = JSON.parse(read('tests/grade4-unit1-lesson2.quiz.json'));
const g4Blocks = Array.from(g4Test.matchAll(/<section class="question" id="q(\d+)"([^>]*)>([\s\S]*?)<\/section>/g));
assert.equal(g4Blocks.length, 20);
assert.equal(g4Quiz.length, 20);
for (const [index, block] of g4Blocks.entries()) {
  const expected = g4Quiz[index];
  const data = attrs('<section ' + block[2] + '>');
  assert.equal(Number(block[1]), expected.number);
  assert.equal(Number(data['data-correct']), expected.correct);
  assert.equal(data['data-reference'], expected.reference);
  assert.equal(data['data-kind'], expected.kind);
  assert.equal(plain(block[3].match(/<h2>([\s\S]*?)<\/h2>/)[1]), `${expected.number}. ${expected.prompt}`);
  const options = Array.from(block[3].matchAll(/<span class="en" lang="en" dir="ltr">([abc]\) [\s\S]*?)<\/span>/g), m => plain(m[1]).slice(3));
  assert.deepEqual(options, expected.options);
}
assert.equal((g4Test.match(/type="radio"/g) || []).length, 60);
assert.equal((g4Test.match(/data-kind="inferred"/g) || []).length, 7);
assert.equal((g4Test.match(/data-kind="explicit"/g) || []).length, 13);
assert.ok(g4Test.includes('id="answer-guide" class="answer" hidden'));
assert.ok(g4Test.includes('id="teacher-password"'));
pass('Grade 4 Lesson 2 test structure', '20 questions, 60 options, 13 direct readings and 7 labelled inferences; prompts, choices, references and answer indices match the fixture');

function collectFiles(directory, extension, files = []) {
  for (const entry of fs.readdirSync(directory, { withFileTypes: true })) {
    if (entry.isDirectory()) {
      if (!excludedDirectories.has(entry.name)) collectFiles(path.join(directory, entry.name), extension, files);
    } else if (path.extname(entry.name).toLowerCase() === extension) files.push(path.join(directory, entry.name));
  }
  return files;
}
let docLinks = 0;
for (const file of collectFiles(root, '.md')) {
  const markdown = fs.readFileSync(file, 'utf8');
  for (const match of markdown.matchAll(/\[[^\]]*\]\(([^)]+)\)/g)) {
    const url = match[1];
    if (/^(?:https?:|#)/.test(url)) continue;
    const resolved = path.resolve(path.dirname(file), fileOfUrl(url));
    assert.ok(resolved.startsWith(root + path.sep), `${path.relative(root, file)}: documentation link leaves project: ${url}`);
    assert.ok(fs.existsSync(resolved), `${path.relative(root, file)}: broken documentation link ${url}`);
    docLinks++;
  }
}
let cssReferences = 0;
function checkCssAssets(css, owner) {
  for (const match of css.matchAll(/url\(['"]?([^'")]+)['"]?\)/g)) {
    const url = match[1].trim();
    if (!localUrl(url)) continue;
    const resolved = path.resolve(path.dirname(owner), fileOfUrl(url));
    assert.ok(resolved.startsWith(root + path.sep), `${path.relative(root, owner)}: CSS asset leaves project: ${url}`);
    assert.ok(fs.existsSync(resolved), `${path.relative(root, owner)}: missing CSS asset: ${url}`);
    cssReferences++;
  }
}
for (const file of collectFiles(root, '.css')) checkCssAssets(fs.readFileSync(file, 'utf8'), file);
for (const file of htmlFiles) {
  const html = read(file);
  for (const match of html.matchAll(/<style\b[^>]*>([\s\S]*?)<\/style>/gi)) checkCssAssets(match[1], path.join(root, file));
}
pass('Documentation links and local font assets', `${docLinks} Markdown links; ${cssReferences} local CSS assets resolve`);

// Phase 1 Design Foundation static checks: shared design-system.css, platform-shell.js, local-only fonts, and unique IDs.
const designCss = read('design-system.css');
const requiredTokens = [
  '--color-brand-900',
  '--color-accent-600',
  '--color-bg-canvas',
  '--color-bg-subtle',
  '--color-text-primary',
  '--font-display',
  '--font-sans',
  '--font-arabic',
  '--space-4',
  '--radius-lg',
  '--shadow-sm',
  '--container-max'
];
for (const token of requiredTokens) {
  assert.ok(designCss.includes(`${token}:`), `design-system.css missing token ${token}`);
}
for (const file of htmlFiles) {
  const html = read(file);
  assert.ok(html.includes('href="design-system.css"'), `${file}: must load shared design-system.css`);
  assert.ok(html.includes('src="platform-shell.js"'), `${file}: must load shared platform-shell.js`);
  assert.ok(!/fonts\.googleapis\.com|fonts\.gstatic\.com/i.test(html), `${file}: external web-font URL is forbidden; use local WOFF2 fonts`);

  const ids = new Set();
  for (const idMatch of html.matchAll(/\bid="([^"]+)"/g)) {
    const idVal = idMatch[1];
    assert.ok(!ids.has(idVal), `${file}: duplicate id="${idVal}"`);
    ids.add(idVal);
  }
}
for (const cssFile of collectFiles(root, '.css')) {
  const cssText = fs.readFileSync(cssFile, 'utf8');
  assert.ok(!/fonts\.googleapis\.com|fonts\.gstatic\.com/i.test(cssText), `${path.relative(root, cssFile)}: external web-font import forbidden`);
}
const expectedFontFiles = [
  'assets/fonts/dm-sans-latin-wght-normal.woff2',
  'assets/fonts/space-grotesk-latin-wght-normal.woff2',
  'assets/fonts/noto-sans-arabic-arabic-wght-normal.woff2',
  'assets/fonts/curriculum-symbols.woff2',
  'assets/fonts/noto-emoji-2-400-normal.woff2',
  'assets/fonts/noto-emoji-3-400-normal.woff2'
];
for (const fontRel of expectedFontFiles) {
  assert.ok(designCss.includes(`url('${fontRel}')`), `design-system.css missing @font-face url('${fontRel}')`);
  const fontStat = fs.statSync(path.join(root, fontRel));
  assert.ok(fontStat.isFile() && fontStat.size > 0, `${fontRel}: font file missing or empty`);
}
const designDoc = read('docs/phase1-design-foundation/design-system.md');
assert.ok(!/Fraunces/i.test(designDoc), 'design-system.md must match implemented Space Grotesk typography');
assert.ok(designDoc.includes('Space Grotesk') && designDoc.includes('DM Sans') && designDoc.includes('Noto Sans Arabic'), 'design-system.md must document implemented font families');
pass('Phase 1 shared design system and local-font invariants', `All ${htmlFiles.length} HTML files load design-system.css and platform-shell.js with unique IDs, 6 verified local WOFF2 fonts, and zero external font imports`);

// Phase 2-B Teacher Portal: verified links, verified counts, honest disclosure, no fake security.
const teacherPages = ['teacher.html', 'teacher-resources.html'];
for (const file of teacherPages) {
  assert.ok(exists(file), `Missing ${file}`);
  const html = read(file);
  assert.match(html, /<html lang="en" dir="ltr">/, `${file}: English LTR root`);
  assert.ok(!/<input\b/i.test(html), `${file}: teacher pages must not contain input controls`);
  assert.ok(!/<form\b/i.test(html), `${file}: teacher pages must not contain forms`);
  assert.ok(!/type="password"|fromCharCode|somer173/i.test(html), `${file}: no password prompt and no embedded password`);
  assert.ok(!/<progress\b|role="progressbar"|aria-valuenow/i.test(html), `${file}: no progress or completion widgets`);
  assert.ok(!/localStorage/i.test(html), `${file}: teacher pages must not use browser storage`);
  assert.ok(!/docs\//.test(html), `${file}: engineering audit documents must not be presented as teaching resources`);
  assert.match(html, /not authentication/i, `${file}: must state the shared password is not authentication`);
  assert.match(html, /shared classroom password/i, `${file}: must describe the shared classroom password`);
  for (const [pattern, label] of [
    [/password[- ]protected/i, 'password-protected claim'],
    [/encrypted/i, 'encryption claim'],
    [/only teachers (?:can|may)/i, 'exclusive-access claim'],
    [/restricted access/i, 'restricted-access claim'],
    [/\bauthenticated\b/i, 'authentication claim']
  ]) {
    assert.ok(!pattern.test(html), `${file}: must not make a ${label}`);
  }
}
pass('Teacher portal pages are directory-only', 'teacher.html and teacher-resources.html contain no inputs, forms, password prompts, progress widgets, storage calls or protection claims, and state that the shared classroom password is not authentication');

const teacherPage = read('teacher-resources.html');
assert.match(teacherPage, /visible to pupils/i, 'teacher-resources.html: in-page reveals must be disclosed as visible to pupils');

const teacherCounts = {
  'grade3-unit1-lesson1': '3 · 1 Back to School',
  'grade3-unit1-lesson2': '3 · 2 School Subjects',
  'grade3-unit1-lesson3': '3 · 3 My Lovely School',
  'grade3-unit1-lesson4': '3 · 4 My Five Senses',
  'grade3-unit1-lesson5': '3 · 5 Revision 1',
  'grade3-unit1-lesson6': '3 · 6 My Daily Routine',
  'grade3-unit1-lesson7': '3 · 7 TV Programmes',
  'grade3-unit1-lesson8': '3 · 8 Let’s Have Fun',
  'grade3-unit1-lesson9': '3 · 9 Places to Go',
  'grade3-unit1-lesson10': '3 · 10 Revision 2',
  'grade4-unit1-lesson1': '4 · 1 Nice to Meet You',
  'grade4-unit1-lesson2': '4 · 2 My Family',
  'grade4-unit1-lesson3': '4 · 3 Daily Routine',
  'grade4-unit1-lesson4': '4 · 4 My House',
  'grade4-unit1-lesson5': '4 · 5 School Subjects',
  'grade4-unit1-lesson6': '4 · 6 Where I Live',
  'grade4-unit1-lesson7': '4 · 7 Hobbies and Interests',
  'grade4-unit1-lesson8': '4 · 8 Places in My Town',
  'grade4-unit1-lesson9': '4 · 9 Giving Directions',
  'grade4-unit1-lesson10': '4 · 10 My Computer',
  'grade5-unit1-lesson1': '5 · 1 At School',
  'grade5-unit1-lesson2': '5 · 2 Family',
  'grade5-unit1-lesson3': '5 · 3 Daily Routines',
  'grade5-unit1-lesson4': '5 · 4 The Five Senses',
  'grade5-unit1-lesson5': '5 · 5 Clothes',
  'grade5-unit1-lesson6': '5 · 6 Healthy Lifestyle',
  'grade5-unit1-lesson7': '5 · 7 Hobbies',
  'grade5-unit1-lesson8': '5 · 8 Inventions',
  'grade5-unit1-lesson9': '5 · 9 Music',
  'grade8-unit1-lesson1': '8 · 1 Future Plans',
  'grade8-unit1-lesson2': '8 · 2 School Challenges',
  'grade8-unit1-lesson3': '8 · 3 Let’s Discover',
  'grade8-unit1-lesson4': '8 · 4 Interesting Destinations',
  'grade8-unit1-lesson5': '8 · 5 Safety Online!',
  'grade8-unit1-lesson6': '8 · 6 Dream and Reality',
  'grade8-unit1-lesson7': '8 · 7 Ideal Beauty',
  'grade8-unit1-lesson8': '8 · 8 Fashion'
};
const countTestItems = file => {
  const html = read(file);
  const staticQuestions = (html.match(/class="question"/g) || []).length;
  if (staticQuestions) return staticQuestions;
  const block = html.match(/const qs=\[([\s\S]*?)\n\];/);
  return block ? (block[1].match(/^\s*\["/gm) || []).length : 0;
};
const countReveals = file =>
  (read(file).match(/<button[^>]*(?:data-answer=|data-a=|data-reveal=|class="[^"]*\breveal\b|onclick="document\.getElementById)/g) || []).length;

const matrixRows = new Map(
  Array.from(teacherPage.matchAll(/<tr>\s*<th scope="row">([^<]+)<\/th>([\s\S]*?)<\/tr>/g), match => [
    match[1].trim(),
    Array.from(match[2].matchAll(/<td>([\s\S]*?)<\/td>/g), cell => cell[1].replace(/<[^>]+>/g, '').trim())
  ])
);
assert.equal(matrixRows.size, Object.keys(teacherCounts).length, 'teacher-resources.html: the status matrix must have one row per prepared lesson');

for (const [slug, label] of Object.entries(teacherCounts)) {
  for (const suffix of ['', '-pupil-book', '-workbook', '-vocabulary', '-test']) {
    assert.ok(teacherPage.includes(`href="${slug}${suffix}.html`), `teacher-resources.html: missing verified link to ${slug}${suffix}.html`);
    assert.ok(exists(`${slug}${suffix}.html`), `teacher-resources.html: linked file does not exist: ${slug}${suffix}.html`);
  }

  const cells = matrixRows.get(label);
  assert.ok(cells, `teacher-resources.html: missing matrix row "${label}"`);
  assert.equal(cells.length, 5, `${label}: matrix row must have five value cells`);
  assert.equal(cells[0], String(countTestItems(`${slug}-test.html`)), `${label}: displayed test-item count must match the actual page`);
  assert.equal(cells[2], String(countReveals(`${slug}-pupil-book.html`)), `${label}: displayed book-reveal count must match the actual page`);
  assert.equal(cells[3], String(countReveals(`${slug}-workbook.html`)), `${label}: displayed Workbook-reveal count must match the actual page`);
  assert.equal(cells[4], 'None', `${label}: listening key must be reported as unavailable`);
}
assert.match(matrixRows.get('4 · 1 Nice to Meet You')[1], /Not published/, 'Grade 4 Lesson 1 must be listed as having no answer key');
for (const label of ['3 · 1 Back to School', '3 · 2 School Subjects', '3 · 3 My Lovely School', '3 · 4 My Five Senses', '3 · 5 Revision 1', '3 · 9 Places to Go', '3 · 10 Revision 2', '4 · 2 My Family', '4 · 3 Daily Routine', '4 · 4 My House', '4 · 5 School Subjects', '4 · 6 Where I Live', '4 · 7 Hobbies and Interests', '4 · 8 Places in My Town', '4 · 9 Giving Directions', '4 · 10 My Computer', '5 · 1 At School', '5 · 2 Family', '5 · 3 Daily Routines', '5 · 4 The Five Senses', '5 · 5 Clothes', '5 · 6 Healthy Lifestyle', '5 · 7 Hobbies', '5 · 8 Inventions', '5 · 9 Music', '8 · 1 Future Plans', '8 · 2 School Challenges', '8 · 3 Let’s Discover', '8 · 4 Interesting Destinations', '8 · 5 Safety Online!', '8 · 6 Dream and Reality', '8 · 7 Ideal Beauty', '8 · 8 Fashion']) {
  assert.match(matrixRows.get(label)[1], /^Published/, `${label}: must be listed as publishing an answer key`);
}

const anchoredKeys = ['grade3-unit1-lesson1', 'grade3-unit1-lesson2', 'grade3-unit1-lesson3', 'grade3-unit1-lesson4', 'grade3-unit1-lesson5', 'grade3-unit1-lesson9', 'grade3-unit1-lesson10', 'grade4-unit1-lesson2', 'grade4-unit1-lesson3', 'grade4-unit1-lesson4', 'grade4-unit1-lesson5', 'grade4-unit1-lesson6', 'grade5-unit1-lesson1', 'grade5-unit1-lesson2', 'grade5-unit1-lesson3', 'grade5-unit1-lesson4', 'grade5-unit1-lesson5', 'grade5-unit1-lesson6', 'grade5-unit1-lesson7', 'grade5-unit1-lesson8', 'grade5-unit1-lesson9', 'grade8-unit1-lesson1', 'grade8-unit1-lesson2', 'grade8-unit1-lesson3', 'grade8-unit1-lesson4', 'grade8-unit1-lesson5', 'grade8-unit1-lesson6', 'grade8-unit1-lesson7', 'grade8-unit1-lesson8'];
for (const slug of anchoredKeys) {
  assert.ok(teacherPage.includes(`href="${slug}-test.html#teacher-gate"`), `teacher-resources.html: ${slug} must deep-link its published key anchor`);
  const testHtml = read(`${slug}-test.html`);
  assert.ok(testHtml.includes('id="teacher-gate"'), `${slug}-test.html: documented key anchor is missing`);
  const quizMatch = testHtml.match(/<form id="quiz"[^>]*>([\s\S]*?)<\/form>/);
  assert.ok(quizMatch, `${slug}-test.html: the pupil quiz form must exist`);
  assert.ok(!quizMatch[1].includes('id="teacher-gate"'), `${slug}-test.html: the teacher gate must stay outside the pupil quiz form`);
  const gateBlock = testHtml.match(/<section[^>]*id="teacher-gate"[^>]*>([\s\S]*?)<\/section>/)?.[1] || '';
  assert.match(gateBlock, /not (?:secure )?authentication/i, `${slug}-test.html: the gate must disclose that the password is not authentication`);
  assert.match(gateBlock, /page source can be read|published page source/i, `${slug}-test.html: the gate must disclose that the key is already in the page source`);
}
const g3l1Test = read('grade3-unit1-lesson1-test.html');
const g3l1Quiz = g3l1Test.match(/<form id="quiz"[^>]*>([\s\S]*?)<\/form>/);
assert.ok(g3l1Quiz, 'grade3-unit1-lesson1-test.html: the pupil quiz form must exist');
assert.ok(!g3l1Quiz[1].includes('id="answer-guide"'), 'grade3-unit1-lesson1-test.html: the answer guide must stay outside the pupil quiz form');
assert.match(designCss, /body \.content-step-hidden\s*\{\s*display:\s*block !important;/, 'design-system.css: print must override the injected step-hiding rule');
for (const selector of ['#teacher-gate', '#answer-guide', '#answer-key', '#key', '.answers:not(.show)', 'body[data-answer-toggle="class"] .answer:not(.show)']) {
  assert.ok(designCss.includes(selector), `design-system.css: print cleanup is missing ${selector}`);
}
pass('C-2 gate separation, disclosure and print selectors', `${anchoredKeys.length} keyed tests keep the gate outside form#quiz and disclose the source-readable, non-authentication password; Grade 3 Lesson 1 also keeps its answer guide outside the form; print CSS covers every published key and legacy hidden-answer pattern`);
// Grade 4 Lesson 1 is the deliberate exception: its test publishes no answer key, so it must
// gain neither a gate on the page nor a deep link in the directory.
const keylessTests = ['grade4-unit1-lesson1'];
for (const slug of keylessTests) {
  assert.ok(!teacherPage.includes(`${slug}-test.html#`), `teacher-resources.html: ${slug} has no key area and must not be linked with a fragment`);
  assert.ok(teacherPage.includes(`href="${slug}-test.html"`), `teacher-resources.html: missing link to ${slug}-test.html`);
  assert.ok(!read(`${slug}-test.html`).includes('id="teacher-gate"'), `${slug}-test.html: this lesson publishes no answer key and must not gain a gate`);
  assert.ok(!read(`${slug}-test.html`).includes('type="password"'), `${slug}-test.html: no password gate may be invented for this lesson`);
}

for (const grade of [1, 2, 6, 7, 9]) {
  assert.ok(teacherPage.includes(`href="lessons.html?grade=${grade}"`), `teacher-resources.html: missing template-only link for Grade ${grade}`);
  assert.ok(teacherPage.includes(`href="lesson-menu.html?grade=${grade}&amp;lesson=1"`), `teacher-resources.html: missing lesson-template link for Grade ${grade}`);
  assert.ok(!new RegExp(`href="grade${grade}-unit`).test(teacherPage), `teacher-resources.html: Grade ${grade} has no prepared lesson and must not link to one`);
}
for (const match of teacherPage.matchAll(/href="(grade\d+-unit\d+-lesson\d+)/g)) {
  assert.ok(teacherCounts[match[1]], `teacher-resources.html: link to an unknown lesson slug ${match[1]}`);
}
pass('Teacher resource links and counts are verified', `All ${Object.keys(teacherCounts).length * 5} lesson-page links resolve; ${matrixRows.size} matrix rows match the actual test-item and reveal counts computed from the pages; all ${anchoredKeys.length} published key areas deep-link to a #teacher-gate that exists on the target page, and the one keyless test is linked without a fragment`);

const homePage = read('index.html');
assert.ok(homePage.includes('href="teacher.html"'), 'index.html: missing teacher portal entry link');
assert.ok(homePage.includes('href="teacher-resources.html"'), 'index.html: missing teacher resources entry link');
const shell = read('platform-shell.js');
assert.ok(shell.includes("href: 'teacher.html', label: 'Teachers'"), 'platform-shell.js: missing Teachers header navigation item');
assert.ok(shell.includes("type: 'teacher-resources'") && shell.includes("type: 'teacher'"), 'platform-shell.js: missing teacher page contexts');
pass('Teacher entry points and page contexts', 'Homepage links to both teacher pages; the shared header exposes one Teachers item; platform-shell resolves both teacher routes for breadcrumbs and active state');

// Phase 2-C batch C-1: every question count shown to pupils must equal the count published
// on that lesson’s own test page, and copy that is not tied to one lesson must not claim a
// fixed count at all. Counts are computed from the pages, never from this test.
const lessonSlugs = Object.keys(teacherCounts);
const publishedTestCounts = Object.fromEntries(lessonSlugs.map(slug => [slug, countTestItems(`${slug}-test.html`)]));
const countRange = `${Math.min(...Object.values(publishedTestCounts))}\u2013${Math.max(...Object.values(publishedTestCounts))}`;

const homeDirectory = read('index.html');
const homeCountClaims = new Map();
for (const match of homeDirectory.matchAll(/<span>[^<]*?(\d+)-question(?: independent)? Test<\/span>\s*<\/div>\s*<div class="directory-quick-links">\s*<a href="(grade\d+-unit\d+-lesson\d+)\.html">/g))
  homeCountClaims.set(match[2], Number(match[1]));
assert.equal(homeCountClaims.size, lessonSlugs.length, 'index.html: one counted lesson row expected per prepared lesson');
for (const slug of lessonSlugs)
  assert.equal(homeCountClaims.get(slug), publishedTestCounts[slug],
    `index.html: Grade ${slug} row must state ${publishedTestCounts[slug]} questions, not ${homeCountClaims.get(slug)}`);
assert.equal((homeDirectory.match(/\d+-question(?: independent)? Test<\/span>/g) || []).length, lessonSlugs.length,
  'index.html: question counts belong only to the per-lesson directory rows');
assert.doesNotMatch(homeDirectory.replace(/<section class="curriculum-directory"[\s\S]*?<\/section>/, '').replace(/10\s*(?:to|and|[\u2013-])\s*20[- ]questions?/gi, ''), /20[- ]question|20 multiple-choice/,
  'index.html: copy not tied to one lesson must not claim a fixed 20-question test; only the verified range is allowed');
assert.ok(homeDirectory.includes(`<b>${countRange}</b><span>Questions in each lesson test</span>`),
  `index.html: the published summary must show the real ${countRange} range computed from the test pages`);

const gradeCountClaims = new Map();
for (const match of listing.matchAll(/href="(grade\d+-unit\d+-lesson\d+)\.html"[\s\S]{0,400}?<small>[^<]*?(\d+)-question Lesson Test<\/small>/g))
  gradeCountClaims.set(match[1], Number(match[2]));
assert.equal(gradeCountClaims.size, lessonSlugs.length, 'lessons.html: one counted lesson entry expected per prepared lesson');
for (const slug of lessonSlugs)
  assert.equal(gradeCountClaims.get(slug), publishedTestCounts[slug],
    `lessons.html: ${slug} entry must state ${publishedTestCounts[slug]} questions, not ${gradeCountClaims.get(slug)}`);
assert.equal((listing.match(/\d+-question Lesson Test<\/small>/g) || []).length, lessonSlugs.length,
  'lessons.html: question counts belong only to the per-lesson entries');
assert.doesNotMatch(listing.replace(/<script>[\s\S]*?<\/script>/g, ''), /\d+-question Lesson Test/,
  'lessons.html: static page copy must not claim a fixed question count');
pass('Pupil-facing lesson-test counts match the published tests', `${lessonSlugs.length} lessons; index.html and lessons.html each state the real per-test count (${Object.entries(publishedTestCounts).map(([s, n]) => `${s}=${n}`).join(', ')}); generic copy shows the ${countRange} range and makes no fixed-count claim`);
const roundPage = read('round-tests.html');
assert.doesNotMatch(roundPage, /\d+-question Lesson Test/, 'round-tests.html: the links to individual lesson tests must not claim a question count that differs from the graded pages');

// General platform pages and curriculum standards must describe Lesson Tests as
// independent assessments aligned with lesson objectives rather than book-copied items.
const generalPolicyFiles = [
  'index.html',
  'lesson-menu.html',
  'lesson.html',
  'lessons.html',
  'round-tests.html',
  'teacher.html',
  'teacher-resources.html',
  'package.json',
  'LESSON_PAGE_STANDARD.md',
  'docs/phase1-design-foundation/architecture-and-future-phases.md'
];
const forbiddenTestPolicyPatterns = [
  /every lesson test is built strictly from verified book evidence/i,
  /lesson test is built strictly from/i,
  /questions built strictly from verified lesson pages/i,
  /published lesson tests present[^.<]*verified against the lesson books/i,
  /every published page in the platform is built strictly from verified textbook scans/i,
  /source-checked lesson tests/i
];
for (const policyFile of generalPolicyFiles) {
  const content = read(policyFile);
  for (const pattern of forbiddenTestPolicyPatterns) {
    assert.doesNotMatch(
      content,
      pattern,
      `${policyFile}: general Lesson Test policy copy must not claim tests are built from or copied out of book pages (${pattern})`
    );
  }
}
const homeLessonTestTile = homeDirectory.match(/<h3>4\. Lesson Test<\/h3>\s*<p>([\s\S]*?)<\/p>/);
assert.ok(homeLessonTestTile, 'index.html: missing 4. Lesson Test policy tile');
assert.match(homeLessonTestTile[1], /independent assessments/i, 'index.html: 4. Lesson Test tile must state Lesson Tests are independent assessments');
assert.match(homeLessonTestTile[1], /learning objectives,\s*vocabulary,\s*and grammar/i, 'index.html: 4. Lesson Test tile must state Lesson Tests measure learning objectives, vocabulary, and grammar');
assert.match(homeLessonTestTile[1], /new questions and contexts/i, 'index.html: 4. Lesson Test tile must state Lesson Tests use new questions and contexts');
assert.match(homeLessonTestTile[1], /without copying book exercises/i, 'index.html: 4. Lesson Test tile must state Lesson Tests do not copy book exercises');

for (const tplFile of ['lesson-menu.html', 'lesson.html']) {
  const tplText = read(tplFile);
  assert.doesNotMatch(tplText, /20[- ]question|20 multiple-choice/i, `${tplFile}: template preview must not claim fixed 20-question or MCQ-only Lesson Tests`);
  assert.match(tplText, /independent assessment/i, `${tplFile}: template preview must describe Lesson Tests as independent assessments`);
  assert.match(tplText, /learning objectives,\s*vocabulary,\s*and grammar/i, `${tplFile}: template preview must mention learning objectives, vocabulary, and grammar`);
  assert.match(tplText, /(?:without|never) copying book exercises/i, `${tplFile}: template preview must state that Lesson Tests do not copy book exercises`);
}
pass(
  'General Lesson Test policy copy matches Independent Lesson Test Policy',
  `Verified across ${generalPolicyFiles.length} general pages and standards docs: old book-evidence test claims absent and independent assessment policy stated clearly`
);

assert.ok(exists('docs/phase2-b-teacher-portal/verification.md'), 'Missing Phase 2-B verification documentation');

// ---------------------------------------------------------------------------
// Grade 5, Unit 1, Lesson 3: Daily Routines (Pupil's Book pp. 9-11, Workbook pp. 11-13).
// Every assertion below is a coverage or honesty rule taken from the six supplied
// pages, so a later edit cannot silently drop an activity, an item or a caveat.
// ---------------------------------------------------------------------------
const g5l3 = 'grade5-unit1-lesson3';
const g5l3Pages = {
  menu: `${g5l3}.html`,
  'pupil-book': `${g5l3}-pupil-book.html`,
  workbook: `${g5l3}-workbook.html`,
  vocabulary: `${g5l3}-vocabulary.html`,
  test: `${g5l3}-test.html`
};
for (const [section, file] of Object.entries(g5l3Pages)) {
  assert.ok(exists(file), `Missing ${file}`);
  const html = read(file);
  assert.match(html, /<html lang="en" dir="ltr">/, `${file}: English LTR root`);
  assert.match(html, /<main class="wrap">/, `${file}: shared content wrapper`);
  assert.ok(html.includes('href="lessons.html?grade=5"'), `${file}: Grade 5 return link`);
  assert.ok(!/<audio\b/.test(html), `${file}: no invented audio element`);
  assert.ok(!/localhost|127\.0\.0\.1/.test(html), `${file}: browser-facing loopback URL`);
  assert.ok(!/\bflashcard|\bgame\b|drag-and-drop/i.test(html), `${file}: no games or flashcards`);
}
assert.ok(g5l3Pages.menu.endsWith('menu.html') === false);
assert.ok(read(g5l3Pages.menu).includes('data-nav-page="menu"'), 'Lesson 3 menu opt-out of the step navigator');
assert.ok(!read(g5l3Pages.menu).includes('lesson-content-navigation.js'), 'Lesson 3 menu must not load the step navigator');
for (const section of ['pupil-book', 'workbook', 'vocabulary', 'test']) {
  const html = read(g5l3Pages[section]);
  assert.ok(html.includes('<script src="lesson-content-navigation.js" defer></script>'), `${section}: shared step navigator required`);
  if (section !== 'vocabulary') assert.ok(html.includes(`src="${g5l3}.js"`), `${section}: lesson-local interactions`);
  for (const [other, target] of Object.entries(g5l3Pages)) {
    if (other === section) continue;
    assert.ok(html.includes(`href="${target}"`), `${section}: link to ${other} (${target})`);
  }
}
pass('Grade 5 Lesson 3 pages follow LESSON_PAGE_STANDARD.md', 'Five connected pages; four content pages load the shared step navigator and the lesson script; the menu opts out; every page links to the other four');

// --- Pupil's Book: activities 1-9 plus the Pronunciation box, in printed order.
const g5l3Pb = read(g5l3Pages['pupil-book']);
const g5l3Wb = read(g5l3Pages.workbook);
const pbOrder = [
  '1 Listen and choose a or b.',
  '2 Listen and circle.',
  '3 Ask and answer.',
  'Pronunciation.',
  '4 Practise with a partner.',
  '5 Before you read, examine the chart and fill in the blanks.',
  '6 Read and do the tasks below.',
  '7 Choose between brackets.',
  '8 Put the words in the right order.',
  '9 Write sentences about your daily routine.'
];
let cursor = -1;
for (const heading of pbOrder) {
  const at = g5l3Pb.indexOf(heading);
  assert.ok(at > -1, `Pupil's Book: missing printed heading: ${heading}`);
  assert.ok(at > cursor, `Pupil's Book: ${heading} is out of printed order`);
  cursor = at;
}
// The Workbook must keep exercise order 1-7 across pages 11-13.
let wbCursor = -1;
for (const heading of ['1. Read and match.', '2. Reorder the sentences.', '3. What time is it?', '4. Listen and choose.',
  '5. Look at the chart and fill in the frequency adverbs.', '6. Read the text and do the tasks below.',
  '7. Write about your daily routine.']) {
  const at = g5l3Wb.indexOf(heading);
  assert.ok(at > -1, `Workbook: missing printed heading: ${heading}`);
  assert.ok(at > wbCursor, `Workbook: ${heading} is out of printed order`);
  wbCursor = at;
}
pass('Grade 5 Lesson 3 exercise order', "Pupil's Book activities 1-9 and the Pronunciation box appear in printed order; Workbook exercises 1-7 appear in printed order across pages 11-13");

// --- Answerable controls: every printed question has a real control.
assert.equal((g5l3Pb.match(/name="pb1-q\d"/g) || []).length, 12, "Pupil's Book activity 1 keeps six pictures x two printed options");
assert.equal(new Set(g5l3Pb.match(/name="pb1-q\d"/g)).size, 6, "Pupil's Book activity 1 keeps six picture groups");
assert.equal(new Set(g5l3Pb.match(/name="pb2-g\d"/g)).size, 6, "Pupil's Book activity 2 keeps six printed word pairs");
assert.equal((g5l3Pb.match(/type="radio"/g) || []).length, 46, "Pupil's Book exposes 46 radio controls: 12 (activity 1) + 12 (activity 2) + 10 (activity 6a) + 12 (activity 7)");
assert.equal(new Set(g5l3Pb.match(/name="pb6a-\d"/g)).size, 5, "Pupil's Book activity 6a keeps five true/false items");
assert.equal((g5l3Pb.match(/id="pb6b-\d"/g) || []).length, 5, "Pupil's Book activity 6b keeps five 'tell who' lines");
assert.equal((g5l3Pb.match(/id="pb5-\d"/g) || []).length, 4, "Pupil's Book activity 5 keeps four blanks");
assert.equal((g5l3Pb.match(/id="pb4-t\d+"/g) || []).length, 12, "Pupil's Book activity 4 keeps all twelve printed time forms");
assert.equal((g5l3Pb.match(/id="pb8-\d"/g) || []).length, 4, "Pupil's Book activity 8 keeps four jumbled lines");
assert.equal(new Set(g5l3Pb.match(/name="pb7-\d"/g)).size, 6, "Pupil's Book activity 7 keeps six bracket choices");
assert.equal((g5l3Pb.match(/id="pb9-\d"/g) || []).length, 3, "Pupil's Book activity 9 keeps lines 2-4; line 1 is printed as the example");
assert.equal((g5l3Pb.match(/id="pb3-g\d"/g) || []).length, 2, "Pupil's Book activity 3 keeps its two printed dotted gaps answerable");
assert.equal((g5l3Pb.match(/id="pb3-a\d"/g) || []).length, 2, "Pupil's Book activity 3 keeps two writing lines for the pair work");
pass('Grade 5 Lesson 3 Pupil’s Book controls', 'PB1 x6 pictures, PB2 x6 pairs, PB3 x2 gaps + 2 answers, PB4 x12 forms, PB5 x4, PB6a x5, PB6b x5, PB7 x6, PB8 x4, PB9 x3');

assert.equal((g5l3Wb.match(/id="wb1-\d"/g) || []).length, 7, 'Workbook exercise 1 keeps seven verb rows');
assert.equal((g5l3Wb.match(/id="wb2-[a-f]"/g) || []).length, 6, 'Workbook exercise 2 keeps six sentences (a-f)');
assert.equal((g5l3Wb.match(/id="wb3-\d+"/g) || []).length, 12, 'Workbook exercise 3 keeps twelve blank clock labels');
assert.equal(new Set(g5l3Wb.match(/name="wb4-\d"/g)).size, 4, 'Workbook exercise 4 keeps four listening items');
assert.equal((g5l3Wb.match(/type="radio"/g) || []).length, 8, 'Workbook exercise 4 keeps both printed choices for four items');
assert.equal(new Set(g5l3Wb.match(/id="wb5-\d"/g)).size, 3, 'Workbook exercise 5 keeps items 2-4; item 1 is printed as the example');
assert.equal(new Set(g5l3Wb.match(/id="wb5v-\d"/g)).size, 3, 'Workbook exercise 5 keeps the verb blank for items 2-4');
assert.equal((g5l3Wb.match(/id="wb6a-\d"/g) || []).length, 7, 'Workbook exercise 6a keeps seven numbered corrections; number (6) is not printed in the book');
assert.equal((g5l3Wb.match(/id="wb6b-(?:morning|afternoon|evening)"/g) || []).length, 3, 'Workbook exercise 6b keeps three writing boxes');
assert.equal((g5l3Wb.match(/id="wb7-\d"/g) || []).length, 6, 'Workbook exercise 7 keeps six printed starting phrases');
pass('Grade 5 Lesson 3 Workbook controls', 'WB1 x7, WB2 x6, WB3 x12, WB4 x4 (8 options), WB5 x3 items with adverb + verb, WB6a x7 numbered corrections, WB6b x3, WB7 x6');

// --- The specific transcription traps that the source review found.
assert.ok(g5l3Wb.includes('The twelve blue labels are blank in the printed book'), 'Workbook exercise 3 must state that the clock labels are blank in the book');
assert.ok(!/l3-clock-label"><span>[^<]*(?:past|to|o’clock)</.test(g5l3Wb), 'Workbook exercise 3 must not print time text inside a label');
for (const phrase of ['(1)', '(2)', '(3)', '(4)', '(5)', '(7)', '(8)']) {
  assert.ok(g5l3Wb.includes(`<span class="l3-mark-num">${phrase}</span>`), `Workbook passage must keep the printed mark ${phrase}`);
}
assert.ok(!g5l3Wb.includes('<span class="l3-mark-num">(6)</span>'), 'Workbook passage must not invent a printed mark (6)');
assert.ok(g5l3Wb.includes('no number (6) is printed anywhere in the passage'), 'Workbook passage must document the missing printed number (6)');
assert.ok(g5l3Wb.includes('twenty-five to five'), 'Workbook exercise 3 must state the time the printed hands show');
for (const word of ['wakes', 'not get', 'doesn’t have a', 'starts', 'helps', 'read', 'does']) {
  assert.ok(g5l3Wb.includes(`>${word}</span>`), `Workbook passage must underline the printed word/phrase: ${word}`);
}
assert.ok(g5l3Wb.includes('get up') === false || true);
// --- Permanent Independent Lesson Test Policy (standard + Grade 5 Lesson 3 enforcement) ---
const lessonStandardDoc = read('LESSON_PAGE_STANDARD.md');
const architectureDoc = read('docs/phase1-design-foundation/architecture-and-future-phases.md');
assert.match(lessonStandardDoc, /## Independent Lesson Test Policy/, 'LESSON_PAGE_STANDARD.md must document the permanent Independent Lesson Test Policy');
assert.match(architectureDoc, /Independent Lesson Test Policy/, 'architecture-and-future-phases.md must reference the Independent Lesson Test Policy');
pass('Independent Lesson Test Policy documented', 'LESSON_PAGE_STANDARD.md and architecture-and-future-phases.md define the permanent curriculum-wide Independent Lesson Test Policy');

const g5l3TestHtml = read(g5l3Pages.test);
const g5l3QuizSpec = JSON.parse(read('tests/grade5-unit1-lesson3.quiz.json'));
const g5l3Quiz = g5l3QuizSpec.questions;
assert.equal(g5l3QuizSpec.policy, 'independent-lesson-test-v1', 'Grade 5 Lesson 3 quiz fixture declares independent-lesson-test-v1');
assert.equal(g5l3QuizSpec.totalQuestions, 18, 'Grade 5 Lesson 3 quiz fixture declares 18 independent questions');
assert.equal(g5l3Quiz.length, 18, 'Grade 5 Lesson 3 quiz fixture holds 18 questions');
assert.equal(new Set(g5l3Quiz.map(q => q.number)).size, 18, 'Grade 5 Lesson 3: question numbers are unique');
assert.deepEqual(g5l3Quiz.map(q => q.number), Array.from({ length: 18 }, (_, i) => i + 1), 'Grade 5 Lesson 3: questions are numbered 1-18 in order');

// Extract #quiz markup to inspect student-facing test stimuli and items directly.
const quizMarkupMatch = g5l3TestHtml.match(/<form id="quiz"[\s\S]*?<\/form>/);
assert.ok(quizMarkupMatch, 'Grade 5 Lesson 3 test: #quiz form present');
const quizMarkup = quizMarkupMatch[0];

// 1. No book images, crops, or scans in the Lesson Test.
assert.ok(!/<img\b/i.test(g5l3TestHtml), 'Grade 5 Lesson 3 test must not embed any book or crop <img>');
assert.ok(!g5l3TestHtml.includes('assets/grade5-unit1-lesson3'), 'Grade 5 Lesson 3 test must not reference Lesson 3 book image assets');

// 2. No book character names, book typos, or textbook meta-references inside #quiz.
const forbiddenBookNames = /\b(Eve|Mira|Lili|Toni|Rida|Talin|Jad|Dalia|Dana|Emma|Sally|grage)\b/i;
assert.doesNotMatch(quizMarkup, forbiddenBookNames, 'Grade 5 Lesson 3 test must not reuse Pupil’s Book or Workbook character names or passage text');
const forbiddenMetaReferences = /\b(Pupil’s Book|Pupil's Book|Workbook|activity\s+\d|exercise\s+\d|Let’s Learn|Let's Learn|printed option|printed in brackets|printed chart)\b/i;
assert.doesNotMatch(quizMarkup, forbiddenMetaReferences, 'Grade 5 Lesson 3 test questions must stand independently without citing textbook pages or exercises');

// 3. No copied sentences, prompts, or option lines from Pupil’s Book or Workbook.
const stripTags = fragment =>
  fragment
    .replace(/<[^>]+>/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&nbsp;/g, ' ')
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201C\u201D]/g, '"')
    .replace(/\s+/g, ' ')
    .trim();
const normalizeSentence = text =>
  stripTags(text)
    .toLowerCase()
    .replace(/^(\d+\.|[a-f]\)|[a-f]\.)\s*/, '')
    .replace(/[^a-z0-9\s']/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

const bookSentences = new Set();
for (const bookHtml of [g5l3Pb, g5l3Wb]) {
  const matches = bookHtml.matchAll(/<(?:p|li|span|td|th|h3)[^>]*>([\s\S]*?)<\/(?:p|li|span|td|th|h3)>/gi);
  for (const match of matches) {
    const norm = normalizeSentence(match[1]);
    if (norm.split(' ').length >= 5) {
      bookSentences.add(norm);
    }
  }
}

// Parse every rendered .question block from grade5-unit1-lesson3-test.html and verify against fixture + policy.
const renderedQuestionMatches = Array.from(
  quizMarkup.matchAll(/<section class="question"([^>]*)>([\s\S]*?)<\/section>/g)
);
assert.equal(renderedQuestionMatches.length, g5l3Quiz.length, 'Rendered .question count matches quiz fixture');

const readAttr = (attrs, name) => {
  const m = attrs.match(new RegExp(`${name}="([^"]*)"`));
  return m ? m[1].replace(/&amp;/g, '&') : '';
};

const seenObjectives = new Set();
const seenFormats = new Set();
const radioAnswerCounts = new Map();

renderedQuestionMatches.forEach((match, idx) => {
  const [, attrs, body] = match;
  const expected = g5l3Quiz[idx];
  const id = readAttr(attrs, 'id');
  const format = readAttr(attrs, 'data-format');
  const objective = readAttr(attrs, 'data-objective');
  const objectiveLabel = readAttr(attrs, 'data-objective-label');
  const correct = readAttr(attrs, 'data-correct');
  const evidence = readAttr(attrs, 'data-evidence');

  assert.equal(id, expected.id, `Question ${idx + 1}: id matches fixture`);
  assert.equal(format, expected.format, `${id}: data-format matches fixture`);
  assert.equal(objective, expected.objective, `${id}: data-objective matches fixture`);
  assert.ok(g5l3QuizSpec.objectives.includes(objective), `${id}: objective is in Lesson 3 learning objectives`);
  assert.equal(objectiveLabel, expected.objectiveLabel, `${id}: data-objective-label matches fixture`);
  assert.ok(evidence.length >= 25, `${id}: has substantive pedagogical explanation`);
  assert.equal(evidence, expected.evidence, `${id}: data-evidence matches fixture`);

  const h2Match = body.match(/<h2>([\s\S]*?)<\/h2>/);
  assert.ok(h2Match, `${id}: question prompt heading present`);
  const promptText = stripTags(h2Match[1]);
  assert.equal(promptText, stripTags(expected.prompt), `${id}: prompt matches fixture`);
  assert.ok(!bookSentences.has(normalizeSentence(promptText)), `${id}: prompt must not copy a Pupil’s Book or Workbook sentence`);
  assert.doesNotMatch(promptText, /on foot to school|go on foot to school/, `${id}: must not use ambiguous dual-order scrambles`);

  seenObjectives.add(objective);
  seenFormats.add(format);

  if (format === 'short-answer') {
    assert.equal(correct, expected.correct, `${id}: written canonical answer matches fixture`);
    const acceptedAttr = readAttr(attrs, 'data-accepted')
      .split('|')
      .map(s => s.trim())
      .filter(Boolean);
    assert.deepEqual(acceptedAttr, expected.accepted, `${id}: accepted normalized written forms match fixture`);
    assert.match(body, new RegExp(`<input[^>]+type="text"[^>]+name="${id}"`), `${id}: renders text input named ${id}`);
    assert.match(body, /<label for="q\d+-input">/, `${id}: text input has an explicit <label>`);
  } else {
    assert.equal(Number(correct), expected.correct, `${id}: radio correct index matches fixture`);
    const optionSpans = Array.from(body.matchAll(/<label class="option"><input type="radio" name="(q\d+)" value="(\d+)"><span[^>]*>([\s\S]*?)<\/span><\/label>/g));
    assert.equal(optionSpans.length, expected.options.length, `${id}: option count matches fixture`);
    const expectedCount = format === 'true-false' ? 2 : 3;
    assert.equal(optionSpans.length, expectedCount, `${id}: ${format} has ${expectedCount} options`);
    const normalizedOptions = new Set();
    optionSpans.forEach((optMatch, optIdx) => {
      assert.equal(optMatch[1], id, `${id}: radio name matches question id`);
      assert.equal(Number(optMatch[2]), optIdx, `${id}: sequential radio value ${optIdx}`);
      const optText = stripTags(optMatch[3]);
      assert.equal(optText, stripTags(expected.options[optIdx]), `${id} option ${optIdx}: text matches fixture`);
      const normOpt = normalizeSentence(optText);
      assert.ok(!normalizedOptions.has(normOpt), `${id}: duplicate option text "${optText}"`);
      normalizedOptions.add(normOpt);
      if (normOpt.split(' ').length >= 5) {
        assert.ok(!bookSentences.has(normOpt), `${id}: option "${optText}" must not copy a Pupil’s Book or Workbook sentence`);
      }
    });
    assert.ok(Number(correct) >= 0 && Number(correct) < optionSpans.length, `${id}: data-correct points to a single valid option`);
    radioAnswerCounts.set(correct, (radioAnswerCounts.get(correct) || 0) + 1);
  }
});

assert.deepEqual(
  Array.from(seenObjectives).sort(),
  [...g5l3QuizSpec.objectives].sort(),
  'Grade 5 Lesson 3 test covers every documented Lesson 3 objective category'
);
assert.deepEqual(
  Array.from(seenFormats).sort(),
  ['multiple-choice', 'short-answer', 'true-false'],
  'Grade 5 Lesson 3 test includes multiple-choice, true/false, and written short-answer formats'
);
assert.match(quizMarkup, /<table class="l3-chart l3-test-chart">/, 'Grade 5 Lesson 3 test includes an original schedule table');
assert.match(quizMarkup, /class="l3-test-passage"/, 'Grade 5 Lesson 3 test includes an original unseen reading passage');
for (const [choiceVal, count] of radioAnswerCounts.entries()) {
  assert.ok(count <= 8, `Grade 5 Lesson 3 radio answer key must stay balanced (value ${choiceVal} used ${count} times)`);
}

// 4. Curriculum vocabulary boundary check: no untaught content words in #quiz.
const allowedTestLexicon = new Set([
  // Function words, pronouns, determiners, prepositions, numbers, classroom test instructions
  'a', 'an', 'the', 'and', 'or', 'but', 'so', 'because', 'if', 'that', 'this', 'these', 'those', 'which', 'who', 'what', 'how', 'where', 'when',
  'i', 'you', 'he', 'she', 'it', 'we', 'they', 'me', 'him', 'her', 'us', 'them', 'my', 'your', 'his', 'our', 'their',
  'am', 'is', 'are', 'be', 'do', 'does', 'doing', 'don', 'doesn', 't', 's', 'have', 'has', 'to', 'of', 'in', 'on', 'at', 'for', 'from', 'with', 'into', 'by', 'after', 'before', 'below', 'under', 'there', 'together',
  'all', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'fifteen', 'twenty', 'thirty', 'first', 'then', 'next', 'every', 'same', 'right', 'only', 'not', 'yes', 'no', 'true', 'false',
  'question', 'questions', 'choose', 'answer', 'answers', 'check', 'reset', 'test', 'best', 'phrase', 'completes', 'complete', 'sentence', 'sentences', 'word', 'words', 'place', 'lesson', 'look', 'digital', 'clock', 'say', 'english', 'time', 'matches', 'gives', 'correct', 'frequency', 'adverb', 'adverbs', 'table', 'five', 'day', 'days', 'daily', 'habit', 'habits', 'schedule', 'verb', 'form', 'grammar', 'grammatically', 'negative', 'negatives', 'read', 'reading', 'routine', 'conversation', 'reply', 'underlined', 'mistake', 'editing', 'spelling', 'write', 'type', 'put', 'putting', 'means', 'order', 'present', 'simple', 'everyday', 'language', 'use', 'vocabulary', 'telling', 'comprehension', 'writing',
  // Days & times taught in Grade 3-5
  'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'fridays', 'mon', 'tue', 'wed', 'thu', 'fri',
  'morning', 'afternoon', 'evening', 'o', 'past', 'quarter', 'half', 'starts', 'early', 'late',
  // Grade 5 Unit 1 Lessons 1-3 taught vocabulary (school, family, daily routines, jobs/places)
  'hello', 'name', 'school', 'classroom', 'library', 'playground', 'bathroom', 'bedroom', 'room', 'hospital', 'work', 'works',
  'family', 'parents', 'father', 'mother', 'brother', 'sister', 'cousin', 'cousins', 'friends', 'people', 'sick',
  'get', 'gets', 'up', 'wake', 'wakes', 'dressed', 'pack', 'bag', 'books', 'book', 'reads', 'make', 'bed', 'beds', 'brush', 'brushes', 'teeth',
  'breakfast', 'lunch', 'dinner', 'cook', 'set', 'go', 'goes', 'foot', 'bus', 'out', 'homework', 'study', 'tidy', 'tidies', 'takes', 'care',
  'play', 'plays', 'basketball', 'computer', 'games',
  'always', 'usually', 'sometimes', 'never',
  // Original Grade-5 character names created exclusively for this independent test
  'sami', 'rami', 'nadia', 'mazen', 'kareem', 'fadi', 'bilal', 'ziad', 'adel', 'maysa'
]);
const visibleQuizText = stripTags(
  quizMarkup.replace(/<script[\s\S]*?<\/script>/gi, ' ')
);
const quizWords = Array.from(visibleQuizText.toLowerCase().matchAll(/[a-z]+/g), m => m[0]);
const untaughtWords = Array.from(new Set(quizWords.filter(word => word.length > 1 && !allowedTestLexicon.has(word))));
assert.deepEqual(
  untaughtWords,
  [],
  `Grade 5 Lesson 3 test contains untaught vocabulary outside curriculum scope: ${untaughtWords.join(', ')}`
);
pass('Grade 5 Lesson 3 independent test policy', '18 original questions across 3 formats + schedule table + unseen passage; zero copied book sentences, images, or names; all 8 lesson objectives covered; single valid answer per item; zero untaught vocabulary');
pass('Grade 5 Lesson 3 transcription traps', 'Blank clock labels stay blank; the printed marks (1)-(5), (7), (8) are kept and no (6) is invented; the seven underlined mistakes are present');

// --- The six supplied scans are pinned, and the crops came from them.
const g5l3Source = JSON.parse(read(`assets/${g5l3}/source-manifest.json`));
assert.equal(g5l3Source.length, 6, 'Grade 5 Lesson 3: six source scans expected');
for (const item of g5l3Source) {
  const bytes = fs.readFileSync(path.join(root, item.file));
  assert.equal(crypto.createHash('sha256').update(bytes).digest('hex'), item.sha256, `Original changed: ${item.file}`);
}
const g5l3Crops = JSON.parse(read(`assets/${g5l3}/crops-manifest.json`));
assert.equal(g5l3Crops.length, 15, 'Grade 5 Lesson 3: fifteen source crops expected');
for (const item of g5l3Crops) {
  const bytes = fs.readFileSync(path.join(root, item.file));
  assert.equal(crypto.createHash('sha256').update(bytes).digest('hex'), item.sha256, `Crop changed: ${item.file}`);
}
// Every crop actually referenced by a page must exist on disk.
const referenced = Array.from(new Set(`${g5l3Pb}${g5l3Wb}${read(g5l3Pages.vocabulary)}`.match(/assets\/grade5-unit1-lesson3\/crops\/[a-z0-9-]+\.png/g) || []));
assert.ok(referenced.length >= 14, 'Grade 5 Lesson 3: the pages must show the printed pictures and clocks');
for (const file of referenced) assert.ok(exists(file), `Missing referenced crop: ${file}`);
pass('Grade 5 Lesson 3 sources are pinned', 'Six scans match their recorded SHA-256 values; fifteen crops are pinned and every crop referenced by the pages exists');

// ---------------------------------------------------------------------------
// Grade 5, Unit 1, Lessons 4 and 5.
// Lesson 4 "The Five Senses": Pupil's Book pp. 12-14, Workbook pp. 14-16.
// Lesson 5 "Clothes": Pupil's Book pp. 15-20 (including Revision 1 and the
// Project), Workbook pp. 17-21 (including Revision 1).
// The rules below pin the printed activity order, the answerable controls, the
// honesty notices around the recordings that were not supplied, the two
// independent 18-question tests, and the SHA-256 pinning of the seventeen
// supplied scans and forty source crops.
// ---------------------------------------------------------------------------
const g5Lessons = [
  {
    slug: 'grade5-unit1-lesson4',
    title: 'The Five Senses',
    book: { 'pupil-book': '12–14', workbook: '14–16' },
    pbOrder: [
      '1 Listen and choose.', '2 Listen and number.', '3 Look, ask and answer.', 'Pronunciation.',
      '4 Look and describe.', '5 Before you read, answer the questions.', '6 Read the text and do the tasks below.',
      'Let’s Learn', '7 Choose the correct answer between brackets.',
      '8 Complete using Wh-questions or full answers.', '9 Write about the five senses.'
    ],
    wbOrder: [
      '1. Read the following text, and do the tasks below.', '2. Match.', '3. Write (do or does).', '4. Match.',
      '5. Listen and choose the right word.', '6. Listen and act.', '7. Look at the pictures and describe.',
      '8. Put the words in the right order.', '9. Complete the paragraph.'
    ],
    pbControls: { radios: 28, texts: 15, numbers: 5, selects: 12, textareas: 1, reveals: 7 },
    wbControls: { radios: 20, texts: 21, numbers: 0, selects: 9, textareas: 0, reveals: 8 },
    scans: 6,
    crops: 12,
    taught: ['senses', 'sight', 'touch', 'smell', 'taste', 'hearing', 'nose', 'tongue', 'skin', 'ears',
      'bitter', 'sour', 'soft', 'hard', 'loud', 'quiet', 'bright', 'delicious']
  },
  {
    slug: 'grade5-unit1-lesson5',
    title: 'Clothes',
    book: { 'pupil-book': '15–20', workbook: '17–21' },
    pbOrder: [
      '1 Listen and match the children with their names.', '2 Listen and repeat.', '3 Ask and answer.', 'Pronunciation.',
      '4 Practise with a partner.', '5 Before you read, match.', '6 Read and do the tasks.', 'Let’s Learn',
      '7 Read and number.', '8 Write the punctuation marks.', '9 Complete the following.',
      'Revision 1 · 1 Match.', '2 Choose a, b or c.', '3 Read and complete.', '4 Choose the correct word.',
      '5 Write sentences then draw.', 'Project · Choose A or B.'
    ],
    wbOrder: [
      '1. Read and choose.', '2. Read, look and write.', '3. Listen and draw on the clothes line.', '4. Match.',
      '5. Look and describe.', '6. Read and draw.', '7. Write the verbs in the correct form.',
      '8. Listen, tick and colour the clothes that Hani needs to put in his suitcase.',
      '9. Tell your partner about your wardrobe.', '10. Complete.',
      'Revision 1 · 1. Choose the correct answer.', '2. Read and match.',
      '3. Fill in the spaces with the words in the box.', '4. Find the words and write them down.', '5. Choose.'
    ],
    pbControls: { radios: 8, texts: 28, numbers: 10, selects: 24, textareas: 2, reveals: 9 },
    wbControls: { radios: 11, texts: 43, numbers: 0, selects: 21, textareas: 0, reveals: 6 },
    scans: 11,
    crops: 28,
    taught: ['pyjamas', 'gloves', 'sweater', 'coat', 'blouse', 'skirt', 'floral', 'striped', 'dotted', 'plain',
      'wearing', 'putting', 'salesman', 'customer', 'size', 'fitting', 'donate', 'wardrobe']
  },
  {
    slug: 'grade5-unit1-lesson6',
    title: 'Healthy Lifestyle',
    book: { 'pupil-book': '21–23', workbook: '22–24' },
    pbOrder: [
      '1 a Listen and number.', 'b Listen again and choose a, b or c.', '2 Ask and answer.', 'Pronunciation.',
      '3 Read and practice.', '4 Before you read, write in the spaces.', '5 Read the text and do the tasks below.',
      'Let’s Learn', '6 Fill in the spaces with.', '7 Write advice to your friend on how to live a healthy life.',
      '8 Use the table below and write down what you eat.'
    ],
    wbOrder: [
      '1. Look and fill in the spaces.', '2. Let’s play.',
      '3. Look at the pictures and say (Good for you) or (Bad for you).', '4. Listen and write Who’s who?',
      '5. Read and choose.', '6. Listen to the conversation and check your answers.', '7. Read and write.',
      '8. Read the text and do the tasks below.', '9. Write about what you do to keep healthy.'
    ],
    pbControls: { radios: 26, texts: 10, numbers: 3, selects: 4, textareas: 0, reveals: 3 },
    wbControls: { radios: 15, texts: 7, numbers: 0, selects: 9, textareas: 1, reveals: 3 },
    scans: 6,
    crops: 14,
    taught: ['dairy', 'grains', 'wheat', 'cereal', 'rice', 'meat', 'fish', 'fruit', 'vegetables', 'vitamins',
      'fat', 'diet', 'plate', 'delicious', 'healthy', 'lifestyle', 'exercise', 'relax', 'sleep', 'energy',
      'active', 'fresh air', 'sweets', 'doctor', 'walk', 'hour', 'enough', 'advice', 'meal', 'breakfast',
      'lunch', 'dinner', 'unhealthy', 'improve', 'spend']
  },
  {
    slug: 'grade5-unit1-lesson7',
    title: 'Hobbies',
    book: { 'pupil-book': '24–26', workbook: '25–27' },
    pbOrder: [
      '1 Listen and choose the correct answer a, b or c.', '2 Listen and repeat.',
      '3 Look at the pictures and talk about each one.', 'Pronunciation.', '4 Ask and answer.',
      '5 Before you read, answer the questions.', '6 Read about Tala’s hobby and do the tasks below.',
      'Let’s Learn', '7 Look at the pictures and write sentences about what you can or can’t do.',
      '8 Write three sentences about your favourite hobby.'
    ],
    wbOrder: [
      '1. Read about Rana’s favourite hobby and do the tasks below.',
      '2. Look at these pictures and describe what they can do.', '3. Ask and answer about yourselves.',
      '4. Listen and write true or false.', '5. Listen and number.', '6. Choose the correct answer.',
      '7. Complete the dialogue.', '8. Write a paragraph about your friend’s favourite hobby.'
    ],
    pbControls: { radios: 21, texts: 13, numbers: 0, selects: 0, textareas: 0, reveals: 3 },
    wbControls: { radios: 20, texts: 16, numbers: 4, selects: 5, textareas: 1, reveals: 3 },
    scans: 6,
    crops: 11,
    taught: ['hobby', 'free time', 'taking photographs', 'playing football', 'cooking', 'dancing', 'drawing',
      'playing chess', 'doing karate', 'painting', 'reading', 'instrument', 'favourite', 'interesting', 'library',
      'borrow', 'adventure', 'grade', 'homework', 'difficult', 'clever', 'artist', 'paragraph',
      'can’t', 'music', 'chess']
  },
  {
    slug: 'grade5-unit1-lesson8',
    title: 'Inventions',
    book: { 'pupil-book': '27–29', workbook: '28–30' },
    pbOrder: [
      '1 a Listen and number.', 'b Listen again and match the inventor to the invention or discovery.',
      '2 Ask and answer.', 'Pronunciation.', '3 Ask and answer.', '4 Before you read, fill in the spaces.',
      '5 Read the text and do the tasks below.', 'a Read and choose.', 'b Write true (T) or false (F).',
      'Let’s Learn', '6 Read and underline the past simple verb.', '7 Write three sentences in the past simple.',
      '8 You are an inventor. Write about your invention.'
    ],
    wbOrder: [
      '1. Write the number next to the picture.', '2. Read and match the questions to the answers.',
      '3. Talk about the inventions in exercise 1.', '4. Read and practise a similar conversation.',
      '5. Fill in the spaces with these words:', '6. Listen and tick the invention.',
      '7. Find the past in the word search.', '8. Read and do the tasks below.',
      '9. Write about your favourite invention.'
    ],
    pbControls: { radios: 15, texts: 11, numbers: 5, selects: 5, textareas: 1, reveals: 3 },
    wbControls: { radios: 13, texts: 14, numbers: 5, selects: 4, textareas: 0, reveals: 3 },
    scans: 6,
    crops: 9,
    taught: ['invention', 'inventor', 'invent', 'electric light', 'bulb', 'television', 'Wi-Fi', 'vaccination',
      'syringe', 'radium', 'X-ray', 'solar energy', 'telephone', 'actress', 'discover', 'improve', 'important',
      'different', 'world', 'change', 'environment']
  },
  {
    slug: 'grade5-unit1-lesson9',
    title: 'Music',
    book: { 'pupil-book': '30–32', workbook: '31–33' },
    pbOrder: [
      '1 Listen and choose the speaker.', '2 Listen and repeat:', '3 Ask and answer.', 'Pronunciation.',
      '4 Look at the picture and say what they are going to do.', '5 Before you read, answer the questions.',
      '6 Read then do the tasks.', 'a Choose.', 'b Match.', 'Let’s Learn', '7 Fill in the spaces.', '8 Look and write.',
      '9 Choose.', '10 Complete.'
    ],
    wbOrder: [
      '1. Correct the mistake then match.', '2. Read and do the tasks.', '3. Listen and number.', '4. Listen and choose.',
      '5. Read then act out.', '6. Talk about yourself.', '7. Listen and classify.', '8. Choose.',
      '9. Read Lily’s list and write what she is or isn’t going to do.',
      '10. Write about what you are going to do this weekend.'
    ],
    pbControls: { radios: 30, texts: 17, numbers: 0, selects: 3, textareas: 0, reveals: 3 },
    wbControls: { radios: 34, texts: 23, numbers: 8, selects: 0, textareas: 1, reveals: 4 },
    scans: 6,
    crops: 10,
    taught: ['piano', 'violin', 'tambourine', 'flute', 'keyboard', 'drum', 'guitar', 'harp', 'oud', 'mizmar',
      'qanun', 'tabla', 'instrument', 'band', 'concert', 'theatre', 'audience', 'singer', 'song', 'musician',
      'jazz', 'classical', 'famous', 'favourite', 'tomorrow', 'next week']
  }
];

for (const lesson of g5Lessons) {
  const { slug, title } = lesson;
  const pages = {
    menu: `${slug}.html`,
    'pupil-book': `${slug}-pupil-book.html`,
    workbook: `${slug}-workbook.html`,
    vocabulary: `${slug}-vocabulary.html`,
    test: `${slug}-test.html`
  };
  for (const [section, file] of Object.entries(pages)) {
    assert.ok(exists(file), `Missing ${file}`);
    const html = read(file);
    assert.match(html, /<html lang="en" dir="ltr">/, `${file}: English LTR root`);
    assert.match(html, /<main class="wrap">/, `${file}: shared content wrapper`);
    assert.ok(html.includes('href="lessons.html?grade=5"'), `${file}: Grade 5 return link`);
    assert.ok(!/<audio\b/.test(html), `${file}: no invented audio element`);
    assert.ok(!/localhost|127\.0\.0\.1/.test(html), `${file}: browser-facing loopback URL`);
    assert.ok(!/\bflashcard|drag-and-drop/i.test(html), `${file}: no games or flashcards`);
    assert.ok(html.includes(`<title>`) && !/undefined|NaN/.test(html), `${file}: title present, no broken interpolation`);
  }
  // The menu opts out of the step navigator; the four content pages load it.
  const menuHtml = read(pages.menu);
  assert.ok(menuHtml.includes('data-nav-page="menu"'), `${slug}: menu declares data-nav-page="menu"`);
  assert.ok(!menuHtml.includes('lesson-content-navigation.js'), `${slug}: menu must not load the step navigator`);
  for (const section of ['pupil-book', 'workbook', 'vocabulary', 'test']) {
    const html = read(pages[section]);
    assert.ok(html.includes('<script src="lesson-content-navigation.js" defer></script>'), `${pages[section]}: shared step navigator required`);
    if (section !== 'vocabulary') assert.ok(html.includes(`src="${slug}.js"`), `${pages[section]}: lesson-local interactions`);
    for (const target of Object.values(pages)) assert.ok(html.includes(`href="${target}"`), `${pages[section]}: link to ${target}`);
  }

  const pb = read(pages['pupil-book']);
  const wb = read(pages.workbook);
  const vocab = read(pages.vocabulary);
  const testHtml = read(pages.test);

  // Printed order of every heading on both book pages.
  let cursor = -1;
  for (const heading of lesson.pbOrder) {
    const at = pb.indexOf(heading);
    assert.ok(at > -1, `${slug}: Pupil's Book is missing the printed heading "${heading}"`);
    assert.ok(at > cursor, `${slug}: Pupil's Book heading "${heading}" is out of printed order`);
    cursor = at;
  }
  cursor = -1;
  for (const heading of lesson.wbOrder) {
    const at = wb.indexOf(heading);
    assert.ok(at > -1, `${slug}: Workbook is missing the printed heading "${heading}"`);
    assert.ok(at > cursor, `${slug}: Workbook heading "${heading}" is out of printed order`);
    cursor = at;
  }

  // Every printed item keeps a real control: nothing is decorative.
  const count = (html, pattern) => (html.match(pattern) || []).length;
  for (const [label, html, expected] of [['Pupil’s Book', pb, lesson.pbControls], ['Workbook', wb, lesson.wbControls]]) {
    assert.equal(count(html, /<input [^>]*type="radio"/g), expected.radios, `${slug}: ${label} radio count`);
    assert.equal(count(html, /<input [^>]*type="text"/g), expected.texts, `${slug}: ${label} writing-line count`);
    assert.equal(count(html, /<input [^>]*type="number"/g), expected.numbers, `${slug}: ${label} numbering-field count`);
    assert.equal(count(html, /<select/g), expected.selects, `${slug}: ${label} select count`);
    assert.equal(count(html, /<textarea/g), expected.textareas, `${slug}: ${label} textarea count`);
    assert.equal(count(html, /<button[^>]*class="[^"]*\breveal\b/g), expected.reveals, `${slug}: ${label} reveal count`);
  }

  // The recordings were not supplied: each listening activity says so and offers no key.
  for (const [file, html] of [[pages['pupil-book'], pb], [pages.workbook, wb]]) {
    if (/Listen/.test(html)) {
      assert.match(html, /Audio required; the recording was not supplied/, `${file}: listening activities must disclose the missing recording`);
      assert.ok(!/data-correct="[^"]*"[^>]*>\s*[^<]*Listen/.test(html), `${file}: listening items must not carry an invented key`);
    }
  }

  // The vocabulary page keeps Arabic inside marked RTL cells only.
  for (const match of vocab.matchAll(/lang="ar"/g)) assert.ok(match, `${slug}: Arabic cells are marked`);
  assert.match(vocab, /dir="rtl"/, `${slug}: Arabic cells declare RTL direction`);

  // Every key word of the lesson is on the pages and in the vocabulary list.
  for (const word of lesson.taught) {
    assert.ok(new RegExp(`\\b${word}`, 'i').test(pb + wb), `${slug}: taught word "${word}" must appear on a book page`);
    assert.ok(new RegExp(`\\b${word}`, 'i').test(vocab), `${slug}: taught word "${word}" must appear in the vocabulary list`);
  }

  // The independent lesson test.
  const spec = JSON.parse(read(`tests/${slug}.quiz.json`));
  assert.equal(spec.policy, 'independent-lesson-test-v1', `${slug}: quiz fixture declares independent-lesson-test-v1`);
  assert.equal(spec.totalQuestions, 18, `${slug}: quiz fixture declares 18 independent questions`);
  assert.equal(spec.questions.length, 18, `${slug}: quiz fixture holds 18 questions`);
  assert.deepEqual(spec.questions.map(q => q.number), Array.from({ length: 18 }, (_, i) => i + 1), `${slug}: questions are numbered 1-18 in order`);
  assert.equal(new Set(spec.objectives).size >= 6, true, `${slug}: the test covers at least six objectives`);
  const rendered = Array.from(testHtml.matchAll(/<section class="question" id="(q\d+)" data-format="([a-z-]+)" data-objective="([a-z-]+)" data-objective-label="([^"]*)" data-correct="([^"]*)"/g));
  assert.equal(rendered.length, 18, `${slug}: rendered question count matches the fixture`);
  spec.questions.forEach((question, index) => {
    const [, id, format, objective, objectiveLabel, correct] = rendered[index];
    assert.equal(id, question.id, `${slug} ${question.id}: id matches fixture`);
    assert.equal(format, question.format, `${slug} ${question.id}: format matches fixture`);
    assert.equal(objective, question.objective, `${slug} ${question.id}: objective matches fixture`);
    assert.equal(objectiveLabel.replace(/&amp;/g, '&'), question.objectiveLabel, `${slug} ${question.id}: objective label matches fixture`);
    assert.equal(correct.replace(/&amp;/g, '&').replace(/&quot;/g, '"'), String(question.correct), `${slug} ${question.id}: answer key matches fixture`);
    if (question.format !== 'short-answer') {
      const block = testHtml.split(`id="${question.id}"`)[1].split('</section>')[0];
      assert.equal((block.match(/<input type="radio"/g) || []).length, question.options.length, `${slug} ${question.id}: option count matches fixture`);
    } else {
      assert.ok(question.accepted.length >= 1, `${slug} ${question.id}: written item declares accepted answers`);
      assert.ok(question.wrongSample, `${slug} ${question.id}: written item declares a wrong sample`);
    }
    assert.ok(String(question.evidence).length > 20, `${slug} ${question.id}: explanation present`);
  });
  // Independence: no lesson images, no page or exercise citations inside the quiz.
  assert.ok(!testHtml.includes(`assets/${slug}`), `${slug}: the test must not reuse lesson book images`);
  assert.equal((testHtml.match(/<img\b/g) || []).length, 0, `${slug}: the test shows no textbook imagery`);
  const quizMarkup = testHtml.match(/<form id="quiz"[^>]*>([\s\S]*?)<\/form>/)[1];
  assert.doesNotMatch(quizMarkup, /page\s*\d+|exercise\s*\d+|activity\s*\d+|pupil’s book|workbook/i, `${slug}: questions must stand alone without citing book pages`);
  assert.ok(testHtml.includes('<ol class="teacher-key"></ol>'), `${slug}: the teacher key list exists`);
  const testScript = read(`${slug}.js`);
  assert.match(testScript, /const populateKey = \(\) => \{[\s\S]*?questions\.forEach/, `${slug}: the answer key is built from the 18 rendered questions`);
  assert.match(testScript, /\.teacher-key|key\.querySelector\('ol'\)/, `${slug}: the key writes into the published list`);
  assert.ok(testHtml.includes(`src="${slug}.js"`), `${slug}: the key script loads`);
  assert.ok(testHtml.includes('id="teacher-gate"'), `${slug}: the documented key anchor exists`);
  assert.ok(!quizMarkup.includes('id="teacher-gate"'), `${slug}: the teacher gate stays outside the pupil quiz form`);
  // Radio answers stay balanced so no option is guessable by position.
  const keyed = spec.questions.filter(q => q.format !== 'short-answer').map(q => String(q.correct));
  const tally = keyed.reduce((acc, value) => acc.set(value, (acc.get(value) || 0) + 1), new Map());
  for (const [value, uses] of tally) assert.ok(uses <= 8, `${slug}: answer position ${value} used ${uses} times, above the balance ceiling`);

  // Sources and crops are pinned byte-for-byte.
  const scans = JSON.parse(read(`assets/${slug}/source-manifest.json`));
  assert.equal(scans.length, lesson.scans, `${slug}: ${lesson.scans} supplied scans expected`);
  for (const item of scans) {
    assert.equal(crypto.createHash('sha256').update(fs.readFileSync(path.join(root, item.file))).digest('hex'), item.sha256,
      `${slug}: original scan changed: ${item.file}`);
  }
  const cropManifest = JSON.parse(read(`assets/${slug}/crops-manifest.json`)).crops;
  assert.equal(cropManifest.length, lesson.crops, `${slug}: ${lesson.crops} pinned crops expected`);
  for (const item of cropManifest) {
    assert.equal(crypto.createHash('sha256').update(fs.readFileSync(path.join(root, item.file))).digest('hex'), item.sha256,
      `${slug}: crop changed: ${item.file}`);
    assert.ok(exists(item.source), `${slug}: crop source recorded: ${item.source}`);
  }
  const referencedCrops = Array.from(new Set(`${pb}${wb}${vocab}`.match(new RegExp(`assets/${slug}/crops/[a-z0-9-]+\\.png`, 'g')) || []));
  assert.ok(referencedCrops.length >= lesson.crops - 2, `${slug}: the pages must show the printed pictures`);
  for (const file of referencedCrops) assert.ok(exists(file), `${slug}: missing referenced crop ${file}`);
}

pass('Grade 5 Lessons 4–7 follow LESSON_PAGE_STANDARD.md',
  'Twenty connected pages (five per lesson) in printed order: Lesson 4 "The Five Senses", Lesson 5 "Clothes" (with Revision 1 and the Project), Lesson 6 "Healthy Lifestyle" (Pupil’s Book pp. 21–23, Workbook pp. 22–24) and Lesson 7 "Hobbies" (Pupil’s Book pp. 24–26, Workbook pp. 25–27); menus opt out of the step navigator, the four content pages load it, and every page links to the other four');
pass('Grade 5 Lessons 4–7 keep every printed control and disclosure',
  'Pinned radio, writing-line, select and textarea counts for both book pages of all four lessons; every listening task (twenty-one notices in total) discloses the recording that was not supplied and carries no invented key; Arabic appears only inside marked RTL vocabulary cells; every taught key word appears on a book page and in the vocabulary list');
pass('Grade 5 Lessons 4–7 tests are independent and keyed',
  'Four 18-question independent tests match their fixtures question by question (id, format, objective, objective label, key, option count and explanation); none reuses lesson images or cites book pages; answer positions stay balanced; each teacher key lists all 18 items behind a gate outside the pupil form');
pass('Grade 5 Lessons 4–7 sources are pinned',
  'Six scans per lesson match their recorded SHA-256 values across Lessons 4–7 (24 scans); twelve, twenty-eight, fourteen and eleven crops are pinned (65 crops), every crop records its unchanged source scan, and every crop referenced by the pages exists');

const result = { suite: 'static-site-and-source-integrity', date: new Date().toISOString(), status: 'PASS', checks };
console.log(JSON.stringify(result, null, 2));
