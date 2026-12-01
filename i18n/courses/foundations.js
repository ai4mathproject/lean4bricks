// These explanations describe the adapted NNG course's MyNat environment.
const readings = {
  'tutorial-1': {
    zh: {
      title: '自然数是怎样定义的？',
      body: [
        '题目中的 `x q : ℕ` 表示 `x` 和 `q` 可以是任意两个自然数。Lean 自带的自然数类型叫 `Nat`。在这个游戏里，`ℕ` 是我们从头建立的类型 `MyNat`。',
        '怎样造出一个自然数？第一条规则是 `zero : MyNat`，给出起点 0。第二条是 `succ : MyNat → MyNat`：已经有一个数，就能造出它的下一个数，称为它的**后继**。',
        '`0 = zero`，`1 = succ 0`，`2 = succ (succ 0)`。从零出发，反复取后继就得到所有自然数。本关两边写着同一个式子，因此无论 `x` 和 `q` 是哪些数，等式都成立。',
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
        '计算 `a + b` 时，先看**右边**的 `b` 是怎么造出来的。每个自然数都是零或某个数的后继，所以两条规则就够了。',
        '* `a + 0 = a`。右边是零，返回左边的数。本关用定理 `add_zero` 改写这种式子。\n* `a + succ b = succ (a + b)`。右边是后继，先算小一步的 `a + b`，再取后继。这条规则在教程第 7 关以 `add_succ` 的名字解锁。',
        '例如，`2 + 1 = 2 + succ 0 = succ (2 + 0) = succ 2 = 3`。每用一次第二条规则，右边就少一个 `succ`，直到遇到零。',
        '为什么还要证明 `0 + n = n`？在 `n + 0` 中，右边看得见是零，第一条规则立刻适用。在 `0 + n` 中，任意的 `n` 可能是零，也可能是后继。到了加法世界，我们会用归纳法证明两种情况下结果都是 `n`。',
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
  return entry ? {title:entry.title, body:entry.body.join('\n\n'), lang:locale} : null;
}
