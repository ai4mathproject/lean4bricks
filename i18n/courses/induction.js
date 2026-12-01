// The course records these examples by running the tactic on the untouched goal.
// If a learner changes the tactic or its binders, only Lean can give new goals.
export function inductionCaseLines(level, command, locale) {
  const states = level.inductionExamples?.[command];
  if (!states) return [];
  const zh = locale === 'zh';
  return states.map(({name, context, target}) => {
    const label = name === 'zero' ? (zh ? '零情形' : 'Zero case') : (zh ? '后继情形' : 'Successor case');
    return [label, ...context, '⊢ ' + target].join('\n');
  });
}

export function inductionReading(level, locale) {
  const first = level.id === 'addition-1';
  if (!first && level.id !== 'addition-4') return null;
  const variable = first ? 'n' : 'c';
  const command = 'induction ' + variable + ' with d hd';
  const cases = inductionCaseLines(level, command, locale);
  if (!cases.length) return null;
  const zh = locale === 'zh';
  const motivation = first
    ? (zh ? '我们要对每个自然数 n 证明同一件事。把这句话记为 `P(n)`。本关的 `P(n)` 就是 `0 + n = n`。'
      : 'We want to prove a statement about every natural number n. Call that statement `P(n)`. Here `P(n)` means `0 + n = n`.')
    : (zh ? '本关为什么对 c 做归纳？先固定 a 和 b，把 `(a + b) + c = a + (b + c)` 记作 `P(c)`。加法按右加数递归：左边的 `(a + b) + c` 和右边里面的 `b + c` 都以 c 为右加数。把 c 写成零或后继，两边的加法就都能用定义展开。'
      : 'Why use induction on c here? Fix a and b. Let `P(c)` be `(a + b) + c = a + (b + c)`. Addition recurses on its right argument. On the left, c is the right argument of `(a + b) + c`. On the right, it is the right argument of `b + c`. Writing c as zero or a successor lets us unfold addition on both sides.');
  const principle = zh
    ? '先证明起点 `P(0)`。再任取一个自然数 d，假设已有 `P(d)` 的证明，推出它的后继也满足 `P(succ d)`。这一步证明的是 `P(d) → P(succ d)`。从零开始反复取后继可以得到每一个自然数，因此这两步就覆盖了所有自然数。'
    : 'First prove the starting case `P(0)`. Then take an arbitrary natural number d. Assuming `P(d)`, prove `P(succ d)`. This proves the implication `P(d) → P(succ d)`. Every natural number can be reached from zero by taking successors, so these two steps cover them all.';
  const names = zh
    ? '在 `with d hd` 中，d 是你给较小的自然数取的名字，hd 是归纳假设，即 `P(d)` 的证明。这两个名字只在后继分支里可用。Lean 把 `succ d` 也写作 `d.succ`。'
    : 'In `with d hd`, d names the smaller natural number and hd names the induction hypothesis, a proof of `P(d)`. These names are available in the successor branch. Lean also writes `succ d` as `d.succ`.';
  const heading = zh ? '对本关的初始目标使用' : 'Applying this to the starting goal';
  const sample = ['## ' + heading + ' `' + command + '`', names, ...cases.map(s=>'```lean\n' + s + '\n```')].join('\n\n');
  return {title:zh ? '什么是数学归纳法？' : 'What is mathematical induction?',
    lang:zh ? 'zh' : 'en', body:[motivation,principle,sample].join('\n\n')};
}
