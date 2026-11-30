import assert from 'node:assert/strict';
import test from 'node:test';
import { availableCustom, blocksFromSource, builtInStep, restoreDraft, serializeSteps } from '../ui/model.js';

const exact = {id:'exact', label:'使用证明', code:'exact {arg}', args:['h']};
const rw = {id:'rw', label:'改写', code:'rw [{arg}]', args:['h']};
const fixed = {id:'rfl',label:'自反',code:'rfl'};
const palette = [exact, rw, fixed];
const here = {id:'home', blocks:palette};
const make = (part, originLevelId) => ({name:'我的拼法', parts:[part], originLevelId});

test('preset and explicitly entered terms have distinct trace behavior', () => {
  assert.equal(builtInStep(rw,'h').free, undefined);
  assert.equal(builtInStep(rw,'← hx'), null);
  assert.deepEqual(builtInStep(rw,'← hx',true), {kind:'brick',id:'rw',argument:'← hx',text:'rw [← hx]',free:true});
  for (const invalid of ['', '   ', 'hx\nhy','hx\rhy','hx\u2028hy']) assert.equal(builtInStep(rw,invalid,true),null);
  assert.equal(builtInStep(fixed,'ignored'),null);
  assert.equal(builtInStep(fixed,'',true),null);
});

test('recognizable custom arguments and arbitrary Lean programs round-trip exactly', () => {
  const custom = 'rw [← hx]\nexact congrArg Nat.succ h';
  const parsed = blocksFromSource(custom,palette);
  assert.deepEqual(parsed.map(step=>step.kind),['brick','brick']);
  assert.ok(parsed.every(step=>step.free));
  for (const source of [custom,'\n'+custom,custom+'\n','exact by\n  cases h\n  rfl','\t-- a comment\nrfl', 'rw [h]\r\nrfl']) {
    assert.equal(serializeSteps(blocksFromSource(source,palette)),source);
  }
  const saved = restoreDraft({mode:'blocks',source:custom,steps:parsed},here);
  assert.deepEqual(saved.steps,parsed);
});

test('legacy custom blocks resolve using allowed destination source even after an id or template change', () => {
  const legacy = make(builtInStep(rw,'h'));
  const other = {id:'other', blocks:[{id:'nng-rw',code:'rw {arg}',args:['[h]']}]};
  const part = availableCustom(legacy,other)?.parts[0];
  assert.deepEqual(part,{kind:'brick',id:'nng-rw',argument:'[h]',text:'rw [h]'});
  assert.equal(availableCustom(legacy,{id:'diff',blocks:[{...rw,code:'rw [← {arg}]'}]}),null);
  assert.equal(availableCustom(legacy,{id:'diff',blocks:[{...rw,args:['h2']}]}),null);
  assert.equal(availableCustom(make({...builtInStep(rw,'h'),text:'rm y'}), here),null);
});

test('custom macros keep genuinely free inputs in their original lesson and honor other inventories', () => {
  const free = make(builtInStep(exact,'hx',true),'home');
  assert.equal(availableCustom(free,here).parts[0].free,true);
  assert.equal(availableCustom(free,{id:'else',blocks:palette}),null);
  const matched = availableCustom(free,{id:'else',blocks:[{...exact,id:'apply-saved',args:['hx']}]});
  assert.equal(matched.parts[0].text,'exact hx');
  assert.equal(matched.parts[0].free,undefined);
});
