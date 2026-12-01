// Adapted from Natural Number Game 4, Multiplication World. See CREDITS.md.
import { additionFacts } from './addition.js';
import { createWorld } from './world.js';

const course = createWorld({
  id: 'multiplication',
  title: '自然数 · 乘法世界',
  priorFacts: additionFacts,
  lessons: [
    {
      name: 'mul_one', title: '任意数乘一', vars: 'm', goal: 'm * 1 = m',
      intro: '乘法按右因数递归。1 是 0 的后继，所以 m * 1 可以从 m * 0 算起。',
      idea: '把 1 写成 succ 0，看看 mul_succ 对这个乘积给出了什么等式。',
      conclusion: '展开后得到 0 + m。用 zero_add 化简，就证明了 m * 1 = m。',
      steps: ['rw [one_eq_succ_zero]', 'rw [mul_succ]', 'rw [mul_zero]', 'rw [zero_add]', 'rfl'],
    },
    {
      name: 'zero_mul', title: '零乘任意自然数', vars: 'm', goal: '0 * m = 0',
      intro: '0 在乘号左边，而乘法对右因数递归。怎样证明不论右因数 m 是多少，积都等于零？',
      idea: '按 m 归纳。展开后继分支的乘积，再找可以用归纳假设改写的部分。',
      conclusion: '从 0 * 0 开始，每增加一份也只多加一个零。因此 0 * m 总等于零。',
      steps: [
        'induction m with d hd', 'rw [mul_zero]', 'rfl',
        'rw [mul_succ]', 'rw [hd]', 'rw [add_zero]', 'rfl',
      ],
    },
    {
      name: 'succ_mul', title: '后继数作左因数', vars: 'a b', goal: 'succ a * b = a * b + b',
      intro: '左因数从 a 增加到 succ a，就多了一份 b。试着用乘法的递归规则证明这件事。',
      idea: '后继分支的两边都能用 mul_succ 展开。用归纳假设后，检查末尾两个加数的顺序。',
      conclusion: 'succ_mul 处理左因数是后继的情形，mul_succ 处理右因数是后继的情形。',
      steps: [
        'induction b with d hd', 'rw [mul_zero]', 'rw [mul_zero]', 'rw [add_zero]', 'rfl',
        'rw [mul_succ]', 'rw [mul_succ]', 'rw [hd]', 'rw [add_succ]', 'rw [add_succ]',
        'rw [add_right_comm]', 'rfl',
      ],
    },
    {
      name: 'mul_comm', title: '乘法交换律', vars: 'a b', goal: 'a * b = b * a',
      intro: '把两个因数交换位置，乘积不变。怎样把已经证明的两条后继乘法规则用在这个等式上？',
      idea: '对 b 归纳。在后继分支里寻找 a * d 和 d * a，它们由归纳假设联系起来。',
      conclusion: '有了 mul_comm，就可以交换两个因数，再使用原本只适用于另一侧的规则。',
      steps: [
        'induction b with d hd', 'rw [zero_mul]', 'rw [mul_zero]', 'rfl',
        'rw [succ_mul]', 'rw [← hd]', 'rw [mul_succ]', 'rfl',
      ],
    },
    {
      name: 'one_mul', title: '一乘任意自然数', vars: 'm', goal: '1 * m = m',
      intro: '你已证明 m * 1 = m。这次 1 在乘号左边，能否直接利用已知结果？',
      idea: '想一想用哪条定理交换 1 和 m。',
      conclusion: '先交换因数就能使用 mul_one，从而得到 one_mul。',
      steps: ['rw [mul_comm]', 'rw [mul_one]', 'rfl'],
      alternatives: ['exact (mul_comm 1 m).trans (mul_one m)'],
    },
    {
      name: 'two_mul', title: '二倍与两个数相加', vars: 'm', goal: '2 * m = m + m',
      intro: '2 * m 表示两份 m。把 2 写成后继，看看乘法规则怎样把这两份分开。',
      idea: '用 succ_mul 展开左因数后，式子里会出现 1 * m。',
      conclusion: 'two_mul 把 2 * m 改写成 m + m。',
      steps: ['rw [two_eq_succ_one]', 'rw [succ_mul]', 'rw [one_mul]', 'rfl'],
    },
    {
      name: 'mul_add', title: '乘法对加法的左分配律', vars: 'a b c', goal: 'a * (b + c) = a * b + a * c',
      intro: 'a 乘以 b 和 c 的和，等于分别乘以 b、c 再相加。这次要从递归定义证明这个等式。',
      idea: '在后继分支先展开 b + succ d，再展开乘积。用过归纳假设后，比较括号的位置。',
      conclusion: 'mul_add 可以把 a * (b + c) 展开成 a * b + a * c。',
      steps: [
        'induction c with d hd', 'rw [add_zero]', 'rw [mul_zero]', 'rw [add_zero]', 'rfl',
        'rw [add_succ]', 'rw [mul_succ]', 'rw [hd]', 'rw [mul_succ]', 'rw [add_assoc]', 'rfl',
      ],
    },
    {
      name: 'add_mul', title: '乘法对加法的右分配律', vars: 'a b c', goal: '(a + b) * c = a * c + b * c',
      intro: '上一关的和在右因数中，这次它在左因数中。乘法交换律能把这两个问题联系起来。',
      idea: '把和移到乘号右边，使用 mul_add 后再比较每个乘积的因数顺序。',
      conclusion: 'add_mul 用于 (a + b) * c，mul_add 用于 c * (a + b)。',
      steps: ['rw [mul_comm]', 'rw [mul_add]', 'rw [mul_comm c]', 'rw [mul_comm c]', 'rfl'],
      alternatives: ['rw [mul_comm, mul_add, mul_comm c a, mul_comm c b]\nrfl'],
    },
    {
      name: 'mul_assoc', title: '乘法结合律', vars: 'a b c', goal: '(a * b) * c = a * (b * c)',
      intro: '三个数相乘，先乘哪两个会影响结果吗？留意加法的分配律在归纳步骤中起什么作用。',
      idea: '对 c 归纳。后继分支中的 a * (b * d + b) 是使用分配律的位置。',
      conclusion: '从乘零和乘后继两条规则出发，我们已经证明了乘法的交换律、分配律和结合律。',
      steps: [
        'induction c with d hd', 'rw [mul_zero]', 'rw [mul_zero]', 'rw [mul_zero]', 'rfl',
        'rw [mul_succ]', 'rw [mul_succ]', 'rw [hd]', 'rw [mul_add]', 'rfl',
      ],
    },
  ],
});

export const multiplicationLevels = course.levels;
export const multiplicationFacts = course.facts;
