import test from 'node:test';
import assert from 'node:assert/strict';
import {JSDOM} from 'jsdom';
import {createPatternInput,patternStep,readPattern,freshPatternNames} from '../ui/pattern-input.js';
import {blocksFromSource} from '../ui/model.js';

const blockFor=op=>({id:op,code:op+' {arg}',args:[],argumentKind:'pattern'});
test('case choices and editable names are independent and round-trip as single steps',()=>{
  for(const [op,kind,source,names,expected] of [
    ['obtain','tuple','given',['x','hx'],'obtain ⟨x, hx⟩ := given'],
    ['by_cases','test','n = 0',['hz'],'by_cases hz : n = 0'],
    ['rcases','or','hyp',['leftP','rightQ'],'rcases hyp with leftP | rightQ'],
    ['rcases','tuple','pair',['hp','hq'],'rcases pair with ⟨hp, hq⟩'],
  ]){
    const block=blockFor(op);
    const option={kind,source,names};
    const step=patternStep(block,option,names);
    assert.equal(step.text,expected);
    assert.deepEqual(readPattern(op,step.argument),option);
    assert.deepEqual(blocksFromSource(expected,[block]),[step]);
    assert.equal(patternStep(block,option,names,new Map([[names[0],'P']])),null);
    assert.equal(patternStep(block,option,['_',...names.slice(1)]),null);
  }
});
test('the palette drops a missing fact and a saved row is only changed on confirmation',t=>{
  const {window}=new JSDOM('<main></main>');
  t.after(()=>window.close());
  const block={...blockFor('obtain'),patterns:({facts})=>[...facts].filter(([,type])=>type.startsWith('∃'))
    .map(([source])=>({source,kind:'tuple',names:['x','hx']}))};
  const level={referenceBindings:['hidden']};
  const doc=window.document;
  let step;
  const field=createPatternInput(doc,{block,level,onPreview:s=>{step=s;}});
  const state={context:['x : Nat','hidden : ∃ n, P n','myFact : ∃ x, P x']};
  field.update(state);
  const select=field.node.querySelector('select');
  assert.equal(step,null);
  assert.deepEqual([...select.options].map(o=>o.value),['','myFact']);
  select.value='myFact';select.dispatchEvent(new window.Event('change'));
  assert.equal(step.text,'obtain ⟨x1, hx⟩ := myFact');
  const first=field.node.querySelector('input.pattern-name');
  first.value='hx';first.dispatchEvent(new window.Event('input'));
  assert.equal(step,null);
  first.value='k';first.dispatchEvent(new window.Event('input'));
  assert.equal(step.text,'obtain ⟨k, hx⟩ := myFact');
  let saved;
  const row=createPatternInput(doc,{block,level,initial:step,onCommit:s=>{saved=s;}});
  field.update({context:[]});
  assert.equal(step,null);
  row.update({context:[]});row.update(state);
  const name=row.node.querySelector('.pattern-name');
  assert.equal(name.value,'k');
  name.value='j';name.dispatchEvent(new window.Event('input'));
  assert.equal(saved,undefined);
  row.node.querySelector('button').click();
  assert.equal(saved.text,'obtain ⟨j, hx⟩ := myFact');
});

test('courses and the palette share collision-free suggestions, including numbered hypotheses',()=>{
  const existing=new Map([['x','Nat'],['h1','P'],['h3','R']]);
  assert.deepEqual(freshPatternNames(['x','h1','h2','x1'],existing),['x1','h2','h4','x2']);
  assert.deepEqual(freshPatternNames(['n','h','h1'],new Map()),['n','h','h1']);
  assert.equal(existing.size,3);
});
