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
