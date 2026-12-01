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
      intro: '自然数幂按指数递归定义。指数为零时，定义给出的值是 1。底数取 0 时也遵守这个约定。', idea: '读一读 pow_zero。它对底数有什么限制？', next: '在可用定理中找到 pow_zero，比较它的左边和当前目标。',
      steps: ['rw [pow_zero]','rfl'], conclusion: '在本课程的自然数幂运算中，0 ^ 0 = 1。' },
    { file: 'L02zero_pow_succ', name: 'zero_pow_succ', title: '零的正整数次幂', bindings: ['m : ℕ'], goal: '(0 : ℕ) ^ (succ m) = 0',
      intro: '指数 succ m 至少为 1。因此把 0 的这个幂展开后，最后一次乘法一定有一个零因数。', idea: '用 pow_succ 展开一次，留意乘号右边的因数。', next: '找一条乘法定理，化简右因数为零的乘积。',
      steps: ['rw [pow_succ]','rw [mul_zero]','rfl'], conclusion: '底数是 0、指数大于 0 时，幂的值是 0。' },
    { file: 'L03pow_one', name: 'pow_one', title: '一个数的一次幂', bindings: ['a : ℕ'], goal: 'a ^ 1 = a',
      intro: '一次幂怎样从幂的递归定义得到？关键在于把指数 1 写成零的后继。', idea: '把 1 写成零的后继后，剩下的幂的指数是多少？', next: '展开一次后继次幂，再查找式子里的零次幂。',
      steps: ['rw [one_eq_succ_zero]','rw [pow_succ]','rw [pow_zero]','rw [one_mul]','rfl'], conclusion: 'pow_one 把 a ^ 1 化简为 a。' },
    { file: 'L04one_pow', name: 'one_pow', title: '一的自然数次幂', bindings: ['m : ℕ'], goal: '(1 : ℕ) ^ m = 1',
      intro: '固定底数为 1。无论指数 m 取哪个自然数，结果都还是 1 吗？', idea: '按指数 m 归纳。展开后继次幂，看看新出现的因数是什么。', next: '分别检查 pow_zero 和 pow_succ 与哪一个分支的目标匹配。',
      steps: ['induction m with d hd','rw [pow_zero]','rfl','rw [pow_succ]','rw [hd]','rw [mul_one]','rfl'], conclusion: '从零次幂开始，每增加一次指数只会多乘一个 1，所以 1 ^ m 总等于 1。' },
    { file: 'L05pow_two', name: 'pow_two', title: '平方', bindings: ['a : ℕ'], goal: 'a ^ 2 = a * a',
      intro: '平方是一个数与自身的乘积。试着从刚证明的一次幂公式得到这个结果。', idea: '用后继次幂规则展开一次，式子里就会出现一次幂。', next: '先处理指数 2，再看哪条规则能展开这个幂。',
      steps: ['rw [two_eq_succ_one]','rw [pow_succ]','rw [pow_one]','rfl'], conclusion: 'pow_two 给出了平方的乘法写法 a * a。' },
    { file: 'L06pow_add', name: 'pow_add', title: '同底数幂相乘', bindings: ['a m n : ℕ'], goal: 'a ^ (m + n) = a ^ m * a ^ n',
      intro: '把 m + n 个相同的因数分成两组，一组有 m 个，另一组有 n 个。这样分组会得到怎样的幂乘积？', idea: '按 n 归纳。先展开 m + succ d，把两边都写成含有较小指数 d 的式子。', next: '在后继分支用归纳假设改写后，还需要比较乘法的括号位置。',
      steps: ['induction n with d hd','rw [add_zero]','rw [pow_zero]','rw [mul_one]','rfl','rw [add_succ]','rw [pow_succ]','rw [pow_succ]','rw [hd]','rw [mul_assoc]','rfl'], conclusion: 'pow_add 把指数为和的幂写成两个同底数幂的乘积。' },
    { file: 'L07mul_pow', name: 'mul_pow', title: '积的乘方', bindings: ['a b n : ℕ'], goal: '(a * b) ^ n = a ^ n * b ^ n',
      intro: '把乘积 a * b 连乘 n 次，能否把所有的 a 放在一起，所有的 b 放在一起？', idea: '对 n 归纳。展开后继次幂并代入归纳假设后，比较两边四个因数的顺序。', next: '先用结合律移动括号，再指定要用交换律交换的两个因数。',
      steps: ['induction n with d hd','rw [pow_zero]','rw [pow_zero]','rw [pow_zero]','rw [mul_one]','rfl','rw [pow_succ]','rw [pow_succ]','rw [pow_succ]','rw [hd]','repeat rw [mul_assoc]','rw [mul_comm a (_ * b)]','rw [mul_assoc]','rw [mul_comm b a]','rfl'], conclusion: '积的 n 次幂等于两个因数各自的 n 次幂相乘。' },
    { file: 'L08pow_pow', name: 'pow_pow', title: '幂的幂', bindings: ['a m n : ℕ'], goal: '(a ^ m) ^ n = a ^ (m * n)',
      intro: 'a ^ m 含有 m 个因数 a。把这一整组再乘方 n 次，一共有多少个因数 a？', idea: '按 n 归纳。在后继分支中，把 m * succ d 写成一个和，看看 pow_add 能用在哪里。', next: '先用 pow_succ 展开外层的幂，再找可以代入归纳假设的部分。',
      steps: ['induction n with d hd','rw [mul_zero]','rw [pow_zero]','rw [pow_zero]','rfl','rw [pow_succ]','rw [hd]','rw [mul_succ]','rw [pow_add]','rfl'], conclusion: '幂的幂等于底数不变、指数相乘所得的幂。' },
    { file: 'L09add_sq', name: 'add_sq', title: '两数和的平方', bindings: ['a b : ℕ'], goal: '(a + b) ^ 2 = a ^ 2 + b ^ 2 + 2 * a * b',
      intro: '展开 (a + b) 的平方时，会出现两个混合乘积。哪条定理说明它们可以合并为同一项的两倍？', idea: '先展开平方，再使用分配律。找到 a * b 和 b * a，看看它们与右边的 2 * a * b 有什么关系。', next: 'pow_two 可以展开平方，mul_add 与 add_mul 可以展开乘积。最后留意相同的乘积出现了几次。',
      steps: ['rw [pow_two]','rw [pow_two]','rw [pow_two]','rw [add_right_comm]','rw [mul_add]','rw [add_mul]','rw [add_mul]','rw [two_mul]','rw [add_mul]','rw [mul_comm b a]','rw [← add_assoc]','rw [← add_assoc]','rfl'], conclusion: '完全平方公式中的 2 * a * b 来自 a * b 和 b * a 两项。' },
    { file: 'L10FLT', sourceTitle: "Fermat's Last Theorem", title: '费马大定理（剧情彩蛋）', bindings: ['a b c n : ℕ'], goal: fermat,
      intro: '这里的三个底数都是正整数，指数至少是 3。费马大定理说，前两个幂的和不可能等于第三个幂。原作在这里安排了一个剧情彩蛋。',
      idea: '先读懂底数和指数的限制，再看看目标里的 ≠ 表示什么。', next: '要查看原作的结局，可使用「剧情彩蛋」积木或输入 xyzzy。',
      steps: ['xyzzy'], storyAxiom: 'NNGStory.xyzzyAxiom',
      setup: 'namespace NNGStory\naxiom xyzzyAxiom (a b c n : ℕ) : ' + fermat + '\nend NNGStory\n'
        + 'macro "xyzzy" : tactic => `(tactic| exact NNGStory.xyzzyAxiom _ _ _ _)',
      conclusion: '你读完了费马大定理的陈述。xyzzy 调用了本关为剧情设置的假设，记录的是彩蛋完成。' },
  ],
});
export const powerLevels = power.levels;
export const powerFacts = powerDefinition + '\n\n' + power.facts;
