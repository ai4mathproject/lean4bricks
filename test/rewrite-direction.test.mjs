import { strict as assert } from 'node:assert';
import { test } from 'node:test';
import { levels } from '../course/levels.js';
import { canonicalRewritePreset, describeRewrite, paintRewrite, rewriteRules } from '../ui/rewrite-direction.js';

const find = id => levels.find(level => level.id === id);
const goal = find('tutorial-4');

test('the visible arrow always points from the old expression to the replacement', () => {
  const doc = { documentElement:{lang:'en'}, createElement(tag) {
    return {
      tag, ownerDocument:doc, children:[], textContent:'',
      replaceChildren() { this.children = []; }, setAttribute(k,v) { this[k]=v; },
      append(...items) { this.children.push(...items); },
    };
  }};
  const host = doc.createElement();
  for (const [term, pair] of [
    ['two_eq_succ_one', '2 → succ 1'], ['← two_eq_succ_one', 'succ 1 → 2'],
  ]) {
    paintRewrite(host, 'rw [' + term + ']', goal);
    const formula = host.children[0].children.find(child => child.className === 'rewrite-pair');
    assert.equal(formula.children.map(part => part.textContent).join(''), pair);
  }
  paintRewrite(host, 'rw [h] at hx', goal, ['h : a = b'], {
    from:'a', to:'b', location:'hx', before:'f a = a', resultingExpression:'f b = b',
  }, 'auto');
  const comparison = host.children.find(n => n.className === 'rewrite-comparison');
  assert.equal(comparison.tag,'div');
  assert.equal(comparison['aria-label'],'hx');
  assert.deepEqual(comparison.children.map(n => n.textContent), ['f a = a', ' ⇒ ', 'f b = b']);
});

test('tutorial rewrites display the substitution in application order', () => {
  const text = 'one_eq_succ_zero';
  assert.deepEqual(describeRewrite('rw [' + text + ']', goal).rules[0],
    {term:text, reverse:false, sides:['1', 'succ 0']});
  assert.deepEqual(describeRewrite('rw [← ' + text + ']', goal).rules[0],
    {term:text, reverse:true, sides:['succ 0', '1']});
  assert.deepEqual(describeRewrite('nth_rewrite 2 [two_eq_succ_one]', goal).rules[0].sides,
    ['2', 'succ 1']);
});

test('local equations are taken from the supplied proof context', () => {
  const level = find('tutorial-2');
  assert.deepEqual(describeRewrite('rewrite [<- h]', level, level.context).rules[0].sides, ['x + 7', 'y']);
  assert.deepEqual(describeRewrite('rw [h]', level, ['h : a = b']).rules[0].sides, ['a', 'b']);
  assert.equal(describeRewrite('rw [h]', level).rules[0].sides, null);
  assert.equal(describeRewrite('rw [h]', level, ['h : a = b → False']).rules[0].sides, null);
  assert.equal(describeRewrite('rw [h]', level, ['h : Decidable (a = b)']).rules[0].sides, null);
  assert.deepEqual(describeRewrite('rw [h]', level, ['h : (a = b)']).rules[0].sides, ['a','b']);
});

test('multiple rules keep their own directions, bracketed terms and destination', () => {
  const text = 'repeat rw [add_zero, ← (f (a, b) [x, y]), <- addition] at hx ⊢';
  assert.deepEqual(rewriteRules(text), {
    rules: [{term:'add_zero', reverse:false}, {term:'(f (a, b) [x, y])', reverse:true}, {term:'addition', reverse:true}],
    location:'hx ⊢',
  });
  assert.deepEqual(rewriteRules('rw [h,]'), {rules:[]});
  assert.deepEqual(rewriteRules('rw [h] <;> simp'), {rules:[]});
  assert.equal(rewriteRules('exact Eq.refl _'), null);
});

test('partially instantiated theorems keep schematic variables separate from user arguments', () => {
  const level = find('power-9');
  const rules = describeRewrite('rw [add_comm b, ← add_zero d, unknown_name]', level).rules;
  assert.deepEqual(rules[0].sides, ['b + ?b', '?b + b']);
  assert.deepEqual(rules[1].sides, ['d', 'd + 0']);
  assert.equal(rules[2].sides, null);
});

test('each published rewrite brick and preset gets a direction', () => {
  let checked = 0;
  for (const level of levels) {
    for (const block of level.blocks) {
      if (!/^(?:repeat\s+)?(?:rw|rewrite|nth_rewrite)\b/u.test(block.code)) continue;
      for (const opt of block.args || [{value:''}]) {
        const code = block.code.replace('{arg}', typeof opt === 'string' ? opt : opt.value);
        assert.ok(rewriteRules(code)?.rules.length, level.id + ' ' + code);
        checked++;
      }
    }
  }
  assert.ok(checked > 100);
});

test('presets normalize explicit direction marks only at the start of top-level rules', () => {
  assert.equal(canonicalRewritePreset('rw [->h, → k, <-f (a, b)] at hx'), 'rw [h, k, ← f (a, b)] at hx');
  assert.equal(canonicalRewritePreset('rw [→ g (P → Q)] at hx'), 'rw [g (P → Q)] at hx');
  assert.equal(canonicalRewritePreset('rw [h] -- → k'), 'rw [h] -- → k');
  assert.equal(canonicalRewritePreset('rw [->h'), 'rw [->h');
  for (const arrow of ['→ ', '->']) {
    assert.deepEqual(rewriteRules('rw [' + arrow + 'h]'), {rules:[], invalidForward:true});
  }
});
