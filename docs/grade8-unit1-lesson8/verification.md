# Lesson 8 verification

## Baseline and scope
- Session branch: `arena/06712cc8-e-curriculum-1-9`, based on `main` at `e873f3c8d282ce85ba3db93d2a58ff4c5af9c50b` (merged PR #86, “Add Grade 8 Lesson 7: Ideal Beauty”).
- Five connected pages follow `LESSON_PAGE_STANDARD.md` and reuse Lesson 6/7’s local response engine, classroom gate, shared design system, and step navigation.
- All thirteen original uploads were compared byte-for-byte with their stored originals under `assets/grade8-unit1-lesson8/source/`. Ordered manifest, dimensions, lengths, and SHA-256 values are checked by the lesson harness. Images 1–9 are exclusively Student’s Book; images 10–13 exclusively Workbook.
- Metadata, vocabulary audit (97 contextual Arabic meanings: 12 printed Key Words + 85 study words), source audit, and writing inventory accompany the pages. Platform totals are now 37 lessons / 185 pages / 36 key areas; Grade 8 has eight lessons.
- Only shared integration surfaces and count/readiness fixtures were updated outside Lesson 8. Existing lesson teaching content and immutable content-baseline hashes were not changed.

## Checks
- `npm test`: static lesson harness, site validation, C-3 content integrity, curriculum registry, writing readiness, and existing lesson regressions.
- `node tests/writing-readiness.mjs`: verifies Lesson 8 writing-readiness state and seven documented exceptions.
- `node tests/grade8-unit1-lesson8.browser.mjs`: Playwright verification of all 26 response forms, reload persistence, guidance non-overwrite, isolated reset, scored practice forms, Arabic RTL cells, 14/14 independent test scoring/reset, classroom gate, storage denial, and responsive layouts at 320, 390, 768, and 1366px.
- `npm run test:browser`: full browser suite across all HTML pages.
- `git diff --check`: clean whitespace/conflict check before commit.

## Source handling
See `docs/grade8-unit1-lesson8-source-audit.md` for preserved printed defects, unpictured p. 56 speaking reference, `fashionable` syllable variation, WB p. 35 Reading A item 4 ambiguity, and unsupplied listening audio. No audio or listening key was fabricated. Open writing models are clearly labelled illustrative and never overwrite pupil drafts.
