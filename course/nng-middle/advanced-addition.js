import { baseEnvironment, buildLessons } from './lesson.js';
import { implicationFacts } from './implication.js';

const initial = baseEnvironment + '\n\n' + implicationFacts;
const advanced = buildLessons({
  prefix: 'advaddition', world: '自然数 · 高级加法世界', initial,
  available: ['rfl','rw [add_comm]','rw [add_zero]','rw [zero_add]'],
  lessons: [
    { file: 'L01add_right_cancel', name: 'add_right_cancel', title: '消去公共的右加数', bindings: ['a b n : ℕ'], goal: 'a + n = b + n → a = b',
      intro: 'a 和 b 都加上同一个 n 后相等。怎样证明原来的 a 和 b 相等？', idea: '按公共加数归纳，再在各分支中引入相等的假设。', next: '后继分支先展开 add_succ，看这时能否应用后继的单射性。',
      steps: ['induction n with d hd','intro h','repeat rw [add_zero] at h','exact h','intro h','repeat rw [add_succ] at h','apply succ_inj at h','apply hd at h','exact h'], conclusion: 'add_right_cancel 可以在等式两边消去相同的右加数。' },
    { file: 'L02add_left_cancel', name: 'add_left_cancel', title: '消去公共的左加数', bindings: ['a b n : ℕ'], goal: 'n + a = n + b → a = b',
      intro: '现在等式两边相同的是左加数 n。想一想怎样才能用上刚证明的右消去律。', idea: '用 add_comm 移动公共加数时，留意传给定理的第一个参数。', next: '把两个 n 都移到右边，再对照 add_right_cancel 的前提。',
      steps: ['repeat rw [add_comm n]','intro h','apply add_right_cancel at h','exact h'], conclusion: '借助加法交换律，公共的左加数和公共的右加数都可以消去。' },
    { file: 'L03add_left_eq_self', name: 'add_left_eq_self', title: '什么时候加上一个数会保持原值？', bindings: ['x y : ℕ'], goal: 'x + y = y → x = 0',
      intro: '等式 x + y = y 表示加上 x 后，y 的值没有变化。怎样构造一个含有公共加数的等式？', idea: '假设里有两个 y，只需把等号右边的那个写成 0 + y。', next: '若要分别处理相同的出现位置，可以使用 nth_rewrite 并指定位置。',
      steps: ['intro h','nth_rewrite 2 [← zero_add y] at h','apply add_right_cancel at h','exact h'], conclusion: '自然数 x 满足 x + y = y 时，x 只能是 0。' },
    { file: 'L04add_right_eq_self', name: 'add_right_eq_self', title: '和等于左加数', bindings: ['x y : ℕ'], goal: 'x + y = x → y = 0',
      intro: '现在已知 x + y = x，要确定的是 y。把它与上一关的 x + y = y 作个比较。', idea: '交换加数后，先确认哪个字母对应上一关的左加数。', next: '使用 add_left_eq_self 时，检查传入的两个参数是否与改写后的等式一致。',
      steps: ['rw [add_comm]','exact add_left_eq_self y x'], conclusion: '交换两个加数，就能从“和等于右加数”的结论推出另一侧的结论。' },
    { file: 'L05add_right_eq_zero', name: 'add_right_eq_zero', title: '和为零时的左加数', bindings: ['a b : ℕ'], goal: 'a + b = 0 → a = 0',
      intro: '若 a + b = 0，要证明 a = 0。试着分开考虑 b 是零和 b 是后继的情形。', idea: 'b 为零时可以化简加法。b 为后继时，假设会给出一个后继等于零的等式。', next: '用 cases b with d 分成两种情况，再分别检查假设 h。',
      steps: ['cases b with d','intro h','rw [add_zero] at h','exact h','intro h','rw [add_succ] at h','apply succ_ne_zero at h','cases h'], conclusion: '两个自然数的和为零时，左加数一定为零。' },
    { file: 'L06add_left_eq_zero', name: 'add_left_eq_zero', title: '和为零时的右加数', bindings: ['a b : ℕ'], goal: 'a + b = 0 → b = 0',
      intro: '既然已经知道和为零时左加数为零，怎样把这个结论用在右加数 b 上？', idea: '把 a + b 写成 b + a，再看要证明的加数位于哪一边。', next: '使用 add_right_eq_zero 时，按当前等式的次序填写两个加数。',
      steps: ['rw [add_comm]','exact add_right_eq_zero b a'], conclusion: '自然数之和为零时，两个加数都必须为零。' },
  ],
});

export const advancedAdditionLevels = advanced.levels;
export const advancedAdditionFacts = advanced.facts;
export const additionEnvironment = initial + '\n\n' + advancedAdditionFacts;
