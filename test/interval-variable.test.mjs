import assert from 'node:assert/strict';
import test from 'node:test';
import {createIntervalVariable,intervalVariables} from '../ui/interval-variable.js';

const doc={createElement(){
  return Object.assign(new EventTarget(),{children:[],append(...xs){this.children.push(...xs);},
    setAttribute(){},replaceChildren(...xs){this.children=xs;}});
}};
const block={id:'interval',code:'interval_cases {arg}',args:[]};
const ctx=['m t : Nat','hm : 0 < m','lo : 2 < t','hi : t < 6'];

test('interval enumeration uses both strict bounds and an actual Nat variable',()=>{
  assert.equal(intervalVariables(['m : Nat','h : 0 < m','all : ∀ t, t < 6']).size,0);
  assert.equal(intervalVariables(['n : Int','pos : 0 < n','lim : n < 4']).size,0);
  assert.equal(intervalVariables(['n : Nat','pos : 0 < n','lim : n < 1000000']).size,0);
  assert.deepEqual([...intervalVariables(ctx)],[['t','2 < t < 6']]);
  let step;
  const picker=createIntervalVariable(doc,block,'',true,next=>{step=next;});
  const menu=picker.node.children[1];
  assert.equal(picker.update([]),false);
  assert.equal(menu.disabled,true);
  assert.match(picker.node.children[0].textContent,/上下界/);
  assert.equal(picker.update(ctx.slice(0,3)),false);
  assert.match(picker.node.children[0].textContent,/上界/);
  assert.equal(picker.update(ctx),true);
  assert.equal(step.text,'interval_cases t');
  assert.equal(menu.disabled,false);
  assert.equal(menu.children[0].title,'2 < t < 6');
  picker.update([...ctx,'endM : m < 7']);
  menu.value='m';
  menu.dispatchEvent(new Event('change'));
  assert.equal(step.text,'interval_cases m');
  assert.equal(picker.update([]),false);
  assert.equal(step,null);
  assert.equal(menu.disabled,true);
  picker.update(['步数 : Nat','l : 0 < 步数','u : 步数 < 3']);
  assert.equal(step.text,'interval_cases 步数');
});

test('a placed interval block retains its variable during a recheck',()=>{
  const saved=createIntervalVariable(doc,block,'t',false,()=>assert.fail('unexpected change'));
  saved.update(undefined);
  assert.equal(saved.node.children[1].value,'t');
  saved.update(ctx);
  assert.equal(saved.node.children[1].value,'t');
});

test('old drafts distinguish a shadowed variable from a repeated hypothesis name',()=>{
  const picker=createIntervalVariable(doc,block,'',true,()=>{});
  assert.equal(picker.update(['j✝¹ : Nat','j✝ : 0 < j✝¹','j : j✝¹ < 3']),false);
  assert.match(picker.node.children[0].textContent,/重名/);
  assert.equal(picker.update(['j : Nat','h✝ : 0 < j','h : j < 3']),true);
  assert.equal(picker.node.children[1].value,'j');
});
