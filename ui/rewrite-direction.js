const identifier = /^[\p{L}_][\p{L}\p{N}_'₀-₉]*$/u;
const declarations = new WeakMap();
// Read the direction of each top-level rule in a Lean rewrite list. Leave
// elaborate syntax to Lean when it cannot be displayed unambiguously here.
function parseRewrite(source, edits) {
  const head = /^\s*(?:repeat\s+)?(?:(?:nth_rewrite|nth_rw)\s+[0-9]+|rw|rewrite)\b\s*(?:\(occs := \.pos \[\d+\]\)\s*)?/u.exec(source);
  if (!head) return null;
  const rest = source.slice(head[0].length);
  if (!rest.startsWith('[') || /--|\/-|["`«»\n\r]/u.test(rest)) return { rules:[] };
  const closes = { '[':']', '(':')', '{':'}', '⟨':'⟩' };
  const stack = [']'];
  const rules = [];
  let start = 1;
  for (let i = 1; i < rest.length; i++) {
    const c = rest[i];
    if (c in closes) { stack.push(closes[c]); continue; }
    if (c === ',' && stack.length === 1 || c === ']' && stack.length === 1) {
      const item = rest.slice(start, i).trim();
      const arrow = /^(←|<-|→|->)\s*/u.exec(item);
      const reverse = arrow?.[1] === '←' || arrow?.[1] === '<-';
      if (arrow && !reverse && !edits) return {rules:[], invalidForward:true};
      if (edits && arrow) {
        const offset = head[0].length + start + rest.slice(start, i).indexOf(item);
        edits.push({offset, length:arrow[0].length, text:reverse ? '← ' : ''});
      }
      const term = item.slice(arrow?.[0].length || 0).trim();
      if (!term) return {rules:[]};
      rules.push({term, reverse});
      if (c === ',') { start = i + 1; continue; }
      const tail = rest.slice(i + 1).trim();
      if (!tail) return {rules};
      const loc = /^at\s+([\p{L}\p{N}_'⋆*⊢\s]+)$/u.exec(tail);
      return loc ? {rules, location:loc[1].trim()} : {rules:[]};
    }
    if (')]}⟩'.includes(c) && stack.pop() !== c) return {rules:[]};
  }
  return {rules:[]};
}

export function rewriteRules(source) { return parseRewrite(source); }

// Course presets can label the forward direction explicitly. Only normalize
// tokens in a recognized top-level rule list. Free Lean source stays verbatim.
export function canonicalRewritePreset(source) {
  const edits = [];
  if (!parseRewrite(source, edits)?.rules.length) return source;
  for (const {offset, length, text} of edits.reverse()) {
    source = source.slice(0, offset) + text + source.slice(offset + length);
  }
  return source;
}

function equation(text) {
  const closers = { '(':')', '[':']', '{':'}', '⟨':'⟩' };
  const stack = [];
  const value = text.trim();
  if (/["«»`]|--|\/-|\b(?:if|fun|match|let|by)\b/u.test(value)) return null;
  let relation = -1, logical = false, wrapped = value.startsWith('(');
  for (let i = 0; i < value.length; i++) {
    const c = value[i];
    if (c in closers) { stack.push(closers[c]); continue; }
    if (')]}⟩'.includes(c)) {
      if (stack.pop() !== c) return null;
      if (!stack.length && i < value.length - 1) wrapped = false;
      continue;
    }
    if (stack.length) continue;
    if ('→∀∃'.includes(c)) return null;
    if ('∧∨¬≠<>≤≥'.includes(c)) logical = true;
    if (c !== '=' && c !== '↔') continue;
    if (relation >= 0 || !/\s/u.test(value[i - 1] || '') || !/\s/u.test(value[i + 1] || '')) return null;
    relation = i;
  }
  if (!stack.length && wrapped) return equation(value.slice(1, -1));
  if (stack.length || relation < 0 || (value[relation] === '=' && logical)) return null;
  return {relation:value[relation], sides:[value.slice(0, relation), value.slice(relation + 1)]
    .map(s => s.trim().replace(/\((\d+)\s*:\s*(?:ℕ|Nat|MyNat)\)/gu, '$1'))};
}

function courseEquations(level) {
  let facts = declarations.get(level);
  if (facts) return facts;
  facts = new Map();
  if (level.referencePage) {
    for (const entry of level.referencePage.theorems) {
      const template = entry.rewrite;
      if (template) facts.set(entry.name, {relation:template.iff ? '↔' : '=',
        sides:[template.left, template.right], params:template.params || []});
    }
    declarations.set(level, facts);
    return facts;
  }
  // Display only declarations with simple explicit natural-number binders.
  // Other lemmas still have an accurate direction and retain their Lean term.
  for (const line of (level.prelude || '').split('\n')) {
    const match = /^theorem\s+([\w']+)\s*((?:\([^()]*\)\s*)*):\s*(.+?)\s*:=/u.exec(line);
    if (!match) continue;
    const factsForName = equation(match[3]);
    const params = [];
    const binders = [...match[2].matchAll(/\(([^()]+)\)/gu)];
    if (!factsForName || !binders.every(b => /^[\w'\s]+\s*:\s*(?:ℕ|Nat|MyNat)$/u.test(b[1]))) continue;
    for (const b of binders) params.push(...b[1].split(':')[0].trim().split(/\s+/u));
    facts.set(match[1], {...factsForName, params});
  }
  declarations.set(level, facts);
  return facts;
}

// Strip outer universal binders only for displaying an uninstantiated rule.
// As soon as Lean returns a match, the editor shows the instantiated sides.
function ruleEquation(type) {
  const body = type.replace(/^(?:∀[^,]*,\s*)+/u,'');
  return equation(body.replace(/(?<![:=<>])=(?![=>])/gu,' = ').replace(/↔/gu,' ↔ '));
}

function replacement(term, level, context) {
  const [name, ...args] = term.split(/\s+/u);
  if (!name.split('.').every(segment => identifier.test(segment))
      || !args.every(arg => identifier.test(arg) || /^\d+$/u.test(arg))) return null;
  for (const item of context || []) {
    const match = /^([^:]+?)\s*:\s+(.+)$/u.exec(item);
    if (!match) continue;
    if (level.guidedPractice && match[1].split(/\s+/u).includes(name)) {
      return args.length ? null : ruleEquation(match[2]);
    }
    if (match[1]===name) return args.length ? null : equation(match[2]);
  }
  if (!args.length && level.guidedPractice) {
    const local = level.priorTheorems?.find(t=>t.name===name);
    if (local?.declaration?.startsWith(name+' : ')) return ruleEquation(local.declaration.slice(name.length+3));
  }
  const fact = courseEquations(level).get(name);
  if (!fact || args.length > fact.params.length) return null;
  const bindings = new Map(fact.params.map((p, i) => [p, args[i] && args[i] !== '_' ? args[i] : '?' + p]));
  return {relation:fact.relation, sides:fact.sides.map(side =>
    side.replace(/[\p{L}_][\p{L}\p{N}_']*/gu, token => bindings.get(token) ?? token))};
}

export function describeRewrite(source, level, context) {
  const result = rewriteRules(source);
  if (!result) return null;
  return {...result, rules:result.rules.map(rule => {
    const sides = replacement(rule.term, level, context)?.sides ?? null;
    return {...rule, sides:rule.reverse && sides ? [sides[1], sides[0]] : sides};
  })};
}

// Keep the theorem's written sides fixed, including when the rewrite runs backwards.
export function rewriteOptionLabel(source, level, context, fallback, match = null, compact = false) {
  const rewrite = describeRewrite(source, level, context);
  if (!rewrite?.rules.length) return fallback;
  const labels = rewrite.rules.map(({term, reverse, sides}) => {
    const alias=level?.rewriteLabels?.[term];
    if (alias) return (reverse ? '← ' : '')+(level.courseLocale==='zh' ? alias : term);
    const pair = match?.from && match?.to && rewrite.rules.length === 1 ? [match.from, match.to] : sides;
    if (!pair && compact) return (reverse ? '← ' : '')+term;
    const [lhs,rhs] = pair ? (reverse ? [pair[1],pair[0]] : pair) : ['?lhs','?rhs'];
    return reverse ? '<- ' + term + ' : ' + lhs + ' <- ' + rhs : term + ' : ' + lhs + ' → ' + rhs;
  });
  return labels.join(', ') + (rewrite.location ? ' at ' + rewrite.location : '');
}

export const isRewriteBlock = block => /^(?:repeat\s+)?(?:rw|rewrite|nth_rewrite|nth_rw)\b/u.test(block?.code || '');

const nthCommand = /^(?:nth_(?:rw|rewrite) ([1-9]\d*) |rewrite \(occs := \.pos \[([1-9]\d*)\]\) )(\[.*)$/u;
export function occurrenceOf(text) {
  const match = nthCommand.exec(text);
  const n = match && Number(match[1] || match[2]);
  return Number.isSafeInteger(n) ? n : null;
}
export function atOccurrence(text, n) {
  if (!Number.isSafeInteger(n) || n < 1) return null;
  const match = nthCommand.exec(text);
  return match && text.replace(/[1-9]\d*/u, String(n));
}
export function rewriteProbeRule(text) {
  const nth = nthCommand.exec(text);
  const base = nth ? 'rw ' + nth[3] : text;
  const parsed = rewriteRules(base);
  return /^(?:rw|rewrite)\s*\[/u.test(base) && parsed?.rules.length === 1 &&
    (!parsed.location || parsed.location === '⊢' || /^[\p{L}_][\p{L}\p{N}_'✝]*$/u.test(parsed.location)) ? base : null;
}

// Keep course presets in standard mode. For matching or schematic display,
// start from the theorem and let Lean infer its arguments.
export function rewriteMenu(block, presets, level, hard, context) {
  if (!isRewriteBlock(block)) return presets;
  const options = new Map();
  const known = courseEquations(level);
  const original = new Set(presets.map(p => p.value));
  const [prefix, suffix] = block.code.split('{arg}');
  for (const opt of presets) {
    const canonical = canonicalRewritePreset(block.code.replace('{arg}', () => opt.value));
    let value = suffix !== undefined && canonical.startsWith(prefix) && canonical.endsWith(suffix)
      ? canonical.slice(prefix.length, canonical.length - suffix.length) : opt.value;
    let rules = rewriteRules(block.code.replace('{arg}', () => value))?.rules;
    if (!rules?.length) {
      options.set(value, opt);
      continue;
    }
    if (rules.length === 1 && /^(?:rw|rewrite)\b/u.test(block.code)) {
      const rule = rules[0];
      const head = rule.term.split(/\s+/u)[0];
      if (hard && head !== rule.term && known.has(head)) value = value.replace(rule.term, () => head);
    }
    const source = block.code.replace('{arg}', () => value);
    rules = rewriteRules(source)?.rules;
    if (!rules?.length || options.has(value)) continue;
    const label = rewriteOptionLabel(source, level, context, opt.label);
    options.set(value, {value, label, free:!original.has(value)});
  }
  return [...options.values()];
}
