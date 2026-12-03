import assert from 'node:assert/strict';
import {levels} from '../course/levels.js';
import {makeProofChecker} from '../proof.js';
import {makeRewriteMatchChecker} from '../ui/rewrite-matches.js';

// The observer reads the instantiated equality from a marked term. The tests
// also grade the unmarked, occurrence-specific commands returned to the editor.
export async function verifyRewriteMatches(compile) {
  const grade = makeProofChecker(compile);
  const probe = makeRewriteMatchChecker(compile);
  const tutorial = levels.find(l => l.id === 'tutorial-5');
  const matches = async (level, prefix, rule) => {
    const result = await probe(level,prefix,rule);
    assert.ok(result.available, level.id + ': ' + rule + ' — ' + result.reason);
    return result.matches;
  };
  const first = await matches(tutorial,'','rw [add_zero]');
  assert.deepEqual(first.map(m => [m.from,m.to,m.assignments,m.auto]), [
    ['b + 0','b',[{name:'a',value:'b'}],true],
    ['c + 0','c',[{name:'a',value:'c'}],false],
  ]);
  assert.deepEqual(first.map(m => m.side), ['left','left']);
  assert.equal(first[1].after, 'a + (b + 0) + c = a + b + c');
  const next = await matches(tutorial, first[1].tactic, 'rw [add_zero]');
  assert.deepEqual(next.map(m=>m.to), ['b']);
  assert.ok(next[0].auto);
  assert.deepEqual(await matches(tutorial, [first[1].tactic, next[0].tactic].join('\n'), 'rw [add_zero]'), []);
  assert.ok((await grade(tutorial, [first[1].tactic, next[0].tactic, 'rfl'].join('\n'))).ok);
  assert.deepEqual(await matches(tutorial, 'rw [add_zero]\nrw [add_zero]\nrfl', 'rw [add_zero]'), []);

  const repeated = {...tutorial, id:'match-repeat', theoremHeader:'theorem brickChallenge (d : ℕ) : d + 0 = d + 0 := by'};
  const duplicates = await matches(repeated,'','rw [add_zero d]');
  assert.deepEqual(duplicates.map(m=>[m.occurrence,m.side,m.after,m.autoCount]), [
    [1,'left','d = d + 0',2], [2,'right','d + 0 = d',2],
  ]);
  assert.deepEqual(duplicates.map(m => m.autoAfter), ['d = d','d = d']);
  assert.deepEqual(duplicates[0].assignments,[{name:'a',value:'d',explicit:true}]);

  const loc = {...tutorial,id:'match-at',theoremHeader:'theorem brickChallenge (d : ℕ) (hh : d + 0 = d + 0) : d = d := by'};
  const at = await matches(loc,'','rw [add_zero] at hh');
  assert.equal(at[1].location,'hh');
  assert.equal(at[1].after,'d + 0 = d');
  assert.ok((await grade(loc, at[1].tactic + '\nrfl')).ok);

  const conjunction = {...tutorial,id:'match-conjunction',
    theoremHeader:'theorem brickChallenge (a b : ℕ) : a = a + 0 ∧ b + 0 = b := by'};
  assert.deepEqual((await matches(conjunction,'','rw [add_zero]')).map(m => m.side),[undefined,undefined]);

  const dependent = {id:'match-dependent',prelude:'',
    theoremHeader:'theorem brickChallenge (n m : Nat) (h : n = m) (x : Fin n) : x = x ∧ n = n := by'};
  const legal = await matches(dependent,'','rw [h]');
  assert.deepEqual(legal.map(m => m.occurrence), [2,3]);
  assert.deepEqual(legal.map(m => m.after), ['x = x ∧ m = n','x = x ∧ n = m']);
  assert.ok(legal.every(m => !m.auto));

  const local = levels.find(l=>l.id==='tutorial-2');
  const forwards = await matches(local,'','rw [h]');
  assert.deepEqual([forwards[0].from, forwards[0].to], ['y', 'x + 7']);
  assert.equal(forwards[0].side, 'left');
  assert.ok((await grade(local, forwards[0].tactic)).ok);
  for (const arrow of ['->', '→ ']) {
    assert.equal((await grade(local, 'rw [' + arrow + 'h]\nrfl')).ok, false);
    assert.equal((await probe(local,'','rw [' + arrow + 'h]')).available, false);
  }
  const localRule = await matches(local,'','rw [← h]');
  assert.equal(localRule[0].from,'x + 7');
  assert.equal(localRule[0].to,'y');
  assert.equal(localRule[0].side,'right');
  assert.ok((await grade(local, localRule[0].tactic)).ok);

  const iff = {...tutorial,id:'match-iff',theoremHeader:'theorem brickChallenge (P Q : Prop) (h : P ↔ Q) : P ∧ Q → Q := by'};
  assert.deepEqual((await matches(iff,'','rw [h]')).map(m=>[m.from,m.to]), [['P','Q']]);

  const induction = levels.find(l=>l.id==='addition-1');
  const prefix = 'induction n with d hd\nrw [add_zero]\nrfl';
  const addSucc = await matches(induction,prefix,'rw [add_succ]');
  assert.deepEqual(addSucc[0].assignments,[{name:'a',value:'0'},{name:'b',value:'d'}]);
  const hd = await matches(induction,prefix+'\n'+addSucc[0].tactic,'rw [hd]');
  assert.deepEqual([hd[0].from,hd[0].to],['0 + d','d']);
  assert.ok((await grade(induction,[prefix,addSucc[0].tactic,hd[0].tactic,'rfl'].join('\n'))).ok);

  // Easy rw selects a theorem instance, not the occurrence used to discover it.
  const instanceLevel = {...tutorial,id:'instance-matches',
    theoremHeader:'theorem brickChallenge (a b : ℕ) : (a + 0) + (b + 0) = (a + 0) + b := by'};
  const instances = await probe(instanceLevel,'','rw [add_zero]',{instances:true});
  const matchedA = instances.matches.filter(m=>m.instance?.term === 'add_zero a');
  assert.equal(matchedA.length,2);
  const ordinary = await grade(instanceLevel,'rw [add_zero a]');
  assert.deepEqual(ordinary.goals,[matchedA[0].instance.after]);
  assert.notEqual(matchedA[0].instance.after, matchedA[0].after);
  assert.deepEqual((await grade(instanceLevel,'nth_rewrite 1 [add_zero]')).goals,[matchedA[0].after]);

  // All occurrences are accessible, including positions beyond two pages.
  const left = Array(35).fill('d + 0').join(', ');
  const right = Array(35).fill('d').join(', ');
  const large = {...tutorial,id:'match-paged',theoremHeader:'theorem brickChallenge (d : ℕ) : [' + left + '] = [' + right + '] := by'};
  const all = [];
  let start = 1;
  while (start !== null) {
    const page = await probe(large,'','rw [add_zero]',{start});
    assert.ok(page.available, String(page.reason));
    assert.ok(page.next === null || page.next === start + 16);
    all.push(...page.matches);
    start = page.next;
  }
  assert.deepEqual(all.map(m => m.occurrence),Array.from({length:35},(_,i)=>i+1));
  assert.equal(all[34].autoCount,35);
  const last = all[34].tactic;
  const after = await grade(large,last);
  assert.deepEqual(after.goals,[all[34].after]);
  assert.ok((await grade(large,last + '\nrw [add_zero]\nrfl')).ok);

  assert.equal((await probe(tutorial,'not_a_tactic','rw [add_zero]')).available,false);
  assert.equal((await probe(tutorial,'','rw [unknown_lemma]')).available,false);
  assert.equal((await probe(tutorial,'','rw [← add_zero]')).available,false);
}
