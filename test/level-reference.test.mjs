import assert from 'node:assert/strict';
import test from 'node:test';
import {readFile} from 'node:fs/promises';
import {levels as catalog} from '../course/levels.js';
import {attachCourseLibrary} from '../ui/reference/course-library.js';
import {inventory} from '../ui/reference/catalog.js';
import {levelReference} from '../ui/reference/index.js';
import {codeExamples} from '../ui/reference/tactics.js';

const structure = JSON.parse(await readFile(new URL('../i18n/courses/data/structure.json', import.meta.url)));
const authored = catalog.filter(l => l.authoredCourse);
const levels = [...attachCourseLibrary(authored, authored[0].authoredCourse.library, 'nng'),
  ...catalog.filter(l => !l.authoredCourse)];
const get=id=>levels.find(l=>l.id===id);

test('each level has an audited inventory, with reachable origins and no current answer or story axiom',()=>{
  assert.deepEqual(Object.keys(inventory),levels.filter(l => structure.levels[l.id]).map(l=>l.id));
  for(const l of levels) {
    const records = levelReference(l,levels).theorems;
    assert.equal(new Set(records.map(r=>r.name)).size,records.length,l.id);
    for(const f of records) {
      assert.ok(f.signature.startsWith(f.name+' : '),l.id);
      assert.ok(f.origin && get(f.origin),f.name);
      assert.notEqual(f.name,structure.levels[l.id]?.declared,l.id);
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

test('trivial stays in its designated lesson, calc has a workshop, and grind is a standalone example',()=>{
  assert.deepEqual(levels.filter(l=>levelReference(l,levels).tactics.some(t=>t.name==='trivial')).map(l=>l.id),['algorithm-6']);
  assert.ok(levels.every(l=>!levelReference(l,levels).tactics.some(t=>t.name==='grind')));
  assert.ok(codeExamples.filter(e=>e.kind==='calc').length>=3);
  assert.ok(levelReference(get('workshop-1'),levels).tactics.some(t=>t.name==='calc'));
  assert.match(codeExamples.find(e=>e.kind==='grind').body,/^grind$/);
  assert.equal(structure.references.nng.tactics.trivial.intro,'algorithm-6');
  assert.equal(structure.references.logic.theorems.iff_mpr.intro,'logic-iff-intro-2');
});

test('definitions follow the teaching graph and the actual per-level Lean environment',()=>{
  const defs=id=>levelReference(get(id),levels).definitions;
  const ids=id=>defs(id).map(d=>d.id);
  assert.deepEqual(ids('tutorial-1'), ['equality','numbers','zero','successor','addition','multiplication']);
  assert.ok(ids('tutorial-2').includes('numbers'));
  assert.deepEqual(ids('tutorial-3'),['equality','numbers','zero','successor']);
  assert.ok(ids('tutorial-5').includes('addition'));
  assert.ok(ids('multiplication-1').includes('multiplication'));
  assert.ok(ids('power-1').includes('power'));
  assert.ok(!ids('implication-1').includes('power'));
  assert.ok(!ids('algorithm-4').includes('predecessor'));
  assert.ok(ids('algorithm-5').includes('predecessor'));
  assert.ok(ids('algorithm-6').includes('is-zero'));
  assert.ok(ids('algorithm-8').includes('decidable-eq'));
  assert.ok(ids('less-or-equal-1').includes('exists'));
  assert.ok(!ids('logic-and-intro-1').includes('and'));
  assert.ok(ids('logic-and-intro-2').includes('and'));
  assert.ok(ids('logic-not-intro-1').includes('false'));
  assert.ok(!ids('logic-and-intro-2').includes('numbers'));
  assert.ok(!ids('logic-and-intro-2').includes('exists'));
  assert.equal(defs('logic-iff-intro-1').find(d=>d.id==='iff').doc,'iff_def');
  for (const l of levels) for(const d of defs(l.id)) {
    assert.ok(get(d.origin),d.id);assert.ok(d.signature.includes(' : '),d.id);
    assert.doesNotMatch(d.signature,/sorryAx|xyzzyAxiom|brickChallenge/);
  }
});

test('first-use definitions include the implementation shared with the proof checker', async()=>{
  const {declarationSource} = await import('../ui/reference/inventory.js');
  const first = get('tutorial-1');
  const definitions = levelReference(first, levels).definitions;
  const source = id => declarationSource(first.prelude, definitions.find(d=>d.id===id).source);
  assert.equal(source('numbers'), 'inductive MyNat where\n  | zero : MyNat\n  | succ : MyNat → MyNat');
  assert.match(source('addition'), /\| \.zero => x\n  \| \.succ y => \.succ \(add x y\)$/);
  assert.doesNotMatch(source('addition'), /instance|def MyNat.mul/);
  assert.deepEqual(levelReference(first,levels).theorems, []);
  const factsAt = id => levelReference(get(id),levels).theorems.map(f=>f.name);
  assert.ok(!factsAt('tutorial-5').includes('add_succ'));
  assert.ok(factsAt('tutorial-7').includes('add_succ'));
  assert.ok(!factsAt('tutorial-7').includes('succ_eq_add_one'));
  const neAt = id=>levelReference(get(id), levels).definitions.find(def=>def.id==='ne');
  assert.equal(neAt('power-9'), undefined);
  assert.equal(neAt('power-10').origin, 'power-10');
  assert.equal(neAt('implication-8').origin, 'implication-8');
});

test('all NNG theorem names in the visible inventory have a bilingual mathematical gloss', async()=>{
  const {nngMeanings} = await import('../ui/reference/nng-meanings.js');
  const nng = levels.filter(l => !l.gameId || l.gameId === 'nng');
  const names = new Set(nng.flatMap(l=>levelReference(l,levels).theorems.map(f=>f.name)));
  assert.deepEqual(new Set(Object.keys(nngMeanings)), names);
  for (const [name, [zh,en]] of Object.entries(nngMeanings)) {
    assert.match(zh, /\p{Script=Han}/u, name);
    assert.match(en, /\p{Script=Latin}/u, name);
  }
  assert.match(nngMeanings.mul_left_cancel[1], /nonzero left factor/);
  assert.match(nngMeanings.mul_left_ne_zero[0], /第二个因数.*不为 0/);
});

test('all toolbox tabs use the selected UI language', async()=>{
  const {toolboxTabLabels} = await import('../ui/reference/inventory.js');
  const {upstream} = await import('../i18n/upstream-ui.js');
  for (const [locale, words] of Object.entries(upstream)) {
    assert.deepEqual(toolboxTabLabels(locale), {tactics:words.Tactics,definitions:words.Definitions,theorems:words.Theorems});
  }
  assert.equal(toolboxTabLabels('ru').theorems,'Теоремы');
  assert.equal(toolboxTabLabels('pt-BR').theorems,'Teoremas');
});
