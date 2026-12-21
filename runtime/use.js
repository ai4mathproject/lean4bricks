// A comma supplies two successive witnesses. A parenthesized pair is still
// one witness. Leave the final property open even for a definitional equality.
function witnessMacros(after) {
  function macro(args,proof) {
    const body='refine '+proof;
    return 'macro "use " '+args+' : tactic => `(tactic| '+(after?'('+body+'; '+after+')':body)+')';
  }
  return [
    macro('w:term','Exists.intro $w ?_'),
    macro('x:term ", " y:term','Exists.intro $x (Exists.intro $y ?_)'),
  ].join('\n');
}

export const useTactic=witnessMacros();

// For an image defined using an embedding, the final check can compare
// inputs directly when both sides are visibly applications of the same map.
// This supplies no coordinates and leaves the equality for the player.
export function useForEmbedding(map) {
  return witnessMacros('try apply congrArg ('+map+')');
}
