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
    intro: 'x 和 q 可以取任意自然数。看一眼等号两侧，你需要知道它们具体是多少吗？',
    conclusion: '无论 x 和 q 取什么值，同一个式子总是等于它自己。',
    blocks: [reflexivity],
    hints: [
      { text: '从等号向两边读。两边都是 37 乘以 x，再加上 q。', anchor: 'stage', trigger: 'help' },
      { text: '把「自反」放进证明区。它对应 Lean 的 rfl。', anchor: 'toolbox', trigger: 'help' },
      { text: '再看两边是否已经完全一样。用一步 rfl 就能收尾。', anchor: 'stage', trigger: 'error' },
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
    intro: '已知 y 等于 x + 7。这条等式在 Lean 里叫 h，你可以用它替换目标中的 y。',
    conclusion: '你刚把已知等式用在了更大的式子里。改写后两边相同，rw 已经完成证明。',
    blocks: [reflexivity, rewrite([{ value: 'h', label: 'h · y = x + 7' }])],
    hints: [
      { text: '先找可用的等式。条件 h 的左边是 y，目标的左边也出现了 y。', anchor: 'stage', trigger: 'help' },
      { text: '选择「改写」和参数 h，就会生成 rw [h]。', anchor: 'toolbox', trigger: 'help' },
      { text: '比较 h 左侧的 y 和目标里要替换的部分，然后用 rw [h]。', anchor: 'workspace', trigger: 'error' },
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
    title: '数与后继',
    statement: '2 = succ (succ 0)',
    context: ['succ : ℕ → ℕ'],
    intro: '从 0 往后数两次会到哪里？succ n 表示 n 的下一个数。用关于 1、2、3、4 的等式，把数字写成后继。',
    conclusion: '2 是 1 的后继，1 又是 0 的后继。把两次改写接起来，就得到了目标里的两个 succ。',
    blocks: [
      reflexivity,
      rewrite([two, one, three, four]),
    ],
    hints: [
      { text: '从目标左边的 2 出发，哪条已知等式的左边正好是 2？', anchor: 'stage', trigger: 'help' },
      { text: '第一次用 2 = succ 1 改写。再看 succ 里面还剩哪个数字。', anchor: 'toolbox', trigger: 'help' },
      { text: '用 1 = succ 0 改写剩下的 1。检查两边，再决定最后一块。', anchor: 'workspace', trigger: 'help' },
      { text: '每次改写都要找得到相应的数字。先展开 2，再展开 1，最后用自反收尾。', anchor: 'workspace', trigger: 'error' },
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
    title: '倒过来改写',
    statement: '2 = succ (succ 0)',
    context: ['succ : ℕ → ℕ'],
    intro: '再看同一道题。这一次从右边开始，用已知等式把后继缩写成数字。左箭头 ← 会反转改写的方向。',
    conclusion: '一条等式可以往两个方向使用。选择方向时，先看目标中实际出现的是哪一端。',
    blocks: [reflexivity, rewrite([...backwards, two, one, three, four])],
    hints: [
      { text: '盯住右边最里面的 succ 0。哪条等式把它和数字 1 联系起来？', anchor: 'stage', trigger: 'help' },
      { text: '把 succ 0 变成 1，再把 succ 1 变成 2；两次都选择带左箭头的规则。', anchor: 'toolbox', trigger: 'help' },
      { text: '找到想替换的式子，确认它位于所选改写方向的起点。', anchor: 'workspace', trigger: 'error' },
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
    intro: '在左边找出两处「加零」。规则 add_zero 对每个自然数都成立，可以重复使用。',
    conclusion: '同一个定理能用在不同的数上。每次改写后，先看看还剩哪个数带着 0。',
    blocks: [reflexivity, rewrite([zeroAddend])],
    hints: [
      { text: '第一个能匹配 n + 0 的位置是 b + 0。', anchor: 'stage', trigger: 'help' },
      { text: '连续放入两个「改写 add_zero」，再用「自反」收尾。', anchor: 'workspace', trigger: 'help' },
      { text: '一次通用改写会先选定一个 n。另一个加零的式子也需要一次改写。', anchor: 'workspace', trigger: 'error' },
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
    title: '指定改写哪一处',
    statement: 'a + (b + 0) + (c + 0) = a + b + c',
    context: ['a b c : ℕ', 'add_zero n : n + 0 = n'],
    intro: '这次试试先消去 c 后面的 0。把参数 c 填给 add_zero，就能准确指出你要用的等式。',
    conclusion: 'add_zero c 专指 c + 0 = c。给定理填参数，可以控制它在目标的什么位置起作用。',
    blocks: [reflexivity, rewrite([
      { value: 'add_zero c', label: 'c + 0 → c' },
      { value: 'add_zero b', label: 'b + 0 → b' },
      { value: 'add_zero a', label: 'a + 0 → a' },
      zeroAddend,
    ])],
    hints: [
      { text: '要匹配 c + 0，请在「改写」里选择 add_zero c。', anchor: 'toolbox', trigger: 'help' },
      { text: '接下来改写 b + 0，最后检查两边。', anchor: 'workspace', trigger: 'help' },
      { text: 'a + 0 没有在目标里出现。可供定位的两处是 b + 0 和 c + 0。', anchor: 'stage', trigger: 'error' },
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
    title: '加上下一个数',
    statement: 'succ n = n + 1',
    context: ['n : ℕ', 'add_succ a b : a + succ b = succ (a + b)'],
    intro: '后继和「加一」有什么关系？先把 1 写成 succ 0，新规则 add_succ 就有了用武之地。',
    conclusion: '加上 1 等于取后继，因为 n + succ 0 = succ (n + 0)。',
    blocks: [reflexivity, rewrite([one, successorAddend, zeroAddend])],
    hints: [
      { text: '观察等号右侧。把 1 展开，才能看见加法右边的 succ。', anchor: 'stage', trigger: 'help' },
      { text: '先用 add_succ 把后继挪出来，再用 add_zero 处理后继里面的和。', anchor: 'toolbox', trigger: 'help' },
      { text: 'add_succ 要匹配 a + succ b。先检查右侧的 1 是否已经展开。', anchor: 'workspace', trigger: 'error' },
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
    intro: '挑战题。等号左边有两个 2；只展开第二个，就能从加法右边开始一步步计算。你也可以自己找别的证明。',
    conclusion: '你从零、后继和加法规则推出了 2 + 2 = 4。进入加法世界后，将用归纳法处理任意自然数。',
    blocks: [
      reflexivity,
      { id: 'rewrite-second-two', label: '只改写第 2 处', code: 'nth_rewrite 2 [two_eq_succ_one]' },
      rewrite([successorAddend, zeroAddend, one, two, three, four, ...backwards]),
    ],
    hints: [
      { text: '用「只改写第 2 处」把 2 + 2 变成 2 + succ 1。', anchor: 'toolbox', trigger: 'help' },
      { text: '用 add_succ 向前计算，再展开 1。下一次 add_succ 会露出 2 + 0。', anchor: 'workspace', trigger: 'help' },
      { text: '左边最后会变成 succ (succ 2)。试着将右边的 4 展开两次。', anchor: 'stage', trigger: 'help' },
      { text: '先比较等号两边的外层。若左边含有加法，看看右加数能否写成零或后继。', anchor: 'stage', trigger: 'error' },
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
