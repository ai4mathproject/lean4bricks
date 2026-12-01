import Lean

namespace Lean4Bricks
open Lean

/-- A display template for an equality or equivalence. Actual matches and term
instantiation are decided by Lean for the current goal. -/
structure RewriteTemplate where
  params : Array String := #[]
  left : String
  right : String
  iff : Bool := false
  deriving Inhabited, ToJson

/-- A named entry in the course library. Give two versions of a declaration
different IDs and the same Lean name if their binders differ between levels. -/
structure LibraryEntry where
  id : String
  name : String := ""
  label : String := ""
  signature : String := ""
  declaration : String := ""
  origin : String := ""
  meaning : List (String × String) := []
  /-- Prefix of the definition in this level's Lean prelude, e.g. `def MyNat.add`. -/
  source : String := ""
  rewrite : Option RewriteTemplate := none
  doc : String := ""
  revisit : String := ""
  «example» : String := ""
  deriving Inhabited

/-- IDs of the global facts and definitions available *before* solving a level. -/
structure LibraryPage where
  id : String
  /-- The theorem this level asks the learner to prove; keep it out of the toolbox. -/
  proves : String := ""
  theorems : Array String := #[]
  definitions : Array String := #[]
  deriving Inhabited, ToJson

structure LibraryExample where
  kind : String
  title : List (String × String) := []
  header : String
  body : String
  deriving Inhabited

/-- The engine reads the active course's library. An empty library unlocks nothing. -/
structure Library where
  theorems : Array LibraryEntry := #[]
  definitions : Array LibraryEntry := #[]
  tactics : Array LibraryEntry := #[]
  levels : Array LibraryPage := #[]
  examples : Array LibraryExample := #[]
  rewritePractice : String := ""
  deriving Inhabited

private def translatedText (entries : List (String × String)) : Json :=
  Json.mkObj (entries.map fun (key, value) => (key, toJson value))

instance : ToJson LibraryEntry where
  toJson entry := Json.mkObj <|
    [("id", toJson entry.id), ("meaning", translatedText entry.meaning)] ++
    (entry.rewrite.toList.map fun r => ("rewrite", toJson r)) ++
    ([("name", entry.name), ("label", entry.label), ("signature", entry.signature),
      ("declaration", entry.declaration), ("origin", entry.origin), ("source", entry.source),
      ("doc", entry.doc), ("revisit", entry.revisit), ("example", entry.example)]
      : List (String × String)).filterMap fun (k, v) =>
        if v.isEmpty then none else some (k, toJson v)

instance : ToJson LibraryExample where
  toJson ex := Json.mkObj [("kind", toJson ex.kind), ("title", translatedText ex.title),
    ("header", toJson ex.header), ("body", toJson ex.body)]

instance : ToJson Library where
  toJson lib := Json.mkObj [("theorems", toJson lib.theorems),
    ("definitions", toJson lib.definitions), ("tactics", toJson lib.tactics),
    ("levels", toJson lib.levels), ("examples", toJson lib.examples),
    ("rewritePractice", toJson lib.rewritePractice)]

end Lean4Bricks
