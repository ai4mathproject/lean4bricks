import {strict as assert} from 'node:assert';
import {test} from 'node:test';
import {levels} from '../course/levels.js';
import {blocksFromSource, builtInStep, exactRewrite, restoreDraft, serializeSteps} from '../ui/model.js';
import {rewriteOptionLabel, rewriteProbeRule} from '../ui/rewrite-direction.js';
import {createRewriteLookup} from '../ui/rewrite-choices.js';

const level = levels.find(l => l.id === 'tutorial-5');
const rule = level.blocks.find(b => b.id === 'rw');
const base = builtInStep(rule, 'add_zero');
const second = 'rewrite (occs := .pos [2]) [add_zero]';

test('rule menus expose the actual schematic parameter', () => {
  assert.match(rewriteOptionLabel(base.text, level, level.context, 'a + 0 = a'), /add_zero : \?a \+ 0 → \?a/);
  assert.ok(rewriteProbeRule('rw [← h] at h₂'));
  assert.ok(!rewriteProbeRule('rw [h] at *') && !rewriteProbeRule('repeat rw [h]') && !rewriteProbeRule('rw [h, ← h]'));
});

test('a precise single occurrence survives reopening, undo snapshots and re-entering from source', () => {
  const placed = exactRewrite(base, second);
  assert.equal(placed.occurrence, 2);
  assert.equal(placed.text, second);
  assert.equal(placed.argument, 'add_zero');
  const source = second + '\nrfl';
  for (const draft of [
    restoreDraft({source,mode:'blocks',steps:[placed,builtInStep(level.blocks[0])]}, level),
    restoreDraft({source,mode:'code'}, level),
    {steps:blocksFromSource(source, level.blocks)},
  ]) {
    assert.equal(serializeSteps(draft.steps), source);
    assert.deepEqual(draft.steps[0], placed);
  }
  assert.equal(exactRewrite(base, 'rewrite (occs := .pos [2]) [← add_zero]'), null);
  assert.equal(exactRewrite(base, 'rewrite (occs := .pos [2]) [add_zero] at h'), null);
  assert.equal(exactRewrite(base, 'rewrite (occs := .pos [2]) [add_zero]; skip'), null);
  assert.deepEqual(restoreDraft({source:base.text,steps:[base]}, level).steps, [base]);
});

test('lookup coalesces one probe per prefix and rule and drops superseded queued work', async () => {
  const seen = [];
  let release;
  const lookup = createRewriteLookup(async (_l, p) => {
    seen.push(p);
    if (!p) await new Promise(resolve => {release = resolve;});
    return {available:true, matches:[{occurrence:1}]};
  });
  const a = lookup(level, '', base.text, () => true);
  const duplicate = lookup(level, '', base.text, () => true);
  await Promise.resolve();
  const stale = lookup(level, 'rw [add_zero]', base.text, () => false);
  const current = lookup(level, 'rw [add_zero]\nrw [add_zero]', base.text, () => true);
  release();
  const [first, copied, old, newest] = await Promise.all([a,duplicate,stale,current]);
  assert.equal(first, copied);
  assert.equal(old, null);
  assert.ok(newest.available);
  assert.equal(await lookup(level, '', base.text, () => true), first);
  assert.deepEqual(seen, ['', 'rw [add_zero]\nrw [add_zero]']);
});
