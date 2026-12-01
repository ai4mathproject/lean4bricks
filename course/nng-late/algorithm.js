import {makePrelude} from '../core.js';
import {gameInduction} from '../world.js';
import {additionFacts} from '../addition.js';
import {buildLessons} from './lesson.js';
import {applyAt} from '../nng-middle/implication.js';

const predecessor = `def pred : ℕ → ℕ
  | .zero => 37
  | .succ n => n

theorem pred_succ (n : ℕ) : pred (succ n) = n := Eq.refl n`;

const zeroTest = `def is_zero : ℕ → Prop
  | .zero => True
  | .succ _ => False

theorem is_zero_succ (n : ℕ) : is_zero (succ n) = False := Eq.refl False
theorem is_zero_zero : is_zero 0 = True := Eq.refl True`;

const contraposition = [
  'macro "contrapose " h:ident : tactic => `(tactic| (revert $h:ident; apply mt; intro $h:ident))',
].join('\n');

// The four cases are exactly the branches of the decision procedure introduced
// by these levels. Each result supplies either an equality proof or its refutation.
const decidable = `def gameDecEq : (a b : ℕ) → Decidable (a = b)
  | .zero, .zero => isTrue rfl
  | .succ a, .zero => isFalse (succ_ne_zero a)
  | .zero, .succ b => isFalse (fun h => succ_ne_zero b h.symm)
  | .succ a, .succ b =>
    match gameDecEq a b with
    | isTrue h => isTrue (congrArg succ h)
    | isFalse h => isFalse (succ_ne_succ a b h)

instance : DecidableEq MyNat := gameDecEq`;

