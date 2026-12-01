// These explanations describe the adapted NNG course's MyNat environment.
const readings = {
  'tutorial-1': {
    zh: {
      title: '自然数是怎样定义的？',
      body: [
        '题目中的 `x q : ℕ` 表示 `x` 和 `q` 可以是任意两个自然数。Lean 自带的自然数类型叫 `Nat`。游戏里的 `ℕ` 指我们自己定义的自然数类型 `MyNat`。',
        '自然数的定义只有两条规则。第一条是 `zero : MyNat`，也就是“0 是自然数”。第二条是 `succ : MyNat → MyNat`：给定一个自然数 `n`，它的下一个数 `succ n` 也是自然数。这个数叫作 `n` 的**后继**。',
        '`0 = zero`，`1 = succ 0`，`2 = succ (succ 0)`。从零出发，反复取后继就得到所有自然数。本关的等号两边是同一个式子，所以不论 `x` 和 `q` 取什么值，等式都成立。',
      ],
    },
    en: {
      title: 'How are the natural numbers defined?',
      body: [
        'The declaration `x q : ℕ` means that `x` and `q` can be any two natural numbers. Lean’s built-in type is called `Nat`. In this game `ℕ` names a type we build from scratch, `MyNat`.',
        'How do you make a number? The first constructor, `zero : MyNat`, gives the starting number 0. The second, `succ : MyNat → MyNat`, takes a number you already have and builds the next one, its **successor**.',
        '`0 = zero`, `1 = succ 0`, and `2 = succ (succ 0)`. Every natural number comes from starting at zero and taking successors. In this level the same expression appears on both sides, so the equality holds whichever numbers `x` and `q` are.',
      ],
    },
  },
  'tutorial-5': {
    zh: {
      title: '加法是怎样定义的？',
      body: [
        '计算 `a + b` 时，要看**第二个加数** `b`。它只有两种可能：要么是 0，要么是某个数的后继。这两种情况正好对应加法的两条规则。',
        '* `a + 0 = a`。第二个加数是 0，和就等于第一个加数。本关用定理 `add_zero` 改写这种式子。\n* `a + succ b = succ (a + b)`。第二个加数是 `b` 的后继，就先算 `a + b`，再取这个和的后继。到教程第 7 关，你会用 `add_succ` 来改写这样的式子。',
        '例如，`2 + 1 = 2 + succ 0 = succ (2 + 0) = succ 2 = 3`。每用一次第二条规则，右边就少一个 `succ`，直到遇到零。',
        '为什么还要证明 `0 + n = n`？在 `n + 0` 中，第二个加数就是 0，可以直接用第一条规则。换成 `0 + n`，第二个加数却是未知的 `n`。在加法世界，我们会用归纳法证明：不论 `n` 是零还是后继，结果都等于 `n`。',
      ],
    },
    en: {
      title: 'How is addition defined?',
      body: [
        'To compute `a + b`, look at how the **right-hand** number `b` was built. Every number is zero or a successor, so two rules suffice.',
        '* `a + 0 = a`. When the right-hand number is zero, return the left-hand number. In this level the theorem `add_zero` lets you rewrite such a sum.\n* `a + succ b = succ (a + b)`. For a successor, compute the smaller sum `a + b` and take its successor. You unlock this rule under the name `add_succ` in Tutorial level 7.',
        'For example, `2 + 1 = 2 + succ 0 = succ (2 + 0) = succ 2 = 3`. Each use of the second rule removes a successor from the right-hand number until it reaches zero.',
        'Why do we still need to prove `0 + n = n`? In `n + 0` the right-hand number is visibly zero, so the first rule applies immediately. In `0 + n` an arbitrary `n` might be zero or a successor. In Addition World we will use induction to prove the result is `n` in both cases.',
      ],
    },
  },
};

export function foundationsReading(level, locale) {
  if (level.gameId && level.gameId !== 'nng') return null;
  const entry = readings[level.id]?.[locale];
  return entry ? {definition:level.id === 'tutorial-1' ? 'numbers' : 'addition', title:entry.title, body:entry.body.join('\n\n'), lang:locale} : null;
}
