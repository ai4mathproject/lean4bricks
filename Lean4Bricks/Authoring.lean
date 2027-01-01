import Lean
import Lean4Bricks.Library

namespace Lean4Bricks
open Lean

/-- The student types the proof body. Lean supplies the declaration and course context. -/
structure Challenge where
  theoremHeader : String
  target : String
  proof : String
  binders : Array String := #[]
  deriving Inhabited

private def sourceOf (text : String) (first last : Syntax) : Elab.Term.TermElabM String := do
  let some a := first.getPos? | throwErrorAt first "missing source position"
  let some b := last.getTailPos? | throwErrorAt last "missing source position"
  return String.Pos.Raw.extract text a b

private def detachIndent (text : String) : String := Id.run do
  let lines := ((text.replace "\r\n" "\n").splitOn "\n").dropWhile (·.trimAscii.isEmpty)
  let indents : List Nat := (lines.filter (!·.trimAscii.isEmpty)).map fun line =>
    (line.toList.takeWhile fun ch => ch == ' ' || ch == '\t').length
  let some width := indents.min? | return ""
  return String.intercalate "\n" (lines.map fun line => (line.drop width).toString)

private def tacticSource (fileMap : FileMap) (byToken seq : Syntax) : Elab.Term.TermElabM String := do
  let text := fileMap.source
  let some a := byToken.getTailPos? | throwErrorAt seq "missing proof"
  let some b := seq.getTailPos? | throwErrorAt seq "missing proof"
  -- The slice starts just after `by`, possibly in the middle of its line.
  -- Restore that line's absolute column before normalizing all tactic lines.
  let leadingSpaces := String.ofList (List.replicate (fileMap.toPosition a).column ' ')
  return detachIndent (leadingSpaces ++ String.Pos.Raw.extract text a b)

/-- Capture a playable proof body, preserving indentation in calc chains and branches. -/
syntax (name := stepsSyntax) "steps% " "by " Lean.Parser.Tactic.tacticSeq : term

