// Supply one witness per brick. Keep the property (even a reflexive equality)
// open for students to prove, and let the goal determine the witness type.
export const useTactic = 'macro "use " w:term : tactic => `(tactic| refine Exists.intro $w ?_)';
