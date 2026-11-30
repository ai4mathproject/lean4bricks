import assert from 'node:assert/strict';
import test from 'node:test';
import { levels } from '../course/levels.js';
import { sourceByLevel } from '../course/sources.js';
import { builtInStep, choices, serializeSteps } from '../ui/model.js';

test('each published exercise occurs once in the order of the pinned upstream imports', () => {
  const published = levels.filter(level => sourceByLevel.has(level.id));
  assert.deepEqual(published.map(level => level.id), [...sourceByLevel.keys()]);
  assert.equal(new Set(levels.map(l => l.id)).size, levels.length);
  assert.equal(published.filter(l => l.gameId === 'logic').length, 88);
  assert.equal(published.filter(l => !l.gameId || l.gameId === 'nng').length, 79);
  for (const [id, goal] of [
    ['tutorial-1', '37 * x + q = 37 * x + q'],
    ['tutorial-8', '2 + 2 = 4'],
    ['addition-5', 'a + b + c = a + c + b'],
    ['multiplication-9', '(a * b) * c = a * (b * c)'],
  ]) {
    assert.equal(levels.find(level => level.id === id).statement, goal);
  }
});

test('every reference solution can be assembled entirely in the level’s block palette', () => {
  for (const level of levels) {
    const steps = new Map();
    for (const block of level.blocks) {
      const args = choices(block);
      for (const arg of args.length ? args : [{ value: '' }]) {
        const step = builtInStep(block, arg.value);
        steps.set(step.text, step);
      }
    }
    const reference = level.fixtures.valid[0];
    const solution = reference.split('\n').map(line => {
      assert.ok(steps.has(line), level.id + ' lacks block for ' + line);
      return steps.get(line);
    });
    assert.equal(serializeSteps(solution), reference);
  }
});

test('repeated tutorial goals offer the direction and precision taught on the second attempt', () => {
  const [third, fourth, fifth, sixth] = levels.slice(2, 6);
  assert.equal(third.statement, fourth.statement);
  assert.equal(fifth.statement, sixth.statement);
  assert.match(fourth.fixtures.valid[0], /rw \[← one_eq_succ_zero\]/);
  assert.match(sixth.fixtures.valid[0], /^rw \[add_zero c\]/);
});
