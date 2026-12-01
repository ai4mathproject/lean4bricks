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
    conclusion:'取 d = 0 就有 x = x + d，所以每个自然数都满足 x ≤ x。',
    name:'le_refl', title:'小于等于的自反性', binders:'(x : ℕ)', goal:'x ≤ x',
    intro:'在本课程中，x ≤ y 的意思是存在一个自然数 d，使得 y = x + d。要证明 x ≤ x，就要找出这样的 d，并验证等式。',
    hint:'先用 use 给出一个自然数，再检查目标中的等式。',
    steps:['use 0','rw [add_zero]','rfl'], tools:['use x'], alternatives:['exact ⟨0, (add_zero x).symm⟩'], invalid:'use 1\nrfl',
  },
  {
    file: 'L02zero_le',
    conclusion:'从 0 加上 x 就得到 x，因此 0 ≤ x 对每个自然数都成立。',
    name:'zero_le', title:'零不大于任何自然数', binders:'(x : ℕ)', goal:'0 ≤ x',
    intro:'证明 0 ≤ x，需要找一个自然数 d，让 x = 0 + d。想一想从 0 到 x 要增加多少。', hint:'给出 d 后，留意等式中的零在加号哪一侧。',
    steps:['use x','rw [zero_add]','rfl'], tools:['use 0','rw [add_zero]'],
  },
  {
    file: 'L03le_succ_self',
    conclusion:'从 x 到 succ x 的差值是 1，所以 x ≤ succ x。',
    name:'le_succ_self', title:'每个自然数都不大于它的后继', binders:'(x : ℕ)', goal:'x ≤ succ x',
    intro:'这次要比较 x 和 succ x。试着把“下一个数”写成从 x 增加一段距离得到的数。', hint:'在定义要求的等式里，一边是后继，另一边是加法。哪条定理联系了这两种写法？',
    steps:['use 1','rw [succ_eq_add_one]','rfl'], tools:['use 0','use x'],
  },
  {
    file: 'L04le_trans',
    conclusion:'把从 x 到 y 的差值与从 y 到 z 的差值相加，就得到从 x 到 z 的差值。',
    name:'le_trans', title:'小于等于的传递性', binders:'(x y z : ℕ) (hxy : x ≤ y) (hyz : y ≤ z)', goal:'x ≤ z',
    intro:'已知 x ≤ y 和 y ≤ z。这两个条件各给出一个自然数差值，可以怎样用它们说明 x ≤ z？', hint:'分别取出两个差值和它们满足的等式，再用加法结合律整理结果。',
    steps:['obtain ⟨a, ha⟩ := hxy','obtain ⟨b, hb⟩ := hyz','use a + b','rw [hb, ha]','exact add_assoc x a b'],
    tools:['use a','use b','rw [ha]','rw [hb]'],
  },
  {
    file: 'L05le_zero',
    conclusion:'自然数 x 满足 x ≤ 0 时，x 只能是零。',
    name:'le_zero', title:'不大于零的自然数', binders:'(x : ℕ) (hx : x ≤ 0)', goal:'x = 0',
    intro:'由 x ≤ 0 可以找到 d，使 0 = x + d。我们已经知道哪些自然数相加才可能得到零。',
    hint:'先把等式写成“和等于零”的方向，再选择能推出 x = 0 的定理。',
    steps:['obtain ⟨y, hy⟩ := hx','symm at hy','exact add_right_eq_zero x y hy'],
    tools:['exact hy','symm'],
  },
  {
    file: 'L06le_antisymm',
    conclusion:'两个方向都成立时，差值都只能为零。因此 x = y。',
    name:'le_antisymm', title:'小于等于的反对称性', binders:'(x y : ℕ) (hxy : x ≤ y) (hyx : y ≤ x)', goal:'x = y',
    intro:'若 x ≤ y 且 y ≤ x，就能从 x 加上一个自然数得到 y，再从 y 加上一个自然数回到 x。这两个加数有什么限制？',
    hint:'把两个差值的等式连起来，再找一个能消去公共加数的位置。',
    steps:['obtain ⟨a, ha⟩ := hxy','obtain ⟨b, hb⟩ := hyx','rw [ha]','rw [ha, add_assoc] at hb',
      'symm at hb','have hs := add_right_eq_self x (a + b) hb','have hz := add_right_eq_zero a b hs','rw [hz, add_zero]','rfl'],
  },
  {
    file: 'L07or_symm',
    conclusion:'若 P 或 Q 成立，那么 Q 或 P 也成立。两个分支分别给出的证明共同完成了这一点。',
    title:'交换“或”的两种情形', binders:'(x y : ℕ) (h : x = 37 ∨ y = 42)', goal:'y = 42 ∨ x = 37',
    intro:'已知两个命题至少有一个成立。要调换它们在“或”两边的位置，可以分两种情况分别证明。',
    hint:'把已知的析取拆成两个分支，各自寻找目标中与当前假设一致的一侧。',
    steps:['cases h with hx hy','right','exact hx','left','exact hy'], alternatives:['exact h.elim Or.inr Or.inl'], invalid:'exact h',
  },
  {
    file: 'L08le_total',
    conclusion:'对任意两个自然数 x、y，至少有 x ≤ y 和 y ≤ x 中的一条成立。',
    name:'le_total', title:'任意两个自然数都可以比较', binders:'(x y : ℕ)', goal:'x ≤ y ∨ y ≤ x',
    intro:'要证 x ≤ y 或 y ≤ x。对 y 做归纳时，归纳假设本身也会给出一个“或”，两种情况需要分别处理。',
    hint:'在归纳分支中，先读归纳假设的两个选项。若需要使用 d ≤ x，再取出它所给的差值。',
    goalHints:[
      {trigger:'goal', branch:'zero', contains:'∨', anchor:'stage', kind:'text', text:'读零分支的两个选项。哪一个正是 zero_le 的结论？'},
      {trigger:'goal', branch:'succ', contains:'∨', anchor:'workspace', kind:'text', text:'hd 给出两种可能的大小关系。把它拆成两个分支，各看一看能得到哪一个目标。'},
    ],
    steps:['induction y with d hd','right','exact zero_le x','rcases hd with h1 | h2',
      'left','obtain ⟨e, he⟩ := h1','rw [he]','use e + 1','rw [succ_eq_add_one, add_assoc]','rfl',
      'obtain ⟨e, he⟩ := h2','cases e with a','rw [he]','left','rw [add_zero]','use 1','exact succ_eq_add_one d',
      'right','use a','rw [add_succ] at he','rw [succ_add]','exact he'],
  },
  {
    file: 'L09le_of_succ_le_succ',
    conclusion:'从 succ x ≤ succ y 得到的差值也能证明 x ≤ y。',
    name:'le_of_succ_le_succ', title:'从不等式两边消去后继', binders:'(x y : ℕ) (hx : succ x ≤ succ y)', goal:'x ≤ y',
    intro:'已知 succ x ≤ succ y，要证 x ≤ y。两个数都取一次后继，原来的差值会发生变化吗？',
    hint:'把 succ x + d 改写成 succ (x + d)，再看等式的两边。',
    steps:['obtain ⟨d, hd⟩ := hx','use d','rw [succ_add] at hd','exact succ_inj y (x + d) hd'],
  },
  {
    file: 'L10le_one',
    conclusion:'不超过 1 的自然数只有 0 和 1。',
    name:'le_one', title:'不超过 1 的自然数', binders:'(x : ℕ) (hx : x ≤ 1)', goal:'x = 0 ∨ x = 1',
    intro:'若 x ≤ 1，x 可能是 0，也可能是 1。按 x 的两种构造分情况，重点看看后继分支。',
    hint:'把 1 写成 succ 0，这样可以在不等式两边消去后继。',
    steps:['cases x with y','left','rfl','rw [one_eq_succ_zero] at hx ⊢',
      'have hy := le_of_succ_le_succ y 0 hx','have hz := le_zero y hy','rw [hz]','right','rfl'],
  },
  {
    file: 'L11le_two',
    conclusion:'若一个自然数不超过 2，它一定是 0、1、2 中的一个。',
    name:'le_two', title:'不超过 2 的自然数', binders:'(x : ℕ) (hx : x ≤ 2)', goal:'x = 0 ∨ x = 1 ∨ x = 2',
    intro:'这次上界是 2。能否利用上一关关于上界 1 的结论，找齐 x 的所有可能值？',
    hint:'每消去一层共同的后继，上界就小 1。根据剩下的可能值选择目标中的分支。',
    steps:['cases x with y','left','rfl','cases y with z','right','left','rw [one_eq_succ_zero]','rfl',
      'rw [two_eq_succ_one, one_eq_succ_zero] at hx ⊢','have hy := le_of_succ_le_succ (succ z) (succ 0) hx',
      'have hz := le_of_succ_le_succ z 0 hy','rw [le_zero z hz]','right','right','rfl'],
  },
]);
export const orderLevels = course.levels;
export const orderEnvironment = course.environment;
