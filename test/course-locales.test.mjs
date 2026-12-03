import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { levels } from '../course/levels.js';
import { courseLanguages, loadCourseLocale, localizeLevel, appliesCourseHint } from '../i18n/courses/index.js';

const read = async url => JSON.parse(await readFile(url, 'utf8'));
const lookup = new Map(levels.map(level => [level.id, level]));
const lesson = async (id, lang) => localizeLevel(lookup.get(id), await loadCourseLocale(lang, read));

test('every published course locale preserves all 167 theorem environments, IDs and reference solutions', async () => {
  assert.deepEqual([...courseLanguages].sort(), ['de','en','fr','it','ko','pt-BR','ru','uk','zh']);
  for (const language of courseLanguages) {
    const pack = await loadCourseLocale(language, read);
    assert.equal(Object.keys(pack.structure.levels).length, 167);
    for (const id of Object.keys(pack.structure.levels)) {
      const level = lookup.get(id);
      const localized = localizeLevel(level, pack);
      assert.ok(localized.originalLesson.title, level.id);
      assert.ok(localized.originalLesson.worldTitle, level.id);
      assert.ok(localized.courseTitle);
      assert.equal(localized.id, level.id);
      assert.equal(localized.world, level.world);
      assert.equal(localized.prelude, level.prelude);
      assert.equal(localized.theoremHeader, level.theoremHeader);
      assert.equal(localized.fixtures, level.fixtures);
      assert.equal(localized.blocks, level.blocks);
      for (const text of [localized.originalLesson.intro, localized.originalLesson.description,
        ...localized.originalLesson.hints.map(hint => hint.text)]) assert.doesNotMatch(text, /§\d+/);
    }
  }
});

test('per-occurrence PO slots use the local exercise equation even for a shared gettext message', async () => {
  const a = await lesson('addition-1', 'de'), m = await lesson('multiplication-2', 'de');
  assert.match(a.originalLesson.description, /Für alle natürlichen Zahlen.*0 \+ n = n/);
  assert.match(m.originalLesson.description, /Für alle natürlichen Zahlen.*0 \\times m = 0/);
  assert.doesNotMatch(a.originalLesson.description, /succ/);
  assert.match((await lesson('tutorial-7','en')).originalLesson.description, /\\operatorname\{succ\}/);
});

test('Chinese adaptations and untranslated or upstream-published provisional texts are distinguishable', async () => {
  const chinese = await lesson('tutorial-1','zh-CN');
  assert.equal(chinese.intro, lookup.get('tutorial-1').intro);
  assert.match(chinese.originalLesson.title, /rfl/);
  const russian = await lesson('addition-1','ru');
  assert.match(russian.originalLesson.description, /натуральных/);
  assert.ok(russian.originalLesson.reviewFields.includes('description'));
  const german = await lesson('tutorial-1', 'de');
  assert.ok(german.originalLesson.fallbackFields.includes('intro'));
  assert.equal(german.originalLesson.intro, (await lesson('tutorial-1','en')).originalLesson.intro);
  const logic = await lesson('logic-and-intro-1','fr');
  assert.equal(logic.courseLocale, 'en');
  assert.equal(logic.courseFallback, true);
  assert.equal(logic.title, (await lesson('logic-and-intro-1','en')).title);
});

