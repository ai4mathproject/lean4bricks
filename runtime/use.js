// A comma supplies two successive witnesses. A parenthesized pair is still
// one witness. Leave the final property open even for a definitional equality.
export const useTactic = [
  'macro "use " w:term : tactic => `(tactic| refine Exists.intro $w ?_)',
  'macro "use " x:term ", " y:term : tactic => `(tactic| refine Exists.intro $x (Exists.intro $y ?_))',
].join('\n');
