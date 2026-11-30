import assert from 'node:assert/strict';
import test from 'node:test';
import { levels } from '../course/levels.js';
import { choices } from '../ui/model.js';
import { rewriteMenu } from '../ui/rewrite-direction.js';
import { createMatchControl } from '../ui/rewrite-choices.js';
import { createRuleFilter } from '../ui/rule-filter.js';

const level = levels.find(l => l.id === 'tutorial-6');

test('easy displays rule names while hard generalizes formerly prefilled examples', () => {
  const rw = level.blocks.find(b => b.id === 'rw');
  const menu = hard => rewriteMenu(rw,choices(rw),level,hard);
  assert.deepEqual(menu(false).map(o => o.label), ['→ add_zero']);
  assert.deepEqual(menu(true).map(o => o.label), ['→ add_zero · ?a + 0 = ?a']);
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

test('automatic matching stays collapsed; easy only offers the verified concrete replacements', async t => {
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
  assert.ok(!auto.node.children.find(n=>n.tag==='details').open);
  auto.destroy();
  const easy = create('easy'); easy.update(spec); t.mock.timers.tick(150); await Promise.resolve();
  assert.equal(calls,1);
  const select = easy.node.children.find(n=>n.tag==='label').children[1];
  assert.deepEqual(select.children.map(o=>o.value),matches.map(m=>m.tactic));
  assert.ok(select.children.every(o=>!o.textContent.includes('?')));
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
