import { activeLocale, msg } from '../i18n/ui.js';

const messages = {
  zh: { replace: '换成', goal: '目标', at: '作用于' },
  en: { replace: 'becomes', goal: 'goal', at: 'In' },
  de: { replace: 'wird zu', goal: 'Ziel', at: 'In' },
  es: { replace: 'se convierte en', goal: 'objetivo', at: 'En' },
  fr: { replace: 'devient', goal: 'but', at: 'Dans' },
  it: { replace: 'diventa', goal: 'obiettivo', at: 'In' },
  ko: { replace: '대신', goal: '목표', at: '적용 위치' },
  pt: { replace: 'passa a', goal: 'objetivo', at: 'Em' },
  ru: { replace: 'заменяется на', goal: 'цель', at: 'Где:' },
  uk: { replace: 'замінюється на', goal: 'ціль', at: 'Де:' },
};

function words(lang = activeLocale()) {
  return messages[lang.toLowerCase().split('-')[0]] ?? messages.en;
}

const identifier = /^[\p{L}_][\p{L}\p{N}_'₀-₉]*$/u;
const declarations = new WeakMap();
const endpoints = {
  zh:['左端', '右端'], en:['left side', 'right side'], de:['linke Seite', 'rechte Seite'],
  es:['lado izquierdo', 'lado derecho'], fr:['côté gauche', 'côté droit'], it:['lato sinistro', 'lato destro'],
  ko:['좌변', '우변'], pt:['lado esquerdo', 'lado direito'], ru:['левая часть', 'правая часть'], uk:['ліва частина', 'права частина'],
};

// Read the direction of each top-level rule in a Lean rewrite list. Leave
// elaborate syntax to Lean when it cannot be displayed unambiguously here.
function parseRewrite(source, edits) {
  const head = /^\s*(?:repeat\s+)?(?:nth_rewrite\s+[0-9]+|rw|rewrite)\b\s*(?:\(occs := \.pos \[\d+\]\)\s*)?/u.exec(source);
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

function replacement(term, level, context) {
  const [name, ...args] = term.split(/\s+/u);
  if (!name.split('.').every(segment => identifier.test(segment))
      || !args.every(arg => identifier.test(arg) || /^\d+$/u.test(arg))) return null;
  for (const item of context || []) {
    const match = /^([\p{L}_][\p{L}\p{N}_']*)\s*:\s+(.+)$/u.exec(item);
    if (match?.[1] === name) return args.length ? null : equation(match[2]);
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

export function rewriteOptionLabel(source, level, context, fallback, showSchema = true) {
  const rewrite = describeRewrite(source, level, context);
  if (!rewrite?.rules.length) return fallback;
  const t = words();
  const labels = rewrite.rules.map(({term, reverse, sides}) => {
    const label = reverse ? '← ' + term : term;
    if (!showSchema) return label;
    const [from, to] = sides ?? (reverse ? ['?rhs', '?lhs'] : ['?lhs', '?rhs']);
    return label + ' · ' + from + ' → ' + to;
  });
  return labels.join(', ') + (rewrite.location ? ' · ' + t.at + ' ' + rewrite.location.replaceAll('⊢', t.goal) : '');
}

// A theorem's explicit example arguments belong to the exercise script. Both
// menus start from the rule; a student's existing or manually supplied argument
// remains a valid current value without being offered as a model answer.
export function rewriteMenu(block, presets, level, hard, context) {
  if (!/^(?:repeat\s+)?(?:rw|rewrite|nth_rewrite)\b/u.test(block.code)) return presets;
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
      if (head !== rule.term && known.has(head)) value = value.replace(rule.term, () => head);
    }
    const source = block.code.replace('{arg}', () => value);
    rules = rewriteRules(source)?.rules;
    if (!rules?.length || options.has(value)) continue;
    const label = rewriteOptionLabel(source, level, context, opt.label, hard);
    options.set(value, {value, label, free:!original.has(value)});
  }
  return [...options.values()];
}

export function paintRewrite(host, source, level, context, match = null, difficulty = 'hard') {
  const result = describeRewrite(source, level, context);
  host.replaceChildren();
  host.hidden = !result || (!result.rules.length && !result.invalidForward) || (difficulty === 'easy' && !match && !result.invalidForward);
  if (host.hidden) return;
  const doc = host.ownerDocument;
  const lang = (doc.documentElement.lang || 'zh').toLowerCase().split('-')[0];
  const t = words(lang);
  if (!result.rules.length) {
    host.textContent = msg('请写 rw [h]', 'Use rw [h]');
    return;
  }
  for (const {term, reverse, sides} of result.rules) {
    const row = doc.createElement('div');
    row.className = 'rewrite-rule';
    if (!sides && !match) {
      const rule = doc.createElement('code');
      rule.textContent = reverse ? '← ' + term : term;
      row.append(rule);
    }
    // When the equation is unknown, name its sides instead of inventing terms.
    const [left, right] = difficulty === 'hard' ? ['?lhs', '?rhs'] : (endpoints[lang] ?? endpoints.en);
    const [from, to] = match?.from && match?.to ? [match.from, match.to]
      : sides ?? (reverse ? [right, left] : [left, right]);
    const detail = doc.createElement('span');
    detail.className = 'rewrite-pair';
    const destination = doc.createElement('code'), original = doc.createElement('code');
    destination.textContent = to;
    original.textContent = from;
    const arrow = doc.createElement('span');
    arrow.textContent = ' → ';
    const explanation = from + ' ' + t.replace + ' ' + to;
    detail.setAttribute('role', 'math');
    detail.setAttribute('aria-label', explanation);
    detail.title = explanation;
    detail.append(original, arrow, destination);
    row.append(detail);
    host.append(row);
  }
  if (match?.before && match.resultingExpression && match.before !== match.resultingExpression
      && (match.before !== match.from || match.resultingExpression !== match.to)) {
    const comparison = doc.createElement('div');
    comparison.className = 'rewrite-comparison';
    comparison.setAttribute('role', 'group');
    comparison.setAttribute('aria-label', match.location === '⊢' ? t.goal : match.location);
    const before = doc.createElement('code'), after = doc.createElement('code');
    before.textContent = match.before;
    after.textContent = match.resultingExpression;
    before.setAttribute('aria-label', msg('改写前：{value}', 'Before: {value}', {value:match.before}));
    after.setAttribute('aria-label', msg('改写后：{value}', 'After: {value}', {value:match.resultingExpression}));
    const arrow = doc.createElement('span');
    arrow.setAttribute('aria-hidden','true');
    arrow.textContent = ' ⇒ ';
    comparison.append(before, arrow, after);
    host.append(comparison);
  }
  if (result.location) {
    const scope = doc.createElement('small');
    scope.textContent = t.at + ' ' + result.location.replaceAll('⊢', t.goal);
    host.append(scope);
  }
}
