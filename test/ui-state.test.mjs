import assert from 'node:assert/strict';
import test from 'node:test';
import { blocksFromSource, restoreDraft, serializeSteps, snapshotDraft } from '../ui/model.js';
import { errorHint, restoredHelp, stageDiagnostics, stageGoal } from '../ui/stage.js';

const lesson = {
  statement: '0 + n = n', context: ['n : ℕ'],
  blocks: [{ id: 'rfl', label: '自反', code: 'rfl' }, { id: 'induction', label: '归纳', code: 'induction n' }],
  hints: [
    { trigger: 'help', anchor: 'stage', text: '观察等式。' },
    { trigger: 'error', anchor: 'workspace', text: '检查这一步。' },
    { trigger: 'help', anchor: 'toolbox', text: '试试归纳。' },
  ],
};
const cases = [
  { name: 'zero', context: [], target: '0 + 0 = 0' },
  { name: 'succ', context: ['n : ℕ', 'ih : 0 + n = n'], target: '0 + succ n = succ n' },
];

test('reopening a draft reveals each previously requested help rule in order', () => {
  const saved = restoreDraft({ source: 'induction n', helpCount: 2 }, lesson);
  assert.deepEqual(restoredHelp(lesson, saved.helpCount), [lesson.hints[0], lesson.hints[2]]);
  assert.deepEqual(restoredHelp(lesson, 0), []);
  assert.deepEqual(restoredHelp(lesson, 10), [lesson.hints[0], lesson.hints[2]]);
});

test('each induction branch has its own local hypotheses and target', () => {
  const result = { ok: false, incomplete: true, goalStates: cases };
  const zero = stageGoal(lesson, result, 0);
  assert.deepEqual(zero.branches, ['zero', 'succ']);
  assert.equal(zero.target, cases[0].target);
  assert.equal(zero.context, '');
  const succ = stageGoal(lesson, result, 1);
  assert.equal(succ.target, cases[1].target);
  assert.equal(succ.context, 'n : ℕ\nih : 0 + n = n');
  assert.equal(succ.label, '当前目标 · succ');
  assert.equal(stageGoal(lesson, { ...result, goalStates: [cases[1]] }, 1).target, cases[1].target);
});

test('a valid incomplete prefix shows goals without an error hint or duplicate diagnostics', () => {
  const result = { ok: false, incomplete: true, goalStates: cases, diagnostics: [{ message: 'unsolved goals\ncase zero\n⊢ 0 + 0 = 0' }] };
  assert.equal(errorHint(lesson, result, 0), null);
  assert.deepEqual(stageDiagnostics(result), []);
});

test('a rejected tactic retains its actual failure without reprinting visible goals', () => {
  const failed = { ok: false, goalStates: [cases[1]], diagnostics: [
    { message: "Tactic 'rfl' failed\ncase succ\nn : ℕ\nih : 0 + n = n\n⊢ 0 + succ n = succ n" },
    { message: 'unsolved goals\ncase succ\nn : ℕ\nih : 0 + n = n\n⊢ 0 + succ n = succ n' },
  ] };
  assert.equal(errorHint(lesson, failed, 0), lesson.hints[1]);
  assert.deepEqual(stageDiagnostics(failed), ["Tactic 'rfl' failed"]);
});

test('undo from bricks after two separate code edit sessions restores the exact runnable program', () => {
  const draft = restoreDraft({ source: 'rfl' }, lesson);
  const history = [snapshotDraft(draft, lesson)];
  draft.source = 'induction n\nrfl';
  history.push(snapshotDraft(draft, lesson));
  draft.source = 'exact someFreeFormProof';
  draft.steps = blocksFromSource(draft.source, lesson.blocks);
  Object.assign(draft, history.pop());
  assert.deepEqual(draft.steps.map(step => step.id), ['induction', 'rfl']);
  assert.equal(serializeSteps(draft.steps), draft.source);
  Object.assign(draft, history.pop());
  assert.equal(serializeSteps(draft.steps), 'rfl');
});

test('distinct saved proofs survive restoring an unfinished second attempt', () => {
  const l = lesson;
  const proof = 'induction n\n· rfl\n· rfl';
  const draft = restoreDraft({passed:true, source:'apply g', savedProofs:[proof, '', 1, proof]}, l);
  assert.deepEqual(draft.savedProofs, [proof]);
  assert.equal(draft.source, 'apply g');
  assert.equal(draft.passed, true);
  assert.equal(restoreDraft({source:'', passed:false, savedProofs:[proof]}, l).savedProofs, undefined);
});
