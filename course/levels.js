// Chinese adaptation of the NNG4 Tutorial World.
// Source credits, original files, and the adaptation notes are in CREDITS.md.
import { firstRewriteReading } from './first-rewrite.js';
import { withStudyQuestion } from './nng-study.js';
import { additionLevels } from './addition.js';
import { multiplicationLevels } from './multiplication.js';
import { middleLevels } from './nng-middle/index.js';
import { lateLevels } from './nng-late/index.js';
import { logicLevels } from './logic/index.js';
import { arithmetic, numbers, arithmeticPrelude, countingPrelude, makePrelude, reflexivity, rewrite } from './core.js';

const one = { value: 'one_eq_succ_zero', label: '1 = succ 0' };
const two = { value: 'two_eq_succ_one', label: '2 = succ 1' };
const three = { value: 'three_eq_succ_two', label: '3 = succ 2' };
const four = { value: 'four_eq_succ_three', label: '4 = succ 3' };
const zeroAddend = { value: 'add_zero', label: 'a + 0 = a' };
const successorAddend = { value: 'add_succ', label: 'a + succ b = succ (a + b)' };
const backwards = [
  { value: '← one_eq_succ_zero', label: one.label },
  { value: '← two_eq_succ_one', label: two.label },
  { value: '← three_eq_succ_two', label: three.label },
  { value: '← four_eq_succ_three', label: four.label },
];
const succAsAddition = 'theorem succ_eq_add_one (n : ℕ) : succ n = n + 1 := rfl';

