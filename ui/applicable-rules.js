import {anonymousHeader} from './theorem-binders.js';
import {parseFocusedSimp} from './focused-simp.js';

// Probe the active goal using the same Lean environment as the actual brick.
// The UI supplies its course inventory; Lean decides which rules apply.
function probeTactic(source,level) {
  if (/[\r\n;]/u.test(source)) return null;
  if (/^(?:apply|exact|refine|rw|rewrite|nth_rewrite|nth_rw)\b/u.test(source)) return {code:source};
  if (/^simp(?: at [\p{L}_][\p{L}\p{N}\p{M}_'₀-₉]*)?$/u.test(source) ||
      level.blocks?.some(block=>parseFocusedSimp(block,source))) return {code:source};
  if (/^repeat rw\b/u.test(source)) return {code:source.slice(7)};
  const simp = /^simp\s+(?:only\s+)?(\[[^\n]+\])(?:\s+(at\s+[\p{L}\p{N}_'.]+))?$/u.exec(source);
  if (simp) {
    // An ordinary simp can succeed using other lemmas, or close by reflexivity.
    // Ask Lean which of the proposed lemmas it actually used.
    return {code:'simp? only ' + simp[1] + (simp[2] ? ' ' + simp[2] : ''), simp:true};
  }
  return null;
}

export function makeApplicableRulesChecker(compile) {
  let lastLevel, lastPrefix;
  const answers = new Map();
  return async (level, prefix, candidates, {signal} = {}) => {
    const list = [...new Set(candidates)];
    if (level !== lastLevel || prefix !== lastPrefix) {
      answers.clear(); lastLevel = level; lastPrefix = prefix;
    }
    const results = new Map(list.filter(rule => answers.has(rule)).map(rule => [rule, answers.get(rule)]));
    const pending = list.filter(rule => !results.has(rule));
    for (let i = 0; i < pending.length; i += 8) {
      signal?.throwIfAborted();
      const lines = level.prelude.split('\n');
      const jobs = [];
      for (const rule of pending.slice(i, i + 8)) {
        const probe = probeTactic(rule,level);
        if (!probe) { results.set(rule, null); continue; }
        const header = lines.length + 2;
        lines.push('', ...anonymousHeader(level.theoremHeader).split('\n'));
        if (prefix.trim()) lines.push(...prefix.split('\n').map(s => '  ' + s));
        lines.push('  focus', '    ' + probe.code);
        const tactic = lines.length;
        lines.push('    trace "brick rule checked"');
        jobs.push({rule, header, tactic, end:lines.length, simp:probe.simp});
      }
      if (!jobs.length) continue;
      const {diagnostics} = await compile(lines.join('\n') + '\n', {levelId:level.id, trustedPreludeLength:level.prelude.length});
      signal?.throwIfAborted();
      for (const job of jobs) {
        const ds = diagnostics.filter(d => d.line >= job.header && d.line <= job.end);
        const errors = ds.filter(d => d.severity === 'error' && !(d.line === job.header && /^unsolved goals\b/u.test(d.message)));
        const invalidPrefix = errors.some(d => d.line < job.tactic);
        let matched = !errors.length && ds.some(d => d.line === job.end && d.severity === 'info' && d.message === 'brick rule checked');
        if (matched && job.simp) matched = ds.some(d => d.line === job.tactic && /simp only \[[^\]]+\]/u.test(d.message));
        results.set(job.rule, invalidPrefix ? null : matched);
      }
    }
    if (lastLevel === level && lastPrefix === prefix) {
      for (const [rule, value] of results) if (value !== null) answers.set(rule, value);
    }
    const applicable = list.filter(rule => results.get(rule) === true);
    const uncertain = list.filter(rule => results.get(rule) == null);
    return {available:uncertain.length < list.length || !list.length, applicable, uncertain};
  };
}