test('Chinese covers every NNG source key and keeps edited lessons, official translations and review flags separate', async () => {
  const p = await loadCourseLocale('zh',read);
  const nng = Object.keys(p.en).filter(key=>!key.startsWith('logic'));
  for (const key of nng) assert.ok(p.translations[key], key);
  const originalKey = 'tutorial-4.intro', referenceKey = 'nng.doc.theorems.le_trans';
  const reverse = await lesson('tutorial-4','zh');
  assert.equal(reverse.originalLesson.intro, p.sourceTranslations[originalKey]);
  assert.equal(reverse.readingLesson.intro, p.editorial[originalKey]);
  assert.ok(reverse.readingLesson.editedFields.includes('intro'));
  assert.doesNotMatch(reverse.readingLesson.intro, /`Y`s/);
  assert.equal(p.translations[referenceKey],p.editorial[referenceKey]);
  for (const key of p.sourceReview) {
    assert.equal(p.review.has(key),!Object.hasOwn(p.editorial,key));
  }
  const original = (await lesson('algorithm-7','zh')).originalLesson;
  assert.match(original.hints[0].text,/succ m = succ m/);
  const edited = await lesson('algorithm-7','zh');
  assert.match(edited.readingLesson.hints[0].text,/succ m = succ n/);
  assert.match(edited.sourceHints[0].text,/succ m = succ n/);
  const supplemented = await lesson('less-or-equal-10','zh');
  assert.ok(supplemented.originalLesson.fallbackFields.includes('conclusion'));
  assert.ok(!supplemented.readingLesson.fallbackFields.includes('conclusion'));
  const eng = await lesson('algorithm-7','en');
  assert.equal(eng.readingLesson,eng.originalLesson);
});

test('translated hints retain source position and are eligible only at their reference prefix', async () => {
  const translated = await lesson('tutorial-3','de');
  const afterRewrite = translated.hints.find(h => h.sourcePrefix === 'rw [two_eq_succ_one]');
  assert.ok(afterRewrite);
  assert.equal(appliesCourseHint(afterRewrite, ''),false);
  assert.equal(appliesCourseHint(afterRewrite, 'rw [two_eq_succ_one]\n'),true);
  assert.equal(appliesCourseHint(afterRewrite, 'rw [← two_eq_succ_one]'),false);
  assert.equal(appliesCourseHint(afterRewrite, 'rw [two_eq_succ_one]\nrfl'),false);
  const all = translated.originalLesson.hints;
  assert.equal(all.length, 4);
  assert.ok(all[2].hidden && all[2].line > all[0].line);
  const branch = await lesson('addition-2','en');
  assert.ok(branch.originalLesson.hints.some(h => /^\s*Branch\b/m.test(h.after)));
  assert.ok(!branch.hints.some(h => /^\s*Branch\b/m.test(h.sourcePrefix || '')));
  const nextCase = branch.originalLesson.hints.find(h => h.line === 40);
  assert.doesNotMatch(nextCase.after, /Branch|induction a|sorry/);
  const rule = branch.hints.find(h => h.text === nextCase.text);
  assert.ok(appliesCourseHint(rule, 'induction b with d hd\nrw [add_zero]\nrw [add_zero]\nrfl'));
  assert.equal(appliesCourseHint(rule, 'induction a with _ _'), false);
  const distributive = await lesson('multiplication-7', 'en');
  assert.deepEqual(distributive.originalLesson.hints.map(h => [h.line, h.after]), [[47,''],[50,'']]);
  assert.ok(distributive.originalLesson.hints.every(h =>
    distributive.hints.some(rule => rule.text === h.text && appliesCourseHint(rule, ''))));
});

test('the original workshop uses its Lean-authored English or Chinese edition with an explicit fallback', async () => {
  const workshop = levels.filter(l => l.worldId === 'workshop');
  assert.equal(workshop.length, 5);
  for (const lang of courseLanguages) {
    const pack = await loadCourseLocale(lang, read);
    for (const raw of workshop) {
      const l = localizeLevel(raw, pack);
      const english = lang !== 'zh';
      assert.equal(l.courseLocale, english ? 'en' : 'zh');
      assert.equal(l.courseFallback, !['en','zh'].includes(lang));
      assert.equal(l.title, english ? raw.editions.en.title : raw.title);
      assert.equal(l.hints, english ? raw.editions.en.hints : raw.hints);
      assert.equal(l.worldTitle, english ? 'Proof workshop' : '证明工坊');
      assert.equal(l.solutions, raw.solutions);
    }
  }
});