export const tutorialLevels = [
  {
    id: 'tutorial-1',
    world: '自然数 · 教程世界',
    title: '等式的自反性',
    statement: '37 * x + q = 37 * x + q',
    context: ['x q : ℕ'],
    intro: 'x 和 q 都是自然数，题目没有给出它们的值。仔细看看等号两边，你需要知道这两个数是多少吗？',
    conclusion: '无论 x 和 q 取什么值，等号两边写的都是同一个式子。这个性质叫等式的自反性。',
    blocks: [reflexivity],
    hints: [
      { text: '两边都是先用 37 乘 x，再加 q。', anchor: 'stage', trigger: 'help' },
      { text: '两边完全相同时，可以选「自反」积木，或在代码中写 rfl。', anchor: 'toolbox', trigger: 'help' },
      { text: '比较等号两边的运算和字母。它们完全相同时，再用 rfl 收尾。', anchor: 'stage', trigger: 'error' },
    ],
    prelude: arithmeticPrelude,
    theoremHeader: 'theorem brickChallenge (x q : ℕ) : 37 * x + q = 37 * x + q := by',
    fixtures: { valid: ['rfl', 'exact Eq.refl _'], invalid: ['exact x', 'skip'] },
  },
  {
    id: 'tutorial-2',
    world: '自然数 · 教程世界',
    title: '用等式改写',
    statement: '2 * y = 2 * (x + 7)',
    context: ['x y : ℕ', 'h : y = x + 7'],
    teachingIntro: firstRewriteReading,
    nativeRewrite: true,
    completedDraftUpdates: {'rw [h]\nrfl':'rw [h]'},
    intro: 'h 是已知等式 y = x + 7 的名字。它告诉你，同一个式子里的 y 可以换成 x + 7。',
    conclusion: '用 h 改写后，等号两边完全相同。这一关的 rw 会自动完成证明。',
    blocks: [reflexivity, rewrite([{ value: 'h', label: 'h · y = x + 7' }])],
    hints: [
      { text: '目标左边含有 y。找一条左边正好是 y 的已知等式。', anchor: 'stage', trigger: 'help' },
      { text: '在「改写」积木中选 h，对应的代码是 rw [h]。', anchor: 'toolbox', trigger: 'help' },
      { text: '看一看要替换的是 y 还是 x + 7，再决定使用 h 的方向。', anchor: 'workspace', trigger: 'error' },
    ],
    prelude: [numbers, arithmetic].join('\n\n'),
    theoremHeader: 'theorem brickChallenge (x y : ℕ) (h : y = x + 7) : 2 * y = 2 * (x + 7) := by',
    fixtures: {
      valid: ['rw [h]', 'exact congrArg (fun n : ℕ => 2 * n) h'],
      invalid: ['rfl', 'skip', 'exact h'],
    },
  },
  {
    id: 'tutorial-3',
    world: '自然数 · 教程世界',
    title: '零、后继和数字',
    statement: '2 = succ (succ 0)',
    context: ['succ : ℕ → ℕ'],
    intro: 'succ n 表示自然数 n 的下一个数，读作 n 的后继。这一关要把 2 写成从 0 连取两次后继的形式。',
    conclusion: '先把 2 写成 succ 1，再把其中的 1 写成 succ 0，就得到了 succ (succ 0)。',
    blocks: [
      reflexivity,
      rewrite([two, one, three, four]),
    ],
    hints: [
      { text: '从目标左边的 2 出发，哪条已知等式的左边正好是 2？', anchor: 'stage', trigger: 'help' },
      { text: '用 2 = succ 1 改写一次。现在 succ 里面是哪一个数？', anchor: 'toolbox', trigger: 'help' },
      { text: '把里面的 1 写成 succ 0，再比较等号两边。', anchor: 'workspace', trigger: 'help' },
      { text: '若 Lean 找不到要改写的式子，看看这条等式的左边是否还在当前目标里。', anchor: 'workspace', trigger: 'error' },
    ],
    prelude: countingPrelude,
    theoremHeader: 'theorem brickChallenge : (2 : ℕ) = succ (succ 0) := by',
    fixtures: {
      valid: [
        'rw [two_eq_succ_one]\nrw [one_eq_succ_zero]\nrfl',
        'rw [two_eq_succ_one, one_eq_succ_zero]\nrfl',
        'exact two_eq_succ_one.trans (congrArg succ one_eq_succ_zero)',
      ],
      invalid: ['rfl', 'rw [three_eq_succ_two]', 'rw [two_eq_succ_one]\nrfl'],
    },
  },
  {
    id: 'tutorial-4',
    world: '自然数 · 教程世界',
    title: '反向使用等式',
    statement: '2 = succ (succ 0)',
    context: ['succ : ℕ → ℕ'],
    intro: '还是上一关的等式。这次从目标右边开始，把后继写成数字。规则名前的 ← 表示反向使用这条等式。',
    conclusion: '同一条等式可以展开数字，也可以把后继写回数字。使用前先看要替换的是哪一边。',
    blocks: [reflexivity, rewrite([...backwards, two, one, three, four])],
    hints: [
      { text: '先找一条右边正好是 succ 0 的等式。', anchor: 'stage', trigger: 'help' },
      { text: '反向使用规则时，Lean 在目标里寻找这条等式的右边。', anchor: 'toolbox', trigger: 'help' },
      { text: '把所选等式的两边与目标中的式子对照，再决定要不要加 ←。', anchor: 'workspace', trigger: 'error' },
    ],
    prelude: countingPrelude,
    theoremHeader: 'theorem brickChallenge : (2 : ℕ) = succ (succ 0) := by',
    fixtures: {
      valid: ['rw [← one_eq_succ_zero]\nrw [← two_eq_succ_one]\nrfl', 'rw [two_eq_succ_one, one_eq_succ_zero]\nrfl'],
      invalid: ['rfl', 'rw [← one_eq_succ_zero]\nrfl'],
    },
  },
  {
    id: 'tutorial-5',
    world: '自然数 · 教程世界',
    title: '加上零',
    statement: 'a + (b + 0) + (c + 0) = a + b + c',
    context: ['a b c : ℕ', 'add_zero n : n + 0 = n'],
    intro: '目标左边有两处「加零」。add_zero 说的是任意自然数加零都等于它自己，所以它可以用在不同的加数上。',
    conclusion: '这两次用的是同一条定理，第一次和第二次匹配到了不同的数。',
    blocks: [reflexivity, rewrite([zeroAddend])],
    hints: [
      { text: '从左边读目标，先遇到的是 b + 0。', anchor: 'stage', trigger: 'help' },
      { text: '用一次 add_zero 后，看看还剩哪一处加零。', anchor: 'workspace', trigger: 'help' },
      { text: '一次改写会先确定 n 的值。用在 b 上之后，还需要处理 c + 0。', anchor: 'workspace', trigger: 'error' },
    ],
    prelude: makePrelude(),
    theoremHeader: 'theorem brickChallenge (a b c : ℕ) : a + (b + 0) + (c + 0) = a + b + c := by',
    fixtures: {
      valid: ['rw [add_zero]\nrw [add_zero]\nrfl', 'rw [add_zero c, add_zero b]\nrfl'],
      invalid: ['rfl', 'rw [add_zero]\nrfl'],
    },
  },
  {
    id: 'tutorial-6',
    world: '自然数 · 教程世界',
    title: '指定改写的对象',
    statement: 'a + (b + 0) + (c + 0) = a + b + c',
    context: ['a b c : ℕ', 'add_zero n : n + 0 = n'],
    intro: '上一关可以先改写 b + 0。这次试试先改写 c + 0。既可以指定定理的参数，也可以从匹配列表中选位置。',
    conclusion: 'add_zero c 表示 c + 0 = c。若目标中同一个式子出现多次，还可以单独指定其中一次。',
    blocks: [reflexivity, rewrite([
      { value: 'add_zero c', label: 'c + 0 → c' },
      { value: 'add_zero b', label: 'b + 0 → b' },
      { value: 'add_zero a', label: 'a + 0 → a' },
      zeroAddend,
    ])],
    hints: [
      { text: '在匹配列表中找 c + 0 → c，也可以在代码里给 add_zero 传入 c。', anchor: 'toolbox', trigger: 'help' },
      { text: '改写 c + 0 后，比较两边，找出剩下的差别。', anchor: 'workspace', trigger: 'help' },
      { text: '目标中出现了 b + 0 和 c + 0。核对你指定的加数是否与要改写的位置一致。', anchor: 'stage', trigger: 'error' },
    ],
    prelude: makePrelude(),
    theoremHeader: 'theorem brickChallenge (a b c : ℕ) : a + (b + 0) + (c + 0) = a + b + c := by',
    fixtures: {
      valid: ['rw [add_zero c]\nrw [add_zero b]\nrfl', 'rw [add_zero b, add_zero c]\nrfl'],
      invalid: ['rw [add_zero a]', 'rw [add_zero c]\nrfl'],
    },
  },
  {
    id: 'tutorial-7',
    world: '自然数 · 教程世界',
    title: '后继就是加一',
    statement: 'succ n = n + 1',
    context: ['n : ℕ', 'add_succ a b : a + succ b = succ (a + b)'],
    intro: 'succ n 和 n + 1 是同一个数。这一关从加法的定义出发，证明这两种写法相等。',
    conclusion: '1 是 0 的后继，所以 n + 1 等于 succ (n + 0)，也就是 succ n。',
    blocks: [reflexivity, rewrite([one, successorAddend, zeroAddend])],
    hints: [
      { text: '先把右加数 1 写成 succ 0，看看哪条加法规则适用。', anchor: 'stage', trigger: 'help' },
      { text: '用 add_succ 展开加法后，看看 succ 里面的加法能否化简。', anchor: 'toolbox', trigger: 'help' },
      { text: 'add_succ 寻找形如 a + succ b 的式子。当前右加数已经写成后继了吗？', anchor: 'workspace', trigger: 'error' },
    ],
    prelude: makePrelude(),
    theoremHeader: 'theorem brickChallenge (n : ℕ) : succ n = n + 1 := by',
    fixtures: {
      valid: ['rw [one_eq_succ_zero]\nrw [add_succ]\nrw [add_zero]\nrfl', 'rw [one_eq_succ_zero, add_succ, add_zero]\nrfl'],
      invalid: ['rfl', 'rw [one_eq_succ_zero]\nrfl'],
    },
  },
  {
    id: 'tutorial-8',
    world: '自然数 · 教程世界',
    title: '证明 2 + 2 = 4',
    statement: '2 + 2 = 4',
    context: ['add_zero n : n + 0 = n', 'add_succ a b : a + succ b = succ (a + b)'],
    intro: '现在可以用加法的递归规则解释为什么 2 + 2 = 4。左边有两个 2，先想想加法的定义需要展开哪一个。',
    conclusion: '用零、后继和加法的定义就算出了 2 + 2。接下来会用归纳法证明对任意自然数都成立的等式。',
    blocks: [
      reflexivity,
      { id: 'rewrite-second-two', label: '改写指定位置', code: 'nth_rewrite 2 [two_eq_succ_one]' },
      rewrite([successorAddend, zeroAddend, one, two, three, four, ...backwards]),
    ],
    hints: [
      { text: '选「改写指定位置」积木。这一关预设改写第 2 处。', anchor: 'toolbox', trigger: 'help' },
      { text: '右加数写成后继后，使用 add_succ，看看里面又出现了哪道加法。', anchor: 'workspace', trigger: 'help' },
      { text: '把两边都写成后继的形式，再比较里面的数。', anchor: 'stage', trigger: 'help' },
      { text: '如果左边还含有加法，看一看右加数能否写成零或后继。', anchor: 'stage', trigger: 'error' },
    ],
    prelude: makePrelude(succAsAddition),
    theoremHeader: 'theorem brickChallenge : (2 : ℕ) + 2 = 4 := by',
    fixtures: {
      valid: [
        'nth_rewrite 2 [two_eq_succ_one]\nrw [add_succ]\nrw [one_eq_succ_zero]\nrw [add_succ]\nrw [add_zero]\nrw [four_eq_succ_three]\nrw [three_eq_succ_two]\nrfl',
        'nth_rewrite 2 [two_eq_succ_one]\nrw [add_succ, one_eq_succ_zero, add_succ, add_zero, ← three_eq_succ_two, ← four_eq_succ_three]\nrfl',
      ],
      invalid: ['rfl', 'nth_rewrite 2 [two_eq_succ_one]\nrfl'],
    },
  },
];

export const levels = [...tutorialLevels, ...additionLevels, ...multiplicationLevels, ...middleLevels, ...lateLevels, ...logicLevels].map(withStudyQuestion);
