import test from 'node:test';
import assert from 'node:assert/strict';
import {simpSpans,parseFocusedSimp} from '../ui/focused-simp.js';
import {blocksFromSource,restoreDraft,serializeSteps} from '../ui/model.js';
import {makeProofChecker} from '../proof.js';

const block={id:'simp',code:'simp at {arg}',argumentKind:'location',args:['⊢'],simpExpressions:['N 0','N 1']};
const level={blocks:[block],guidedPractice:true,fixtures:{valid:['simp']}};

test('focused simp keeps exact ranges and occurrences and restores as a brick',()=>{
  const body='N 10 + N 0 = N 0 + NN 0';
  const spans=simpSpans(block,body,'hp');
  assert.deepEqual(spans.map(s=>s.command),['conv at hp in (occs := 1) (N 0) => simp','conv at hp in (occs := 2) (N 0) => simp']);
  assert.ok(spans.every(s=>body.slice(s.start,s.end)==='N 0'));
  assert.equal(simpSpans(block,'N 1 = 1')[0].command,'conv in (N 1) => simp');
  assert.equal(simpSpans(block,'N z = N 12').length,0);
  const source=['simp at hp',spans[1].command,'simp'].join('\n');
  const steps=blocksFromSource(source,level.blocks);
  assert.ok(steps.every(s=>s.kind==='brick' && s.id===block.id));
  assert.equal(serializeSteps(steps),source);
  assert.deepEqual(restoreDraft({source,steps},level).steps,steps);
  assert.equal(parseFocusedSimp(block,spans[1].command).index,2);
});

test('the course whitelist still rejects arbitrary conv, unrelated expressions and other tactics',async()=>{
  const check=makeProofChecker(()=>assert.fail('invalid operation reached Lean'));
  for(const step of ['conv at hp in (N z) => simp','conv in (N 0) => simp_all',
    'conv at hp in (N 0) => simp; rfl','conv in (N 0) => omega','conv at * in (N 0) => simp']) {
    assert.equal((await check(level,step)).ok,false);
  }
});
