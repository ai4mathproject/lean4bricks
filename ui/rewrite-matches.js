import {observationFile as script, observationErrors as errorsIn} from './lean-observation.js';
import {remainingGoals} from '../proof.js';
import {rewriteRules} from './rewrite-direction.js';

const identifier = /^[\p{L}_][\p{L}\p{N}_'₀-₉]*(?:\.[\p{L}_][\p{L}\p{N}_'₀-₉]*)*$/u;
const failedMatch = /did not find an occurrence|did not find instance of the pattern/i;
const unavailable = reason => ({available:false, matches:[], reason});
const empty = () => ({available:true, matches:[], truncated:false, next:null});
function stateAt(diagnostics, line) {
  const log = diagnostics.find(d => d.severity === 'info' && d.line === line && d.message.includes('⊢'));
  return log && remainingGoals(log.message)[0];
}
function localType(state, name) {
  for (const line of state?.context || []) {
    const split = line.indexOf(' : ');
    if (split >= 0 && line.slice(0,split).trim().split(/\s+/u).includes(name)) return line.slice(split+3);
  }
  return null;
}

// Read the binder names of the term Lean actually elaborated in this goal.
// Refuse higher-order/premise-heavy signatures that cannot be safely exposed.
function signature(type) {
  if (!type) return null;
  let body = type.trim();
  const names = [];
  let implicit = false;
  while (body.startsWith('∀ ')) {
    body = body.slice(2).trimStart();
    while (body[0] !== ',') {
      const open = body[0], close = {'(':')','{':'}','[':']','⦃':'⦄'}[open];
      if (!close) return null;
      if (open !== '(') implicit = true;
      let depth = 1, i = 1;
      while (i < body.length && depth) {
        if (body[i] === open) depth++;
        if (body[i] === close) depth--;
        i++;
      }
      if (depth) return null;
      const decl = body.slice(1,i-1);
      const colon = decl.indexOf(' : ');
      if (colon < 1) return null;
      const binders = decl.slice(0,colon).trim().split(/\s+/u);
      if (binders.some(n => !identifier.test(n)) || names.length + binders.length > 10) return null;
      names.push(...binders);
      body = body.slice(i).trimStart();
    }
    body = body.slice(1).trimStart();
  }
  const relation = rootRelation(body);
  return relation && {names, implicit, relation:relation.op};
}

function rootRelation(text) {
  let depth = 0, connective = false, negation = false;
  const eqs = [], iffs = [];
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if ('([{⟨⦃'.includes(ch)) { depth++; continue; }
    if (')]}⟩⦄'.includes(ch)) { depth--; continue; }
    if (depth !== 0) continue;
    if (ch === '∀' || ch === '∃') return null;  // binder scope extends past commas
    if (ch === '→' || ch === '∧' || ch === '∨') connective = true;
    if (ch === '¬') negation = true;
    if (text[i-1] !== ' ' || text[i+1] !== ' ') continue;
    if (ch === '=') eqs.push(i);
    if (ch === '↔') iffs.push(i);
  }
  if (depth) return null;
  // Iff binds more weakly than equality, conjunction, and disjunction.
  // Arrow and iff together are best left unlabelled without a syntax tree.
  if (iffs.length === 1 && !/ → /u.test(text)) return {op:'↔',at:iffs[0]};
  return eqs.length === 1 && !iffs.length && !connective && !negation ? {op:'=',at:eqs[0]} : null;
}

function markerProgram(arity, relation) {
  const indices = Array.from({length:arity}, (_,i) => i);
  const universes = indices.map(i => 'v' + i).join(' ');
  const types = indices.map(i => '{B' + i + ' : Sort v' + i + '}').join(' ');
  const params = indices.map(i => '(x' + i + ' : B' + i + ')').join(' ');
  const args = indices.map(i => 'x' + i).join(' ');
  const slots = ['left','right',...indices.map(i => 'x' + i)];
  const notation = slots.join(' "¦" ');
  const tp = relation === '↔' ? '{left right : Prop}' : '{α : Sort u} {left right : α}';
  return [
    'namespace BrickRewriteObservation',
    'universe u ' + universes,
    'set_option linter.unusedVariables false',
    'def marked {α : Sort u} ' + types + ' (left right : α) ' + params + ' : α := right',
    'theorem liftRule ' + tp + ' ' + types + ' (proof : left ' + relation + ' right) ' + params
      + ' : left ' + relation + ' marked left right ' + args + ' := proof',
    'end BrickRewriteObservation',
    'local notation:max "✦(" ' + notation + ' ")✦" => BrickRewriteObservation.marked ' + slots.join(' '),
  ].join('\n');
}

