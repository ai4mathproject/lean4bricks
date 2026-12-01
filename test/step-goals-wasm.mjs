import assert from 'node:assert/strict';
import {makeProofChecker} from '../proof.js';

export async function verifyStepGoals(compile) {
  const check = makeProofChecker(compile);
  const level = {id:'step-goals', prelude:'',
    theoremHeader:'theorem brickChallenge (P : Prop) (h : P) : (P ∧ P) ∧ P := by'};
  const run = (steps, lesson = level) => check(lesson, steps.join('\n'), undefined, {steps});
  const nested = ['constructor','constructor','exact h','exact h','exact h'];
  const complete = await run(nested);
  assert.equal(complete.ok, true);
  assert.deepEqual(complete.stepGoals.map(states => states.length), [1,2,3,2,1,0]);
  const inner = complete.stepGoals[2];
  assert.deepEqual(inner.map(s => s.target), ['P','P','P']);
  assert.equal(new Set(inner.map(s => s.id)).size, 3);
  assert.equal(complete.stepGoals[1][1].id, inner[2].id);
  assert.deepEqual(complete.stepGoals[3], inner.slice(1));
  assert.deepEqual(complete.stepGoals[4], inner.slice(2));
  const combined = await run(['constructor','constructor\nexact h\nexact h','exact h']);
  assert.equal(combined.ok, true);
  assert.deepEqual(combined.stepGoals.map(states => states.length), [1,2,1,0]);

  const pair = {...level, theoremHeader:level.theoremHeader.replace('(P ∧ P) ∧ P', 'P ∧ P')};
  const unicode = await run(['refine ⟨?a, ?_⟩', 'exact h', 'exact h'], pair);
  assert.equal(unicode.ok,true);
  const [named, anon] = unicode.stepGoals[1];
  assert.equal(named.target,anon.target);
  assert.equal(anon.name,'');
  assert.notEqual(named.id,anon.id);
  assert.deepEqual(unicode.stepGoals[2], [anon]);
  const trailing = await run([...nested,'rfl']);
  assert.equal(trailing.ok,false);
  assert.deepEqual(trailing.stepGoals.at(-2),[]);
  assert.equal(trailing.stepGoals.at(-1),null);
  assert.equal(trailing.diagnostics.find(d=>d.severity==='error').sourceLine,6);
  const placeholder = await run(['sorry','rfl']);
  assert.equal(placeholder.ok,false);
  assert.ok(!placeholder.stepGoals?.some(states=>states?.length === 0));

  const invalid = ['constructor', 'constructor\nexact h\nexact False'];
  const failure = await run(invalid);
  assert.equal(failure.ok,false);
  assert.equal(failure.diagnostics.find(d=>d.severity==='error').sourceLine,4);
  assert.equal(failure.stepGoals.at(-1),null);
  const badSyntax = ['constructor', 'exact ('];
  assert.equal((await run(badSyntax)).ok,false);
  const indented = ['constructor', '· constructor\n  · exact h\n  · exact h', '· exact h'];
  assert.equal((await run(indented)).ok,true);
}
