import assert from 'node:assert/strict';
import test from 'node:test';
import {readFile} from 'node:fs/promises';
import {levels} from '../course/levels.js';
import {facts, inventory} from '../ui/reference/catalog.js';
import {levelReference} from '../ui/reference/index.js';
import {codeExamples} from '../ui/reference/tactics.js';

const structure = JSON.parse(await readFile(new URL('../i18n/courses/data/structure.json', import.meta.url)));
const get=id=>levels.find(l=>l.id===id);

test('each level has an audited inventory, with reachable origins and no current answer or story axiom',()=>{
  assert.deepEqual(Object.keys(inventory),levels.map(l=>l.id));
  for(const l of levels) {
    const records=inventory[l.id].map(i=>facts[i]);
    assert.equal(new Set(records.map(r=>r.name)).size,records.length,l.id);
    for(const f of records) {
      assert.ok(f.signature.startsWith(f.name+' : '),l.id);
      assert.ok(f.origin && get(f.origin),f.name);
      assert.notEqual(f.name,structure.levels[l.id].declared,l.id);
      assert.doesNotMatch(f.name,/xyzzy|sorry|brickChallenge/);
    }
  }
  assert.ok(!levelReference(get('algorithm-5'),levels).theorems.some(f=>f.name==='succ_inj'));
  assert.ok(levelReference(get('algorithm-7'),levels).theorems.some(f=>f.name==='succ_inj'));
  assert.ok(levelReference(get('logic-and-intro-2'),levels).theorems.some(f=>f.name==='and_intro' && /∀ \{P Q : Prop\}/.test(f.signature)));
});

test('the reference separates local hypotheses from global course facts',()=>{
  assert.deepEqual(levelReference(get('tutorial-2'),levels).context,['x y : ℕ','h : y = x + 7']);
  assert.deepEqual(levelReference(get('tutorial-8'),levels).context,[]);
  const context=['d : ℕ','hd : 0 + d = d'];
  assert.deepEqual(levelReference(get('addition-1'),levels,{context}).context,context);
});

test('trivial appears only in the designated lesson, and calc/grind are standalone code examples',()=>{
  assert.deepEqual(levels.filter(l=>levelReference(l,levels).tactics.some(t=>t.name==='trivial')).map(l=>l.id),['algorithm-6']);
  assert.ok(levels.every(l=>!levelReference(l,levels).tactics.some(t=>t.name==='grind')));
  assert.ok(codeExamples.filter(e=>e.kind==='calc').length>=3);
  assert.match(codeExamples.find(e=>e.kind==='grind').body,/^grind$/);
  assert.equal(structure.references.nng.tactics.trivial.intro,'algorithm-6');
  assert.equal(structure.references.logic.theorems.iff_mpr.intro,'logic-iff-intro-2');
});
