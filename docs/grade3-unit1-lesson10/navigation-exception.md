# Lesson 10 — next-lesson navigation exception

**Status:** temporary. Recorded for the Grade 3 Unit 1 release that publishes Lessons 9 and 10.

**Conflict.** The shared Grade 3 contract (`tests/grade3-lesson.mjs`) requires every menu hub, other
than Lesson 5, to link forward to the next lesson. No Grade 3 Unit 1 lesson after Lesson 10 has been
supplied, so Lesson 10 cannot link forward without pointing at a missing page.

**Exception.** Lesson 10's hub shows the same honest state Lesson 5 uses, “Next lesson · not yet
published”, and does not link to `grade3-unit1-lesson11.html`. The exception is the set
`NEXT_LESSON_NOT_YET_PUBLISHED = new Set(['10'])` in `tests/grade3-lesson.mjs`. It applies to nothing else.

**Change in this release.** The earlier Lesson 8 exception is removed, because Lesson 9 is now published.
The Lesson 8 hub links forward to `grade3-unit1-lesson9.html`, and Lesson 9's hub links forward to Lesson 10.

**Required follow-up when a later lesson is published.** Remove `'10'` from
`NEXT_LESSON_NOT_YET_PUBLISHED`, add the forward link on the Lesson 10 hub, and update the Lesson 10
browser assertion.
