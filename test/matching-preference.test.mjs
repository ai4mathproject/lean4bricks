import test from 'node:test';
import { levelURL } from '../ui/catalog.js';
import assert from 'node:assert/strict';
import { matchingDifficulty, normalizeDifficulty, restoreDifficulties } from '../ui/matching-preference.js';

test('the default and each lesson’s matching override are independent', () => {
  const first = {id:'tutorial-5'}, next = {id:'tutorial-6'};
  const preferences = new Map([[first.id, 'hide']]);
  assert.equal(matchingDifficulty('easy', first, preferences), 'hard');
  assert.equal(matchingDifficulty('easy', next, preferences), 'easy');
  preferences.set(first.id, 'show');
  assert.equal(matchingDifficulty('expert', first, preferences), 'easy');
  assert.equal(matchingDifficulty('expert', next, preferences), 'hard');
  assert.equal(normalizeDifficulty('something-unknown'), 'auto');
  assert.equal(matchingDifficulty(undefined, next, preferences), 'auto');
});
test('a course author may set a lesson default, and the learner may opt back into the global setting', () => {
  const level = {id:'challenge', matchHelp:'hide'};
  assert.equal(matchingDifficulty('easy', level, new Map()), 'hard');
  assert.equal(matchingDifficulty('easy', level, new Map([[level.id,'inherit']])), 'easy');
});

test('a level can explicitly use standard inference with an easy or hard global default', () => {
  const level = {id:'example', matchHelp:'hide'};
  assert.equal(matchingDifficulty('easy',level,new Map([['example','auto']])),'auto');
  assert.equal(matchingDifficulty('hard',level,new Map([['example','auto']])),'auto');
  assert.equal(matchingDifficulty('easy',level,new Map([['example','inherit']])),'easy');
});

test('old settings become independent per-level choices and survive a second load', () => {
  const levels = [{id:'one'}, {id:'two'}, {id:'three',matchHelp:'hide'}, {id:'four',matchHelp:'hide'}];
  const choices = restoreDifficulties(levels,{difficulty:'easy',matchOverrides:{two:'auto',four:'inherit'}});
  assert.deepEqual([...choices.values()],['easy','auto','hard','easy']);
  choices.set('one','hard');
  assert.deepEqual(restoreDifficulties(levels,{difficulties:Object.fromEntries(choices)}), choices);
});

test('links to other levels leave their saved difficulty in effect', () => {
  const base = 'https://example.org/nng/?level=tutorial-2&difficulty=hard&lang=zh&mode=blocks';
  assert.equal(levelURL(base,'tutorial-2').searchParams.get('difficulty'),'hard');
  const elsewhere = levelURL(base,'tutorial-5');
  assert.equal(elsewhere.searchParams.has('difficulty'),false);
  assert.equal(elsewhere.searchParams.get('lang'),'zh');
  assert.equal(elsewhere.searchParams.get('mode'),'blocks');
});
