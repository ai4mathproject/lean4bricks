import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import test from 'node:test';
import {levels} from '../course/levels.js';
import {courseLanguages, loadCourseLocale} from '../i18n/courses/index.js';
import {levelTactics} from '../ui/tactic-guide.js';

const read = async url => JSON.parse(await readFile(url, 'utf8'));

test('first-use guides use translated tactic summaries and identify language fallback', async () => {
  const level = levels.find(l => l.id === 'tutorial-1');
  for (const lang of courseLanguages) {
    const resources = await loadCourseLocale(lang, read);
    const guide = levelTactics(level, levels, lang, resources).get('rfl');
    if (lang === 'en') assert.match(guide.description, /Compare the sides/);
    else if (lang === 'zh') assert.match(guide.description, /自反性/);
    else {
      const key = resources.structure.references.nng.tactics.rfl.key;
      assert.ok(resources.translations[key].includes(guide.description), lang);
      assert.doesNotMatch(guide.description, /^#/);
    }
    assert.equal(guide.firstAppearance, level.id);
    assert.equal(guide.descriptionLang, lang);
  }
  const blank = levelTactics(level, levels, 'fr', {}).get('rfl');
  assert.equal(blank.descriptionLang, 'en');
  assert.match(blank.description, /Compare the sides/);
});
