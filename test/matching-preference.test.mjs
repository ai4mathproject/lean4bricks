import test from 'node:test';
import assert from 'node:assert/strict';
import { matchingDifficulty, normalizeDifficulty } from '../ui/matching-preference.js';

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
