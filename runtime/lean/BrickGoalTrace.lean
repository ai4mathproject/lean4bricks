module
@[expose] public meta section
-- Keep an end marker outside the learner's syntax, so a malformed suffix cannot pass.
open Lean.Parser.Tactic in
macro "brick_start " "{" body:tacticSeq "}" marker:str : tactic => do
  if marker.raw.isMissing then Lean.Macro.throwError "incomplete proof syntax"
  if marker.getString != "brick done" then Lean.Macro.throwError "incomplete proof"
  `(tactic| ($body:tacticSeq))

-- Observe parsed tactics without changing bullet scopes or source locations.
open Lean Lean.Parser.Tactic in
macro "brick_steps " origin:str "{" body:tacticSeq "}" marker:str "[" bounds:num,* "]" : tactic => do
  if marker.raw.isMissing || marker.getString != "brick done" then Macro.throwError "incomplete proof syntax"
  let some start := origin.raw.getTailPos? | Macro.throwError "missing start"
  let marks := bounds.getElems
  let mut atMark := 0
  let sequence := body.raw[0]
  if sequence.getKind != `Lean.Parser.Tactic.tacticSeq1Indented then return ← `(tactic| ($body:tacticSeq))
  let members := sequence[0]
  let mut items := #[]
  for i in [:members.getNumArgs] do
    let child := members[i]
    if i % 2 == 0 then
      if let some p := child.getPos? then
        let offset := p.byteIdx - start.byteIdx
        while atMark < marks.size && marks[atMark]!.getNat < offset do
          atMark := atMark + 1
        if let some mark := marks[atMark]? then
          if mark.getNat == offset then
            let ids ← withRef mark.raw `(tactic| all_goals (set_option pp.raw true in show_term skip))
            let states ← withRef mark.raw `(tactic| trace_state)
            items := items ++ #[ids.raw, mkNullNode, states.raw, mkNullNode]
            atMark := atMark + 1
    items := items.push child
  let body : TSyntax `Lean.Parser.Tactic.tacticSeq := ⟨body.raw.setArg 0 (sequence.setArg 0 (members.setArgs items))⟩
  `(tactic| ($body:tacticSeq))
end
