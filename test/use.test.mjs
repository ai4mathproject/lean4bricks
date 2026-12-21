import assert from 'node:assert/strict';
import test from 'node:test';
import {compositionMode,composeStep} from '../ui/composed-step.js';
import {tacticsFor} from '../ui/reference/tactics.js';
import {studyHints} from '../ui/study-hints.js';
import {blocksFromSource,serializeSteps} from '../ui/model.js';

const block={id:'w',code:'use {arg}',argumentKind:'witness',args:[]};
const level={id:'supply',gameId:'test',blocks:[block],guidedPractice:true,context:[],
  statement:'∃ a : Nat, a = a',fixtures:{valid:['use 17\nrfl']}};

test('use accepts a single composed expression and round-trips pairs and applications',()=>{
  assert.equal(compositionMode(block),'witness');
  assert.equal(composeStep(block,[{text:''}]),null);
  for(const [input,expected] of [['3','use 3'],['(4,1)','use (4,1)'],['f a b','use (f a b)']]){
    const step=composeStep(block,[{text:input}]);
    assert.equal(step.text,expected);
    assert.equal(serializeSteps(blocksFromSource(expected,[block])),expected);
  }
  const old={...block,code:'apply Exists.intro {arg}'};
  assert.equal(composeStep(old,[{text:'x'}]).text,'apply Exists.intro x');
});

test('use help and tactic cards do not reveal witnesses from sample solutions',()=>{
  for(const language of ['zh','en']){
    const [rule]=tacticsFor(level,language,[level]);
    assert.equal(rule.example,'use w');
    const hints=studyHints(level,'',null,0,language);
    assert.ok(hints.length && hints.every(h=>h.kind!=='example'));
    assert.doesNotMatch(JSON.stringify([hints,rule]),/17/);
  }
});
