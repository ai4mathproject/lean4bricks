import assert from 'node:assert/strict';
import test from 'node:test';
import { levels } from '../course/levels.js';
import { builtInStep, choices } from '../ui/model.js';
import { rewriteMenu } from '../ui/rewrite-direction.js';
import { createMatchControl } from '../ui/rewrite-choices.js';
import { createRuleFilter } from '../ui/rule-filter.js';

const level = levels.find(l => l.id === 'tutorial-6');

test('easy displays rule names while hard generalizes formerly prefilled examples', () => {
  const rw = level.blocks.find(b => b.id === 'rw');
  const menu = hard => rewriteMenu(rw,choices(rw),level,hard);
  assert.deepEqual(menu(false).map(o => o.label), ['add_zero']);
  assert.deepEqual(menu(true).map(o => o.label), ['add_zero · ?a + 0 → ?a']);
  assert.equal(menu(true)[0].value, 'add_zero');
});

function simulatedDocument() {
  return {URL:'https://test.invalid/', createElement(tag) {
    return Object.assign(new EventTarget(), {tag, children:[], classList:{add(){}}, setAttribute(){},
      append(...nodes){this.children.push(...nodes);}, prepend(...nodes){this.children.unshift(...nodes);},
      replaceChildren(...nodes){this.children=nodes;},
    });
  }};
}

test('standard position choices load on focus; easy directly lists verified replacements', async t => {
  t.mock.timers.enable({apis:['setTimeout']});
  let calls = 0, observed;
  const matches = ['b','c'].map((x, i) => ({
    occurrence:i+1, location:'⊢', from:x+' + 0', to:x, tactic:'exact-occurrence-'+(i+1),
    auto:i===0, assignments:[{name:'a',value:x}],
  }));
  const query = async () => { calls++; return {available:true, matches, next:null}; };
  const spec = {level, prefix:'', rule:'rw [add_zero]', state:'ready'};
  const create = mode => createMatchControl(simulatedDocument(), query, () => {}, m => {observed=m;}, true, true, mode);
  const auto = create('auto');
  auto.update(spec); t.mock.timers.tick(150); await Promise.resolve();
  assert.equal(calls,0);
  assert.ok(!auto.node.children.some(n => n.tag === 'details'));
  const autoSelect = auto.node.children[0].children[0];
  autoSelect.dispatchEvent(new Event('focus')); t.mock.timers.tick(150); await Promise.resolve();
  assert.deepEqual(autoSelect.children.map(o => o.value), ['', ...matches.map(m => m.tactic)]);
  auto.destroy();
  const easy = create('easy'); easy.update(spec); t.mock.timers.tick(150); await Promise.resolve();
  assert.equal(calls,2);
  const select = easy.node.children.find(n=>n.tag==='label').children[0];
  assert.deepEqual(select.children.map(o=>o.value),matches.map(m=>m.tactic));
  assert.ok(select.children.every(o=>!o.textContent.includes('?')));
  assert.ok(select.children[0].textContent.endsWith('b + 0 → b'));
  assert.ok(select.children[1].textContent.endsWith('c + 0 → c'));
  assert.equal(observed.tactic,matches[0].tactic);
  easy.destroy();
});

test('rule filtering clears old options before Lean answers and separates unavailable from empty', async t => {
  t.mock.timers.enable({apis:['setTimeout']});
  const pending = [];
  let rendered = 0;
  const filter = createRuleFilter((_l, _p, _c, {signal})=>new Promise(resolve=>pending.push({resolve,signal})),()=>rendered++);
  const rules = ['rw [add_zero]', 'simp [add_comm]'];
  filter.update(level,'',rules,'ready'); t.mock.timers.tick(120);
  const old = pending.shift();
  filter.update(level,'rw [add_zero]',rules,'waiting');
  assert.ok(old.signal.aborted); assert.ok(!filter.has(rules[0]));
  filter.update(level,'rw [add_zero]',rules,'ready'); t.mock.timers.tick(120);
  old.resolve({available:true,applicable:rules}); await Promise.resolve();
  assert.equal(filter.state,'loading');
  pending.shift().resolve({available:true,applicable:[rules[1]],uncertain:[]}); await Promise.resolve();
  assert.equal(filter.size,1); assert.ok(!filter.has(rules[0]) && filter.has(rules[1])); assert.equal(rendered,1);
  filter.update(level,'bad',rules,'ready'); t.mock.timers.tick(120);
  pending.shift().resolve({available:false,uncertain:rules}); await Promise.resolve(); assert.equal(filter.state,'unavailable');
  filter.update(level,'other',rules,'ready'); t.mock.timers.tick(120);
  pending.shift().resolve({available:true,applicable:[],uncertain:[]}); await Promise.resolve();
  assert.equal(filter.state,'done'); assert.equal(filter.size,0);
});

test('forward and reverse presets display ordinary labels and insert valid Lean without changing user source', () => {
  const block = {id:'rw', code:'rw [{arg}]', args:['->h', '← h', '→ h', '<-h']};
  const menu = rewriteMenu(block, choices(block), level, true, ['h : a = b']);
  assert.deepEqual(menu.map(m => m.label), ['h · a → b', '← h · b → a']);
  assert.deepEqual(menu.map(m => builtInStep(block, m.value, m.free).text), ['rw [h]', 'rw [← h]']);
  assert.equal(builtInStep(block, '->h').text, 'rw [h]');
  assert.equal(builtInStep(block, '->h', true).text, 'rw [->h]');
  const scoped = {id:'rw', code:'rw {arg}', args:['[->h, <-k] at hx']};
  const [at] = rewriteMenu(scoped, choices(scoped), level, false);
  assert.equal(builtInStep(scoped, at.value, at.free).text,'rw [h, ← k] at hx');
});

test('automatic and selected occurrences expose the correct complete expression', async t => {
  t.mock.timers.enable({apis:['setTimeout']});
  const match = {occurrence:1, location:'⊢', tactic:'rewrite (occs := .pos [1]) [add_zero]',
    auto:true, autoCount:2, from:'d + 0', to:'d', before:'d + 0 = d + 0', after:'d = d + 0', autoAfter:'d = d'};
  const query = async () => ({available:true, matches:[match], next:null});
  let observed;
  const row = createMatchControl(simulatedDocument(), query, () => {}, m => {observed=m;}, true, false, 'auto');
  const spec = {level, prefix:'', rule:'rw [add_zero]', state:'ready'};
  row.update(spec); t.mock.timers.tick(150); await Promise.resolve();
  assert.equal(observed.resultingExpression, 'd = d');
  row.update({...spec, selected:match.tactic});
  assert.equal(observed.resultingExpression, 'd = d + 0');
  row.destroy();
});

test('a placed automatic rewrite with one match shows no position picker or repeated rule name', async t => {
  t.mock.timers.enable({apis:['setTimeout']});
  const match = {occurrence:1, location:'⊢', from:'y', to:'x + 7', tactic:'rw [h]',
    auto:true, autoCount:1, instantiatedTerm:'h', assignments:[], autoAfter:'Q', before:'P'};
  const widget = createMatchControl(simulatedDocument(), async () => ({available:true,matches:[match]}),
    () => {}, () => {}, true, false, 'auto');
  widget.update({level, prefix:'', rule:'rw [h]', state:'ready'});
  t.mock.timers.tick(100); await Promise.resolve();
  assert.ok(widget.node.hidden);
  assert.equal(widget.node.children[1].textContent,'');
  widget.destroy();
});
