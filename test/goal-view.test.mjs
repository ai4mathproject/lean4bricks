import assert from 'node:assert/strict';
import test from 'node:test';
import { branchName, describeContext, goalReading, renderGoalStage, canIntroduceAll } from '../ui/goal-view.js';

test('reads the outer connective rather than operators inside other subgoals', () => {
  const ctx = 'P Q R : Prop';
  assert.match(goalReading('P ∧ Q', ctx), /分别证明 P 和 Q/);
  assert.match(goalReading('P → Q', ctx), /假设 P 成立，再证明 Q/);
  assert.match(goalReading('(P ∧ Q) → Q', ctx), /箭头左侧/);
  assert.match(goalReading('P ↔ Q → R', ctx), /从左边推出右边/);
  assert.match(goalReading('¬P ∨ Q', ctx), /选择析取式的一边/);
  assert.match(goalReading('¬(P ∨ Q)', ctx), /推出矛盾/);
  assert.match(goalReading('P → ∃ x, x = x', ctx), /箭头左侧/);
  assert.match(goalReading('∃ x, x = x'), /具体对象/);
});

test('distinguishes data, propositions, equalities and unclassified syntax', () => {
  assert.deepEqual(describeContext('P Q : Prop\nn : ℕ\nhd : 0 + n = n\nh : P → Q\nsucc : ℕ → ℕ')
    .map(row => row.kind), ['命题', '自然数', '已知条件', '已知条件', '函数']);
  assert.equal(describeContext('h : P ∧\n  Q')[0].text, 'h : P ∧\n  Q');
  assert.match(goalReading('Nat → Nat'), /输入/);
  assert.match(goalReading('a + b = a + b'), /同一个式子/);
  assert.match(goalReading('a = ?b'), /问号开头/);
  assert.match(goalReading('a ≠ b'), /相等/);
  assert.equal(goalReading('someUnfamiliarType'), '');
  assert.equal(goalReading('if h then a = b else False'), '');
  assert.equal(goalReading('somePredicate <| a = b'), '');
});

test('uses readable branch names and retains custom or anonymous names', () => {
  assert.equal(branchName('zero', 0), '零的情形');
  assert.equal(branchName('left.succ', 1), '左分支 › 后继情形');
  assert.equal(branchName('custom', 0), 'custom');
  assert.equal(branchName('', 2), '目标 3');
});

test('finishing practice clears the task, its reading and any old branches',()=>{
  const fields=new Map();
  const root={querySelector(key) {
    if(!fields.has(key)) fields.set(key,{options:[],dataset:{},replaceChildren(){}});
    return fields.get(key);
  }};
  const level={guidedPractice:true,courseLocale:'zh',statement:'P ∧ Q',context:[],
    guide:{describe(){assert.fail('a closed proof should not get a new task');}}};
  renderGoalStage(root,level,{ok:true,goalStates:[]});
  assert.equal(fields.get('[data-goals]').textContent,'没有待证目标');
  assert.ok(fields.get('[data-goal-meaning]').hidden);
  assert.ok(fields.get('[data-branch-wrap]').hidden);
  assert.ok(fields.get('[data-turnstile]').hidden);
});

test('bare intros is available for leading binders but not under negation',()=>{
  for(const goal of ['∀ (x y : G), P x y','(∀ x, P x) → False','0 < n → n < 3 → P n'])
    assert.equal(canIntroduceAll(goal),true,goal);
  for(const goal of ['z ≠ 0','¬unit z','False','∃ x, P x → Q','P ∧ (Q → R)'])
    assert.equal(canIntroduceAll(goal),false,goal);
});

test('reading distinguishes type targets, sums, products and quantified hypotheses',()=>{
  assert.match(goalReading('Prop'),/不需要证明/);
  assert.match(goalReading('∀ n : ℕ, n = n'),/任取一个元素/);
  assert.match(goalReading('A × B'),/有序对/);
  assert.match(goalReading('A × B ⊕ C × D'),/标签/);
  assert.match(goalReading('(P → Q) ∧ R'),/合取/);
  assert.match(goalReading('(∃ a, P a) → ∀ x, Q x'),/引入箭头/);
  assert.equal(describeContext('p : ∀ x, f x = g x')[0].kind,'已知条件');
  assert.equal(branchName('inl',0),'左分支');
});

test('predicates are functions and fully applied predicates are propositions',()=>{
  const context='P : A → Prop\nR : A → A → Prop\nx y : A\nh : P x\nk : R x y';
  assert.deepEqual(describeContext(context,true).map(row=>row.kind),
    ['函数','函数','局部变量','假设','假设']);
  assert.equal(goalReading('R x',context),'');
  assert.match(goalReading('R x y',context),/请证明/);
});
