import assert from 'node:assert/strict';
import test from 'node:test';
import { levels } from '../course/levels.js';
import { builtInStep, choices } from '../ui/model.js';
import { rewriteMenu } from '../ui/rewrite-direction.js';
import { createRuleFilter } from '../ui/rule-filter.js';

const level = levels.find(l => l.id === 'tutorial-6');

test('standard includes explicit author rules and hard offers general templates', () => {
  const block = level.blocks.find(b => b.id === 'rw');
  const menu = hard => rewriteMenu(block,choices(block),level,hard);
  assert.ok(menu(false).some(o => o.label === 'add_zero c : c + 0 → c'));
  assert.deepEqual(menu(true).map(o => o.label), ['add_zero : ?a + 0 → ?a']);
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
  assert.deepEqual(menu.map(m => m.label), ['h : a → b', '<- h : a <- b']);
  assert.deepEqual(menu.map(m => builtInStep(block, m.value, m.free).text), ['rw [h]', 'rw [← h]']);
  assert.equal(builtInStep(block, '->h').text, 'rw [h]');
  assert.equal(builtInStep(block, '->h', true).text, 'rw [->h]');
  const scoped = {id:'rw', code:'rw {arg}', args:['[->h, <-k] at hx']};
  const [at] = rewriteMenu(scoped, choices(scoped), level, false);
  assert.equal(builtInStep(scoped, at.value, at.free).text,'rw [h, ← k] at hx');
});
