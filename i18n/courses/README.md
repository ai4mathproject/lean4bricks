# Course translations

The static data contains the English statements in natural language, titles, introductions, conclusions and reference hints available for the 167 active exercises in the pinned upstream games. Game and world introductions are included. Each hint retains its source line, reference-proof prefix and original visibility setting. The expanded original lesson presents these notes in context. The adapted checker still verifies the same Lean theorem in every language.

The Natural Number Game is by Kevin Buzzard and Jon Eugster and contributors, licensed under Apache-2.0. English is the source language. The eight upstream gettext translations are German, French, Italian, Korean, Brazilian Portuguese, Russian, Ukrainian and Chinese. Translation credits are listed in the individual upstream catalogs. [NNG4 translation sources and credits](https://github.com/leanprover-community/NNG4/tree/6dfc8b9a46b1e6d7bf928b0e1c8fe86d9f377e37/.i18n) · [License](../../course/LICENSE-NNG4)

A Lean Intro to Logic by Trequetrum and contributors is licensed under MIT. Its upstream text is English. The studio also keeps its own Chinese adaptations for both courses. [Logic course source](https://github.com/Trequetrum/lean4game-logic/tree/40ceec5f3ca5dce6cec2800b8f5e4927631ca2da) · [License](../../course/logic/LICENSE-LogicGame)

The importer matches English source messages, accounting for whitespace and the upstream placeholder convention. Reordered numbered placeholders in a translation use the actual formula or Lean snippet of the individual exercise. Empty and unmatched translations fall back to the English field. Translations flagged fuzzy in the PO file are included only when also shipped in the official JSON catalog and are marked in the original notes.

The inline reader shows the full level introduction and natural-language statement. The optional `readings` dictionary holds course-authored translations for missing passages. The importer picks up the nine Chinese additions in [nng-reading-zh.json](../../scripts/nng-reading-zh.json) when the corresponding upstream field is missing. The original notes retain their source translations and fallback information.

Natural Number Game's Chinese teaching edition also includes keyed revisions of [level and world texts](../../scripts/nng-lesson-zh.json) and [reference entries](../../scripts/nng-reference-zh.json) in `editorial`. These take precedence for play. The source `text` and gettext `review` fields retain their original values. Open the lesson notes and choose **对照上游原译** to compare the upstream wording, including its English fallbacks.

From `brick-game/`, rebuild the data with Python 3.9+ and the two clean upstream checkouts at the linked revisions.

```sh
python3 scripts/import-course-locales.py /path/to/NNG4 /path/to/lean4game-logic
node --test test/course-locales.test.mjs
```
