import { multiplicationFacts } from '../multiplication.js';
import { makePrelude } from '../core.js';
import { gameInduction } from '../world.js';
import { buildLessons } from './lesson.js';

export const powerDefinition = [
  'def MyNat.pow (a : ℕ) : ℕ → ℕ',
  '  | .zero => 1',
  '  | .succ n => MyNat.pow a n * a',
  'instance : Pow ℕ ℕ := ⟨MyNat.pow⟩',
  'macro_rules | `($a ^ $b) => `(HPow.hPow ($a : MyNat) ($b : MyNat))',
  'theorem pow_zero (a : ℕ) : a ^ 0 = 1 := Eq.refl _',
  'theorem pow_succ (a n : ℕ) : a ^ (succ n) = a ^ n * a := Eq.refl _',
].join('\n');

const fermat = '(a + 1) ^ (n + 3) + (b + 1) ^ (n + 3) ≠ (c + 1) ^ (n + 3)';
const power = buildLessons({
  prefix: 'power', world: '自然数 · 幂世界',
  initial: [makePrelude(), gameInduction, multiplicationFacts, powerDefinition].join('\n\n'),
  available: ['rfl','rw [pow_zero]','rw [pow_succ]','rw [mul_one]','rw [mul_zero]','rw [mul_assoc]'],
  lessons: [
    { file: 'L01zero_pow_zero', name: 'zero_pow_zero', title: '零的零次幂', goal: '(0 : ℕ) ^ 0 = 1',
      intro: '这里幂运算由递归定义。指数为零时，空乘积的值就是 1，包括底数为零的情形。', idea: '先看指数。pow_zero 对任意底数都适用。', next: '选择「改写」中的 [pow_zero]，观察等号的两侧。',
      steps: ['rw [pow_zero]','rfl'], conclusion: '自然数幂的零指数规则对底数 0 同样成立。' },
    { file: 'L02zero_pow_succ', name: 'zero_pow_succ', title: '零的正整数次幂', bindings: ['m : ℕ'], goal: '(0 : ℕ) ^ (succ m) = 0',
      intro: '指数是后继，所以这个乘积中至少有一个零。', idea: 'pow_succ 把最后一次乘法展开。', next: '展开幂后，使用乘法世界的右乘零规则。',
      steps: ['rw [pow_succ]','rw [mul_zero]','rfl'], conclusion: '零的每一个正整数次幂都是零。' },
    { file: 'L03pow_one', name: 'pow_one', title: '一次幂', bindings: ['a : ℕ'], goal: 'a ^ 1 = a',
      intro: '证明一次幂等于底数。先让指数符合幂的递归规则。', idea: '把 1 写成零的后继，展开后会遇到零次幂。', next: '用 one_eq_succ_zero 改写指数，之后依次化简幂和乘法。',
      steps: ['rw [one_eq_succ_zero]','rw [pow_succ]','rw [pow_zero]','rw [one_mul]','rfl'], conclusion: '以后可以直接用 pow_one 化简一次幂。' },
    { file: 'L04one_pow', name: 'one_pow', title: '一的任意次幂', bindings: ['m : ℕ'], goal: '(1 : ℕ) ^ m = 1',
      intro: '现在底数固定为 1；指数 m 任意。', idea: '对 m 归纳。后继分支中，每多乘一个 1，值仍是 1。', next: '先归纳，再分别使用 pow_zero 和 pow_succ。',
      steps: ['induction m with d hd','rw [pow_zero]','rfl','rw [pow_succ]','rw [hd]','rw [mul_one]','rfl'], conclusion: '底数为一时，任意指数都得到一。' },
    { file: 'L05pow_two', name: 'pow_two', title: '平方', bindings: ['a : ℕ'], goal: 'a ^ 2 = a * a',
      intro: '把平方写成熟悉的两个相同因数的乘积。', idea: '2 是 1 的后继，一次展开后就能用前面证明的一次幂。', next: '用 two_eq_succ_one 改写 2，然后展开一次 pow_succ。',
      steps: ['rw [two_eq_succ_one]','rw [pow_succ]','rw [pow_one]','rfl'], conclusion: '平方可以用 pow_two 换成乘法。' },
    { file: 'L06pow_add', name: 'pow_add', title: '指数相加', bindings: ['a m n : ℕ'], goal: 'a ^ (m + n) = a ^ m * a ^ n',
      intro: '把一个长乘积分成两段，指数相加对应两个幂相乘。', idea: '对 n 归纳。后继时先展开 m + succ d，再展开两处后继次幂。', next: '归纳假设替换掉旧指数的和。最后留意乘法括号。',
      steps: ['induction n with d hd','rw [add_zero]','rw [pow_zero]','rw [mul_one]','rfl','rw [add_succ]','rw [pow_succ]','rw [pow_succ]','rw [hd]','rw [mul_assoc]','rfl'], conclusion: '以后可以用 pow_add 拆开指数中的和。' },
    { file: 'L07mul_pow', name: 'mul_pow', title: '乘积的幂', bindings: ['a b n : ℕ'], goal: '(a * b) ^ n = a ^ n * b ^ n',
      intro: '每一对 a、b 都分别贡献一个因数，试着把它们整理成两组。', idea: '对指数归纳，后继时用归纳假设展开旧幂，再用结合律和交换律整理四个因数。', next: '反复向右结合后，指定 mul_comm 的参数，只交换需要移动的因数。',
      steps: ['induction n with d hd','rw [pow_zero]','rw [pow_zero]','rw [pow_zero]','rw [mul_one]','rfl','rw [pow_succ]','rw [pow_succ]','rw [pow_succ]','rw [hd]','repeat rw [mul_assoc]','rw [mul_comm a (_ * b)]','rw [mul_assoc]','rw [mul_comm b a]','rfl'], conclusion: '积的 n 次幂等于每个因数的 n 次幂的积。' },
    { file: 'L08pow_pow', name: 'pow_pow', title: '幂的幂', bindings: ['a m n : ℕ'], goal: '(a ^ m) ^ n = a ^ (m * n)',
      intro: '把一组含 m 个因数的乘积重复 n 次。目标里的总数为什么是 m * n？', idea: '对 n 归纳。把 m * succ d 拆成 m * d + m，就能在右边使用 pow_add。', next: '后继分支先展开左边的一次幂，再使用归纳假设。',
      steps: ['induction n with d hd','rw [mul_zero]','rw [pow_zero]','rw [pow_zero]','rfl','rw [pow_succ]','rw [hd]','rw [mul_succ]','rw [pow_add]','rfl'], conclusion: '连续取幂对应指数相乘。' },
    { file: 'L09add_sq', name: 'add_sq', title: '两数和的平方', bindings: ['a b : ℕ'], goal: '(a + b) ^ 2 = a ^ 2 + b ^ 2 + 2 * a * b',
      intro: '不用多项式自动化，从已经解锁的加法、乘法和幂定理推出平方展开公式。', idea: '先把三个平方都展开。分配乘法后会出现两个交叉项，把它们与 2 * a * b 对齐。', next: 'pow_two 展开平方，mul_add 和 add_mul 展开乘积。two_mul 能拆开交叉项的系数。',
      steps: ['rw [pow_two]','rw [pow_two]','rw [pow_two]','rw [add_right_comm]','rw [mul_add]','rw [add_mul]','rw [add_mul]','rw [two_mul]','rw [add_mul]','rw [mul_comm b a]','rw [← add_assoc]','rw [← add_assoc]','rfl'], conclusion: '你用基础运算定理推导出了完全平方公式。' },
    { file: 'L10FLT', sourceTitle: "Fermat's Last Theorem", title: '费马大定理 · 主线彩蛋', bindings: ['a b c n : ℕ'], goal: fermat,
      intro: 'a + 1、b + 1、c + 1 都是正数，n + 3 至少是三。这正是费马大定理的陈述。原作在这里送给玩家一个通往结局的魔法词 xyzzy。',
      idea: '写出严谨的数学命题，与给出它的严格证明，是两件不同的事。这一关保留原作的结局彩蛋。', next: '使用「读完主线 · 彩蛋」或输入 xyzzy 查看结局。该操作只记录彩蛋完成。',
      steps: ['xyzzy'], storyAxiom: 'NNGStory.xyzzyAxiom',
      setup: 'namespace NNGStory\naxiom xyzzyAxiom (a b c n : ℕ) : ' + fermat + '\nend NNGStory\n'
        + 'macro "xyzzy" : tactic => `(tactic| exact NNGStory.xyzzyAxiom _ _ _ _)',
      conclusion: '自然数主线结局已解锁。xyzzy 引用了一条只在本关存在的费马命题假设，不能据此宣称证明了费马大定理。' },
  ],
});
export const powerLevels = power.levels;
export const powerFacts = powerDefinition + '\n\n' + power.facts;
