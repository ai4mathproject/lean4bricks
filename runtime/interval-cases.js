// Only strict, concrete Nat bounds are needed in this course. Peeling off
// the largest value leaves the earlier cases first. The size check bounds
// work in the browser even when a student tries an enormous candidate.
// Both uses of decide concern the interval, never the student's predicate.
export const intervalCases = `private theorem intervalStop {lo hi : Nat} {P : Nat → Prop}
    (empty : hi ≤ lo + 1) : ∀ i : Nat, lo < i → i < hi → P i := by
  intro i hl hu
  exact False.elim (Nat.not_le_of_gt hu (Nat.le_trans empty hl))

private theorem intervalStep {lo hi : Nat} {P : Nat → Prop}
    (_size : lo < hi ∧ hi ≤ lo + 25)
    (earlier : ∀ i : Nat, lo < i → i < hi → P i) (atHi : P hi) :
    ∀ i : Nat, lo < i → i < hi + 1 → P i := by
  intro i hl hu
  rcases Nat.lt_or_eq_of_le (Nat.le_of_lt_succ hu) with lt|eq
  · exact earlier i hl lt
  · exact eq.symm ▸ atHi

macro "interval_cases " x:ident : tactic =>
  \`(tactic| focus
    revert $x
    repeat (apply intervalStep; decide)
    first
    | (apply intervalStop; decide)
    | fail "需要自然数的两个严格界，区间内最多 25 个取值 / Expected strict Nat bounds with at most 25 cases")`;
