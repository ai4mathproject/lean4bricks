import assert from 'node:assert/strict';
import test from 'node:test';
import {compositionMode,composeStep} from '../ui/composed-step.js';
import {tacticsFor} from '../ui/reference/tactics.js';
import {studyHints} from '../ui/study-hints.js';
import {blocksFromSource,serializeSteps,restoreDraft,availableCustom} from '../ui/model.js';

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

test('only opted-in lessons migrate single-witness drafts, saved solutions and custom bricks',()=>{
  const source='apply Exists.intro (f a b)';
  const legacy={id:'old',kind:'brick',text:source,argument:'(f a b)',free:true};
  const saved=restoreDraft({source,steps:[legacy],passed:true,savedProofs:[source]},level);
  assert.equal(saved.source,'use (f a b)');
  assert.equal(saved.steps[0].id,block.id);
  assert.deepEqual(saved.savedProofs,[saved.source]);
  const custom=availableCustom({name:'pick',originLevelId:level.id,parts:[legacy]},level);
  assert.equal(custom.text,saved.source);
  const full='apply Exists.intro w hw';
  assert.equal(restoreDraft({source:full},level).source,full);
  assert.equal(restoreDraft({source},{blocks:[]}).source,source);
});

test('the witness upgrade composes with older per-course draft maps',()=>{
  const source='apply Exists.intro w';
  for (const key of [source,'use w']) {
    const old={...level,draftUpdates:{[key]:source+'\nrfl'}};
    assert.equal(restoreDraft({source},old).source,'use w\nrfl');
  }
});
