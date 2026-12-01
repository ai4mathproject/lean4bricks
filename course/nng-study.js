import {inductionExamples} from './induction-examples.js';

// First hint at the untouched goal. Each question should be answerable by looking
// at the statement, the hypotheses, or an already introduced definition.
const questions = {
  tutorial: [
    ['先不计算，逐项比较等号两边。你能找到一处不同吗？', 'Compare the two sides term by term, without calculating. Can you find any difference?'],
    ['圈出两边不同的部分。已知等式 h 把 y 和哪个式子联系起来？', 'Find the part that differs on the two sides. What does the hypothesis h say y equals?'],
    ['从左边的 2 出发，哪个等式能把它写成一个数的后继？', 'Starting from 2 on the left, which equality writes it as the successor of another number?'],
    ['这次从右边读起。最里面的 succ 0 可以写成哪个数字？', 'Start on the right this time. Which numeral names the innermost expression succ 0?'],
    ['找出目标中每一个“某个数加零”。它们各是哪个数加零？', 'Find each occurrence of “a number plus zero”. Which number fills the slot each time?'],
    ['如果想先消去 c 后面的零，add_zero 的参数应该选哪个数？', 'To remove the zero after c first, which number should you give to add_zero?'],
    ['加法的递归规则要看右加数。你能把右边的 1 写成后继吗？', 'Addition recurses on its right argument. How could you write the 1 on the right as a successor?'],
    ['两个 2 中，哪一个决定加法能否按定义展开？', 'Which of the two copies of 2 determines whether the definition of addition can take a step?'],
  ],
  addition: [
    ['比较 n + 0 和 0 + n。哪个式子可以直接用加法的零规则？要处理另一个，n 有哪两种构造？', 'Compare n + 0 and 0 + n. Which follows directly from the zero rule for addition? What two forms can n take in the other one?'],
    ['a 和 b 中，哪一个位于加法递归所看的位置？', 'Which variable, a or b, occurs in the argument on which addition recurses?'],
    ['把 b 暂时换成 0。两边需要的加零定理有什么区别？', 'Imagine b is 0. How do the two sides differ in where the zero appears?'],
    ['若把 c 换成一个后继，两种括号里的加法如何各向前算一步？', 'If c is a successor, how can each bracketing of the sum take one computation step?'],
    ['只想交换 b 和 c。怎样移动括号能先让它们成为同一个和？', 'You only want to exchange b and c. How could you move the parentheses to make them one sum?'],
  ],
  multiplication: [
    ['乘法的规则分别处理零和后继。1 属于哪一种？', 'The rules for multiplication handle zero and successors. Which form does 1 have?'],
    ['乘法对右因数递归。在 0 * m 中，什么挡住了计算？', 'Multiplication recurses on its right factor. What prevents 0 * m from computing immediately?'],
    ['乘法对 b 递归。若 b 再增加一，左边会多加上谁？', 'Multiplication recurses on b. If b increases by one, what extra summand appears on the left?'],
    ['把右因数拆成零和后继。哪两个已学定理分别处理左右的零因数？', 'Split the right factor into zero and a successor. Which facts handle a zero factor on the left and on the right?'],
    ['你已经知道数乘一的结果。怎样让这个定理匹配“一乘数”？', 'You already know the result of multiplying by one on the right. How could that fact apply to one on the left?'],
    ['2 是哪个数的后继？用左因数为后继的公式，会多出哪一项？', 'Which number has successor 2? What extra term appears when the left factor is a successor?'],
    ['b + c 是乘法的右因数。对哪个变量拆分能同时推动加法和乘法？', 'The right factor is b + c. Which variable could you split to make both addition and multiplication compute?'],
    ['上一条分配律把和放在乘号哪边？如何把当前目标变成那种形状？', 'On which side of the product was the sum in the previous distributive law? How could you put it there here?'],
    ['当 c 是后继，b * c 可以展开为一个和。什么定理能把外面的乘法分配进去？', 'When c is a successor, b * c unfolds to a sum. Which law moves the outside multiplication into it?'],
  ],
  power: [
    ['决定使用哪条幂的递归规则的是底数还是指数？', 'Is it the base or the exponent that selects the recursion rule for powers?'],
    ['指数显式写成了后继。把最后一次乘法拆出来，会出现哪个因数？', 'The exponent is a successor. Which factor appears when you separate off the last multiplication?'],
    ['怎样把指数 1 写成能使用后继次幂规则的形状？', 'How could you write the exponent 1 so that the successor rule for powers applies?'],
    ['从 m 次幂到后继次幂，会多乘哪个数？', 'What extra factor takes you from the m-th power to the next power?'],
    ['把平方看成一次幂再乘一次。你已经证明了哪个中间结果？', 'Think of a square as the first power times one more factor. Which intermediate result have you already proved?'],
    ['若 n 加一，m + n 和右边的 n 次幂会怎样一起变化？', 'If n increases by one, how do m + n and the n-th power on the right change together?'],
    ['当指数增加一，乘积的幂多出哪两个因数？它们需要放到哪里？', 'When the exponent increases by one, which two extra factors appear, and where do they belong?'],
    ['若外层指数增加一，右边的指数 m * n 会增加多少？', 'If the outer exponent increases by one, by how much does m * n increase?'],
    ['把平方看作两个相同的和相乘。交叉项一共会出现几次？', 'View the square as the product of two equal sums. How many cross terms should appear?'],
    ['先读命题：为什么每个底数加一，指数又加三？本关是原作的剧情彩蛋。', 'Read the statement first. Why add one to each base and three to the exponent? This level is the original story epilogue.'],
  ],
  implication: [
    ['目标和哪条假设的类型逐字相同？', 'Which assumption has exactly the type written as the goal?'],
    ['目标中没有开头的零。它们出现在目标里，还是出现在假设 h 里？', 'The goal has no leading zeros. Where do the zeros that can be simplified actually appear?'],
    ['哪条假设是一个蕴含？你手上有它所需的输入吗？', 'Which assumption is an implication? Do you already have the input it requires?'],
    ['如果把 h 两边都写成后继，哪条已知性质能去掉共同的 succ？', 'If both sides of h were successors, which property would let you remove the two copies of succ?'],
    ['谁可以从两个后继相等推出原来的数相等？使用它之后要证明什么？', 'Which fact turns equality of successors into equality of their inputs? What premise would it leave?'],
    ['要证明“如果……那么……”，可以先把哪件事当作已知？', 'To prove “if … then …”, which part may you first assume?'],
    ['箭头左边给了你什么？把其中的加一写成后继会得到什么？', 'What does the premise of the implication give you? How would it look with each addition of one written as a successor?'],
    ['把 x ≠ y 读作“给我 x = y，就能推出 False”。你有需要的证据吗？', 'Read x ≠ y as “given an equality x = y, derive False”. Do you have the equality it needs?'],
    ['0 ≠ 1 要求你从哪条假设推出矛盾？1 是谁的后继？', 'Which assumption would you need to contradict to prove 0 ≠ 1? Whose successor is 1?'],
    ['比较本题和刚证明的 0 ≠ 1。两个数的位置发生了什么变化？', 'Compare this with the previous result 0 ≠ 1. What happened to the positions of the two numbers?'],
    ['若暂时假设等式成立，两侧去掉相同的外层后继后会更容易比较吗？', 'Suppose the equality held. Would removing matching outer successors make the two sides easier to compare?'],
  ],
  advaddition: [
    ['每边都有同一个右加数。若它是后继，能在两侧去掉什么？', 'Both sides have the same right summand. If it is a successor, what could you cancel on both sides?'],
    ['已学的消去律要求公共加数放在哪边？本题中它出现在哪边？', 'On which side must the common summand appear for the cancellation law you already know? Where is it here?'],
    ['把假设右边的 y 写成一个和。怎样选择另一个加数，能消去两边的 y？', 'Write the y on the right of the hypothesis as a sum. Which other summand would allow y to cancel?'],
    ['上一题用到了“和等于右加数”。能把本题也写成那个样子吗？', 'The previous result concerns a sum equal to its right summand. How could you give this problem that form?'],
    ['b 只有零和后继两种构造。在哪种情况下，a + b 不可能等于零？', 'The number b is either zero or a successor. In which case is it impossible for a + b to be zero?'],
    ['上一题已经从和为零推出左加数为零。如何把 b 放到那个位置？', 'The last result recovers the left summand from a sum equal to zero. How can you put b in that position?'],
  ],
  'less-or-equal': [
    ['按课程里 ≤ 的定义，需要找一个差值。x 加几仍然是 x？', 'The course defines ≤ using a difference. What could you add to x to obtain x itself?'],
    ['想证明 0 ≤ x，需要使 0 + d = x。哪个 d 合适？', 'For 0 ≤ x, you need a difference d with 0 + d = x. Which d fits?'],
    ['从 x 走到它的后继，要加上的差值是多少？', 'Which difference takes x to its successor?'],
    ['从 x 到 y、从 y 到 z 各有一个差值。从 x 到 z 的差值是什么？', 'You know a difference from x to y and another from y to z. How do they combine?'],
    ['从 x ≤ 0 中取出的差值 d 会满足哪个和为零？', 'If d witnesses x ≤ 0, which sum must be zero?'],
    ['两个不等式各给出一个差值。绕一圈回到原数，两个差值的和是多少？', 'Each inequality gives a difference. After a round trip to where you started, what is their sum?'],
    ['假设和目标都是“或者”。当假设的左边成立时，它在目标的哪一边？', 'Both the assumption and the goal are disjunctions. Where in the goal does the left alternative of the assumption appear?'],
    ['如果 y 是零，两个比较方向中哪一个总是成立？', 'If y is zero, which of the two comparisons always holds?'],
    ['把已知不等式写成带差值的等式。如何把两侧都写成后继？', 'Express the known inequality as an equality with a difference. How could you make both sides successors?'],
    ['把 x 分成零和后继两类。若它是后继，x ≤ 1 对它的前一个数意味着什么？', 'Split x into zero and a successor. If it is a successor, what does x ≤ 1 tell you about its predecessor?'],
    ['若 x 是后继，从 x ≤ 2 可得到它的前一个数不超过几？', 'If x is a successor and x ≤ 2, what bound does that place on its predecessor?'],
  ],
  'advanced-multiplication': [
    ['若 b = a + d，两边乘 t 以后，相差的那一项应是多少？', 'If b = a + d, what difference should remain after multiplying both sides by t?'],
    ['假设 b 等于零。这个假设会怎样改变已知的乘积？', 'Suppose b were zero. What would that make the product in your hypothesis?'],
    ['自然数的两种构造中，哪一种被 a ≠ 0 排除了？', 'Which of the two constructors for natural numbers is ruled out by a ≠ 0?'],
    ['若 a 是一个后继，能否把它写成 1 加上某个差值？', 'If a is a successor, how could you write it as one plus a difference?'],
    ['若 a * b 非零，b 至少是多少？这个下界两边乘 a 会怎样？', 'If a * b is nonzero, what lower bound do you have for b? What happens to that bound after multiplying by a?'],
    ['由乘积等于一得到 x ≤ 1 后，x 还可能是哪两个数？', 'Once you know x ≤ 1 from its product being one, which two values can x have?'],
    ['两个非零因数都能写成后继。怎样看出它们的乘积也是后继？', 'Both nonzero factors can be written as successors. How could that show the product is a successor too?'],
    ['想一想：假如两个因数都不为零，上一题对它们的乘积说了什么？', 'Suppose both factors were nonzero. What did the preceding level prove about their product?'],
    ['当 b 与 c 都是后继时，展开两边乘积后会多出哪个共同的加数？', 'If b and c are both successors, which common summand appears when you expand the products?'],
    ['要消去公共因数 a，怎样把假设右边的 a 也写成一个乘积？', 'To cancel a common factor a, how could you write the a on the right of the hypothesis as a product?'],
  ],
  algorithm: [
    ['要交换 a 和 b，先怎样调整括号才能让它们相邻？', 'Before exchanging a and b, how could you move the parentheses to bring them together?'],
    ['若先把加法都括向右边，哪些加数还没有按目标的顺序排列？', 'If all sums are associated to the right, which summands still need to change order?'],
    ['观察等号两边的加数。它们的值不同，还是次序和括号不同？', 'Compare the summands on both sides. Which of their order, grouping and values actually differ?'],
    ['上一关整理加法用到的三种规则，可以怎样作为一组再使用？', 'How could you reuse the three rules that normalized the sum in the preceding level?'],
    ['已知的是两个后继相等。哪个函数能从后继取回原来的数？', 'You know that two successors are equal. Which function recovers the input of a successor?'],
    ['is_zero 在零和后继上分别给出什么命题？若它们相等会发生什么？', 'What proposition does is_zero give at zero and at a successor? What if those inputs were equal?'],
    ['你已经会从两个后继相等推出原数相等。它和本题的逆否关系是什么？', 'You know that equality of successors implies equality of their inputs. How does that relate to this goal by contraposition?'],
    ['这里的数都是具体数字。已构造的判等过程需要比较哪两个计算结果？', 'All the numbers here are concrete. Which two computed results should the equality decision procedure compare?'],
    ['先算等号左边，再判断它是否与 5 相同。判等结果怎样支持这个不等式？', 'Compute the sum and compare it with 5. How does that equality test support the disequality?'],
  ],
};

export function withStudyQuestion(level) {
  const index = level.id.lastIndexOf('-');
  const pair = questions[level.id.slice(0, index)]?.[Number(level.id.slice(index + 1)) - 1];
  if (!pair) return level;
  return {...level, studyQuestion:{zh:pair[0], en:pair[1]},
    ...(inductionExamples[level.id] ? {inductionExamples:inductionExamples[level.id]} : {})};
}
