// Initial proof states reported by Lean. Regenerate with scripts/induction-examples.mjs.
export const inductionExamples = {
  "addition-1": {
    "induction n with d hd": [{"name":"zero","context":[],"target":"0 + 0 = 0"},{"name":"succ","context":["d : ℕ","hd : 0 + d = d"],"target":"0 + d.succ = d.succ"}],
  },
  "addition-2": {
    "induction a with d hd": [{"name":"zero","context":["b : ℕ"],"target":"succ 0 + b = (0 + b).succ"},{"name":"succ","context":["b d : ℕ","hd : d.succ + b = (d + b).succ"],"target":"d.succ.succ + b = (d.succ + b).succ"}],
    "induction b with d hd": [{"name":"zero","context":["a : ℕ"],"target":"a.succ + 0 = (a + 0).succ"},{"name":"succ","context":["a d : ℕ","hd : a.succ + d = (a + d).succ"],"target":"a.succ + d.succ = (a + d.succ).succ"}],
  },
  "addition-3": {
    "induction a with d hd": [{"name":"zero","context":["b : ℕ"],"target":"0 + b = b + 0"},{"name":"succ","context":["b d : ℕ","hd : d + b = b + d"],"target":"d.succ + b = b + d.succ"}],
    "induction b with d hd": [{"name":"zero","context":["a : ℕ"],"target":"a + 0 = 0 + a"},{"name":"succ","context":["a d : ℕ","hd : a + d = d + a"],"target":"a + d.succ = d.succ + a"}],
  },
  "addition-4": {
    "induction a with d hd": [{"name":"zero","context":["b c : ℕ"],"target":"0 + b + c = 0 + (b + c)"},{"name":"succ","context":["b c d : ℕ","hd : d + b + c = d + (b + c)"],"target":"d.succ + b + c = d.succ + (b + c)"}],
    "induction b with d hd": [{"name":"zero","context":["a c : ℕ"],"target":"a + 0 + c = a + (0 + c)"},{"name":"succ","context":["a c d : ℕ","hd : a + d + c = a + (d + c)"],"target":"a + d.succ + c = a + (d.succ + c)"}],
    "induction c with d hd": [{"name":"zero","context":["a b : ℕ"],"target":"a + b + 0 = a + (b + 0)"},{"name":"succ","context":["a b d : ℕ","hd : a + b + d = a + (b + d)"],"target":"a + b + d.succ = a + (b + d.succ)"}],
  },
  "addition-5": {
    "induction a with d hd": [{"name":"zero","context":["b c : ℕ"],"target":"0 + b + c = 0 + c + b"},{"name":"succ","context":["b c d : ℕ","hd : d + b + c = d + c + b"],"target":"d.succ + b + c = d.succ + c + b"}],
    "induction b with d hd": [{"name":"zero","context":["a c : ℕ"],"target":"a + 0 + c = a + c + 0"},{"name":"succ","context":["a c d : ℕ","hd : a + d + c = a + c + d"],"target":"a + d.succ + c = a + c + d.succ"}],
    "induction c with d hd": [{"name":"zero","context":["a b : ℕ"],"target":"a + b + 0 = a + 0 + b"},{"name":"succ","context":["a b d : ℕ","hd : a + b + d = a + d + b"],"target":"a + b + d.succ = a + d.succ + b"}],
  },
  "multiplication-1": {
    "induction m with d hd": [{"name":"zero","context":[],"target":"0 * 1 = 0"},{"name":"succ","context":["d : ℕ","hd : d * 1 = d"],"target":"d.succ * 1 = d.succ"}],
  },
  "multiplication-2": {
    "induction m with d hd": [{"name":"zero","context":[],"target":"0 * 0 = 0"},{"name":"succ","context":["d : ℕ","hd : 0 * d = 0"],"target":"0 * d.succ = 0"}],
  },
  "multiplication-3": {
    "induction a with d hd": [{"name":"zero","context":["b : ℕ"],"target":"succ 0 * b = 0 * b + b"},{"name":"succ","context":["b d : ℕ","hd : d.succ * b = d * b + b"],"target":"d.succ.succ * b = d.succ * b + b"}],
    "induction b with d hd": [{"name":"zero","context":["a : ℕ"],"target":"a.succ * 0 = a * 0 + 0"},{"name":"succ","context":["a d : ℕ","hd : a.succ * d = a * d + d"],"target":"a.succ * d.succ = a * d.succ + d.succ"}],
  },
  "multiplication-4": {
    "induction a with d hd": [{"name":"zero","context":["b : ℕ"],"target":"0 * b = b * 0"},{"name":"succ","context":["b d : ℕ","hd : d * b = b * d"],"target":"d.succ * b = b * d.succ"}],
    "induction b with d hd": [{"name":"zero","context":["a : ℕ"],"target":"a * 0 = 0 * a"},{"name":"succ","context":["a d : ℕ","hd : a * d = d * a"],"target":"a * d.succ = d.succ * a"}],
  },
  "multiplication-5": {
    "induction m with d hd": [{"name":"zero","context":[],"target":"1 * 0 = 0"},{"name":"succ","context":["d : ℕ","hd : 1 * d = d"],"target":"1 * d.succ = d.succ"}],
  },
  "multiplication-6": {
    "induction m with d hd": [{"name":"zero","context":[],"target":"2 * 0 = 0 + 0"},{"name":"succ","context":["d : ℕ","hd : 2 * d = d + d"],"target":"2 * d.succ = d.succ + d.succ"}],
  },
  "multiplication-7": {
    "induction a with d hd": [{"name":"zero","context":["b c : ℕ"],"target":"0 * (b + c) = 0 * b + 0 * c"},{"name":"succ","context":["b c d : ℕ","hd : d * (b + c) = d * b + d * c"],"target":"d.succ * (b + c) = d.succ * b + d.succ * c"}],
    "induction b with d hd": [{"name":"zero","context":["a c : ℕ"],"target":"a * (0 + c) = a * 0 + a * c"},{"name":"succ","context":["a c d : ℕ","hd : a * (d + c) = a * d + a * c"],"target":"a * (d.succ + c) = a * d.succ + a * c"}],
    "induction c with d hd": [{"name":"zero","context":["a b : ℕ"],"target":"a * (b + 0) = a * b + a * 0"},{"name":"succ","context":["a b d : ℕ","hd : a * (b + d) = a * b + a * d"],"target":"a * (b + d.succ) = a * b + a * d.succ"}],
  },
  "multiplication-8": {
    "induction a with d hd": [{"name":"zero","context":["b c : ℕ"],"target":"(0 + b) * c = 0 * c + b * c"},{"name":"succ","context":["b c d : ℕ","hd : (d + b) * c = d * c + b * c"],"target":"(d.succ + b) * c = d.succ * c + b * c"}],
    "induction b with d hd": [{"name":"zero","context":["a c : ℕ"],"target":"(a + 0) * c = a * c + 0 * c"},{"name":"succ","context":["a c d : ℕ","hd : (a + d) * c = a * c + d * c"],"target":"(a + d.succ) * c = a * c + d.succ * c"}],
    "induction c with d hd": [{"name":"zero","context":["a b : ℕ"],"target":"(a + b) * 0 = a * 0 + b * 0"},{"name":"succ","context":["a b d : ℕ","hd : (a + b) * d = a * d + b * d"],"target":"(a + b) * d.succ = a * d.succ + b * d.succ"}],
  },
  "multiplication-9": {
    "induction a with d hd": [{"name":"zero","context":["b c : ℕ"],"target":"0 * b * c = 0 * (b * c)"},{"name":"succ","context":["b c d : ℕ","hd : d * b * c = d * (b * c)"],"target":"d.succ * b * c = d.succ * (b * c)"}],
    "induction b with d hd": [{"name":"zero","context":["a c : ℕ"],"target":"a * 0 * c = a * (0 * c)"},{"name":"succ","context":["a c d : ℕ","hd : a * d * c = a * (d * c)"],"target":"a * d.succ * c = a * (d.succ * c)"}],
    "induction c with d hd": [{"name":"zero","context":["a b : ℕ"],"target":"a * b * 0 = a * (b * 0)"},{"name":"succ","context":["a b d : ℕ","hd : a * b * d = a * (b * d)"],"target":"a * b * d.succ = a * (b * d.succ)"}],
  },
  "power-4": {
    "induction m with d hd": [{"name":"zero","context":[],"target":"1 ^ 0 = 1"},{"name":"succ","context":["d : ℕ","hd : 1 ^ d = 1"],"target":"1 ^ d.succ = 1"}],
  },
  "power-6": {
    "induction n with d hd": [{"name":"zero","context":["a m : ℕ"],"target":"a ^ (m + 0) = a ^ m * a ^ 0"},{"name":"succ","context":["a m d : ℕ","hd : a ^ (m + d) = a ^ m * a ^ d"],"target":"a ^ (m + d.succ) = a ^ m * a ^ d.succ"}],
  },
  "power-7": {
    "induction n with d hd": [{"name":"zero","context":["a b : ℕ"],"target":"(a * b) ^ 0 = a ^ 0 * b ^ 0"},{"name":"succ","context":["a b d : ℕ","hd : (a * b) ^ d = a ^ d * b ^ d"],"target":"(a * b) ^ d.succ = a ^ d.succ * b ^ d.succ"}],
  },
  "power-8": {
    "induction n with d hd": [{"name":"zero","context":["a m : ℕ"],"target":"(a ^ m) ^ 0 = a ^ (m * 0)"},{"name":"succ","context":["a m d : ℕ","hd : (a ^ m) ^ d = a ^ (m * d)"],"target":"(a ^ m) ^ d.succ = a ^ (m * d.succ)"}],
  },
  "advaddition-1": {
    "induction n with d hd": [{"name":"zero","context":["a b : ℕ"],"target":"a + 0 = b + 0 → a = b"},{"name":"succ","context":["a b d : ℕ","hd : a + d = b + d → a = b"],"target":"a + d.succ = b + d.succ → a = b"}],
  },
  "less-or-equal-8": {
    "induction y with d hd": [{"name":"zero","context":["x : ℕ"],"target":"x ≤ 0 ∨ 0 ≤ x"},{"name":"succ","context":["x d : ℕ","hd : x ≤ d ∨ d ≤ x"],"target":"x ≤ d.succ ∨ d.succ ≤ x"}],
  },
  "advanced-multiplication-9": {
    "induction b with d hd generalizing c": [{"name":"zero","context":["a : ℕ","ha : a ≠ 0","c : ℕ","h : a * 0 = a * c"],"target":"0 = c"},{"name":"succ","context":["a : ℕ","ha : a ≠ 0","d : ℕ","hd : ∀ (c : ℕ), a * d = a * c → d = c","c : ℕ","h : a * d.succ = a * c"],"target":"d.succ = c"}],
  },
};
