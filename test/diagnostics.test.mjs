import assert from 'node:assert/strict';
import test from 'node:test';
import { diagnosticItems, explainDiagnostic } from '../ui/diagnostics.js';

const typeError = 'Type mismatch\n  x\nhas type\n  ℕ\nof sort `Type` but is expected to have type\n  P ∧ Q\nof sort `Prop`';
const argumentError = 'Application type mismatch: The argument\n  hp\nhas type\n  P\nbut is expected to have type\n  Q\nin the application\n  Or.inr hp';

test('actual and expected types stay paired with their correct roles', () => {
  assert.deepEqual(explainDiagnostic(typeError).fields, [['给出的类型', 'ℕ'], ['需要的类型', 'P ∧ Q']]);
  assert.deepEqual(explainDiagnostic(argumentError).fields, [['给出的类型', 'P'], ['需要的类型', 'Q']]);
  assert.equal(explainDiagnostic('Type mismatch\n  missing diagnostic fields').fields, undefined);
});

test('rewrite and name failures identify exactly what Lean reported', () => {
  assert.deepEqual(explainDiagnostic('Tactic `rewrite` failed: Did not find an occurrence of the pattern\n  ?a + 0\nin the target expression\n  0 + n = n').fields, [['要找的式子', '?a + 0']]);
  assert.deepEqual(explainDiagnostic('Unknown identifier `hx`').fields, [['使用的名字', 'hx']]);
});

test('valid partials and successful proofs produce no error cards', () => {
  assert.deepEqual(diagnosticItems({ incomplete:true, diagnostics:[{message:'unsolved goals'}] }), []);
  assert.deepEqual(diagnosticItems({ ok:true }), []);
});

test('locations use only verified player source and duplicate reports stay grouped', () => {
  const error = {severity:'error', message:argumentError, line:45, sourceLine:2};
  const result = diagnosticItems({diagnostics:[
    {severity:'warning', line:1, message:'a compiler warning'}, error, error, {...error, sourceLine:3},
  ]});
  assert.deepEqual(result.map(item => item.line), [2, 3, undefined]);
  assert.equal(result[0].raw, argumentError);
});

test('placeholder and runtime failures carry separate explanations', () => {
  const hole = diagnosticItems({message:'证明中还有占位符，请补全相应的步骤。',
    diagnostics:[{severity:'warning', message:"declaration uses 'sorry'"}]});
  assert.equal(hole.length, 1);
  assert.equal(hole[0].title, '证明中还有占位符');
  const failure = diagnosticItems({ failed:true, message:'Worker failed to load.' });
  assert.equal(failure[0].system, true);
  assert.equal(failure[0].raw, 'Worker failed to load.');
});
