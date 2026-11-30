import { baseEnvironment, buildLessons } from './lesson.js';
import { implicationFacts } from './implication.js';

const initial = baseEnvironment + '\n\n' + implicationFacts;
const advanced = buildLessons({
  prefix: 'advaddition', world: '自然数 · 高级加法世界', initial,
  available: ['rfl','rw [add_comm]','rw [add_zero]','rw [zero_add]'],
  lessons: [
    { file: 'L01add_right_cancel', name: 'add_right_cancel', title: '消去同一右加数', bindings: ['a b n : ℕ'], goal: 'a + n = b + n → a = b',
      intro: '在等式两边加上同一个数，还能看出原来的数相等吗？对这个共同的加数做归纳。', idea: '归纳后，每个分支分别引入自己的等式。后继分支可以用单射性消掉 succ。', next: '先归纳 n。零分支在 h 中两次改写 add_zero，后继分支对应使用 add_succ。',
      steps: ['induction n with d hd','intro h','repeat rw [add_zero] at h','exact h','intro h','repeat rw [add_succ] at h','apply succ_inj at h','apply hd at h','exact h'], conclusion: '右加同一个数可以消去，这条定理叫 add_right_cancel。' },
    { file: 'L02add_left_cancel', name: 'add_left_cancel', title: '消去同一左加数', bindings: ['a b n : ℕ'], goal: 'n + a = n + b → a = b',
      intro: '这次共有的 n 在两边的最左端。用交换律把问题送回上一关。', idea: '指定 add_comm 的第一个参数为 n，交换每一处以 n 为左加数的和。', next: '把两个 n 都移到右边后，引入假设再用 add_right_cancel。',
      steps: ['repeat rw [add_comm n]','intro h','apply add_right_cancel at h','exact h'], conclusion: '你得到了左右两个版本的消去律。' },
    { file: 'L03add_left_eq_self', name: 'add_left_eq_self', title: '加上什么保持原值', bindings: ['x y : ℕ'], goal: 'x + y = y → x = 0',
      intro: '右边孤零零的 y 也能写成 0 + y。先让等号两边具有相同的尾项。', idea: '只改写 h 右边的 y；它是这个假设里出现的第二个 y。', next: '先 intro h，再用 nth_rewrite 2 在 h 中反向使用 zero_add y。',
      steps: ['intro h','nth_rewrite 2 [← zero_add y] at h','apply add_right_cancel at h','exact h'], conclusion: '使 y 保持不变的左加数只能是 0。' },
    { file: 'L04add_right_eq_self', name: 'add_right_eq_self', title: '另一侧保持原值', bindings: ['x y : ℕ'], goal: 'x + y = x → y = 0',
      intro: '余下的未知量在右边。能不能少做一次归纳？', idea: '交换 x 和 y 后，目标的整体形状和上一题相同。', next: '改写加法交换律，再给 add_left_eq_self 提供对应次序的两个参数。',
      steps: ['rw [add_comm]','exact add_left_eq_self y x'], conclusion: '结合交换律，同一类结论只需证明一个方向。' },
    { file: 'L05add_right_eq_zero', name: 'add_right_eq_zero', title: '和为零时的左加数', bindings: ['a b : ℕ'], goal: 'a + b = 0 → a = 0',
      intro: '自然数之和等于零。按 b 是零还是后继分情况。', idea: 'b 为零时是普通改写；b 为后继时，假设要求一个后继等于零。', next: 'cases b with d 会产生两个分支。矛盾分支可以用 cases h 结束。',
      steps: ['cases b with d','intro h','rw [add_zero] at h','exact h','intro h','rw [add_succ] at h','apply succ_ne_zero at h','cases h'], conclusion: '和等于零时，左加数也是零。' },
    { file: 'L06add_left_eq_zero', name: 'add_left_eq_zero', title: '和为零时的右加数', bindings: ['a b : ℕ'], goal: 'a + b = 0 → b = 0',
      intro: '最后把上一关的结论转到另一个加数。', idea: '将 a + b 写成 b + a，当前的右加数就移到了左边。', next: '交换后调用 add_right_eq_zero，注意两个参数的顺序。',
      steps: ['rw [add_comm]','exact add_right_eq_zero b a'], conclusion: '高级加法世界完成。你可以从和为零推出两个加数都为零。' },
  ],
});

export const advancedAdditionLevels = advanced.levels;
export const advancedAdditionFacts = advanced.facts;
export const additionEnvironment = initial + '\n\n' + advancedAdditionFacts;
