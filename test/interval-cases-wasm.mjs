import assert from 'node:assert/strict';
import {intervalCases} from '../runtime/interval-cases.js';

// Reuse the course runtime so the macro is checked against the same Init
// as a player's proof. An arbitrary predicate rules out computing the answers.
export async function checkIntervalCases(check) {
  const level = (bounds, goal='P t') => ({
    id:'test-interval-cases',
    prelude:intervalCases,
    theoremHeader:'theorem brickChallenge (P : Nat → Prop) (t : Nat) '+bounds+' : '+goal+' := by',
  });
  const command='interval_cases t';
  const cases=await check(level('(lo : 2 < t) (hi : t < 6)'),command);
  assert.ok(cases.incomplete,JSON.stringify(cases.diagnostics));
  assert.deepEqual(cases.goalStates.map(s=>s.target),['P 3','P 4','P 5']);
  assert.ok(cases.goalStates.every(s=>!s.context.some(row=>row.startsWith('t :'))));
  const single=await check(level('(lo : 4 < t) (hi : t < 6)','t = 5'),command);
  assert.deepEqual(single.goalStates.map(s=>s.target),['5 = 5']);
  assert.ok((await check(level('(lo : 4 < t) (hi : t < 5)'),command)).ok);
  for(const bounds of ['(lo : 0 < t)','(lo : 0 < t) (hi : t < 1000000)']) {
    const bad=await check(level(bounds),command);
    assert.ok(!bad.ok && !bad.incomplete);
    assert.ok(bad.diagnostics.some(d=>d.message.includes('strict Nat bounds')));
  }
}
