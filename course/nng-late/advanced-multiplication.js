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
    name:'mul_le_mul_right', title:'两边乘上同一个数', binders:'(a b t : ℕ) (h : a ≤ b)', goal:'a * t ≤ b * t',
    intro:'从差值 d 出发，找出 a * t 与 b * t 之间的差值。',
    hint:'原不等式中的差值也要乘 t。把 b 写成 a + d，然后用分配律。',
    steps:['obtain ⟨d, hd⟩ := h','use d * t','rw [hd, add_mul]','rfl'],
  },
  {
    file: 'L02mul_left_ne_zero',
    name:'mul_left_ne_zero', title:'乘积非零推出因数非零', binders:'(a b : ℕ) (h : a * b ≠ 0)', goal:'b ≠ 0',
    intro:'要证明 b 不为零，可以先假设 b 为零，再推出矛盾。',
    hint:'把 b = 0 代入乘积。得到的等式正好与已知的不等式矛盾。',
    steps:['intro hb','apply h','rw [hb, mul_zero]','rfl'],
  },
  {
    file: 'L03eq_succ_of_ne_zero',
    name:'eq_succ_of_ne_zero', title:'非零数一定是后继', binders:'(a : ℕ) (ha : a ≠ 0)', goal:'∃ n, a = succ n',
    intro:'存在性证明需要给出具体的 n。先按 a 的两种构造分类。',
    hint:'零分支与 ha 冲突；后继分支直接取出它的前一个数。',
    unlock:'macro "tauto" : tactic => `(tactic| grind only)',
    steps:['cases a with d','tauto','use d','rfl'],
    alternatives:['cases a with d\nexact False.elim (ha rfl)\nexact ⟨d, rfl⟩'],
  },
  {
    file: 'L04one_le_of_ne_zero',
    name:'one_le_of_ne_zero', title:'非零数至少为一', binders:'(a : ℕ) (ha : a ≠ 0)', goal:'1 ≤ a',
    intro:'上关说明非零数可以写成 succ n。把这个 n 用作不等式的差值。',
    hint:'把后继写成 n + 1，再交换两个加数。',
    steps:['obtain ⟨n, hn⟩ := eq_succ_of_ne_zero a ha','use n','rw [hn, succ_eq_add_one, add_comm]','rfl'],
  },
  {
    file: 'L05le_mul_right',
    name:'le_mul_right', title:'非零乘积不小于因数', binders:'(a b : ℕ) (h : a * b ≠ 0)', goal:'a ≤ a * b',
    intro:'先说明 b 至少为一，再把这个不等式两边同乘 a。',
    hint:'从乘积非零得到 b ≠ 0。结合 1 ≤ b 与乘法保持次序的结论。',
    steps:['have hb := mul_left_ne_zero a b h','have hone := one_le_of_ne_zero b hb',
      'have hm := mul_le_mul_right 1 b a hone','rw [one_mul, mul_comm] at hm','exact hm'],
    alternatives:['apply mul_left_ne_zero at h\napply one_le_of_ne_zero at h\napply mul_le_mul_right 1 b a at h\nrw [one_mul, mul_comm] at h\nexact h'],
  },
  {
    file: 'L06mul_right_eq_one',
    name:'mul_right_eq_one', title:'乘积为一的因数', binders:'(x y : ℕ) (h : x * y = 1)', goal:'x = 1',
    intro:'从 x * y = 1 可知乘积非零。用上关结果把 x 限制在 0 与 1 之间。',
    hint:'由 x ≤ 1 得到两个可能值。若 x = 0，乘积就是零，与 h 矛盾。',
    unlock:goalFirstHave,
    steps:['have h2 : x * y ≠ 0','rw [h]','exact one_ne_zero',
      'have hx := le_mul_right x y h2','rw [h] at hx','rcases le_one x hx with h0 | h1',
      'rw [h0, zero_mul] at h','exact False.elim (zero_ne_one h)','exact h1'],
  },
  {
    file: 'L07mul_ne_zero',
    name:'mul_ne_zero', title:'两个非零数的乘积', binders:'(a b : ℕ) (ha : a ≠ 0) (hb : b ≠ 0)', goal:'a * b ≠ 0',
    intro:'两个因数都是后继。展开乘法与加法后，你能看出乘积也是后继吗？',
    hint:'分别使用 eq_succ_of_ne_zero。把两个见证代入目标，最后利用零不可能等于后继。',
    steps:['obtain ⟨c, hc⟩ := eq_succ_of_ne_zero a ha','obtain ⟨d, hd⟩ := eq_succ_of_ne_zero b hb',
      'rw [hc, hd]','rw [mul_succ, add_succ]','intro hz','exact zero_ne_succ _ hz.symm'],
  },
  {
    file: 'L08mul_eq_zero',
    name:'mul_eq_zero', title:'乘积为零意味着什么', binders:'(a b : ℕ) (h : a * b = 0)', goal:'a = 0 ∨ b = 0',
    intro:'至少有一个因数为零。考虑每个因数是否为零，并排除两个因数都不为零的情况。',
    hint:'如果 a 和 b 都不为零，上关的定理与给定等式 h 将同时成立。',
    steps:['have h2 := mul_ne_zero a b','tauto'],
    alternatives:['by_cases ha : a = 0\nleft\nexact ha\nby_cases hb : b = 0\nright\nexact hb\nexact False.elim (mul_ne_zero a b ha hb h)'],
    tools:['by_cases ha : a = 0','left','right'], invalid:'exact h',
  },
  {
    file: 'L09mul_left_cancel',
    name:'mul_left_cancel', title:'消去非零的公共因数', binders:'(a b c : ℕ) (ha : a ≠ 0) (h : a * b = a * c)', goal:'b = c',
    intro:'乘法消去需要 a ≠ 0。对 b 归纳时，让 c 保持任意，归纳假设才能应用到 c 的前一个数。',
    hint:'先分 b 为零或后继。后继分支再分 c。两个都是后继时，把乘法展开并使用加法消去律。',
    unlock:generalizeInduction,
    steps:['induction b with d hd generalizing c','rw [mul_zero] at h','symm at h',
      'rcases mul_eq_zero a c h with h1 | h2','exact False.elim (ha h1)','exact h2.symm',
      'cases c with e','rw [mul_succ, mul_zero] at h','exact False.elim (ha (add_left_eq_zero (a * d) a h))',
      'rw [mul_succ, mul_succ] at h','have hp := add_right_cancel (a * d) (a * e) a h','have he := hd e hp','exact congrArg succ he'],
  },
  {
    file: 'L10mul_right_eq_self',
    name:'mul_right_eq_self', title:'什么时候乘法保持原值', binders:'(a b : ℕ) (ha : a ≠ 0) (h : a * b = a)', goal:'b = 1',
    intro:'把等式右边的 a 恢复成 a * 1，再消去公共的非零因数。',
    hint:'只改写 h 中第二次出现的 a。若两侧都改写，目标的公共因数就不清楚了。',
    steps:['nth_rewrite 2 [← mul_one a] at h','exact mul_left_cancel a b 1 ha h'],
  },
]);
export const advancedMultiplicationLevels = course.levels;
