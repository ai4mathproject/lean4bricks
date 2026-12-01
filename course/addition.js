import { createWorld } from './world.js';

const addition = createWorld({
  id: 'addition',
  title: '自然数 · 加法世界',
  lessons: [
    {
      name: 'zero_add', title: '零加任意自然数', vars: 'n', goal: '0 + n = n',
      intro: '加法的定义直接给出 n + 0 = n。现在零在左边，等式 0 + n = n 对每个 n 也成立吗？',
      idea: '对 n 归纳会得到两个目标。先处理零，再观察后继分支中的归纳假设 hd。',
      conclusion: 'add_zero 和 zero_add 分别消去右边和左边的零。',
      steps: ['induction n with d hd', 'rw [add_zero]', 'rfl', 'rw [add_succ]', 'rw [hd]', 'rfl'],
    },
    {
      name: 'succ_add', title: '后继数作左加数', vars: 'a b', goal: 'succ a + b = succ (a + b)',
      intro: '加法的定义规定了右加数是后继时怎样计算。这里后继在左边，我们要证明 succ a + b 也是某个和的后继。',
      idea: '按 b 归纳。零分支和后继分支分别对应加法的哪条定义？',
      conclusion: 'add_succ 用于右加数，succ_add 用于左加数。两条规则都能把和写成一个后继。',
      steps: ['induction b with d hd', 'rw [add_zero]', 'rw [add_zero]', 'rfl',
        'rw [add_succ]', 'rw [add_succ]', 'rw [hd]', 'rfl'],
    },
    {
      name: 'add_comm', title: '加法交换律', vars: 'a b', goal: 'a + b = b + a',
      intro: '交换两个加数，和会改变吗？这次要证明任意自然数 a、b 都满足 a + b = b + a。',
      idea: '在 b 的零分支，等号一边需要 add_zero，另一边需要 zero_add。',
      conclusion: 'add_comm 允许你交换两个加数。',
      steps: ['induction b with d hd', 'rw [add_zero]', 'rw [zero_add]', 'rfl',
        'rw [add_succ]', 'rw [succ_add]', 'rw [hd]', 'rfl'],
    },
    {
      name: 'add_assoc', title: '加法结合律', vars: 'a b c', goal: 'a + b + c = a + (b + c)',
      intro: '把三个数相加，可以先加前两个，也可以先加后两个。两种写法中，加数的顺序完全相同。',
      idea: '对 c 归纳。在后继分支中用 add_succ 展开两边，直到出现归纳假设里的等式。',
      conclusion: 'add_assoc 改变的是先算哪一对加数，三个加数的顺序不变。',
      steps: ['induction c with d hd', 'rw [add_zero]', 'rw [add_zero]', 'rfl',
        'rw [add_succ]', 'rw [add_succ]', 'rw [hd]', 'rw [add_succ]', 'rfl'],
    },
    {
      name: 'add_right_comm', title: '交换后两个加数', vars: 'a b c', goal: 'a + b + c = a + c + b',
      intro: '怎样保持 a 的位置，只交换 b 和 c？这里可以把加法结合律和交换律配合起来用。',
      idea: '先调整括号，再把 add_comm 用在括号里的两个数上。',
      conclusion: '先用结合律把 b 和 c 括在一起，就能只交换这一对加数。',
      steps: ['rw [add_assoc]', 'rw [add_comm b]', 'rw [add_assoc]', 'rfl'],
    },
  ],
});

export const additionLevels = addition.levels;
export const additionFacts = addition.facts;
