import {additionEnvironment} from '../nng-middle/advanced-addition.js';
import {buildLessons, useWitness} from './lesson.js';

const order = `instance : LE MyNat := ⟨fun a b => ∃ d : ℕ, b = a + d⟩`;

// The original course also accepts the two-name cases spelling for a witness
// and its proof, or for the two branches of a disjunction.
const splitCases = [
  'macro (priority := high) "cases " h:ident " with " x:ident ppSpace colGt y:ident : tactic =>',
  '  `(tactic| first',
  '    | (change _ ∨ _ at $h:ident; rcases $h:ident with $x:ident | $y:ident)',
  '    | (obtain ⟨$x:ident, $y:ident⟩ := $h:ident))',
].join('\n');

const course = buildLessons('less-or-equal', '自然数 · 不等式世界',
  [additionEnvironment, order, useWitness, splitCases].join('\n\n'), [
  {
    file: 'L01le_refl',
    name:'le_refl', title:'每个数都小于等于自己', binders:'(x : ℕ)', goal:'x ≤ x',
    intro:'这里 x ≤ y 的定义是「存在差值 d，使 y = x + d」。用一个自然数说明自己和自己的距离。',
    hint:'让 x 加多少仍是 x？先交出差值，再证明等式。',
    steps:['use 0','rw [add_zero]','rfl'], tools:['use x'], alternatives:['exact ⟨0, (add_zero x).symm⟩'], invalid:'use 1\nrfl',
  },
  {
    file: 'L02zero_le',
    name:'zero_le', title:'零是下界', binders:'(x : ℕ)', goal:'0 ≤ x',
    intro:'从零走到任意数 x，要走多少步？', hint:'给出的见证应使 x = 0 + d。',
    steps:['use x','rw [zero_add]','rfl'], tools:['use 0','rw [add_zero]'],
  },
  {
    file: 'L03le_succ_self',
    name:'le_succ_self', title:'到后继只差一步', binders:'(x : ℕ)', goal:'x ≤ succ x',
    intro:'用不等式描述自然数和它的下一个数。', hint:'先选差值 1，再把后继改写成加一。',
    steps:['use 1','rw [succ_eq_add_one]','rfl'], tools:['use 0','use x'],
  },
  {
    file: 'L04le_trans',
    name:'le_trans', title:'把两段距离接起来', binders:'(x y z : ℕ) (hxy : x ≤ y) (hyz : y ≤ z)', goal:'x ≤ z',
    intro:'已知 x 到 y 与 y 到 z 的两段距离，给出 x 到 z 的距离。', hint:'分别取出两条不等式中隐藏的见证，用它们的和作为新见证。',
    steps:['obtain ⟨a, ha⟩ := hxy','obtain ⟨b, hb⟩ := hyz','use a + b','rw [hb, ha]','exact add_assoc x a b'],
    tools:['use a','use b','rw [ha]','rw [hb]'],
  },
  {
    file: 'L05le_zero',
    name:'le_zero', title:'小于等于零的数', binders:'(x : ℕ) (hx : x ≤ 0)', goal:'x = 0',
    intro:'由 x ≤ 0 取出差值，观察两个自然数之和何时能等于零。',
    hint:'见证给出 0 = x + y。先倒转等式，再应用加法世界关于和为零的定理。',
    steps:['obtain ⟨y, hy⟩ := hx','symm at hy','exact add_right_eq_zero x y hy'],
    tools:['exact hy','symm'],
  },
  {
    file: 'L06le_antisymm',
    name:'le_antisymm', title:'两边互相小于等于', binders:'(x y : ℕ) (hxy : x ≤ y) (hyx : y ≤ x)', goal:'x = y',
    intro:'如果两个方向都能用自然数作差值，这两个数还能不同吗？',
    hint:'取出两个差值 a 与 b，将两段合起来。绕回起点得到 x + (a + b) = x，所以 a + b = 0。',
    steps:['obtain ⟨a, ha⟩ := hxy','obtain ⟨b, hb⟩ := hyx','rw [ha]','rw [ha, add_assoc] at hb',
      'symm at hb','have hs := add_right_eq_self x (a + b) hb','have hz := add_right_eq_zero a b hs','rw [hz, add_zero]','rfl'],
  },
  {
    file: 'L07or_symm',
    title:'交换析取的分支', binders:'(x y : ℕ) (h : x = 37 ∨ y = 42)', goal:'y = 42 ∨ x = 37',
    intro:'条件告诉你两种情况至少有一种成立，但没有告诉你是哪一种。分别处理两种可能。',
    hint:'第一种情况下你有 x = 37，它位于目标的右边。第二种情况下你有 y = 42。',
    steps:['cases h with hx hy','right','exact hx','left','exact hy'], alternatives:['exact h.elim Or.inr Or.inl'], invalid:'exact h',
  },
  {
    file: 'L08le_total',
    name:'le_total', title:'任意两数都可以比较', binders:'(x y : ℕ)', goal:'x ≤ y ∨ y ≤ x',
    intro:'证明自然数的次序是全序。归纳一步中，归纳假设本身也有两个可能的方向。',
    hint:'对 y 归纳。若 d ≤ x，拆开差值，区分差值是零还是后继。',
    goalHints:[
      {trigger:'goal', branch:'zero', contains:'∨', anchor:'stage', kind:'text', text:'零分支里，右边的 0 ≤ x 已经由 zero_le 证明。要选哪一侧？'},
      {trigger:'goal', branch:'succ', contains:'∨', anchor:'workspace', kind:'text', text:'看看新假设 hd。可以对这个析取分类，分别处理两种比较方向。'},
    ],
    steps:['induction y with d hd','right','exact zero_le x','rcases hd with h1 | h2',
      'left','obtain ⟨e, he⟩ := h1','rw [he]','use e + 1','rw [succ_eq_add_one, add_assoc]','rfl',
      'obtain ⟨e, he⟩ := h2','cases e with a','rw [he]','left','rw [add_zero]','use 1','exact succ_eq_add_one d',
      'right','use a','rw [add_succ] at he','rw [succ_add]','exact he'],
  },
  {
    file: 'L09le_of_succ_le_succ',
    name:'le_of_succ_le_succ', title:'不等式两边消去后继', binders:'(x y : ℕ) (hx : succ x ≤ succ y)', goal:'x ≤ y',
    intro:'两边同时向前走一步没有改变差值。把条件中的见证交回给目标。',
    hint:'等式右边的 succ x + d 可以改写为 succ (x + d)，随后消去相同的 succ。',
    steps:['obtain ⟨d, hd⟩ := hx','use d','rw [succ_add] at hd','exact succ_inj y (x + d) hd'],
  },
  {
    file: 'L10le_one',
    name:'le_one', title:'不超过一的数', binders:'(x : ℕ) (hx : x ≤ 1)', goal:'x = 0 ∨ x = 1',
    intro:'把 x 分成零与后继。后一种情况下，前一个数最多是多少？',
    hint:'把 1 写成 succ 0，从不等式剥掉两边的后继。',
    steps:['cases x with y','left','rfl','rw [one_eq_succ_zero] at hx ⊢',
      'have hy := le_of_succ_le_succ y 0 hx','have hz := le_zero y hy','rw [hz]','right','rfl'],
  },
  {
    file: 'L11le_two',
    name:'le_two', title:'不超过二的数', binders:'(x : ℕ) (hx : x ≤ 2)', goal:'x = 0 ∨ x = 1 ∨ x = 2',
    intro:'分类写出不超过二的三个可能值，选择相应的析取分支。',
    hint:'分两次讨论零和后继。最后一支把 2 展开为 succ (succ 0)，就可以两次消去后继。',
    steps:['cases x with y','left','rfl','cases y with z','right','left','rw [one_eq_succ_zero]','rfl',
      'rw [two_eq_succ_one, one_eq_succ_zero] at hx ⊢','have hy := le_of_succ_le_succ (succ z) (succ 0) hx',
      'have hz := le_of_succ_le_succ z 0 hy','rw [le_zero z hz]','right','right','rfl'],
  },
]);
export const orderLevels = course.levels;
export const orderEnvironment = course.environment;
