# Lesson 7 verification

## Baseline and scope
- Session branch: `arena/983c1153-e-curriculum-1-9`, based on latest `main` at `189ee9836d5b5f29e02466b95651d8dac9ba4b03` (merged PR #85, “Add Grade 8 Lesson 6: Dream and Reality”). Initial working tree was clean. Main was not modified.
- Five connected pages reuse Lesson 6's local response engine, classroom gate, shared design system and step navigation.
- All ten original uploads were compared byte-for-byte with their stored originals. Ordered manifest, dimensions, lengths and SHA-256 values are checked by the lesson harness. Images 1–6 are exclusively Student’s Book; images 7–10 exclusively Workbook.
- Metadata, vocabulary audit (90 contextual Arabic meanings), source audit and writing inventory accompany the pages. Platform totals are now 36 lessons / 180 pages / 35 key areas; Grade 8 has seven lessons.
- Only shared integration surfaces and count/readiness fixtures were updated outside Lesson 7. Existing lesson teaching content and immutable content-baseline hashes were not changed.

## Checks
- `npm ci --ignore-scripts`: passed, zero reported vulnerabilities.
- `npm test`: passed, including the Lesson 7 static harness, site validation, content integrity, curriculum registry, writing readiness and existing lesson regressions.
- `node tests/writing-readiness.mjs`: passed; Lesson 7 reports audited with two documented open-writing exceptions, not unique official answers.
- `node tests/grade8-unit1-lesson7.browser.mjs`: passed. All 21 response forms tested for editing, reload persistence, guidance non-overwrite where present, and isolated reset. All scored practice forms tested with correct and incorrect entries. All five pages and every navigation step checked at 320, 390, 768 and 1366px, including expanded originals. Arabic cell direction, 14/14 assessment, score reload/reset, teacher gate and storage denial verified. No console/page/HTTP errors recorded. Mobile writing screenshot inspected visually.
- `npm run test:browser`: passed in full, including whole-site checks over 187 HTML pages, accessibility, scoring, curriculum consistency, teacher portal, existing lesson regressions, writing audits and Lesson 7. The exhaustive local run exceeded the old 25-minute CI budget; the job now allows 45 minutes without skipping or weakening any checks. Lesson 7 browser evidence is included in CI artifacts. Remote PR CI status is reported by GitHub checks and the delivery report.
- `git diff --check`: passed before delivery.

## Source handling
See the single-pass source audit for the accepted Image 5 limitation and other printed ambiguities. No audio or listening key was generated. Unsupported comparative, body-build and skin responses are not automatically scored. Open writing models are labelled illustrative and never replace pupil drafts. Historical record-holder claims remain attributed to the textbook.