const eight = '(a b c d e f g h : ℕ)';
const permuted = '(d + f) + (h + (a + c)) + (g + e + b) = a + b + c + d + e + f + g + h';
const course = buildLessons('algorithm', '自然数 · 算法世界',
  [makePrelude(), gameInduction, additionFacts].join('\n\n'), [
  {
    file: 'L01add_left_comm',
    conclusion:'这条规则 add_left_comm 可以交换前两个加数，同时保留后面的和。',
    name:'add_left_comm', title:'交换前两个加数', binders:'(a b c : ℕ)', goal:'a + (b + c) = b + (a + c)',
    intro:'要把 a + (b + c) 整理成 b + (a + c)。a 和 b 交换了位置，c 始终留在最后。',
    hint:'先反向使用结合律，把 a 与 b 放进同一对括号，再考虑交换。',
    steps:['rw [← add_assoc]','rw [add_comm a b]','rw [add_assoc]','rfl'],
  },
  {
    file: 'L02add_algo1',
    conclusion:'先统一括号的位置，再交换相邻的加数，就能把两边整理成同一个和。',
    title:'手动整理加数的顺序', binders:'(a b c d : ℕ)', goal:'a + b + (c + d) = a + c + d + b',
    intro:'比较两边 a、b、c、d 的次序。怎样用结合律和交换律把 b 移到最后？',
    hint:'可以先反复使用 add_assoc，再看 add_left_comm 能交换哪一对加数。',
    steps:['repeat rw [add_assoc]','rw [add_left_comm b c]','rw [add_comm b d]','rfl'],
    tools:['rw [add_assoc]','rw [add_comm]'],
  },
  {
    file: 'L03add_algo2',
    conclusion:'给 simp 提供合适的结合律和交换律，就能自动整理这个八项和。',
    title:'让 Lean 整理八个加数', binders:eight, goal:permuted,
    intro:'两边使用的是同样的八个加数，顺序和括号却不一样。这次让 Lean 按给定的规则把它们整理成同一种写法。',
    hint:'add_assoc 已经是化简规则。还需要哪些交换规则，才能让相同的加数排到相同的位置？',
    unlock:'attribute [local simp] add_assoc', steps:['simp [add_left_comm, add_comm]'], tools:['simp','rw [add_assoc]'],
  },
  {
    file: 'L04add_algo3',
    conclusion:'simp_add 把常用的加法整理规则放在一起。一条命令就能重用上一关的证明方法。',
    title:'把加法整理步骤合成一个策略', binders:eight, goal:permuted,
    intro:'上一关给 simp 提供了一组整理加法的规则。这里用专门的策略 simp_add 调用它们，再试一次同一个等式。',
    hint:'这个策略会用到加法结合律、左交换律和交换律。',
    unlock:'macro "simp_add" : tactic => `(tactic| simp only [add_assoc, add_left_comm, add_comm])',
    steps:['simp_add'], tools:['simp [add_comm]','rw [add_assoc]'],
  },
  {
    file: 'L05pred',
    conclusion:'等式 succ a = succ b 两边取前驱，就得到 a = b。',
    name:'succ_inj', title:'用前驱证明后继的单射性', binders:'(a b : ℕ) (h : succ a = succ b)', goal:'a = b',
    intro:'pred 是取前驱的函数，满足 pred (succ n) = n。把同一个函数用在等式两边，能从已知的后继相等得到什么？',
    hint:'可以先把目标里的 a 写成 pred (succ a)，再看哪一部分能用已知等式改写。',
    unlock:predecessor, invalid:'exact succ_inj a b h', steps:['rw [← pred_succ a]','rw [h]','rw [pred_succ]','rfl'],
  },
  {
    file: 'L06is_zero',
    conclusion:'如果一个后继等于零，is_zero 在两者上就应取相同的值，这与它的定义矛盾。',
    name:'succ_ne_zero', title:'用判零函数区分零和后继', binders:'(a : ℕ)', goal:'succ a ≠ 0',
    intro:'is_zero 的值是一个命题。输入零时得到 True，输入后继时得到 False。这能帮助我们区分零和后继。',
    hint:'暂时假设后继等于零，试着比较 is_zero 在这两个输入上的结果。',
    goalHints:[{trigger:'goal', contains:'False', anchor:'stage', kind:'text', text:'要证明 False，看看假设能否把 is_zero 的一个后继输入改写成零。它在这两个输入上的值分别是什么？'}],
    unlock:zeroTest, steps:['intro h','rw [← is_zero_succ a]','rw [h]','rw [is_zero_zero]','trivial'],
  },
  {
    file: 'L07succ_ne_succ',
    conclusion:'若两个后继相等，它们的前驱就相等。因此不同自然数的后继也一定不同。',
    name:'succ_ne_succ', title:'不同自然数的后继也不同', binders:'(m n : ℕ) (h : m ≠ n)', goal:'succ m ≠ succ n',
    intro:'已经知道后继相等时可以去掉 succ。现在要利用这条结论，证明不同的自然数有不同的后继。',
    hint:'看看目标的逆否命题，哪一关已经给出了从两个后继相等出发的证明？',
    unlock:contraposition + '\n\n' + applyAt, steps:['contrapose h','apply succ_inj at h','exact h'],
    alternatives:['intro he\nexact h (succ_inj m n he)'],
  },
  {
    file: 'L08decide',
    conclusion:'decide 计算了这个等式的判定结果，并给出了 Lean 可以核验的证明。',
    title:'用算法判断自然数是否相等', goal:'(20 : ℕ) + 20 = 40',
    intro:'前面证明的性质可以组成判等算法。用它比较 20 + 20 和 40，Lean 能否给出这条等式的证明？',
    hint:'这里的两个式子都有确定的数值，可以让 decide 使用本章的自然数判等算法。',
    unlock:decidable, steps:['decide'], tools:['simp_add'],
  },
  {
    file: 'L09decide2',
    title:'用算法证明两个数不相等', goal:'(2 : ℕ) + 2 ≠ 5', intro:'同一个判等算法也能帮助证明两个具体的数不相等。最后试试 2 + 2 ≠ 5。',
    hint:'decide 会计算整个可判定命题的真假。这里的目标含有 ≠，注意它与等于号的区别。',
    steps:['decide'], tools:['simp_add'], conclusion:'判等算法分得清相等和不相等。decide 因而既能证明 20 + 20 = 40，也能证明 2 + 2 ≠ 5。',
  },
]);
export const algorithmLevels = course.levels;