function markerPositions(type = '') {
  const points = [];
  let shape = '', start = 0;
  const compact = value => value.replace(/[()\s]/gu, '');
  for (const raw of (type || '').matchAll(/✦\(([\s\S]*?)\)✦/gu)) {
    shape += compact(type.slice(start,raw.index));
    const values = raw[1].split('¦').map(s => s.trim());
    points.push({at:raw.index, offset:shape.length, values});
    shape += compact(values[0]);
    start = raw.index + raw[0].length;
  }
  shape += compact((type || '').slice(start));
  return {shape,points};
}

function target(state, location) {
  return location === '⊢' ? state?.target : localType(state, location);
}

function markerLemma(term, rule, sig) {
  const args = sig.names.map((_,i) => 'brMatchArg' + i);
  const fn = identifier.test(term) ? '@' + term : '(' + term + ')';
  const applied = '(' + [fn, ...args].join(' ') + ')';
  const proof = rule.reverse ? (sig.relation === '↔' ? 'Iff.symm ' : 'Eq.symm ') + applied : applied;
  const body = 'BrickRewriteObservation.liftRule (' + proof + ') ' + args.join(' ');
  return 'have brMatchMarked := ' + (args.length ? 'fun ' + args.join(' ') + ' => ' : '') + body;
}

function explicitApplication(term) {
  const parts = [];
  let depth = 0, start = 0;
  for (let i = 0; i <= term.length; i++) {
    const c = term[i];
    if (c === '(') depth++;
    else if (c === ')') depth--;
    if (depth < 0) return null;
    if (!depth && (i === term.length || /\s/u.test(c))) {
      if (i > start) parts.push(term.slice(start,i));
      start = i + 1;
    }
  }
  if (depth || parts.length < 2 || !identifier.test(parts[0]) || parts.some(p => p.includes(':=') || p === '_')) return null;
  return parts;
}

function substituteTerm(term, concrete) {
  return [term, ...concrete.map(value => identifier.test(value) || /^\d+$/u.test(value) ? value : '(' + value + ')')].join(' ');
}

/**
 * Probe one rule in the full Lean context, isolated from the graded theorem.
 * marked is definitionally its RHS. Lean's actual occurrence-specific rewrite
 * therefore records the instantiated endpoints and parameters in the target.
 * Run the original, unmarked rule too to check the exact tactic we give back.
 */
export function makeRewriteMatchChecker(compile) {
  let cachedLevel;
  const cache = new Map();
  return async (level, prefixSource, baseTactic, {start = 1, instances = false, signal} = {}) => {
    signal?.throwIfAborted();
    if (!Number.isSafeInteger(start) || start < 1 || !Number.isSafeInteger(start + 16)) return unavailable('invalid-page');
    if (cachedLevel !== level) { cache.clear(); cachedLevel = level; }
    const key = JSON.stringify([prefixSource,baseTactic,start,instances]);
    let entry = cache.get(key);
    if (!entry) {
      const controller = new AbortController();
      entry = {controller, readers:0, finished:false};
      const job = entry;
      job.promise = inspect(level, prefixSource, baseTactic, start, compile, controller.signal)
        .then(page => instances && page.available ? verifyInstances(level,prefixSource,baseTactic,page,compile,controller.signal) : page)
        .catch(error => { if (cache.get(key) === job) cache.delete(key); throw error; })
        .finally(() => { job.finished = true; });
      if (cache.size >= 24) cache.delete(cache.keys().next().value);
      cache.set(key,job);
    }
    entry.readers++;
    let onAbort;
    try {
      if (!signal) return await entry.promise;
      const cancelled = new Promise((_,reject) => {
        onAbort = () => reject(signal.reason);
        signal.addEventListener('abort', onAbort, {once:true});
      });
      return await Promise.race([entry.promise,cancelled]);
    } finally {
      if (onAbort) signal.removeEventListener('abort',onAbort);
      if (--entry.readers === 0 && !entry.finished) {
        entry.controller.abort();
        if (cache.get(key) === entry) cache.delete(key);
      }
    }
  };
}

