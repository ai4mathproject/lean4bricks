import assert from 'node:assert/strict';
import {enableApplyAt} from '../runtime/apply-at.js';

export async function checkApplyAt(check) {
  const rule={code:'apply {arg}'};
  const level={id:'forward',blocks:[rule],prelude:'',
    theoremHeader:'theorem brickChallenge (P Q R : Prop) (f : P → Q) (g : Q → R) (given : P) : R := by'};
  enableApplyAt(level);
  assert.ok(rule.applyAt);
  const steps=['apply f at given','apply g at given','assumption'];
  const proof=await check(level,steps.join('\n'),undefined,{steps});
  assert.ok(proof.ok,JSON.stringify(proof.diagnostics));
  const after=proof.stepGoals[1][0];
  assert.equal(after.target,'R');
  assert.equal(after.context.at(-1),'given : Q');
  assert.ok(!after.context.some(s=>s.includes('given✝')));
  assert.equal(proof.stepGoals[2][0].context.at(-1),'given : R');
  assert.equal((await check(level,'apply g\napply f\nexact given')).ok,true);
  assert.equal((await check(level,'apply g at given')).incomplete,false);
  const withArgs={...level,theoremHeader:'theorem brickChallenge (P : Nat → Prop) (step : ∀ n, P n → P (n+1)) (h : P 3) : P 4 := by'};
  assert.ok((await check(withArgs,'apply step 3 at h\nexact h')).ok);
  const section={id:'scope',blocks:[{code:'apply {arg}'}],
    prelude:'class Setup (T : Type) where\n  x : T\nvariable {T : Type} [Setup T]',
    theoremHeader:'theorem brickChallenge (q : T) : q = q := by'};
  enableApplyAt(section);
  assert.ok((await check(section,'rfl')).ok);
}
