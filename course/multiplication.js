// Adapted from Natural Number Game 4, Multiplication World. See CREDITS.md.
import { additionFacts } from './addition.js';
import { createWorld } from './world.js';

const course = createWorld({
  id: 'multiplication',
  title: '自然数 · 乘法世界',
  priorFacts: additionFacts,
  lessons: [
    {
      name: 'mul_one', title: '右边乘一', vars: 'm', goal: 'm * 1 = m',
      intro: '乘法按右边的数来计算。把 1 写成后继，看看乘法会展开成哪道加法题。',
      idea: '把 1 写作 succ 0，再用 mul_succ 把一个 m 加到 m * 0 上。',
      conclusion: 'm * 1 等于 0 + m。用加法世界的 zero_add，就能把乘一化简为 m。',
      steps: ['rw [one_eq_succ_zero]', 'rw [mul_succ]', 'rw [mul_zero]', 'rw [zero_add]', 'rfl'],
    },
    {
      name: 'zero_mul', title: '左边乘零', vars: 'm', goal: '0 * m = 0',
      intro: '这次零在左边，右边的 m 可以无限变化。试着依次研究右边是零和右边是后继的情况。',
      idea: '对 m 做归纳。在后继分支中，mul_succ 会把右边少一份的积暴露给归纳假设。',
      conclusion: '从零份零出发，每增加一份也只加零。因此对任意 m，零乘 m 都是零。',
      steps: [
        'induction m with d hd', 'rw [mul_zero]', 'rfl',
        'rw [mul_succ]', 'rw [hd]', 'rw [add_zero]', 'rfl',
      ],
    },
    {
      name: 'succ_mul', title: '多一份乘数', vars: 'a b', goal: 'succ a * b = a * b + b',
      intro: '左因数增加 1，整个积会增加多少？按右因数 b 归纳，把前一步的结果用到下一步。',
      idea: '后继分支的两边都能用 mul_succ 展开。用 hd 替换较小的积，再用加法交换末尾两项。',
      conclusion: '你已得到左右两种乘后继规则。succ_mul 管左因数，mul_succ 管右因数。',
      steps: [
        'induction b with d hd', 'rw [mul_zero]', 'rw [mul_zero]', 'rw [add_zero]', 'rfl',
        'rw [mul_succ]', 'rw [mul_succ]', 'rw [hd]', 'rw [add_succ]', 'rw [add_succ]',
        'rw [add_right_comm]', 'rfl',
      ],
    },
    {
      name: 'mul_comm', title: '乘法交换律', vars: 'a b', goal: 'a * b = b * a',
      intro: '交换两个因数，结果相同。把目标分为右因数等于零和右因数取后继两种情形。',
      idea: '对 b 做归纳。让左右两边分别出现 a * d 和 d * a，就可以用归纳假设把它们联系起来。',
      conclusion: '从现在开始，遇到乘法方向不方便的题，可以先交换两个因数。',
      steps: [
        'induction b with d hd', 'rw [zero_mul]', 'rw [mul_zero]', 'rfl',
        'rw [succ_mul]', 'rw [← hd]', 'rw [mul_succ]', 'rfl',
      ],
    },
    {
      name: 'one_mul', title: '左边乘一', vars: 'm', goal: '1 * m = m',
      intro: '右边乘一已经证明过了。能否把这道题换成那个熟悉的样子？',
      idea: '先交换 1 和 m，随后就能直接调用右边乘一的定理。',
      conclusion: '新定理可以缩短后面的证明。这次交换方向就省下了一整次归纳。',
      steps: ['rw [mul_comm]', 'rw [mul_one]', 'rfl'],
      alternatives: ['exact (mul_comm 1 m).trans (mul_one m)'],
    },
    {
      name: 'two_mul', title: '两倍就是两份', vars: 'm', goal: '2 * m = m + m',
      intro: '把 2 拆成 1 的后继，看看两份 m 怎样从乘法规则里出现。',
      idea: '展开 2 后，左因数是后继。用 succ_mul，会剩下一处已经学过的 1 * m。',
      conclusion: '把一个数乘二，等于把它和自己相加。',
      steps: ['rw [two_eq_succ_one]', 'rw [succ_mul]', 'rw [one_mul]', 'rfl'],
    },
    {
      name: 'mul_add', title: '把乘法分到和里', vars: 'a b c', goal: 'a * (b + c) = a * b + a * c',
      intro: '右因数由两部分相加。把最后一个数 c 拿来归纳，让乘法和加法都能按它展开。',
      idea: '在后继分支中先用 add_succ，再用 mul_succ 揭开左边。归纳假设展开后，调整右边的括号。',
      conclusion: '你得到了分配律。右边出现一个和时，左因数可以分别和两项相乘。',
      steps: [
        'induction c with d hd', 'rw [add_zero]', 'rw [mul_zero]', 'rw [add_zero]', 'rfl',
        'rw [add_succ]', 'rw [mul_succ]', 'rw [hd]', 'rw [mul_succ]', 'rw [add_assoc]', 'rfl',
      ],
    },
    {
      name: 'add_mul', title: '另一侧的分配律', vars: 'a b c', goal: '(a + b) * c = a * c + b * c',
      intro: '这次和在左边。用交换律翻转左边的乘积，就能借用刚刚证明过的分配律。',
      idea: '用 mul_add 展开 c * (a + b)。随后指定 mul_comm c，逐个交换 c * a 和 c * b。',
      conclusion: '乘法可以从和的任何一边分配进去。交换律让这两种形式相互推出。',
      steps: ['rw [mul_comm]', 'rw [mul_add]', 'rw [mul_comm c]', 'rw [mul_comm c]', 'rfl'],
      alternatives: ['rw [mul_comm, mul_add, mul_comm c a, mul_comm c b]\nrfl'],
    },
    {
      name: 'mul_assoc', title: '乘法结合律', vars: 'a b c', goal: '(a * b) * c = a * (b * c)',
      intro: '三个数相乘，先算哪两个会不会改变答案？用前八关的结果证明乘法结合律。',
      idea: '对 c 归纳。后继分支会出现 a * (b * d + b)，这里正好能够使用分配律。',
      conclusion: '乘法世界完成。你从乘零和乘后继的规则出发，证明了交换律、分配律和结合律。',
      steps: [
        'induction c with d hd', 'rw [mul_zero]', 'rw [mul_zero]', 'rw [mul_zero]', 'rfl',
        'rw [mul_succ]', 'rw [mul_succ]', 'rw [hd]', 'rw [mul_add]', 'rfl',
      ],
    },
  ],
});

export const multiplicationLevels = course.levels;
export const multiplicationFacts = course.facts;
