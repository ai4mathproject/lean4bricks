const messages = {
  zh: { forward: '从左到右', reverse: '从右到左', replace: '换成', unknown: '请查看 Lean 改写表达式', goal: '目标', at: '作用于' },
  en: { forward: 'Left to right', reverse: 'Right to left', replace: 'becomes', unknown: 'See the Lean rewrite expression', goal: 'goal', at: 'In' },
  de: { forward: 'Von links nach rechts', reverse: 'Von rechts nach links', replace: 'wird zu', unknown: 'Siehe Lean-Ausdruck', goal: 'Ziel', at: 'In' },
  es: { forward: 'De izquierda a derecha', reverse: 'De derecha a izquierda', replace: 'se convierte en', unknown: 'Consulta la expresión de Lean', goal: 'objetivo', at: 'En' },
  fr: { forward: 'De gauche à droite', reverse: 'De droite à gauche', replace: 'devient', unknown: 'Voir l’expression Lean', goal: 'but', at: 'Dans' },
  it: { forward: 'Da sinistra a destra', reverse: 'Da destra a sinistra', replace: 'diventa', unknown: 'Vedi l’espressione Lean', goal: 'obiettivo', at: 'In' },
  ko: { forward: '왼쪽에서 오른쪽으로', reverse: '오른쪽에서 왼쪽으로', replace: '대신', unknown: 'Lean 재작성 식을 확인하세요', goal: '목표', at: '적용 위치' },
  pt: { forward: 'Da esquerda para a direita', reverse: 'Da direita para a esquerda', replace: 'passa a', unknown: 'Consulte a expressão Lean', goal: 'objetivo', at: 'Em' },
  ru: { forward: 'Слева направо', reverse: 'Справа налево', replace: 'заменяется на', unknown: 'См. выражение Lean', goal: 'цель', at: 'Где:' },
  uk: { forward: 'Зліва направо', reverse: 'Справа наліво', replace: 'замінюється на', unknown: 'Див. вираз Lean', goal: 'ціль', at: 'Де:' },
};

const identifier = /^[\p{L}_][\p{L}\p{N}_'₀-₉]*$/u;
const declarations = new WeakMap();
const endpoints = {
  zh:['左端', '右端'], en:['left side', 'right side'], de:['linke Seite', 'rechte Seite'],
  es:['lado izquierdo', 'lado derecho'], fr:['côté gauche', 'côté droit'], it:['lato sinistro', 'lato destro'],
  ko:['좌변', '우변'], pt:['lado esquerdo', 'lado direito'], ru:['левая часть', 'правая часть'], uk:['ліва частина', 'права частина'],
};

// Read the direction of each top-level rule in a Lean rewrite list. Leave
// elaborate syntax to Lean when it cannot be displayed unambiguously here.
export function rewriteRules(source) {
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
      const arrow = /^(?:←|<-)\s*/u.exec(item);
      const term = item.slice(arrow?.[0].length || 0).trim();
      if (!term) return {rules:[]};
      rules.push({term, reverse:!!arrow});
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
  if (!identifier.test(name) || !args.every(arg => identifier.test(arg) || /^\d+$/u.test(arg))) return null;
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

export function rewriteOptionLabel(source, level, context, fallback) {
  const rules = rewriteRules(source)?.rules;
  if (!rules?.length) return fallback;
  if (rules.length === 1) {
    const rule = rules[0], schema = replacement(rule.term, level, context);
    if (schema) return (rule.reverse ? '← ' : '→ ') + rule.term + ' · ' + schema.sides.join(' ' + schema.relation + ' ');
  }
  return optionDirection(source) + fallback.replace(/^(?:←|<-)\s*/u, '');
}

// A theorem's explicit example arguments belong to the exercise script. Both
// menus start from the rule; a student's existing or manually supplied argument
// remains a valid current value without being offered as a model answer.
export function rewriteMenu(block, presets, level, hard) {
  if (!/^(?:repeat\s+)?(?:rw|rewrite|nth_rewrite)\b/u.test(block.code)) return presets;
  const options = new Map();
  const known = courseEquations(level);
  const original = new Set(presets.map(p => p.value));
  for (const opt of presets) {
    let value = opt.value;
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
    const parsed = rewriteRules(source);
    const names = rules.map(r => (r.reverse ? '← ' : '→ ') + r.term).join(', ')
      + (parsed.location ? ' at ' + parsed.location : '');
    let label = names;
    if (hard) {
      label = rewriteOptionLabel(source, level, undefined, names.replace(/^(?:←|→)\s*/u, ''));
      if (rules.length === 1 && !replacement(rules[0].term, level, undefined)) {
        label = names + ' · ' + (rules[0].reverse ? '?lhs ← ?rhs' : '?rhs ← ?lhs');
      }
    }
    options.set(value, {value, label, free:!original.has(value)});
  }
  return [...options.values()];
}

export function optionDirection(source) {
  const list = rewriteRules(source)?.rules;
  if (!list?.length) return '';
  return list.map(r => r.reverse ? '←' : '→').join(' ') + ' ';
}

export function paintRewrite(host, source, level, context, match = null, difficulty = 'hard') {
  const result = describeRewrite(source, level, context);
  host.replaceChildren();
  host.hidden = !result || (difficulty === 'easy' && !match);
  if (host.hidden) return;
  const doc = host.ownerDocument;
  const lang = (doc.documentElement.lang || 'zh').toLowerCase().split('-')[0];
  const t = messages[lang] ?? messages.en;
  if (!result.rules.length) { host.textContent = t.unknown; return; }
  for (const {term, reverse, sides} of result.rules) {
    const row = doc.createElement('div');
    row.className = 'rewrite-rule';
    const label = doc.createElement('span');
    label.className = 'rewrite-arrow';
    label.textContent = reverse ? t.reverse : t.forward;
    row.append(label);
    if (!sides && !match) {
      const rule = doc.createElement('code');
      rule.textContent = term;
      row.append(rule);
    }
    // Destination ← source, regardless of whether Lean uses lemma or ← lemma.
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
    arrow.textContent = ' ← ';
    const explanation = from + ' ' + t.replace + ' ' + to;
    detail.setAttribute('role', 'math');
    detail.setAttribute('aria-label', explanation);
    detail.title = explanation;
    detail.append(destination, arrow, original);
    row.append(detail);
    host.append(row);
  }
  if (result.location) {
    const scope = doc.createElement('small');
    scope.textContent = t.at + ' ' + result.location.replaceAll('⊢', t.goal);
    host.append(scope);
  }
}