@[term_elab stepsSyntax]
private def elaborateSteps : Elab.Term.TermElab := fun stx expected => do
  let body ← tacticSource (← getFileMap) stx[1] stx[2]
  Elab.Term.elabTerm (quote body : TSyntax `term) expected

/-- Capture a parsed Lean declaration and proof using their original source ranges.
Course notations and tactic syntax can be imported locally by the author. The
course verifier elaborates the captured proof in that level's actual environment. -/
syntax (name := challengeSyntax)
  "challenge% " bracketedBinder* " : " term " := " "by " Lean.Parser.Tactic.tacticSeq : term

@[term_elab challengeSyntax]
private def elaborateChallenge : Elab.Term.TermElab := fun stx expected => do
  let fileMap ← getFileMap
  let text := fileMap.source
  let binders := stx[1].getArgs
  let start := binders[0]?.getD stx[2]
  let header := "theorem brickChallenge " ++ (← sourceOf text start stx[5])
  let target ← sourceOf text stx[3] stx[3]
  let proof ← tacticSource fileMap stx[5] stx[6]
  let context ← binders.mapM fun binder => do
    let raw ← sourceOf text binder binder
    return ((raw.drop 1).dropEnd 1).trimAscii.toString
  let term ← `(Challenge.mk $(quote header) $(quote target) $(quote proof) $(quote context))
  Elab.Term.elabTerm term expected

structure Choice where
  value : String
  label : String
  deriving ToJson

structure Brick where
  id : String
  label : String := ""
  code : String
  args : Option (Array Choice) := none
  labels : List (String × String) := []

/-- Build a tactic with one editable argument and a menu of Lean expressions.
Use a distinct id when the same tactic occurs twice in one toolbox. -/
def Brick.withChoices (name : String) (options : Array String)
    (id : String := name ++ "-arg") (label : String := name)
    (labels : List (String × String) := []) : Brick :=
  {id, label, labels, code := name ++ " {arg}"
   args := some (options.map fun value => {value, label := value})}

structure Hint where
  text : String
  anchor : Option String := none
  trigger : Option String := none
  kind : Option String := none
  branch : Option String := none
  contains : Option String := none
  sourcePrefix : Option String := none

structure GoalState where
  name : String := ""
  context : Array String := #[]
  target : String
  deriving ToJson

structure Fixtures where
  /-- Additional solutions, after the solution supplied by `challenge%`. -/
  valid : Array String := #[]
  invalid : Array String := #[]
  deriving ToJson

structure Reading where
  lang : String
  title : String
  body : String
  definition : Option String := none

/-- Omitting proof uses this level’s challenge proof. Every displayed route is also verified. -/
structure Solution where
  title : List (String × String)
  note : List (String × String)
  proof : Option String := none

/-- A single tactic applied to the initial goal, with the resulting Lean targets in order. -/
structure TacticExample where
  command : String
  targets : Array String
  note : List (String × String)

structure LevelEdition where
  title : String
  intro : String
  conclusion : String
  hints : Array Hint := #[]

structure WorldEdition where
  title : String
  description : String
  deriving ToJson

/-- Standard toolbox templates. The runtime supplies local terms at each proof step. -/
inductive ToolboxTactic where
  | exact | apply | intro | have | cases | induction | rw | simp | use | constructor | rfl
  deriving ToJson

structure Level where
  id : String
  title : String
  challenge : Challenge
  statement : String := ""
  context : Array String := #[]
  intro : String := ""
  conclusion : String := ""
  prelude : String := ""
  blocks : Array Brick := #[]
  tactics : Array ToolboxTactic := #[]
  /-- Optional constants in addition to the live local context. -/
  terms : Array String := #[]
  hints : Array Hint := #[]
  readings : Array Reading := #[]
  fixtures : Fixtures := {}
  solutions : Array Solution := #[]
  tacticExamples : Array TacticExample := #[]
  editions : List (String × LevelEdition) := []
  upstreamFile : Option String := none
  upstreamTitle : Option String := none
  sourceUrl : Option String := none
  storyAxiom : Option String := none
  nativeRewrite : Option Bool := none
  matchHelp : Option String := none
  matchOnly : Option Bool := none
  studyQuestion : List (String × String) := []
  teachingIntro : List (String × String) := []
  completedDraftUpdates : List (String × String) := []
  inductionExamples : List (String × Array GoalState) := []

structure World where
  id : String
  title : String
  levels : Array Level
  description : String := ""
  group : String := ""
  prerequisites : Array String := #[]
  editions : List (String × WorldEdition) := []
  sourceUrl : Option String := none

structure Course where
  id : String
  title : String
  language : String := "en"
  worlds : Array World
  sourceUrl : Option String := none
  library : Option Library := none

private def optional [ToJson α] (key : String) (value : Option α) : List (String × Json) :=
  value.toList.map fun x => (key, toJson x)

private def dictionary [ToJson α] (key : String) (entries : List (String × α)) :
    List (String × Json) :=
  if entries.isEmpty then [] else [(key, Json.mkObj (entries.map fun (k, v) => (k, toJson v)))]

instance : ToJson Reading where
  toJson r := Json.mkObj <| [("lang", toJson r.lang), ("title", toJson r.title),
    ("body", toJson r.body)] ++ optional "definition" r.definition

instance : ToJson Brick where
  toJson b := Json.mkObj <|
    [("id", toJson b.id), ("label", toJson b.label), ("code", toJson b.code)] ++
    optional "args" b.args ++ dictionary "labels" b.labels

instance : ToJson Hint where
  toJson h := Json.mkObj <| [("text", toJson h.text)] ++
    optional "anchor" h.anchor ++ optional "trigger" h.trigger ++ optional "kind" h.kind ++
    optional "branch" h.branch ++ optional "contains" h.contains ++ optional "sourcePrefix" h.sourcePrefix

instance : ToJson TacticExample where
  toJson ex := Json.mkObj <| [("command", toJson ex.command), ("targets", toJson ex.targets)] ++
    dictionary "note" ex.note

instance : ToJson LevelEdition where
  toJson e := Json.mkObj [("title", toJson e.title), ("intro", toJson e.intro),
    ("conclusion", toJson e.conclusion), ("hints", toJson e.hints)]

instance : ToJson Level where
  toJson l := Id.run do
    let bodies := l.solutions.map fun s => s.proof.getD l.challenge.proof
    let valid := bodies.foldl (fun acc p => if acc.contains p then acc else acc.push p)
      (#[l.challenge.proof] ++ l.fixtures.valid)
    let solutions := l.solutions.zipWith (fun s proof => Json.mkObj <|
      [("proof", toJson proof)] ++ dictionary "title" s.title ++ dictionary "note" s.note) bodies
    let statement := if l.statement.isEmpty then l.challenge.target else l.statement
    let context := if l.context.isEmpty && !l.tactics.isEmpty then l.challenge.binders else l.context
    return Json.mkObj <| [
      ("id", toJson l.id), ("title", toJson l.title), ("statement", toJson statement), ("context", toJson context),
      ("intro", toJson l.intro), ("conclusion", toJson l.conclusion), ("prelude", toJson l.prelude),
      ("theoremHeader", toJson l.challenge.theoremHeader), ("blocks", toJson l.blocks),
      ("hints", toJson l.hints), ("fixtures", toJson {l.fixtures with valid})
    ] ++ (if l.tactics.isEmpty then [] else [("tactics", toJson l.tactics), ("terms", toJson l.terms)]) ++
      (if l.readings.isEmpty then [] else [("readings", toJson l.readings)]) ++
      (if solutions.isEmpty then [] else [("solutions", toJson solutions)]) ++
      (if l.tacticExamples.isEmpty then [] else [("tacticExamples", toJson l.tacticExamples)]) ++
      dictionary "editions" l.editions ++ optional "upstreamFile" l.upstreamFile ++ optional "upstreamTitle" l.upstreamTitle ++
      optional "sourceUrl" l.sourceUrl ++ optional "storyAxiom" l.storyAxiom ++
      optional "nativeRewrite" l.nativeRewrite ++ optional "matchHelp" l.matchHelp ++
      optional "matchOnly" l.matchOnly ++ dictionary "studyQuestion" l.studyQuestion ++
      dictionary "teachingIntro" l.teachingIntro ++
      dictionary "completedDraftUpdates" l.completedDraftUpdates ++
      dictionary "inductionExamples" l.inductionExamples

instance : ToJson World where
  toJson w := Json.mkObj <| [("id", toJson w.id), ("title", toJson w.title), ("levels", toJson w.levels),
    ("prerequisites", toJson w.prerequisites)] ++ dictionary "editions" w.editions ++ optional "sourceUrl" w.sourceUrl ++
    (if w.description.isEmpty then [] else [("description", toJson w.description)]) ++
    (if w.group.isEmpty then [] else [("group", toJson w.group)])

instance : ToJson Course where
  toJson c := Json.mkObj <| [("schemaVersion", toJson (1 : Nat)), ("id", toJson c.id),
    ("title", toJson c.title), ("language", toJson c.language), ("worlds", toJson c.worlds)] ++ optional "library" c.library ++
    optional "sourceUrl" c.sourceUrl

/-- Write the static-course input consumed by the engine's authoring CLI. -/
def Course.write (course : Course) (path : System.FilePath) : IO Unit := do
  for w in course.worlds do
    for l in w.levels do
      for h in l.hints do
        for (field, selected, allowed) in [
          ("anchor", h.anchor, ["workspace", "toolbox", "stage"]),
          ("trigger", h.trigger, ["help", "error", "goal"]),
          ("kind", h.kind, ["text", "focus", "example"])] do
          if let some value := selected then
            unless allowed.contains value do
              throw <| IO.userError s!"{l.id}: invalid hint {field} {value}"
  IO.FS.writeFile path ((toJson course).compress ++ "\n")

end Lean4Bricks
