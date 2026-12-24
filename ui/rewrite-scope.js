import {rewriteRules} from './rewrite-direction.js';

const identifier = /^[\p{L}_][\p{L}\p{M}\p{N}_'₀-₉]*$/u;

// Keep the whole bracketed list intact, including explicit arguments and
// directions. An absent suffix always means the current goal.
export function atLocation(source, location='⊢') {
  if (!rewriteRules(source)?.rules.length) return source;
  const command = source.slice(0,source.lastIndexOf(']')+1);
  return location && location!=='⊢' ? command+' at '+location : command;
}

export function bindings(context) {
  const rows = context.join('\n').replace(/\n[ \t]+/gu,' ').split('\n');
  const entries = new Map();
  for(const row of rows) {
    const match = /^([^:]+?)\s*:\s+(.+)$/u.exec(row);
    if (!match) continue;
    for (const name of match[1].trim().split(/\s+/u)) {
      if (identifier.test(name)) entries.set(name,match[2]);
    }
  }
  return entries;
}

// Inspect the outer relation, not an equality buried inside a conjunction,
// a function argument, or a proof term. Lean validates the resulting tactic.
function relation(type) {
  const body = type.replace(/^(?:∀[^,]*,\s*)+/u,'');
  let depth=0, eq=false, logical=false;
  for (let i=0;i<body.length;i++) {
    const c=body[i];
    if ('([{⟨⦃'.includes(c)) depth++;
    else if (')]}⟩⦄'.includes(c)) depth--;
    if (depth) continue;
    if ('→∀∃'.includes(c) || (c==='=' && body[i-1]===':')) return false;
    if (c==='↔') return true;
    if ('∧∨¬'.includes(c)) logical=true;
    if (c==='=') eq=true;
  }
  return eq && !logical;
}

// Course setup is available in the full reference. Keep live hypotheses and
// introduced variables in the proof panel, including renamed ones.
export function practiceContext(level,context=[]) {
  if (!level?.referenceBindings) return context;
  const setup=new Set(level.referenceBindings);
  // Lean wraps long binder types after the colon. Filter complete
  // declarations, not physical lines that might leak parts of a theorem.
  const declarations=context.join('\n').replace(/\n[ \t]+/gu,' ').split('\n').filter(Boolean);
  return declarations.filter(row=>{
    const name=row.split(/\s+:\s+/u,1)[0].trim();
    return !setup.has(name) && !/^inst✝/u.test(name);
  });
}

function locationsFor(local,heads=[]) {
  const props=new Set([...local].filter(([,type])=>type==='Prop').map(([name])=>name));
  const predicates=new Set([...local].filter(([,type])=>/→\s*Prop$/u.test(type)).map(([name])=>name));
  const locations=new Map();
  for (const [name,type] of local) {
    // An implication ending in a proposition is a fact too. Functions
    // returning data (such as Nat → Nat) must not become destinations.
    const conclusion=type.split(/\s*→\s*/u).at(-1);
    const head=conclusion.split(/\s+/u)[0];
    if (props.has(conclusion) || predicates.has(head) || heads.includes(head) || /[=↔∧∨≠≤≥<>∣∈∉⊆⊊¬∀∃]|^(?:True|False)$/u.test(type)) {
      locations.set(name,type);
    }
  }
  return locations;
}

export function hypothesisLocations(context=[],level) {
  return locationsFor(bindings(practiceContext(level,context)),level?.propositionHeads);
}

export function rewriteScope(level, context=[], presets=[]) {
  const local=bindings(context);
  const locations=hypothesisLocations(context,level);
  const rules=new Set();
  const add=name=>{
    rules.add('rw ['+name+']');
    rules.add('rw [← '+name+']');
  };
  for (const [name,type] of local) {
    if (!type.startsWith('∀') && relation(type)) add(name);
  }
  const known=new Set((level.priorTheorems ?? []).map(t=>t.name));
  for (const source of presets) {
    const parsed=rewriteRules(source);
    if (!parsed?.rules.length) continue;
    // A sample solution may introduce a local name much later in the proof.
    if (parsed.rules.every(({term})=>{
      const name=term.split(/[.\s]/u)[0];
      return !identifier.test(name) || local.has(name) || known.has(name);
    })) rules.add(atLocation(source));
  }
  for (const [name,type] of local) if (type.startsWith('∀') && relation(type)) add(name);
  // Some course lemmas live in the prelude rather than the local context.
  for (const {name,declaration} of level.priorTheorems ?? []) {
    if (local.has(name) || !declaration?.startsWith(name+' : ')) continue;
    const type=declaration.slice(name.length+3);
    if (relation(type)) add(name);
  }
  return {locations,rules:[...rules]};
}
