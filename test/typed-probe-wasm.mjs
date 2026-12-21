import assert from 'node:assert/strict';
import {makeTermProbe} from '../ui/term-probe.js';
import {application,ref,value} from '../ui/term-bricks.js';
import {inspectable} from '../ui/term-types.js';

export async function checkTermSlots(compile) {
  const probe=makeTermProbe(compile);
  const add={id:'term-rule',prelude:'',
    theoremHeader:'example (I : Nat → Prop) (addMem : ∀ {a b}, I a → I b → I (a+b)) '+
      ': ∀ s t, I s → I t → I (s+t) := by'};
  const prefix='intro s t hs ht';
  const query=(l,p,mode,term,command)=>{
    const {text,holes}=inspectable(term);
    return probe(l,p,{text,mode,head:term?.fn?.name||term?.name,
      partial:holes.size>0,arity:term?.args?.length||0,command});
  };
  const rule=ref('addMem');
  const empty=application(rule,[null,null]);
  for (const op of ['apply','exact']) {
    const initial=await query(add,prefix,op,empty);
    assert.deepEqual([...initial.expected.values()],['I s','I t']);
    const filled=await query(add,prefix,op,application(rule,[ref('hs'),ref('ht')]));
    assert.ok(filled.ok);
    assert.deepEqual([...filled.outer.values()],['I s','I t']);
  }
  const mismatch=await query(add,prefix,'exact',application(rule,[ref('ht'),ref('hs')]));
  assert.deepEqual(mismatch.mismatch,{term:'ht',actual:'I t',expected:'I s'});

  const example={id:'term-dependent',prelude:'',
    theoremHeader:'example (f : ∀ n : Nat, Fin n → Nat) : True := by'};
  const partial=application(ref('f'),[value('5'),null]);
  const dependent=await query(example,'','have',partial);
  assert.equal(dependent.expected.get('brickSlot0'),'Fin 5');
}
