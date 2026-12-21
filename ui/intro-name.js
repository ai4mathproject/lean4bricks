// Prefer the name written in a universal quantifier. After an introduction
// advance through the course's ordered choices without shadowing a local.
export function introName(target,used,names,current) {
  const binder=/^∀\s*\(?\s*([\p{L}_][\p{L}\p{M}\p{N}_'₀-₉]*)(?=[\s,:])/u.exec(target)?.[1];
  if (binder && binder!=='_' && !used.has(binder)) return binder;
  if (current && !used.has(current)) return current;
  const start=names.indexOf(current)+1;
  const available=[...names.slice(start),...names.slice(0,start)].filter(name=>!used.has(name));
  if (!start && available.includes('h')) return 'h';
  if (available.length) return available[0];
  let n=1;
  while (used.has('h'+n)) n++;
  return 'h'+n;
}

// Only group variables that Lean prints in a single typed binder. A following
// implication still requires a separate decision to introduce its hypothesis.
export function introGroup(target,used) {
  const match=/^∀\s*\(([\p{L}\p{M}\p{N}_' ]+)\s*:/u.exec(target);
  if (!match) return null;
  const names=match[1].trim().split(/\s+/u);
  if (names.length<2 || names.some(n=>n==='_' || used.has(n))) return null;
  return names.join(' ');
}
