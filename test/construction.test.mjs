import test from 'node:test';
import assert from 'node:assert/strict';
import {observationFile} from '../ui/lean-observation.js';
import {theoremBinders} from '../ui/theorem-binders.js';
import {brickLabel} from '../ui/tactic-labels.js';

test('data construction previews are anonymous and keep dependent binders',()=>{
  const theoremHeader='noncomputable def brickChallenge {A : Type} (x : A) : A := by';
  assert.deepEqual(theoremBinders(theoremHeader),['A : Type','x : A']);
  const doc=observationFile({theoremHeader,prelude:''});
  doc.example('', ['exact x']);
  doc.example('', ['assumption']);
  assert.equal(doc.source().match(/^example /gm).length,2);
  assert.ok(!doc.source().includes('brickChallenge'));
  assert.equal(brickLabel({code:'exact {arg}'},true),brickLabel({code:'exact {arg}'})+' · exact');
});

import {localTerms} from '../ui/tactic-toolbox.js';
test('a projection leaves the menu when its local binder leaves scope',()=>{
  const block={scopedChoices:[{value:'p.1',requires:['p']}]};
  assert.deepEqual([...localTerms({},['A B : Type','p : A × B'],block).keys()],['p','p.1']);
  assert.deepEqual([...localTerms({},['A B : Type'],block).keys()],[]);
  assert.deepEqual([...localTerms({},['p : A × B'],{...block,expressionsOnly:true}).keys()],['p.1']);
});
