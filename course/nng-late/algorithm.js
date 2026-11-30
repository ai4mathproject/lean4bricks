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
    name:'add_left_comm', title:'交换右括号前的两个加数', binders:'(a b c : ℕ)', goal:'a + (b + c) = b + (a + c)',
    intro:'证明一条用于排序的改写规则，将 a 与 b 交换并保留 c。',
    hint:'先逆向使用结合律，让 a 和 b 相邻；交换以后再把括号移回去。',
    steps:['rw [← add_assoc]','rw [add_comm a b]','rw [add_assoc]','rfl'],
  },
  {
    file: 'L02add_algo1',
    title:'手工执行排序算法', binders:'(a b c d : ℕ)', goal:'a + b + (c + d) = a + c + d + b',
    intro:'先把括号统一摆到右侧，再将 b 移到最后。',
    hint:'反复使用 add_assoc；之后可用 add_left_comm b c 让 b 越过 c。',
    steps:['repeat rw [add_assoc]','rw [add_left_comm b c]','rw [add_comm b d]','rfl'],
    tools:['rw [add_assoc]','rw [add_comm]'],
  },
  {
    file: 'L03add_algo2',
    title:'让化简器排列八个加数', binders:eight, goal:permuted,
    intro:'八个字母的两种排列有相同的和。让化简器利用结合律与交换规则寻找统一写法。',
    hint:'add_assoc 已成为化简规则。再提供 add_left_comm 和 add_comm，就可以让 simp 排序。',
    unlock:'attribute [local simp] add_assoc', steps:['simp [add_left_comm, add_comm]'], tools:['simp','rw [add_assoc]'],
  },
  {
    file: 'L04add_algo3',
    title:'把排序封装成策略', binders:eight, goal:permuted,
    intro:'把上一关的整理过程封装成 simp_add，再试一次同一个长等式。',
    hint:'这块专用积木只使用结合律、左交换律和交换律整理加法。',
    unlock:'macro "simp_add" : tactic => `(tactic| simp only [add_assoc, add_left_comm, add_comm])',
    steps:['simp_add'], tools:['simp [add_comm]','rw [add_assoc]'],
  },
  {
    file: 'L05pred',
    name:'succ_inj', title:'通过前驱消去后继', binders:'(a b : ℕ) (h : succ a = succ b)', goal:'a = b',
    intro:'定义 pred (succ n) = n。用前驱函数证明后继的单射性。',
    hint:'先把目标左边的 a 写成 pred (succ a)，再在 pred 内部使用已知等式。',
    unlock:predecessor, invalid:'exact succ_inj a b h', steps:['rw [← pred_succ a]','rw [h]','rw [pred_succ]','rfl'],
  },
  {
    file: 'L06is_zero',
    name:'succ_ne_zero', title:'用判零函数区分构造子', binders:'(a : ℕ)', goal:'succ a ≠ 0',
    intro:'is_zero 在零上返回 True，在后继上返回 False。用它区分零与后继。',
    hint:'假设后继等于零。把 False 改写成 is_zero (succ a)，再把这个输入换成零。',
    goalHints:[{trigger:'goal', contains:'False', anchor:'stage', kind:'text', text:'目标现在是 False。判零函数在后继上给出 False，在零上给出 True。'}],
    unlock:zeroTest, steps:['intro h','rw [← is_zero_succ a]','rw [h]','rw [is_zero_zero]','trivial'],
  },
  {
    file: 'L07succ_ne_succ',
    name:'succ_ne_succ', title:'相异输入的后继也相异', binders:'(m n : ℕ) (h : m ≠ n)', goal:'succ m ≠ succ n',
    intro:'判等算法会递归比较两个前驱。证明前驱相异时后继也不能相等。',
    hint:'改证逆否。此时可以使用前面已经证明的后继单射性。',
    unlock:contraposition + '\n\n' + applyAt, steps:['contrapose h','apply succ_inj at h','exact h'],
    alternatives:['intro he\nexact h (succ_inj m n he)'],
  },
  {
    file: 'L08decide',
    title:'运行自然数判等算法', goal:'(20 : ℕ) + 20 = 40',
    intro:'现在可以递归比较两个自然数，并返回计算结果的证明。请验证 20 + 20 = 40。',
    hint:'decide 使用本章建立的自然数判等算法，计算后将证据交给 Lean。',
    unlock:decidable, steps:['decide'], tools:['simp_add'],
  },
  {
    file: 'L09decide2',
    title:'判定不相等', goal:'(2 : ℕ) + 2 ≠ 5', intro:'同一个算法还能证明两个具体的数不相等。用它检验最后一题。',
    hint:'只要命题可以判定，decide 就能尝试计算它的真假。',
    steps:['decide'], tools:['simp_add'], conclusion:'算法世界完成。你既能编排加法整理规则，也能通过带证明的计算来判断自然数等式。',
  },
]);
export const algorithmLevels = course.levels;
