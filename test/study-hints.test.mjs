import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {configureUI} from '../i18n/ui.js';
import {levels} from '../course/levels.js';
import {loadCourseLocale, localizeLevel} from '../i18n/courses/index.js';
import {restoreDraft} from '../ui/model.js';
import {studyHints} from '../ui/study-hints.js';
import {levelTactics} from '../ui/tactic-guide.js';

const nng = levels.filter(level => !level.gameId || level.gameId === 'nng');
const read = async url => JSON.parse(await readFile(url));
const state = (...targets) => ({incomplete:true, goalStates:targets.map(target => ({target,context:[]}))});

test('every NNG lesson opens with its own mathematical question before a verified example', async () => {
  for (const lang of ['en','zh']) {
    configureUI(lang);
    const resources = await loadCourseLocale(lang, read);
    const prompts = new Set();
    for (const original of nng) {
      const level = localizeLevel(original, resources);
      const hints = studyHints(level,'',null,0,lang);
      assert.equal(hints[0].text, level.studyQuestion[lang], level.id);
      assert.equal(hints.at(-1).text, level.fixtures.valid[0].split('\n')[0], level.id);
      prompts.add(hints[0].text);
      for (const guide of levelTactics(level, nng, lang, resources).values()) {
        assert.ok(guide.description.length > guide.name.length && guide.example && guide.firstAppearance,level.id);
      }
    }
    assert.equal(prompts.size,nng.length);
  }
  configureUI('zh');
});

test('revised rewrite lesson closes after one step and migrates only the old completed reference proof', async () => {
  const original = nng.find(l => l.id === 'tutorial-2');
  for (const mode of ['blocks','lines','code']) {
    const draft = restoreDraft({mode,source:'rw [h]\nrfl',passed:true}, original);
    assert.deepEqual([draft.source,draft.steps[0].text,draft.mode,draft.passed],['rw [h]','rw [h]',mode,true]);
  }
  assert.equal(restoreDraft({source:'rw [h]\n-- my note\nrfl',passed:true},original).source,'rw [h]\n-- my note\nrfl');
  assert.equal(restoreDraft({source:'rw [h]\nrfl'},original).source,'rw [h]\nrfl');
  for (const lang of ['zh','en','de']) {
    const level = localizeLevel(original, await loadCourseLocale(lang,read));
    assert.match(level.teachingIntro[lang], /rw \[h\]/);
    assert.doesNotMatch(level.teachingIntro[lang],/rfl/);
    assert.deepEqual(studyHints(level,'rw [h]',{ok:true},0,lang),[]);
    assert.ok(studyHints(level,'',null,0,lang).every(h=>!h.text.includes('rfl')));
  }
});

test('post-edit hints refer to the selected Lean goal and withhold future steps on divergent paths', async () => {
  const level = localizeLevel(nng.find(l=>l.id==='tutorial-3'),await loadCourseLocale('zh',read));
  const source='rw [two_eq_succ_one]';
  const partial=state('succ 1 = succ (succ 0)','x = x');
  assert.equal(studyHints(level,source,partial,0,'zh').at(-1).text,'rw [one_eq_succ_zero]');
  const alternate = studyHints(level,'skip',partial,0,'zh');
  assert.ok(alternate.some(h=>h.text.includes(partial.goalStates[0].target)));
  assert.ok(!alternate.some(h=>h.kind==='example'));
  const second = studyHints(level,source,partial,1,'zh');
  assert.ok(second.length && second.every(h=>!h.text.includes('one_eq_succ_zero')));
  for (const status of [null,{ok:true},{failed:true},{incomplete:false}]) {
    assert.deepEqual(studyHints(level,source,status,0,'zh'),[]);
  }
  const changed = {...level,defaultHints:level.hints,hints:[{trigger:'help',text:'自编提示'}]};
  assert.deepEqual(studyHints(changed,source,partial,0,'zh'),changed.hints);
});
