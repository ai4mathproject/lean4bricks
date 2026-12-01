import { msg } from './i18n/ui.js';
// Requiring an end marker keeps the Wasm parser from treating an invalid
// suffix as the end of a successful tactic sequence during error recovery.
const guardedTactics = [
  'open Lean.Parser.Tactic in',
  'macro "brick_start " "{" body:tacticSeq "}" marker:str : tactic => do',
  '  if marker.raw.isMissing then Lean.Macro.throwError "incomplete proof syntax"',
  '  if marker.getString != "brick done" then Lean.Macro.throwError "incomplete proof"',
  '  `(tactic| ($body:tacticSeq))',
].join('\n');

export function proofDocument(level, body) {
  const prefix = [level.prelude, guardedTactics, level.theoremHeader, '  brick_start {'].join('\n') + '\n';
  const lines = body.replace(/\r\n?/g, '\n').split('\n');
  const source = prefix + lines.map(line => '    ' + line).join('\n')
    + '\n    done\n  } "brick done"\n#print axioms brickChallenge\n';
  const firstBodyLine = prefix.split('\n').length;
  return {
    source, firstBodyLine, lastBodyLine: firstBodyLine + lines.length - 1,
    witnessLine: source.split('\n').length - 1,
  };
}

export function remainingGoals(message) {
  return message.replace(/^unsolved goals\s*/, '').split(/\n\s*\n(?=case |⊢|[^\n]* : )/).flatMap(text => {
    const lines = text.trim().split('\n');
    const goalStart = lines.findIndex(line => line.startsWith('⊢'));
    if (goalStart < 0) return [];
    const named = lines[0].startsWith('case ');
    return [{
      name: named ? lines[0].slice(5) : '',
      context: lines.slice(named ? 1 : 0, goalStart),
      target: lines.slice(goalStart).join('\n').replace(/^⊢\s*/, ''),
    }];
  });
}

// A trace is issued only between complete, one-line palette actions. Free Lean
// code keeps its original layout, including scopes, quotations and bullets.
function instrument(steps) {
  const lines = [], originalLine = [], traceAt = new Map();
  for (const [i, text] of steps.entries()) {
    lines.push(text);
    originalLine.push(i + 1);
    if (i + 1 < steps.length) {
      traceAt.set(lines.length, i + 1);
      lines.push('trace_state');
      originalLine.push(i + 1);
    }
  }
  return { body: lines.join('\n'), originalLine, traceAt };
}

