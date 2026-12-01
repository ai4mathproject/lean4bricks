import assert from 'node:assert/strict';
import { test } from 'node:test';
import { applicationArgument, applicationOperation, applicationTemplate, createApplicationControl, withNamedArgument } from '../ui/application-choices.js';
import { blocksFromSource, builtInStep, restoreDraft } from '../ui/model.js';

class TestNode extends EventTarget {
  constructor(tag) { super(); this.tag=tag; this.children=[]; this.attributes={}; this.value=''; }
  append(...children) { this.children.push(...children); }
  replaceChildren(...children) {
    this.children=children;
    if (this.tag === 'select') this.value = children[0]?.value || '';
  }
  setAttribute(key, value) { this.attributes[key]=value; }
}
const doc = {createElement:tag=>new TestNode(tag)};
const level = {id:'logic-application-test'};
const applyBlock = {id:'apply',code:'apply {arg}',args:[{value:'h'}]};
const construct = {id:'and-intro',code:'exact and_intro {arg}',args:[{value:'p q'}]};
const tick = () => new Promise(resolve=>setImmediate(resolve));
function fixture(probe, block=applyBlock, initial={}) {
  const selected=[];
  const control=createApplicationControl(doc,probe,t=>selected.push(t),()=>{});
  const state={level,prefix:'',block,state:'ready',difficulty:'easy',palette:true,...initial};
  control.update(state);
  const [template,actions,status,select,more,detail,named]=control.node.children;
  const [query,manual]=actions.children, [binder,field,submit]=named.children;
  const click=node=>node.dispatchEvent(new Event('click'));
  return {control,state,template,status,select,more,detail,named,query,manual,binder,field,submit,selected,click};
}

test('an offered candidate must fit the exact block template and survive code / draft round trips', () => {
  assert.equal(applicationOperation(construct),'exact');
  assert.equal(applicationOperation({code:'rw [{arg}]'}),null);
  assert.equal(applicationArgument(construct,'exact hp'),null);
  assert.equal(applicationArgument(construct,'exact and_intro hp hq\nrfl'),null);
  assert.equal(applicationTemplate(construct),'exact and_intro ?left ?right');
  assert.equal(applicationTemplate(applyBlock),'apply ?rule');
  const code='exact and_intro p other';
  const step=builtInStep(construct,applicationArgument(construct,code),true);
  assert.deepEqual(blocksFromSource(code,[construct]),[step]);
  assert.deepEqual(restoreDraft({source:code,steps:[step]},{blocks:[construct]}).steps,[step]);
});

test('the default inspector is opt-in, and Easy offers verified steps with their remaining obligations', async () => {
  const calls=[];
  const probe=async (level,prefix,base,options)=>{
    calls.push({level,prefix,base,options});
    if (options.start===1) return {available:true, matches:[
      {tactic:'exact and_intro hp hq',assignments:[{name:'P',value:'A'}],goals:[]},
      {tactic:'exact wrong',goals:[]},
      {tactic:'exact and_intro ?_ ?_',symbolic:true,goals:[]},
    ],next:2};
    return {available:true,matches:[{tactic:'exact and_intro hp2 hq',goals:[]}],next:null};
  };
  const f=fixture(probe,construct,{difficulty:'auto'});
  await tick();
  assert.equal(calls.length,0);
  assert.ok(f.select.hidden);
  assert.ok(f.manual.hidden);
  assert.equal(f.query.hidden,true);
  f.control.inspectOnDemand(); await tick();
  assert.equal(calls[0].base,'exact and_intro');
  assert.deepEqual(f.select.children.slice(1).map(o=>o.value),['exact and_intro hp hq']);
  f.select.value='exact and_intro hp hq'; f.select.dispatchEvent(new Event('change'));
  assert.deepEqual(f.selected,['exact and_intro hp hq']);
  assert.match(f.detail.children[0].textContent,/P := A/);
  f.click(f.more); await tick();
  assert.equal(calls[1].options.start,2);
  assert.equal(f.select.children.at(-1).value,'exact and_intro hp2 hq');
  assert.ok(f.more.hidden);
  f.control.update({...f.state,difficulty:'easy'});
  await tick();
  assert.equal(calls.length,3);
});

test('switching to Hard or changing prefix invalidates old candidate lists and responses', async () => {
  const requests=[];
  const f=fixture((...args)=>new Promise(resolve=>requests.push({args,resolve})));
  await tick();
  assert.equal(requests.length,1);
  f.control.update({...f.state,difficulty:'hard'});
  assert.equal(f.template.textContent,'apply ?rule');
  assert.ok(requests[0].args[3].signal.aborted);
  requests[0].resolve({available:true,matches:[{tactic:'apply secret',goals:[]}]});
  await tick();
  assert.equal(requests.length,1);
  assert.ok(f.select.hidden);
  assert.equal(f.select.children.length,1);
  assert.equal(f.query.hidden,true);
  f.control.update(f.state);
  await tick();
  f.control.update({...f.state,prefix:'intro x'});
  f.control.update(f.state);
  await tick();
  requests[1].resolve({available:true,matches:[{tactic:'apply stale'}]});
  await tick();
  assert.ok(!f.select.children.some(o=>o.value==='apply stale'));
  f.control.destroy();
  requests.at(-1).resolve({available:true,matches:[]});
});

test('in Hard a named theorem exposes its declaration on request without querying or displaying candidate values', async () => {
  let calls=0;
  const f=fixture(async (_level,_prefix,base,opts)=>{
    calls++;
    assert.equal(base,'apply Eq.trans');
    assert.equal(opts.schemaOnly,true);
    return {available:true,schema:{term:'Eq.trans',type:'∀ {a b c : α}, a = b → b = c → a = c',parameters:[{name:'b',type:'α'}]},
      matches:[{tactic:'apply hiddenAnswer'}]};
  },applyBlock,{difficulty:'hard',explicit:true,selected:'apply Eq.trans'});
  assert.equal(calls,0);
  f.click(f.query); await tick();
  assert.equal(calls,1);
  assert.ok(f.select.hidden);
  assert.equal(f.select.children.length,1);
  assert.ok(!f.named.hidden);
  f.field.value='n + 1'; f.field.dispatchEvent(new Event('input')); f.click(f.submit);
  assert.deepEqual(f.selected,['apply Eq.trans (b := n + 1)']);
  assert.equal(withNamedArgument('apply','apply Eq.trans (b := n)','Eq.trans','b','t'),null);
  assert.equal(withNamedArgument('apply','apply Eq.trans','Eq.trans','b','x\n  rfl'),null);
  assert.equal(withNamedArgument('apply','apply Eq.trans (a := a) hp','Eq.trans','b','v'),'apply Eq.trans (b := v) (a := a) hp');
});

test('a standard exact step has no second selector or confirmation when it is already fully specified', async () => {
  const exact = {id:'exact',label:'恰好就是',code:'exact {arg}',args:['atTwo']};
  const f = fixture(async () => ({available:true,matches:[{tactic:'exact atTwo',assignments:[],goals:[]}]}),exact,
    {difficulty:'auto',selected:'exact atTwo',explicit:true});
  assert.ok(f.query.hidden && f.control.node.hidden);
  f.control.inspectOnDemand(); await tick();
  assert.equal(f.status.textContent,'');
  assert.ok(f.query.hidden && f.select.hidden && f.detail.hidden && f.control.node.hidden);
  f.control.destroy();
});
