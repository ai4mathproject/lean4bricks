import { createWorld } from './world.js';

const addition = createWorld({
  id: 'addition',
  title: '自然数 · 加法世界',
  lessons: [
    {
      name: 'zero_add', title: '零加一个数', vars: 'n', goal: '0 + n = n',
      intro: '你已经会消去右边的零。现在把零放在左边，试着对 n 做归纳。',
      idea: '归纳产生两道小题。先检查 n = 0，再用归纳假设 hd 处理 succ d。',
      conclusion: '现在零放在加号的哪一边，都可以消去了。',
      steps: ['induction n with d hd', 'rw [add_zero]', 'rfl', 'rw [add_succ]', 'rw [hd]', 'rfl'],
    },
    {
      name: 'succ_add', title: '后继在加号左边', vars: 'a b', goal: 'succ a + b = succ (a + b)',
      intro: '加法的定义可以直接展开右边的后继。怎样把左边的后继移到和的外面？',
      idea: '对加法用来递归的变量 b 做归纳。零情形用 add_zero，后继情形用 add_succ。',
      conclusion: '两个方向的后继加法规则都已建立。',
      steps: ['induction b with d hd', 'rw [add_zero]', 'rw [add_zero]', 'rfl',
        'rw [add_succ]', 'rw [add_succ]', 'rw [hd]', 'rfl'],
    },
    {
      name: 'add_comm', title: '加法交换律', vars: 'a b', goal: 'a + b = b + a',
      intro: '证明交换两个加数以后，和始终相同。',
      idea: '对 b 归纳。基础情形中，等号两边的零分别位于加号两侧。',
      conclusion: '加法交换律 add_comm 可以在后续关卡中作为改写规则使用。',
      steps: ['induction b with d hd', 'rw [add_zero]', 'rw [zero_add]', 'rfl',
        'rw [add_succ]', 'rw [succ_add]', 'rw [hd]', 'rfl'],
    },
    {
      name: 'add_assoc', title: '加法结合律', vars: 'a b c', goal: 'a + b + c = a + (b + c)',
      intro: '三个数保持原来的顺序，只移动括号。证明这不会改变和。',
      idea: '对最后一个加数 c 归纳。把 succ 推到括号外，才能看到归纳假设里的式子。',
      conclusion: '现在可以用 add_assoc 改变三个加数的括号位置。',
      steps: ['induction c with d hd', 'rw [add_zero]', 'rw [add_zero]', 'rfl',
        'rw [add_succ]', 'rw [add_succ]', 'rw [hd]', 'rw [add_succ]', 'rfl'],
    },
    {
      name: 'add_right_comm', title: '交换后两个加数', vars: 'a b c', goal: 'a + b + c = a + c + b',
      intro: '利用前面两关证明的定理，让 a 原地不动，交换 b 和 c。',
      idea: '先用结合律把 b 和 c 放在同一对括号里，再指定 add_comm 的第一个参数为 b。',
      conclusion: '你已经完成整个加法世界。接下来用加法积木为乘法建立规则。',
      steps: ['rw [add_assoc]', 'rw [add_comm b]', 'rw [add_assoc]', 'rfl'],
    },
  ],
});

export const additionLevels = addition.levels;
export const additionFacts = addition.facts;
