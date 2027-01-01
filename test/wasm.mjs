import {checkToolbox} from "./toolbox-wasm.mjs";
import {checkApplyAt} from './apply-at-wasm.mjs';
import {checkIntros} from "./intros-wasm.mjs";
import { checkUse } from './use-wasm.mjs';
import { checkTermSlots } from './typed-probe-wasm.mjs';
import { checkIntervalCases } from './interval-cases-wasm.mjs';
import assert from 'node:assert/strict';
import { levels } from '../course/levels.js';
import { makeProofChecker } from '../proof.js';
import { createNodeChecker } from '../scripts/lean-node.mjs';
import { blocksFromSource, serializeSteps } from '../ui/model.js';
import { verifyStepGoals } from './step-goals-wasm.mjs';
import { verifyCursorGoals } from './cursor-goal-wasm.mjs';
import { verifyRewriteMatches } from './rewrite-matches-wasm.mjs';
import { verifyApplicationMatches } from './application-matches-wasm.mjs';
import { describeRewrite } from '../ui/rewrite-direction.js';

const checker = await createNodeChecker();
const check = makeProofChecker(checker.check);
let passed = 0;
async function expect(level, body, expected, options) {
  const result = await check(level, body, undefined, options);
  assert.equal(result.ok, expected,
    level.id + ' · ' + body + '\n' + JSON.stringify(result, null, 2));
  passed++;
  return result;
}

try {
  await checkIntervalCases(check);
  await checkUse(check);
  await checkIntros(check);
  await checkApplyAt(check);
  await checkTermSlots(checker.check);
  for (const level of levels) {
    const canonical = level.fixtures.valid[0];
    const stack = blocksFromSource(canonical, level.blocks);
    assert.ok(stack.every(block => block.kind === 'brick'), level.id + ' requires a free-text block');
    const proved = await expect(level, serializeSteps(stack), true, {steps: stack.map(step => step.text)});
    assert.equal(proved.completion, level.storyAxiom ? 'story' : 'proof', level.id + ' completion kind');
    for (const body of level.fixtures.valid) await expect(level, body, true);
    for (const body of level.fixtures.invalid) await expect(level, body, false);
    console.log(level.id + ' · ' + level.title + ' ✓');
  }
  const first = levels[0];
  for (const incomplete of ['', 'sorry', 'admit', 'rfl unknownTrailingToken', 'rfl\nnot_a_tactic']) {
    await expect(first, incomplete, false);
  }
  await expect(levels[1], 'rw [h]', true);
  const partial = await expect(levels[2], 'rw [two_eq_succ_one]', false);
  assert.ok(partial.goals.length, 'A partial rewrite must return the remaining Lean goal.');
  const mismatch = await expect(levels[2], 'rw [two_eq_succ_one]\nexact x', false, {steps:['rw [two_eq_succ_one]', 'exact x']});
  assert.ok(mismatch.beforeError);
  assert.deepEqual(mismatch.goalStates, partial.goalStates);
  assert.equal(mismatch.diagnostics.find(d => d.severity === 'error').sourceLine, 2);
  // Replaying the induction after a whole-stack Run must preserve both
  // branches and their actual local hypotheses. The final theorem is rechecked.
  const induction = levels.find(level => level.id === 'addition-1');
  const steps = induction.fixtures.valid[0].split('\n');
  let compiles = 0;
  const playback = makeProofChecker((...args) => { compiles++; return checker.check(...args); });
  const checkedInduction = await playback(induction, steps.join('\n'), undefined, {steps});
  assert.ok(checkedInduction.ok);
  const useIH = steps.indexOf('rw [hd]');
  assert.deepEqual(describeRewrite(steps[useIH], induction, checkedInduction.rewriteContexts[useIH]).rules[0].sides,
    ['0 + d', 'd']);
  const replay = await playback(induction, steps[0], undefined, {steps: steps.slice(0, 1), preview: true});
  assert.equal(compiles, 1);
  const real = await playback(induction, steps[0]);
  assert.deepEqual(replay.goalStates, real.goalStates);
  assert.equal(compiles, 2);
  await checkToolbox(check);
  await verifyStepGoals(checker.check);
  await verifyCursorGoals(checker.check);
  await verifyRewriteMatches(checker.check);
  await verifyApplicationMatches(checker.check);
  console.log(levels.length + ' 关，' + passed + ' 次正式 Wasm 判题通过。');
} finally {
  await checker.dispose();
}
