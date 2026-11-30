export const numbers = `inductive MyNat where
  | zero : MyNat
  | succ : MyNat → MyNat

def MyNat.fromNat : Nat → MyNat
  | 0 => .zero
  | n + 1 => .succ (fromNat n)

instance (n : Nat) : OfNat MyNat n := ⟨MyNat.fromNat n⟩

local notation "ℕ" => MyNat
open MyNat`;

export const arithmetic = `def MyNat.add (x : MyNat) : MyNat → MyNat
  | .zero => x
  | .succ y => .succ (add x y)

def MyNat.mul (x : MyNat) : MyNat → MyNat
  | .zero => .zero
  | .succ y => add (mul x y) x

instance : Add MyNat := ⟨MyNat.add⟩
instance : Mul MyNat := ⟨MyNat.mul⟩`;

export const countingFacts = `theorem one_eq_succ_zero : (1 : ℕ) = succ 0 := rfl
theorem two_eq_succ_one : (2 : ℕ) = succ 1 := rfl
theorem three_eq_succ_two : (3 : ℕ) = succ 2 := rfl
theorem four_eq_succ_three : (4 : ℕ) = succ 3 := rfl`;

// The tutorial separates rewriting and closing a goal. These macros produce
// ordinary Lean proofs and are installed after proving the counting facts.
export const tutorialTactics = [
  'macro (priority := high) "rfl" : tactic => `(tactic| with_reducible exact Eq.refl _)',
  'open Lean.Parser.Tactic in',
  'macro (priority := high) "rw" rules:rwRuleSeq : tactic => `(tactic| rewrite $rules:rwRuleSeq)',
  'open Lean.Parser.Tactic in',
  'macro "nth_rewrite" n:num rules:rwRuleSeq : tactic => `(tactic| rewrite (occs := .pos [$n]) $rules:rwRuleSeq)',
].join('\n');

export const arithmeticPrelude = [numbers, arithmetic, tutorialTactics].join('\n\n');
export const countingPrelude = [numbers, countingFacts, tutorialTactics].join('\n\n');
export const reflexivity = { id: 'rfl', label: '自反', code: 'rfl' };

export function rewrite(args) {
  return { id: 'rw', label: '改写', code: 'rw [{arg}]', args };
}

export const arithmeticFacts = `theorem add_zero (a : ℕ) : a + 0 = a := rfl
theorem add_succ (a b : ℕ) : a + succ b = succ (a + b) := rfl
theorem mul_zero (a : ℕ) : a * 0 = 0 := rfl
theorem mul_succ (a b : ℕ) : a * succ b = a * b + a := rfl`;

export function makePrelude(...lemmas) {
  return [numbers, arithmetic, countingFacts, arithmeticFacts, ...lemmas, tutorialTactics].join('\n\n');
}
