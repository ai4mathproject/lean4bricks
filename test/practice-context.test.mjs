import test from 'node:test';
import assert from 'node:assert/strict';
import {practiceContext,hypothesisLocations,rewriteScope} from '../ui/rewrite-scope.js';
import {rewriteOptionLabel} from '../ui/rewrite-direction.js';

const level={courseLocale:'zh',referenceBindings:['T','transform'],propositionHeads:['Good'],
  rewriteLabels:{transform:'映射保持乘法'}};
const rows=['T : Type','inst✝ : Mul T','transform : ∀ (x y : T), f (x * y) = f x * f y',
  'a b : T','myFact : Good a','eq : a = b'];

test('practice panels separate book rules from variables and live hypotheses',()=>{
  assert.deepEqual(practiceContext(level,rows),rows.slice(3));
  assert.deepEqual(practiceContext({},rows),rows);
  assert.deepEqual([...hypothesisLocations(rows,level).keys()],['myFact','eq']);
  const {rules,locations}=rewriteScope(level,rows);
  assert.ok(rules.includes('rw [transform]') && rules.includes('rw [eq]'));
  assert.deepEqual([...locations.keys()],['myFact','eq']);
  assert.equal(rewriteOptionLabel('rw [transform]',level,rows),'映射保持乘法');
  assert.equal(rewriteOptionLabel('rw [← transform]',level,rows),'← 映射保持乘法');
});

test('implications can be picked as facts without treating ordinary functions as proofs',()=>{
  const context=['P Q : Prop','n : Nat','pred : Nat → Prop','f : Nat → Nat','imp : P → Q','ok : P → pred n'];
  assert.deepEqual([...hypothesisLocations(context).keys()],['imp','ok']);
});

test('wrapped book assumptions stay in the reference and a wrapped local fact is still selectable',()=>{
  const reference={referenceBindings:['iso']};
  const rows=['I J : Ideal R','iso :','  ∀ (g : P),','    RingHom ev → IsField g','hj : I ⊊ J','h :','  a ∉ I'];
  assert.deepEqual(practiceContext(reference,rows),['I J : Ideal R','hj : I ⊊ J','h : a ∉ I']);
  assert.deepEqual([...hypothesisLocations(rows,reference).keys()],['hj','h']);
  assert.deepEqual(practiceContext(reference,[]),[]);
});
