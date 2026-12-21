import assert from 'node:assert/strict';
import {useTactic} from '../runtime/use.js';

export async function checkUse(check) {
  const level={
    id:'test-use', prelude:useTactic,
    theoremHeader:'theorem brickChallenge : ∃ x : Nat × Nat, ∃ y : Nat, x.2 = y := by',
  };
  const steps=['use (1, 4)','use 4','rfl'];
  const checked=await check(level,steps.join('\n'),undefined,{steps});
  assert.ok(checked.ok,JSON.stringify(checked.diagnostics));
  assert.match(checked.stepGoals[1][0].target,/^∃ y,/u);
  assert.equal(checked.stepGoals[2].length,1);
  assert.match(checked.stepGoals[2][0].target,/ = 4$/u);
  assert.equal(checked.stepGoals[3].length,0);
  assert.ok((await check(level,'use (1, 4)\nuse 4')).incomplete);
  assert.ok((await check(level,'use (1, 4), 4')).incomplete);
  assert.ok((await check(level,'use (1, 4), 4\nrfl')).ok);
  assert.equal((await check(level,'use (1, 4), 5\nrfl')).ok,false);
  assert.equal((await check(level,'use (1, 4)\nuse 5\nrfl')).ok,false);
  assert.equal((await check(level,'use 4')).incomplete,false);
  assert.equal((await check(level,'use (1, 4)\nuse 4\nuse 4')).ok,false);
}
