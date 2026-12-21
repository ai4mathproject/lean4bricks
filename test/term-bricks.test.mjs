import assert from 'node:assert/strict';
import test from 'node:test';
import {application,ref,value,termText,readTerm} from '../ui/term-bricks.js';
import {haveStep} from '../ui/have-editor.js';
import {restoreDraft} from '../ui/model.js';

test('a term may have multiple arguments, including a nested application and a single pair',()=>{
  const term=application(ref('f'),[application(ref('g'),[ref('a'),ref('b')]),value('（-2，4）'),ref('c')]);
  assert.equal(termText(term),'f (g a b) (-2,4) c');
  const rebuilt=readTerm(termText(term));
  assert.equal(rebuilt.args.length,3);
  assert.equal(rebuilt.args[0].args.length,2);
  assert.equal(termText(rebuilt),'f (g a b) (-2,4) c');
  assert.equal(termText(application(ref('h'),[value('2, 5')])),'h (2, 5)');
  assert.equal(termText(application(ref('f'),[value('x + y'),ref('z')])),'f (x + y) z');
});

test('empty sockets and incomplete terms cannot become a proof',()=>{
  for(const part of [application(),application(ref('h')),application(null,[ref('a')]),
    application(ref('f'),[value(''),value('b')]),application(ref('x'),[application()]),
    ref(''),value('n\nexact h'),ref('h x')]) assert.equal(termText(part),null);
});

test('round trip complete applications without splitting delimited terms or changing raw proofs',()=>{
  for(const s of ['h','h (1, 0)','h 1 0','f (g x y) (p a (q b c))','x + y',
    'fun b => ⟨C b,evalConst b⟩','(criterion L).mpr hf','f (x : R) [1, 2]']){
    assert.equal(termText(readTerm(s)),s);
  }
  const block={id:'new-fact',code:'have {arg}',argumentKind:'have',args:[]};
  const level={blocks:[block]};
  const result=application(ref('iso'),['L','evalAdd','evalMul','evalOne','surj','ker'].map(ref));
  const step=haveStep(block,'hf',':term',termText(result));
  const draft=restoreDraft({source:step.text,steps:[step]},level);
  assert.equal(draft.steps[0].text,'have hf := iso L evalAdd evalMul evalOne surj ker');
  assert.deepEqual(readTerm(draft.steps[0].argument.split(' := ')[1]),result);
});
