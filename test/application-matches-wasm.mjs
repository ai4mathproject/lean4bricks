import assert from 'node:assert/strict';
import { levels } from '../course/levels.js';
import { makeProofChecker } from '../proof.js';
import { makeApplicationMatchChecker } from '../ui/application-matches.js';

export async function verifyApplicationMatches(compile) {
  let calls = 0;
  let attemptedMatches = 0;
  const query = makeApplicationMatchChecker((source,opts) => {
    calls++;
    if (source.includes('in show_term ')) attemptedMatches++;
    return compile(source,opts);
  });
  const grade = makeProofChecker(compile);
  const lesson = (id, statement) => ({id, prelude:'', theoremHeader:'theorem brickChallenge ' + statement + ' := by',blocks:[]});
  const eq = lesson('match-equation','(a b c : Nat) (hab : a = b) (hbc : b = c) : a = c');
  const hard = await query(eq,'','apply Eq.trans',{schemaOnly:true});
  assert.deepEqual(hard.schema.parameters.map(p=>p.name),['α','a','b','c','h₁','h₂']);
  assert.equal(hard.schema.parameters[2].type,'α');
  assert.ok(hard.schema.parameters.every(p=>!('value' in p)));
  assert.deepEqual(hard.matches,[]);
  assert.equal(attemptedMatches,0,'Hard must only inspect the declaration');
  async function gather(l,prefix,request) {
    const all = [];
    let start=1;
    while(start!==null) {
      const page=await query(l,prefix,request,{start});
      assert.ok(page.available, String(page.reason));
      all.push(...page.matches);
      assert.ok(page.next===null||page.next>start);
      start=page.next;
    }
    return all;
  }
  const apply=await gather(eq,'','apply Eq.trans');
  assert.ok(!apply.some(m=>m.tactic==='apply Eq.trans'),'a data metavariable must not be advertised as concrete');
  for(const mid of ['a','b','c']) {
    const m=apply.find(m=>m.tactic==='apply Eq.trans (b := '+mid+')');
    assert.ok(m);
    assert.equal(m.assignments.find(x=>x.name==='b').value,mid);
    assert.deepEqual(m.goals.map(g=>g.target),['a = '+mid,mid+' = c']);
  }
  const refined=(await gather(eq,'','refine Eq.trans')).find(m=>m.tactic==='refine Eq.trans hab ?_');
  assert.deepEqual(refined.goals.map(g=>g.target),['b = c']);
  assert.equal(refined.assignments.find(v=>v.name==='b').value,'b');
  assert.ok((await grade(eq,refined.tactic+'\nexact hbc')).ok);
  const exact=await gather(eq,'','exact Eq.trans');
  assert.deepEqual(exact.map(m=>m.tactic),['exact Eq.trans hab hbc']);
  assert.ok((await grade(eq,exact[0].tactic)).ok);
  const and=lesson('match-logic','(P Q : Prop) (hp : P) (hq : Q) : P ∧ Q');
  const intro=await gather(and,'','refine And.intro');
  assert.deepEqual(intro.find(m=>m.tactic==='refine And.intro ?_ ?_').goals.map(g=>g.target),['P','Q']);
  assert.ok(!intro.some(m=>m.tactic==='refine And.intro hq hp'));
  const imp=lesson('match-local','(P Q : Prop) (f : P → Q) : P → Q');
  const local=await gather(imp,'intro proofP','exact');
  assert.ok(local.some(m=>m.tactic==='exact f proofP' && !m.goals.length));
  assert.ok(!local.some(m=>m.tactic==='exact proofP'));
  const induction=levels.find(l=>l.id==='addition-1');
  const prefix='induction n with d hd\nrw [add_zero]\nrfl';
  const localSchema=await query(induction,prefix,'apply hd',{schemaOnly:true});
  assert.match(localSchema.schema.type,/0 \+ d = d/);

  // Later evidence can infer the witness even if that term is not itself a
  // local name. The available evidence h determines w := n + 1 inside Lean.
  const exists=lesson('match-witness','(P : Nat → Prop) (n : Nat) (h : P (n + 1)) : ∃ x, P x');
  const witnesses=await gather(exists,'','exact Exists.intro');
  assert.ok(witnesses.some(m => !m.goals.length && m.assignments.find(x=>x.name==='w')?.value.includes('n')));
  assert.ok((await grade(exists,witnesses[0].tactic)).ok);

  const many=lesson('match-pages','(P : Prop) ('+Array.from({length:16},(_,i)=>'h'+i).join(' ')+' : P) : P');
  const first=await query(many,'','exact');
  assert.equal(first.matches.length,12);
  assert.equal(first.next,13);
  const before=calls;
  assert.deepEqual((await query(many,'','exact')).matches,first.matches);
  assert.equal(calls,before);
  const all=await gather(many,'','exact');
  for(let i=0;i<16;i++) assert.ok(all.some(m=>m.tactic==='exact h'+i));
  assert.ok(!(await query(many,'not_a_tactic','apply h1')).available);
  assert.ok(!(await query(many,'','apply unknownRule',{schemaOnly:true})).available);
}
