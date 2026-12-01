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
    ? (zh ? '我们要证明：任取自然数 `n`，都有 `0 + n = n`。把关于 `n` 的这个命题记作 `P(n)`。'
      : 'We want to prove a statement about every natural number n. Call that statement `P(n)`. Here `P(n)` means `0 + n = n`.')
    : (zh ? '本关为什么对 c 做归纳？先固定 `a` 和 `b`，把 `(a + b) + c = a + (b + c)` 记作 `P(c)`。在左边的 `(a + b) + c` 和右边的 `b + c` 中，`c` 都是右加数。加法正是对右加数递归定义的，因此按 `c` 是零还是后继分开讨论，两边的加法就都能展开。'
      : 'Why use induction on c here? Fix a and b. Let `P(c)` be `(a + b) + c = a + (b + c)`. Addition recurses on its right argument. On the left, c is the right argument of `(a + b) + c`. On the right, it is the right argument of `b + c`. Writing c as zero or a successor lets us unfold addition on both sides.');
  const principle = zh
    ? '归纳证明分两步。先证 `P(0)`，这是**基础情形**。再任取自然数 `d`，假设 `P(d)` 成立，由此证明 `P(succ d)`，这就是**归纳步骤**。为什么这样就够了？因为每一个自然数都可以从 0 开始，一次次取后继得到。'
    : 'First prove the starting case `P(0)`. Then take an arbitrary natural number d. Assuming `P(d)`, prove `P(succ d)`. This proves the implication `P(d) → P(succ d)`. Every natural number can be reached from zero by taking successors, so these two steps cover them all.';
  const names = zh
    ? '在后继情形中，`d` 是任取的自然数，`hd` 是归纳假设，也就是 `P(d)` 的证明。这里要用 `hd` 证明 `P(succ d)`。Lean 也把 `succ d` 写作 `d.succ`。'
    : 'In `with d hd`, d names the smaller natural number and hd names the induction hypothesis, a proof of `P(d)`. These names are available in the successor branch. Lean also writes `succ d` as `d.succ`.';
  const heading = zh ? '在本关使用' : 'Applying this to the starting goal';
  const sample = ['## ' + heading + ' `' + command + '`', names, ...cases.map(s=>'```lean\n' + s + '\n```')].join('\n\n');
  return {title:zh ? '什么是数学归纳法？' : 'What is mathematical induction?',
    lang:zh ? 'zh' : 'en', body:[motivation,principle,sample].join('\n\n')};
}
