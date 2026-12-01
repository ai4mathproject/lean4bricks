import {additionFacts} from '../addition.js';
import {multiplicationFacts} from '../multiplication.js';
import {orderEnvironment} from './order.js';
import {buildLessons} from './lesson.js';

// multiplicationFacts is the progressively proved addition + multiplication library.
// The complete order environment already includes the addition declarations.
const products = multiplicationFacts.slice(additionFacts.length);
const goalFirstHave = [
  'macro (priority := high) "have " h:ident " : " p:term : tactic =>',
  '  `(tactic| refine (have $h:ident : $p := ?_; ?_))',
].join('\n');

const generalizeInduction = [
  'open Lean Lean.Parser.Tactic in',
  'macro (priority := high) "induction " x:elimTarget " with " n:binderIdent ih:binderIdent " generalizing " v:ident : tactic =>',
  '  `(tactic| focus',
  '    induction $x:elimTarget using MyNat.gameInduction generalizing $v:ident',
  '    rotate_left',
  '    rename_i $n:binderIdent $ih:binderIdent',
  '    rotate_left)',
].join('\n');

const course = buildLessons('advanced-multiplication', '自然数 · 乘法进阶',
  orderEnvironment + '\n\n' + products, [
  {
    file: 'L01mul_le_mul_right',
    conclusion:'不等式两边乘同一个自然数，原来的大小关系仍然成立。',
    name:'mul_le_mul_right', title:'不等式两边乘同一个数', binders:'(a b t : ℕ) (h : a ≤ b)', goal:'a * t ≤ b * t',
    intro:'已知 a ≤ b，要比较 a * t 与 b * t。把 b 写成 a 加上一个差值，观察乘法分配律会怎样展开 b * t。',
    hint:'只有一个因数发生了变化。对 (a + d) * t 使用分配律，就能读出新的差值。',
    steps:['obtain ⟨d, hd⟩ := h','use d * t','rw [hd, add_mul]','rfl'],
  },
  {
    file: 'L02mul_left_ne_zero',
    conclusion:'如果 b 等于零，a * b 也等于零。因此积非零时 b 一定非零。',
    name:'mul_left_ne_zero', title:'积非零时右因数也非零', binders:'(a b : ℕ) (h : a * b ≠ 0)', goal:'b ≠ 0',
    intro:'已知 a * b ≠ 0。若怀疑 b 可能是零，把这个可能代入乘积看看。',
    hint:'证明 b ≠ 0 时可以假设 b = 0，再把这个等式代入乘积。',
    steps:['intro hb','apply h','rw [hb, mul_zero]','rfl'],
  },
  {
    file: 'L03eq_succ_of_ne_zero',
    conclusion:'每个非零自然数都是某个自然数的后继。后继分支中的前一个数，就是所需的 n。',
    name:'eq_succ_of_ne_zero', title:'非零自然数是某个数的后继', binders:'(a : ℕ) (ha : a ≠ 0)', goal:'∃ n, a = succ n',
    intro:'要证存在 n 使得 a = succ n。不妨查看自然数的两种构造，看哪一种和 a ≠ 0 相容。',
    hint:'零分支与假设 ha 矛盾。在后继分支，看看当前有哪些可用的自然数。',
    unlock:'macro "tauto" : tactic => `(tactic| grind only)',
    steps:['cases a with d','tauto','use d','rfl'],
    alternatives:['cases a with d\nexact False.elim (ha rfl)\nexact ⟨d, rfl⟩'],
  },
  {
    file: 'L04one_le_of_ne_zero',
    conclusion:'写成 a = 1 + n 后，n 就给出了 1 ≤ a 所需的差值。',
    name:'one_le_of_ne_zero', title:'非零自然数至少为 1', binders:'(a : ℕ) (ha : a ≠ 0)', goal:'1 ≤ a',
    intro:'上一关证明了非零的 a 可以写成后继。这次要把这条等式变成 1 ≤ a 所要求的等式。',
    hint:'先把后继写成 n + 1，再比较它与定义中 1 + d 的顺序。',
    steps:['obtain ⟨n, hn⟩ := eq_succ_of_ne_zero a ha','use n','rw [hn, succ_eq_add_one, add_comm]','rfl'],
  },
  {
    file: 'L05le_mul_right',
    conclusion:'因为 b 至少是 1，乘以 a 后有 a * 1 ≤ a * b，也就是 a ≤ a * b。',
    name:'le_mul_right', title:'非零的积不小于因数', binders:'(a b : ℕ) (h : a * b ≠ 0)', goal:'a ≤ a * b',
    intro:'已知 a * b 非零。要比较 a 和 a * b，可以先把 a 看成只乘了一个 1。',
    hint:'先确定 b 的下界，再用乘法保持大小关系的定理。',
    steps:['have hb := mul_left_ne_zero a b h','have hone := one_le_of_ne_zero b hb',
      'have hm := mul_le_mul_right 1 b a hone','rw [one_mul, mul_comm] at hm','exact hm'],
    alternatives:['apply mul_left_ne_zero at h\napply one_le_of_ne_zero at h\napply mul_le_mul_right 1 b a at h\nrw [one_mul, mul_comm] at h\nexact h'],
  },
  {
    file: 'L06mul_right_eq_one',
    conclusion:'左因数不超过 1，且它若为 0，积也会为 0。因此 x = 1。',
    name:'mul_right_eq_one', title:'积为 1 时的因数', binders:'(x y : ℕ) (h : x * y = 1)', goal:'x = 1',
    intro:'两个自然数的积等于 1，左因数 x 能有多大？先找它的上界，再判断哪些可能值与假设相容。',
    hint:'先说明积非零，才能使用上一关的结论给 x 找上界。',
    unlock:goalFirstHave,
    steps:['have h2 : x * y ≠ 0','rw [h]','exact one_ne_zero',
      'have hx := le_mul_right x y h2','rw [h] at hx','rcases le_one x hx with h0 | h1',
      'rw [h0, zero_mul] at h','exact False.elim (zero_ne_one h)','exact h1'],
  },
  {
    file: 'L07mul_ne_zero',
    conclusion:'两个非零自然数的积可以写成后继，所以它也非零。',
    name:'mul_ne_zero', title:'两个非零自然数的积非零', binders:'(a b : ℕ) (ha : a ≠ 0) (hb : b ≠ 0)', goal:'a * b ≠ 0',
    intro:'两个因数都非零，因此都能写成后继。试着展开它们的乘积，找出最外面的一层后继。',
    hint:'把两个因数各自的后继写法代入目标，看看加法和乘法能展开到哪一步。',
    steps:['obtain ⟨c, hc⟩ := eq_succ_of_ne_zero a ha','obtain ⟨d, hd⟩ := eq_succ_of_ne_zero b hb',
      'rw [hc, hd]','rw [mul_succ, add_succ]','intro hz','exact zero_ne_succ _ hz.symm'],
  },
  {
    file: 'L08mul_eq_zero',
    conclusion:'两个自然数的积为零时，至少有一个因数为零。这个性质称为“没有零因子”。',
    name:'mul_eq_zero', title:'积为零时至少有一个因数为零', binders:'(a b : ℕ) (h : a * b = 0)', goal:'a = 0 ∨ b = 0',
    intro:'已知 a * b = 0，要证 a = 0 或 b = 0。上一关排除了哪一种情况？',
    hint:'逐一考虑 a、b 是否为零。只需在两者都非零的分支使用上一关的定理。',
    steps:['have h2 := mul_ne_zero a b','tauto'],
    alternatives:['by_cases ha : a = 0\nleft\nexact ha\nby_cases hb : b = 0\nright\nexact hb\nexact False.elim (mul_ne_zero a b ha hb h)'],
    tools:['by_cases ha : a = 0','left','right'], invalid:'exact h',
  },
  {
    file: 'L09mul_left_cancel',
    conclusion:'等式两边相同的左因数 a 非零时，可以把它消去，得到 b = c。',
    name:'mul_left_cancel', title:'消去公共的非零因数', binders:'(a b c : ℕ) (ha : a ≠ 0) (h : a * b = a * c)', goal:'b = c',
    intro:'若 a * b = a * c 且 a ≠ 0，能否消去公共因数 a？归纳时保留 c 的任意性，才能在后继分支中比较两个较小的数。',
    hint:'先按 b 归纳，在后继分支里再按 c 分类。两个都是后继时，看看哪条加法消去律适用。',
    unlock:generalizeInduction,
    steps:['induction b with d hd generalizing c','rw [mul_zero] at h','symm at h',
      'rcases mul_eq_zero a c h with h1 | h2','exact False.elim (ha h1)','exact h2.symm',
      'cases c with e','rw [mul_succ, mul_zero] at h','exact False.elim (ha (add_left_eq_zero (a * d) a h))',
      'rw [mul_succ, mul_succ] at h','have hp := add_right_cancel (a * d) (a * e) a h','have he := hd e hp','exact congrArg succ he'],
  },
  {
    file: 'L10mul_right_eq_self',
    conclusion:'若 a 非零且 a * b = a，那么 b = 1。非零条件保证可以消去公共因数 a。',
    name:'mul_right_eq_self', title:'乘以什么数会保持原值？', binders:'(a b : ℕ) (ha : a ≠ 0) (h : a * b = a)', goal:'b = 1',
    intro:'已知 a ≠ 0 且 a * b = a。把右边也写成以 a 为因数的乘积，两个乘积就可以直接比较。',
    hint:'假设里有两个 a。只改写右边的那个，使等式两边都有相同的左因数。',
    steps:['nth_rewrite 2 [← mul_one a] at h','exact mul_left_cancel a b 1 ha h'],
  },
]);
export const advancedMultiplicationLevels = course.levels;
