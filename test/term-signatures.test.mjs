import {test} from 'node:test';
import assert from 'node:assert/strict';
import {slotParams,menuParams} from '../ui/term-types.js';
import {parseSignature} from '../ui/lean-signature.js';
test('a proof followed by a typed bare forall supplies two independent argument fields',()=>{
  const type='∀ {J : Ideal R} {a : R}, a ∈ J → ∀ b : R, a * b ∈ J';
  const params=slotParams('absorb',type);
  assert.deepEqual(params.map(p=>p.type),['a ∈ J','R']);
  assert.equal(params[1].name,'b');
  const decl=parseSignature('two','∀ a b : (Nat → Nat), ∀ c : Nat, a c = b c');
  assert.equal(decl.parsed,true);
  assert.deepEqual(decl.parameters.map(p=>p.name),['a','b','c']);
  assert.equal(decl.conclusion,'a c = b c');
  assert.equal(parseSignature('broken','∀ f : Nat → Nat').parsed,false);
});

test('negation accepts evidence for the negated proposition',()=>{
  assert.deepEqual(menuParams('np','¬P').map(p=>p.type),['P']);
  assert.deepEqual(menuParams('nnp','¬¬P').map(p=>p.type),['¬P']);
  assert.deepEqual(menuParams('disjunction','¬P ∨ Q'),[]);
});
