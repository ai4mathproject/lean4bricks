import assert from 'node:assert/strict';
import {tacticToolbox,localTerms} from '../ui/tactic-toolbox.js';
import {blocksFromSource,serializeSteps,restoreDraft} from '../ui/model.js';
import {branchLayout} from '../ui/branch-layout.js';

export async function checkToolbox(check) {
  async function run(id,header,tactics,steps,valid=true) {
    const level=tacticToolbox({id,prelude:'',blocks:[],tactics,
      theoremHeader:'theorem brickChallenge '+header+' := by'});
    const source=steps.join('\n');
    const bricks=blocksFromSource(source,level.blocks);
    assert.ok(bricks.every(b=>b.kind==='brick'),id);
    assert.equal(serializeSteps(restoreDraft({source,steps:bricks},level).steps),source);
    const result=await check(level,source,undefined,{steps});
    assert.equal(result.ok,valid,id+' '+JSON.stringify(result.diagnostics));
    return result.stepGoals;
  }
  const logic={id:'axioms',prelude:'',theoremHeader:'theorem brickChallenge (P : Prop) (p : P) : P := by'};
  const shortcut='exact Classical.byContradiction (fun h => h p)';
  assert.ok((await check(logic,shortcut)).ok);
  assert.equal((await check({...logic,withoutChoice:true},shortcut)).ok,false);
  assert.ok((await check({...logic,withoutChoice:true},'exact p')).ok);
  const symmetry={id:'derive-symm',prelude:'',showProofTerm:true,disabledTheorems:['Eq.symm'],
    theoremHeader:'theorem brickChallenge (m n : Nat) (h : m = n) : n = m := by'};
  const derived=await check(symmetry,'rw [← h]');
  assert.equal(derived.completion,'proof');
  assert.match(derived.leanTerm,/brickChallenge/);
  assert.match(derived.axiomReport,/does not depend on any axioms/);
  const reused=await check(symmetry,'exact h.symm');
  assert.equal(reused.blockedTheorem,'Eq.symm');
  assert.equal(reused.ok,false);
  assert.equal(reused.leanTerm,undefined);
  const partial=await check(symmetry,'skip');
  assert.ok(partial.incomplete);
  assert.equal(partial.leanTerm,undefined);
  const chain='(P Q R : Prop) (f : P → Q) (g : Q → R) : P → R';
  const goals=await run('term-chain',chain,['intro','exact'],['intro h₁','exact g (f h₁)']);
  assert.ok(!localTerms({},goals[0][0].context).has('h₁'));
  assert.equal(localTerms({},goals[1][0].context).get('h₁'),'P');
  await run('bad-chain',chain,['intro','exact'],['intro h₁','exact h₁'],false);
  await run('middle',chain,['intro','apply','have','exact'],['intro e','have q := f e','apply g','exact q']);
  const fork=await run('fork','(P Q : Prop) : (P → P) ∧ (Q → Q)',
    ['constructor','intro','exact'],['constructor','intro x','exact x','intro y','exact y']);
  assert.equal(branchLayout(fork,5).rows[3].index,1);
  assert.ok(localTerms({},fork[2][0].context).has('x'));
  assert.ok(!localTerms({},fork[3][0].context).has('x'));
  await run('reverse','(P : Nat → Prop) (a b : Nat) (e : a = b) (h : P b) : P a',
    ['rw','exact'],['rw [← e] at h','exact h']);
  await run('data','(n : Nat) : ∃ m : Nat, m = n',['use','rfl'],['use n','rfl']);
  await run('split','(P Q : Prop) (p : P ∨ Q) : True',['cases','exact'],['cases p','exact True.intro','exact True.intro']);
  await run('nat','(n : Nat) : n = n',['induction','rfl'],['induction n','rfl','rfl']);
  await run('simp-lemma','(P : Prop) (h : P) : P',['simp'],['simp [h]']);
  await run('simple','(n : Nat) : n + 0 = n',['simp'],['simp']);
}
