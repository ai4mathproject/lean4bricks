import assert from 'node:assert/strict';
import { makeCursorGoalChecker } from '../ui/cursor-goal.js';
import { levels } from '../course/levels.js';

// Called by the Wasm suite so this uses the same core compiler as the student.
export async function verifyCursorGoals(compile) {
  const level = {
    id: 'cursor-regression', prelude: '',
    theoremHeader: 'theorem brickChallenge (P Q : Prop) (h : P ∧ Q) : Q ∧ P := by',
  };
  let calls = 0;
  const query = makeCursorGoalChecker((...args) => { calls++; return compile(...args); });
  const targets = state => state.goalStates.map(goal => goal.target);
  const body = 'constructor\n-- 🌲 光标\n· exact h.2\n· exact h.1';
  const inspect = (text, at) => query(level, text, at);
  assert.deepEqual(targets(await inspect(body, 0)), ['Q ∧ P']);
  assert.deepEqual(targets(await inspect(body, body.indexOf('光标'))), ['Q', 'P']);
  assert.deepEqual(targets(await inspect(body, body.indexOf('h.2'))), ['Q']);
  assert.deepEqual(targets(await inspect(body, body.indexOf('h.2') + 3)), ['P']);
  assert.deepEqual((await inspect(body, body.indexOf('h.1'))).goalStates[0].context, ['P Q : Prop', 'h : P ∧ Q']);
  assert.equal((await inspect(body, body.length)).closed, true);
  assert.equal(calls, 1, 'moving the cursor in unchanged code must reuse its trace');
  const sameLine = 'constructor; exact h.2; exact h.1';
  assert.deepEqual(targets(await inspect(sameLine, sameLine.indexOf('h.2') + 3)), ['P']);
  const cases = 'constructor\r\ncase left =>\r\n  /- 外 /- 内 -/ 注释 -/\r\n  exact h.2\r\ncase right =>\r\n  exact h.1';
  assert.deepEqual(targets(await inspect(cases, cases.indexOf('内'))), ['Q']);
  assert.deepEqual(targets(await inspect(cases, cases.indexOf('h.2'))), ['Q']);
  assert.deepEqual(targets(await inspect(cases, cases.indexOf('h.1'))), ['P']);
  const distributed = 'constructor <;> first | exact h.2 | exact h.1';
  assert.deepEqual(targets(await inspect(distributed, 'constructor'.length)), ['Q', 'P']);
  assert.equal((await inspect(distributed, distributed.length)).closed, true);
  const wrong = 'constructor\n· exact unknownHere\n· exact h.1';
  const failed = await inspect(wrong, wrong.indexOf('unknownHere') + 'unknownHere'.length);
  assert.equal(failed.beforeError, true);
  assert.deepEqual(targets(failed), ['Q']);
  assert.equal((await inspect(wrong, wrong.indexOf('h.1'))).available, false);
  for (const unfinished of ['constructor\n· skip\n· exact h.1',
    'constructor\ncase left => skip\ncase right => exact h.1']) {
    const afterFailure = await inspect(unfinished, unfinished.indexOf('skip') + 4);
    assert.equal(afterFailure.beforeError, true);
    assert.deepEqual(targets(afterFailure), ['Q']);
    assert.equal((await inspect(unfinished, unfinished.length)).available, false);
  }
  const skipped = 'first | exact ⟨h.2, h.1⟩ | exact h';
  assert.equal((await inspect(skipped, skipped.lastIndexOf('exact h') + 2)).available, false);
  assert.deepEqual(targets(await inspect('-- 注释', 4)), ['Q ∧ P']);
  // Optimized precompiled imports preserve lines, but physically shorten
  // the UTF-8 source before the theorem. Cursor offsets must remain correct.
  for (const id of ['addition-1', 'logic-iff-tactic-5']) {
    const courseLevel = levels.find(l => l.id === id);
    const source = courseLevel.fixtures.valid[0];
    const open = await query(courseLevel, source, 0);
    assert.equal(open.available, true, id);
    assert.equal(open.closed, false, id);
    assert.equal((await query(courseLevel, source, source.length)).closed, true, id);
  }
  const logic = levels.find(l => l.id === 'logic-and-intro-2');
  let packName;
  const packed = makeCursorGoalChecker(async (...args) => {
    const result = await compile(...args);
    packName = result.precompiled;
    return result;
  });
  const raw = makeCursorGoalChecker(text => compile(text));
  const valid = 'constructor\n/- Unicode 🌳 -/\n· exact p\n· exact s';
  const invalid = valid.replace('exact p', 'exact missingFact');
  for (const source of [valid, invalid]) {
    for (const caret of [0, 'constructor'.length, source.indexOf('🌳'), source.indexOf('exact') + 1,
      source.indexOf('\n· exact s'), source.length]) {
      assert.deepEqual(await packed(logic, source, caret), await raw(logic, source, caret),
        'raw and packed states must agree at offset ' + caret);
    }
  }
  assert.ok(packName, 'expected to exercise the real optimized logic module');
  const failure = await packed(logic, invalid, invalid.indexOf('missingFact') + 'missingFact'.length);
  assert.equal(failure.beforeError, true);
  assert.deepEqual(targets(failure), ['P']);
}
