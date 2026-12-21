import test from 'node:test';
import assert from 'node:assert/strict';
import {applyStep,splitApplication} from '../ui/apply-location.js';
import {composeStep} from '../ui/composed-step.js';
import {restoreDraft} from '../ui/model.js';
import {enableApplyAt} from '../runtime/apply-at.js';

const block={id:'apply',code:'apply {arg}',args:['rule']};
const level={blocks:[block],prelude:''};
enableApplyAt(level);
test('a scoped apply keeps the rule and location independent through code, blocks and saves',()=>{
  assert.deepEqual(splitApplication('rule (f a) at given'),{term:'rule (f a)',location:'given'});
  assert.deepEqual(splitApplication('rule'),{term:'rule',location:'⊢'});
  assert.equal(applyStep(block,'rule','⊢').text,'apply rule');
  assert.equal(applyStep(block,'rule','h₁').text,'apply rule at h₁');
  assert.equal(applyStep(block,'rule','h\nexact foo'),null);
  assert.equal(applyStep({...block,applyAt:false},'rule','given'),null);
  const step=composeStep(block,[{text:'rule (f a)'}],'given');
  assert.equal(step.text,'apply rule (f a) at given');
  for(const draft of [{source:step.text},{source:step.text,steps:[step]}])
    assert.deepEqual(restoreDraft(draft,level).steps,[step]);
});
