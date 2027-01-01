import Lean4Bricks

open Lean4Bricks

namespace AuthoringSmoke

private def evidence := Brick.withChoices "exact" #["hp", "hq", "f hp"]
#guard evidence.code == "exact {arg}"
#guard evidence.id == "exact-arg"
#guard evidence.args.map (·.map Choice.value) == some #["hp", "hq", "f hp"]
#guard evidence.args.map (·.map Choice.label) == some #["hp", "hq", "f hp"]
#guard (Brick.withChoices "apply" #["f"] (id := "rule")).id == "rule"
#guard (Brick.withChoices "intro" #["h"] (label := "引入")).label == "引入"

private def swap : Challenge := challenge% (P Q : Prop) (h : P ∧ Q) : Q ∧ P := by
  -- Each constructor argument is a separate subgoal.
  constructor
  · exact h.right
  · exact h.left

#guard swap.target == "Q ∧ P"
#guard swap.theoremHeader == "theorem brickChallenge (P Q : Prop) (h : P ∧ Q) : Q ∧ P := by"
#guard swap.proof == String.intercalate "\n" [
  "-- Each constructor argument is a separate subgoal.", "constructor", "· exact h.right", "· exact h.left"]

private def inlineSplit : Challenge := challenge% : True ∧ True := by constructor
                                                                      · trivial
                                                                      · trivial

#guard inlineSplit.proof == "constructor\n· trivial\n· trivial"

private def base : Challenge := challenge% : True := by trivial
#guard base.proof == "trivial"
#guard base.theoremHeader == "theorem brickChallenge : True := by"

private def lesson : Level := {
  id := "swap"
  title := "Swap"
  challenge := swap
  blocks := #[{id := "constructor", label := "Split", code := "constructor"}]
  solutions := #[{
    title := [("en", "Both fields")]
    note := [("en", "Supply the components.")]
    proof := some (steps% by
      exact ⟨h.right, h.left⟩)}]
  readings := #[{lang := "en", title := "Pairs", body := "Prove both parts."}]
}

#guard (lesson.solutions[0]?).bind Solution.proof == some "exact ⟨h.right, h.left⟩"
#guard ((Lean.toJson lesson).getObjVal? "solutions").isOk
#guard ((Lean.toJson lesson).getObjVal? "statement").toOption == some (Lean.toJson swap.target)
#guard ((Lean.toJson lesson).getObjVal? "storyAxiom").isOk == false
#guard ((Lean.toJson lesson).getObjVal? "readings").isOk
#guard ((Lean.toJson {lesson with readings := #[]}).getObjVal? "readings").isOk == false

end AuthoringSmoke

private def dynamicLesson : Level where
  id := "dynamic"
  title := "Dynamic"
  challenge := challenge% (P Q : Prop) (f : P → Q) : P → Q := by exact f
  tactics := #[.intro, .exact, .apply, .have, .rw, .constructor, .cases, .induction, .simp, .use, .rfl]
#guard ((Lean.toJson dynamicLesson).getObjVal? "context").toOption == some (Lean.toJson #["P Q : Prop","f : P → Q"])
#guard Lean.toJson dynamicLesson.tactics == Lean.toJson #["intro","exact","apply","have","rw","constructor","cases","induction","simp","use","rfl"]
