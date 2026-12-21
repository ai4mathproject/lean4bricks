import assert from 'node:assert/strict';
import {enableIntros} from '../runtime/intros.js';

export async function checkIntros(check) {
  const level=enableIntros({
    id:'typed-intros',prelude:'',blocks:[{code:'intro {arg}'}],
    theoremHeader:'theorem brickChallenge : ∀ (a b : Nat) (h : a = b), b = a := by',
  });
  const steps=['intros','exact h.symm'];
  const result=await check(level,steps.join('\n'),undefined,{steps});
  assert.ok(result.ok,JSON.stringify(result.diagnostics));
  assert.deepEqual(result.stepGoals[1][0].context,['a b : Nat','h : a = b']);
  assert.equal(level.blocks.filter(b=>b.code==='intros').length,1);
}
