import assert from 'node:assert/strict';
import test from 'node:test';
import { makeCursorGoalChecker } from '../ui/cursor-goal.js';

const lesson = {id:'query', prelude:'', theoremHeader:'example (P : Prop) : P → P := by'};

test('a cursor view without Lean observations does not claim completion or current goals', async () => {
  let calls = 0;
  const cursor = makeCursorGoalChecker(async () => { calls++; return {diagnostics:[]}; });
  const first = cursor(lesson, 'unknownSyntax', 1);
  const second = cursor(lesson, 'unknownSyntax', 4);
  for (const state of await Promise.all([first,second])) {
    assert.equal(state.available, false);
    assert.equal(state.closed, false);
    assert.deepEqual(state.goalStates, []);
  }
  assert.equal(calls, 1);
  await cursor(lesson, 'newSyntax', 4);
  assert.equal(calls, 2);
});

test('a cancelled worker query is retried without reusing the rejected promise', async () => {
  let calls = 0;
  const cursor = makeCursorGoalChecker(async () => {
    if (!calls++) throw Error('cancelled');
    return {diagnostics:[]};
  });
  await assert.rejects(cursor(lesson, 'intro h', 0), /cancelled/);
  assert.equal((await cursor(lesson, 'intro h', 0)).available, false);
  assert.equal(calls, 2);
});
