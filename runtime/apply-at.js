// The core-only course subset of Mathlib.Tactic.ApplyAt: give the next
// explicit argument to the selected theorem. Lean infers implicit arguments.
// No proof search for earlier premises or insertion of missing arguments.
export const applyAtSyntax =
  'macro "apply " f:term " at " h:ident : tactic => `(tactic| replace $h:ident := $f $h:ident)';

export function enableApplyAt(level) {
  const block=level.blocks.find(b=>b.code==='apply {arg}');
  if (!block || block.applyAt) return;
  // Define the syntax outside any open section in the lesson.
  level.prelude=applyAtSyntax+'\n'+level.prelude;
  block.applyAt=true;
}