export function makeProofChecker(compile) {
  // Only open, kernel-backed intermediate states are replayed. A full Run
  // always elaborates the entire theorem and checks its own axiom report.
  let cachedLevel;
  const previews = new Map();
  function remember(key, state) {
    if (previews.size >= 100 && !previews.has(key)) previews.delete(previews.keys().next().value);
    previews.set(key, state);
  }
  return async (level, body, onProgress, { steps, preview = false } = {}) => {
    if (!body.trim()) {
      return { ok: false, goals: [level.statement], diagnostics: [], message: msg("放入一块积木，或写下第一步证明。", "Add a block or write the first proof step.") };
    }
    if (cachedLevel !== level) { cachedLevel = level; previews.clear(); }
    const traceable = Array.isArray(steps) && steps.length > 0 && steps.length <= 100
      && steps.every(s => typeof s === 'string' && !s.includes('\n') && s.trim() === s)
      && steps.join('\n') === body;
    if (preview && traceable && previews.has(body)) return previews.get(body);
    const trace = traceable ? instrument(steps) : null;
    const doc = proofDocument(level, trace?.body ?? body);
    const result = await compile(doc.source, {
      onProgress, levelId: level.id, trustedPreludeLength: level.prelude.length,
    });
    const messages = result.diagnostics || [];
    const evidence = /['‘](?:[\w.]+\.)?brickChallenge['’] (?:does not depend on any axioms|depends on axioms:\s*\[[^\]]*\])/;
    const witness = messages.find(d =>
      d.line === doc.witnessLine && d.severity === 'info' && evidence.test(d.message));
    const errors = messages.filter(d => d.severity === 'error');
    const axioms = witness?.message.match(/depends on axioms:\s*\[([^\]]*)\]/)?.[1]
      .split(',').map(name => name.trim()) || [];
    const placeholder = messages.some(d => d.severity === 'warning' && /declaration uses ['‘`]?sorry/.test(d.message))
      || (!errors.length && axioms.includes('sorryAx'));
    const extraAxioms = axioms.filter(name => !['sorryAx', 'propext', 'Classical.choice', 'Quot.sound'].includes(name));
    const goalStates = [];
    const isOpen = d => d.line === doc.lastBodyLine + 1 && /^unsolved goals\b/.test(d.message);
    const incomplete = errors.length > 0 && errors.every(isOpen) && !placeholder;
    const observed = new Map();
    const playerLines = body.replace(/\r\n?/g, '\n').split('\n');
    const editorColumn = (line, column) => 1 + Array.from(playerLines[line - 1] || '')
      .slice(0, Math.max(0, column - 4)).join('').length;
    const diagnostics = messages.filter(d => {
      if (d === witness) return false;
      const step = trace?.traceAt.get(d.line - doc.firstBodyLine);
      if (step && d.severity === 'info') {
        const states = remainingGoals(d.message);
        if (states.length) observed.set(step, states);
        return false;
      }
      if (isOpen(d)) {
        const states = remainingGoals(d.message);
        goalStates.push(...states);
        if (states.length) return false;
      }
      return true;
    }).map(d => {
      if (d.line == null || d.line < doc.firstBodyLine) return d;
      const relative = Math.min(d.line, doc.lastBodyLine) - doc.firstBodyLine;
      const line = trace?.originalLine[relative] ?? relative + 1;
      const end = d.endLine - doc.firstBodyLine;
      const endLine = trace?.originalLine[end] ?? end + 1;
      return {
        ...d, line,
        ...(d.line <= doc.lastBodyLine ? {sourceLine:line, sourceColumn:editorColumn(line, d.column ?? 4)} : {}),
        ...(d.line <= doc.lastBodyLine && d.endLine >= d.line && d.endLine <= doc.lastBodyLine && d.endColumn != null
          ? {sourceEndLine:endLine, sourceEndColumn:editorColumn(endLine, d.endColumn)} : {}),
      };
    });
    // When a tactic fails, keep the real state immediately before it. Goals
    // from subsequent parser/elaborator recovery belong to a different state.
    const firstError = diagnostics.find(d => d.severity === 'error');
    if (!incomplete && firstError) {
      goalStates.length = 0;
      const before = observed.get(firstError.sourceLine - 1);
      if (before) goalStates.push(...before);
    }
    const beforeError = Boolean(firstError && !incomplete && goalStates.length);
    const story = !!level.storyAxiom && extraAxioms.length === 1 &&
      (extraAxioms[0] === level.storyAxiom ||
       (extraAxioms[0].startsWith('_private.') && extraAxioms[0].endsWith('.' + level.storyAxiom)));
    const ok = Boolean(result.ok && witness && !placeholder && (!extraAxioms.length || story) && !errors.length);
    const completion = ok ? (story ? 'story' : 'proof') : null;
    let message;
    if (placeholder) message = msg("证明中还有占位符，请补全相应的步骤。", "The proof contains a placeholder. Complete the missing steps.");
    else if (completion === 'story') message = msg("本关借用一个假设来完成剧情。费马大定理本身还需要另行证明。", "This epilogue uses a story assumption. A mathematical proof of Fermat’s Last Theorem has not been verified here.");
    else if (ok) message = msg("证明已通过 Lean 检查。", "Lean verified this proof.");
    else if (incomplete) message = msg("还有目标需要证明。", "There are open goals.");
    else if (!errors.length && extraAxioms.length) message = msg("证明使用了本课程以外的公理：{axioms}", "This proof uses axioms outside the course: {axioms}", {axioms:extraAxioms.join(', ')});
    else if (!witness && result.ok) message = msg("Lean 未能确认本关的证明结果。", "Lean did not return a verification result for this level’s theorem.");
    const response = { ok, completion, incomplete, beforeError, placeholder, goals: goalStates.map(goal => goal.target), goalStates, diagnostics, message };
    if (trace && witness && !placeholder) {
      // A rewrite using a local hypothesis needs its type at that step, before
      // rewriting. Contexts after an elaboration error may be recovery data.
      const rewriteContexts = {};
      const through = ok || incomplete ? steps.length : firstError?.sourceLine || 0;
      for (const [count, states] of observed) {
        if (count < through && states.length && /^(?:repeat\s+)?(?:rw|rewrite|nth_rewrite)\b/u.test(steps[count] || '')) {
          rewriteContexts[count] = states[0].context;
        }
      }
      response.rewriteContexts = rewriteContexts;
    }
    if (trace && witness && (ok || incomplete) && cachedLevel === level) {
      for (const [count, states] of observed) {
        remember(steps.slice(0, count).join('\n'), {
          ok: false, completion: null, incomplete: true, goals: states.map(s => s.target),
          goalStates: states, diagnostics: [], message: msg("还有目标需要证明。", "There are open goals."),
        });
      }
      if (incomplete) remember(body, response);
    }
    return response;
  };
}