async function inspect(level, prefix, base, pageStart, compile, signal) {
  if (!/^\s*(?:rw|rewrite)\s*\[/u.test(base)) return unavailable('unsupported-rule');
  const data = rewriteRules(base);
  if (data?.rules.length !== 1) return unavailable('unsupported-rule');
  const rule = data.rules[0], term = rule.term, location = data.location || '⊢';
  if (location !== '⊢' && !identifier.test(location)) return unavailable('unsupported-location');
  // Terms are passed to Lean as terms; a command sequence is not a rewrite rule.
  if (/[;\n\r]/u.test(term)) return unavailable('unsupported-rule');
  const options = {levelId:level.id, trustedPreludeLength:level.prelude.length};
  const meta = script(level);
  const expr = identifier.test(term) ? '@' + term : '(' + term + ')';
  const supplied = explicitApplication(term);
  const metadata = ['have brMatchSignature := ' + expr];
  if (supplied) metadata.push('have brMatchOriginal := @' + supplied[0]);
  metadata.push('trace_state');
  const row = meta.example(prefix, metadata);
  const first = await compile(meta.source(), options);
  signal.throwIfAborted();
  const errors = errorsIn(first.diagnostics,row);
  if (errors.length) {
    if (errors.every(d => d.line === row.focus && /no goals to be solved/i.test(d.message))) return empty();
    return unavailable('unknown-rule-or-state');
  }
  const initial = stateAt(first.diagnostics, row.positions.at(-1));
  const before = target(initial,location);
  const sig = signature(localType(initial, 'brMatchSignature'));
  if (!sig || !before) return unavailable('unsupported-signature');
  const full = supplied && signature(localType(initial,'brMatchOriginal'));
  const positional = full && full.names.length === supplied.length - 1 + sig.names.length;
  const explicit = positional ? supplied.slice(1).map((value,i) => ({name:full.names[i],value,explicit:true})) : [];
  const marker = markerProgram(sig.names.length,sig.relation);
  const marked = markerLemma(term,rule,sig);
  const rules = '[' + (rule.reverse ? '← ' : '') + term + ']';
  const at = location === '⊢' ? '' : ' at ' + location;
  const matches = [];
  let automatic = markerPositions(), autoAfter;
  const pageSize = 16;
  for (let start = pageStart; ; ) {
    const group = script(level, marker);
    let defaultRow, actualDefault;
    if (start === pageStart) {
      defaultRow = group.example(prefix, [marked, 'rewrite [brMatchMarked]' + at, 'trace_state']);
      actualDefault = group.example(prefix, ['rewrite ' + rules + at, 'trace_state']);
    }
    const probes = [];
    // Typical school goals have one or two matches. Grow only when every
    // occurrence in a batch exists. Probe one more to distinguish an exact
    // page boundary from a real continuation, without limiting later pages.
    const batchSize = Math.min(start === pageStart ? 4 : 8, pageSize - matches.length + 1);
    const end = start + batchSize - 1;
    for (let n = start; n <= end; n++) {
      const command = 'rewrite (occs := .pos [' + n + ']) ';
      const tactic = command + rules + at;
      probes.push({n, tactic, tagged: group.example(prefix,[marked,command + '[brMatchMarked]' + at,'trace_state']),
        actual:group.example(prefix,[tactic,'trace_state'])});
    }
    signal.throwIfAborted();
    const {diagnostics} = await compile(group.source(),options);
    signal.throwIfAborted();
    if (diagnostics.some(d => d.severity === 'error' && d.line < (defaultRow || probes[0].tagged).header)) {
      return unavailable('marker-unavailable');
    }
    if (defaultRow && !errorsIn(diagnostics,defaultRow).length) {
      automatic = markerPositions(target(stateAt(diagnostics,defaultRow.positions[2]),location));
    }
    if (actualDefault && !errorsIn(diagnostics,actualDefault).length) {
      autoAfter = target(stateAt(diagnostics,actualDefault.positions[1]),location);
    }
    for (const {n,tactic,tagged,actual} of probes) {
      const failures = errorsIn(diagnostics,actual);
      if (failures.length) {
        if (failures.every(d => d.line === actual.positions[0] && failedMatch.test(d.message))) {
          return {available:true,matches,truncated:false,next:null};
        }
        // A dependent occurrence can make the motive ill-typed even though
        // later occurrences of the same pattern are legal rewrites.
        if (failures.every(d => d.line === actual.positions[0] && /motive is not type correct/i.test(d.message))) continue;
        if (failures.some(d => /pattern to be substituted is a metavariable/i.test(d.message))) return unavailable('pattern-needs-argument');
        return unavailable('rewrite-unavailable');
      }
      if (matches.length === pageSize) return {available:true,matches,truncated:true,next:n};
      if (errorsIn(diagnostics,tagged).length) return unavailable('marker-unavailable');
      const written = target(stateAt(diagnostics,tagged.positions[2]),location);
      const one = markerPositions(written);
      const found = one.points;
      const after = target(stateAt(diagnostics,actual.positions[1]),location);
      if (found.length !== 1 || !after || found[0].values.length !== sig.names.length + 2) return unavailable('observation-unavailable');
      const [from,to,...args] = found[0].values;
      const assignments = [...explicit, ...sig.names.map((name,i) => ({name:positional ? full.names[explicit.length + i] : name,value:args[i]}))];
      // Equal renderings may refer to different shadowed variables. Check the
      // position as well as the inferred arguments before marking an auto match.
      const sameRule = automatic.shape === one.shape
        ? automatic.points.filter(m => m.values.every((v,i) => v === found[0].values[i])) : [];
      const autoCount = sameRule.some(m => m.offset === found[0].offset) ? sameRule.length : 0;
      const relation = location === '⊢' && rootRelation(written);
      const side = relation ? (found[0].at < relation.at ? 'left' : 'right') : undefined;
      matches.push({occurrence:n,location,side,from,to,assignments,
        tactic:level.nativeRewrite && autoCount === 1 ? base : tactic,before,after,
        instantiatedTerm:substituteTerm(sig.implicit && identifier.test(term) ? '@' + term : term,args),auto:autoCount > 0,autoCount,autoAfter:autoCount ? autoAfter : undefined});
    }
    start = end + 1;
  }
}

// A single-occurrence proof does not establish that a pretty-printed instance
// is valid input, or which equal occurrences a normal rw will replace together.
async function verifyInstances(level, prefix, base, page, compile, signal) {
  const {rules:[rule], location} = rewriteRules(base);
  const file = script(level), rows = new Map(), results = new Map();
  for (const match of page.matches) {
    const term = match.instantiatedTerm;
    if (!term || /[\r\n]/u.test(term) || rows.has(term) || results.has(term)) continue;
    if (term === rule.term && match.auto && match.autoAfter) {
      results.set(term,{term,after:match.autoAfter});
      continue;
    }
    const rewrite = 'rewrite [' + (rule.reverse ? '← ' : '') + term + ']' + (location ? ' at ' + location : '');
    rows.set(term,file.example(prefix,[rewrite,'trace_state']));
  }
  if (rows.size) {
    signal.throwIfAborted();
    const {diagnostics} = await compile(file.source(),{levelId:level.id,trustedPreludeLength:level.prelude.length});
    signal.throwIfAborted();
    for (const [term,row] of rows) {
      if (errorsIn(diagnostics,row).length) continue;
      const after = target(stateAt(diagnostics,row.positions[1]),location || '⊢');
      if (after) results.set(term,{term,after});
    }
  }
  return {...page,matches:page.matches.map(match=>({...match,instance:results.get(match.instantiatedTerm)}))};
}
