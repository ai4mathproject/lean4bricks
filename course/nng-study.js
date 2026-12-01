import {inductionExamples} from './induction-examples.js';

// First hint at the untouched goal. Each question should be answerable by looking
// at the statement, the hypotheses, or an already introduced definition.
const questions = {
  tutorial: [
    ['不计算具体数值，逐项比较等号两边。你能找到一处不同吗？', 'Compare the two sides term by term, without calculating. Can you find any difference?'],
    ['比较等号两边乘以 2 的部分。h 告诉你，左边的 y 等于什么？', 'Find the part that differs on the two sides. What does the hypothesis h say y equals?'],
    ['看可用的等式。哪一条能把等号左边的 2 写成另一个数的后继？', 'Starting from 2 on the left, which equality writes it as the successor of another number?'],
    ['在目标右边，最里面的 succ 0 是哪个数？哪条等式把这两种写法联系起来？', 'Start on the right this time. Which numeral names the innermost expression succ 0?'],
    ['目标中哪两处符合 n + 0 的形式？它们的 n 分别是什么？', 'Find each occurrence of “a number plus zero”. Which number fills the slot each time?'],
    ['add_zero 的参数是要与零相加的数。想先改写 c + 0，应当填哪个数？', 'To remove the zero after c first, which number should you give to add_zero?'],
    ['加法对右边的数递归。把 n + 1 中的 1 写成后继，会得到什么式子？', 'Addition recurses on its right argument. How could you write the 1 on the right as a successor?'],
    ['在 2 + 2 中，展开哪一个 2 能让加法按定义计算？', 'Which of the two copies of 2 determines whether the definition of addition can take a step?'],
  ],
  addition: [
    ['如果 n 是 0，目标是什么？如果 n 是 d 的后继，已知 0 + d = d 能帮上什么忙？', 'Compare n + 0 and 0 + n. Which follows directly from the zero rule for addition? What two forms can n take in the other one?'],
    ['要按加法定义展开 succ a + b，应该先考虑 a 的取值还是 b 的取值？', 'Which variable, a or b, occurs in the argument on which addition recurses?'],
    ['若 b = 0，等号两边的零分别在哪一侧？你已经有哪些规则可以用？', 'Imagine b is 0. How do the two sides differ in where the zero appears?'],
    ['把 c 写成 succ d 后，两边各能展开哪一处加法？能从中找出关于 d 的等式吗？', 'If c is a successor, how can each bracketing of the sum take one computation step?'],
    ['想只交换 b 和 c，应该先把哪两个数括在一起？', 'You only want to exchange b and c. How could you move the parentheses to make them one sum?'],
  ],
  multiplication: [
    ['1 是 0 的后继。算 m * 1 时，递归会用到哪个更小的乘积？', 'The rules for multiplication handle zero and successors. Which form does 1 have?'],
    ['在 0 * m 中，哪一个数决定了乘法能否按定义展开？', 'Multiplication recurses on its right factor. What prevents 0 * m from computing immediately?'],
    ['按 b 归纳时，等号两边哪些乘积的右因数会变成后继？', 'Multiplication recurses on b. If b increases by one, what extra summand appears on the left?'],
    ['把 b 换成 0，a * b 和 b * a 分别要用哪条乘零规则？', 'Split the right factor into zero and a successor. Which facts handle a zero factor on the left and on the right?'],
    ['已知 m * 1 = m。怎样把 1 * m 改写成这条定理的左边？', 'You already know the result of multiplying by one on the right. How could that fact apply to one on the left?'],
    ['2 是哪个数的后继？把它写成后继后，可以使用哪条乘法规则？', 'Which number has successor 2? What extra term appears when the left factor is a successor?'],
    ['b + c 在乘号右边。对哪个变量归纳，能让这里的加法和乘法都按定义展开？', 'The right factor is b + c. Which variable could you split to make both addition and multiplication compute?'],
    ['怎样交换因数，才能把上一关的分配律用到 (a + b) * c 上？', 'On which side of the product was the sum in the previous distributive law? How could you put it there here?'],
    ['当 c 是后继时，b * c 会展开成一个和。怎样继续展开 a 乘以这个和？', 'When c is a successor, b * c unfolds to a sum. Which law moves the outside multiplication into it?'],
  ],
  power: [
    ['选择幂的递归规则时，先看底数还是指数？', 'Is it the base or the exponent that selects the recursion rule for powers?'],
    ['指数已经写成后继。展开最后一次乘法，右因数会是什么？', 'The exponent is a successor. Which factor appears when you separate off the last multiplication?'],
    ['应该怎样写指数 1，才能用上 pow_succ？', 'How could you write the exponent 1 so that the successor rule for powers applies?'],
    ['从 1 的 m 次幂算到它的下一次幂，要多乘哪个数？', 'What extra factor takes you from the m-th power to the next power?'],
    ['把指数 2 写成 1 的后继，展开后会出现哪个已经学过的幂？', 'Think of a square as the first power times one more factor. Which intermediate result have you already proved?'],
    ['把 n 换成 succ d，等号的哪两处会同时多出一个因数 a？', 'If n increases by one, how do m + n and the n-th power on the right change together?'],
    ['指数增加 1 时，左边新添的 a 和 b 各应放到右边哪个乘积中？', 'When the exponent increases by one, which two extra factors appear, and where do they belong?'],
    ['外层指数 n 增加 1 时，右边的指数 m * n 随之增加多少？', 'If the outer exponent increases by one, by how much does m * n increase?'],
    ['把 (a + b) 乘以自身，两个混合乘积分别是什么？', 'View the square as the product of two equal sums. How many cross terms should appear?'],
    ['题目用 a + 1 表示底数，用 n + 3 表示指数。这样分别保证了什么？', 'Read the statement first. Why add one to each base and three to the exponent? This level is the original story epilogue.'],
  ],
  implication: [
    ['把目标与两条假设逐一对照。哪一条说的正是你要证明的事？', 'Which assumption has exactly the type written as the goal?'],
    ['比较 h 与目标，哪些位置多了一个与零相加的式子？', 'The goal has no leading zeros. Where do the zeros that can be simplified actually appear?'],
    ['哪条假设写成了 P → Q 的形式？另一条假设能提供它的前提吗？', 'Which assumption is an implication? Do you already have the input it requires?'],
    ['怎样把 h 的两边都写成后继，才能使用后继的单射性？', 'If both sides of h were successors, which property would let you remove the two copies of succ?'],
    ['哪条定理能从两个后继相等推出原数相等？它会留下什么目标？', 'Which fact turns equality of successors into equality of their inputs? What premise would it leave?'],
    ['暂时承认箭头左边的等式后，还需要证明哪条等式？', 'To prove “if … then …”, which part may you first assume?'],
    ['把箭头左边两个“加一”的式子都写成后继，会得到怎样的等式？', 'What does the premise of the implication give you? How would it look with each addition of one written as a successor?'],
    ['把 x ≠ y 看成 x = y → False。你手上是否有这个箭头所需的前提？', 'Read x ≠ y as “given an equality x = y, derive False”. Do you have the equality it needs?'],
    ['若要用反证的思路证明 0 ≠ 1，要先假设什么？这个等式里的 1 是谁的后继？', 'Which assumption would you need to contradict to prove 0 ≠ 1? Whose successor is 1?'],
    ['把目标与 0 ≠ 1 并排读，两个数的顺序有什么变化？', 'Compare this with the previous result 0 ≠ 1. What happened to the positions of the two numbers?'],
    ['假设等式成立。先展开左边的加法，两边的最外层会是什么？', 'Suppose the equality held. Would removing matching outer successors make the two sides easier to compare?'],
  ],
  advaddition: [
    ['如果公共加数 n 是 succ d，按加法定义展开后，两边都多了哪一层？', 'Both sides have the same right summand. If it is a successor, what could you cancel on both sides?'],
    ['上一关要求公共加数出现在哪一侧？n 在这道题里又出现在哪一侧？', 'On which side must the common summand appear for the cancellation law you already know? Where is it here?'],
    ['怎样把右边的 y 写成一个以 y 为右加数的和？', 'Write the y on the right of the hypothesis as a sum. Which other summand would allow y to cancel?'],
    ['交换两个加数后，右边的 x 对应上一关公式里的哪一项？', 'The previous result concerns a sum equal to its right summand. How could you give this problem that form?'],
    ['若 b 是一个后继，a + b 按定义展开后会是什么形状？', 'The number b is either zero or a successor. In which case is it impossible for a + b to be zero?'],
    ['想用上一关的定理证明 b = 0，需要先把 b 放到和的哪一侧？', 'The last result recovers the left summand from a sum equal to zero. How can you put b in that position?'],
  ],
  'less-or-equal': [
    ['把 y 换成 x，定义中的等式变成什么？哪个自然数可以作 d？', 'The course defines ≤ using a difference. What could you add to x to obtain x itself?'],
    ['给 0 加上多少能得到 5？把 5 换成任意的 x 呢？', 'For 0 ≤ x, you need a difference d with 0 + d = x. Which d fits?'],
    ['从 x 到 succ x，要加上多少？', 'Which difference takes x to its successor?'],
    ['如果从 x 加 a 得到 y，从 y 加 b 得到 z，从 x 加多少才能得到 z？', 'You know a difference from x to y and another from y to z. How do they combine?'],
    ['把 x ≤ 0 按定义写开，得到的是哪一个和等于零？', 'If d witnesses x ≤ 0, which sum must be zero?'],
    ['从 x 加一个差值得到 y，再加另一个差值回到 x。两个差值的和能是多少？', 'Each inequality gives a difference. After a round trip to where you started, what is their sum?'],
    ['假设中的 x = 37 出现在“或”的哪一侧？它在目标中又出现在哪一侧？', 'Both the assumption and the goal are disjunctions. Where in the goal does the left alternative of the assumption appear?'],
    ['如果 y = 0，目标中的两个不等式哪一个已有定理可用？', 'If y is zero, which of the two comparisons always holds?'],
    ['按定义取出差值 d 后，要怎样改写等式，才能从两边同时消去 succ？', 'Express the known inequality as an equality with a difference. How could you make both sides successors?'],
    ['若 x = succ y，把 1 也写成后继后，会给较小的数 y 什么限制？', 'Split x into zero and a successor. If it is a successor, what does x ≤ 1 tell you about its predecessor?'],
    ['若 x 是后继，它的前一个数最多是多少？哪一关讨论过这个上界？', 'If x is a successor and x ≤ 2, what bound does that place on its predecessor?'],
  ],
  'advanced-multiplication': [
    ['设 b = a + d，把两边都乘 t 后，a * t 与 b * t 之间差了多少？', 'If b = a + d, what difference should remain after multiplying both sides by t?'],
    ['假如 b = 0，原来的乘积会等于什么？这与哪条已知条件有关？', 'Suppose b were zero. What would that make the product in your hypothesis?'],
    ['把 a 分成零和后继两种情况。假设 a ≠ 0 排除了哪一种？', 'Which of the two constructors for natural numbers is ruled out by a ≠ 0?'],
    ['若 a = succ n，怎样把右边写成“1 加上一个自然数”？', 'If a is a successor, how could you write it as one plus a difference?'],
    ['如果 a * b ≠ 0，b 至少是多少？哪条定理允许你把这个不等式乘以 a？', 'If a * b is nonzero, what lower bound do you have for b? What happens to that bound after multiplying by a?'],
    ['一旦知道 x ≤ 1，x 还可能取哪些值？哪一个值与乘积为 1 矛盾？', 'Once you know x ≤ 1 from its product being one, which two values can x have?'],
    ['把两个因数都写成后继再展开乘法，能在结果里找到一层 succ 吗？', 'Both nonzero factors can be written as successors. How could that show the product is a successor too?'],
    ['如果两个因数都不为零，上一关的结论与本题的哪个条件冲突？', 'Suppose both factors were nonzero. What did the preceding level prove about their product?'],
    ['若 b 和 c 都是后继，展开两边的乘积，会出现哪个相同的加数？', 'If b and c are both successors, which common summand appears when you expand the products?'],
    ['要在等式两边消去 a，应该把右边单独的 a 写成哪一个乘积？', 'To cancel a common factor a, how could you write the a on the right of the hypothesis as a product?'],
  ],
  algorithm: [
    ['想直接交换 a 与 b，应当先把哪两个加数括在一起？', 'Before exchanging a and b, how could you move the parentheses to bring them together?'],
    ['把括号统一放到右边后，哪个加数还需要移动位置？', 'If all sums are associated to the right, which summands still need to change order?'],
    ['逐一对照两边的八个加数。要让两边写得一样，需要改变什么？', 'Compare the summands on both sides. Which of their order, grouping and values actually differ?'],
    ['上一关改变了加数的顺序和括号。哪些规则适合一起交给同一个策略？', 'How could you reuse the three rules that normalized the sum in the preceding level?'],
    ['已知 succ a = succ b。用哪个函数能从这两个后继分别取回 a 和 b？', 'You know that two successors are equal. Which function recovers the input of a successor?'],
    ['is_zero 在 0 和 succ a 上分别给出什么命题？如果这两个输入相等，会怎样？', 'What proposition does is_zero give at zero and at a successor? What if those inputs were equal?'],
    ['假如 succ m 与 succ n 相等，用后继的单射性能推出什么？', 'You know that equality of successors implies equality of their inputs. How does that relate to this goal by contraposition?'],
    ['计算等号两边后，判等算法要比较哪两个自然数？', 'All the numbers here are concrete. Which two computed results should the equality decision procedure compare?'],
    ['算出 2 + 2 后再和 5 比较。怎样的判等结果能支持目标中的 ≠？', 'Compute the sum and compare it with 5. How does that equality test support the disequality?'],
  ],
};

export function withStudyQuestion(level) {
  const index = level.id.lastIndexOf('-');
  const pair = questions[level.id.slice(0, index)]?.[Number(level.id.slice(index + 1)) - 1];
  if (!pair) return level;
  return {...level, studyQuestion:{zh:pair[0], en:pair[1]},
    ...(inductionExamples[level.id] ? {inductionExamples:inductionExamples[level.id]} : {})};
}
