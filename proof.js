import {parseFocusedSimp} from './ui/focused-simp.js';
import { msg } from './i18n/ui.js';
import { traceImport } from './runtime/trace-import.mjs';

const utf8 = new TextEncoder();
function brickBoundaries(steps) {
  // Byte offsets are relative to the end of the opening string literal.
  let offset = utf8.encode(' {\n').length, line = 1;
  const marks = [], startLines = [];
  for (const step of [...steps, 'done']) {
    startLines.push(line);
    const lines = step.replace(/\r\n?/g, '\n').split('\n');
    let first;
    for (const text of lines) {
      const indent = text.match(/^\s*/u)[0];
      if (first === undefined && indent.length < text.length) first = offset + 4 + utf8.encode(indent).length;
      offset += 5 + utf8.encode(text).length; // Four spaces and a newline.
      line++;
    }
    // A blank or non-tactic row won't coincide with a parsed tactic.
    marks.push(first ?? offset - 1);
  }
  return {marks, startLines};
}

export function proofDocument(level, body, steps) {
  const trace = steps && brickBoundaries(steps);
  const prefix = [traceImport.trimEnd(), level.prelude, level.theoremHeader,
    trace ? '  brick_steps "start" {' : '  brick_start {'].join('\n') + '\n';
  const lines = body.replace(/\r\n?/g, '\n').split('\n');
  const anchors = trace ? ' [\n' + trace.marks.map(n => '    ' + n).join(',\n') + '\n  ]' : '';
  const source = prefix + lines.map(line => '    ' + line).join('\n')
    + '\n    done\n  } "brick done"' + anchors + '\n#print axioms brickChallenge\n';
  const firstBodyLine = prefix.split('\n').length;
  const lastBodyLine = firstBodyLine + lines.length - 1;
  const witnessLine = source.split('\n').length - 1;
  // The Init-only worker cannot run arbitrary Lean metaprograms. On lessons
  // that ask for a derivation, inspect Lean's fully qualified proof term.
  const inspect = level.disabledTheorems?.length || level.showProofTerm
    ? (level.disabledTheorems?.length ? 'set_option pp.raw true in\n' : '') +
      'set_option pp.fullNames true in\nset_option pp.proofs true in\n#print brickChallenge\n'
    : '';
  return {source:source+inspect, firstBodyLine, lastBodyLine, witnessLine,
    termLine:inspect ? witnessLine + inspect.split('\n').length - 1 : null,
    firstTraceLine:trace ? lastBodyLine + 3 : null, stepLines:trace?.startLines};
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

function traceBoundaries(messages, doc) {
  if (!doc.stepLines) return null;
  const markers = doc.stepLines.map(() => ({ids:[], states:null}));
  for (const diagnostic of messages) {
    const marker = markers[diagnostic.line - doc.firstTraceLine];
    if (!marker || diagnostic.severity !== 'info') continue;
    // show_term skip with raw printing yields the actual focused metavariable;
    // all_goals visits those metavariables in the same order as trace_state.
    const id = /^Try this:\s+(?:\[apply\] )?(?:refine|exact) (\?[^\s]+)$/u.exec(diagnostic.message)?.[1];
    if (id) marker.ids.push(id);
    else if (!diagnostic.message.trim()) marker.states = [];
    else if (diagnostic.message.includes('⊢')) marker.states = remainingGoals(diagnostic.message);
  }
  return markers.map(({ids,states}) => states && ids.length === states.length &&
    new Set(ids).size === ids.length ? states.map((s, i) => ({id:ids[i], ...s})) : null);
}

function withoutIds(goals) {
  return goals.map(({name, context, target}) => ({name, context, target}));
}

// The course limits tactics in all three editors. Lean still checks the proof
// itself, including alternative terms, names and orders chosen by the player.
function practiceError(level, body) {
  const allowed = new Set(level.blocks.map(b => b.code.split(' ')[0]));
  // A renamed local fact can use the same approved closed computation.
  const computation = line => line.replace(/^have\s+[\p{L}_][\p{L}\p{M}\p{N}_'₀-₉]*\s*:/u,'have :');
  const numeric = new Set(level.fixtures.valid[0].split('\n').filter(s => s.includes('by decide')).map(computation));
  const line = body.split(/\r?\n/u).findIndex(raw => {
    const step = raw.trim().replace(/^·\s*/u, '');
    if (!step || step.startsWith('--') || numeric.has(computation(step))) return false;
    const op = step.split(/\s/u)[0];
    if (op==='conv' && allowed.has('simp')) {
      return !level.blocks.some(b=>b.argumentKind==='location' && parseFocusedSimp(b,step));
    }
    if (op === 'simp' && allowed.has(op)) {
      return step !== 'simp' && !/^simp\s+at\s+[\p{L}_][\p{L}\p{M}\p{N}_'₀-₉]*$/u.test(step);
    }
    return !allowed.has(op) || (op === 'decide' && step !== 'decide')
      || /[;{}]|<\|>|\b(?:by|simp|simp_all|norm_num|ring|ring_nf|omega|grind|aesop|native_decide|run_tac|sorry|admit)\b|(?:apply|exact)\?/u.test(step);
  });
  if (line < 0) return null;
  const message = msg('请使用本关的基础积木。可用策略为 ', 'Use this level’s basic tactics. Available tactics are ') + [...allowed].join(', ');
  return {ok:false, goals:[level.statement], message, diagnostics:[
    {severity:'error',line:line+1,sourceLine:line+1,sourceColumn:1,message},
  ]};
}

// Reject using the theorem under study as the solution, including aliases
// such as h.symm. A reverse rewrite generates Eq.symm internally. The
// learner did not cite the theorem in that case, so allow this derivation.
function disabledDependency(level, printed, body) {
  const constants=new Set(printed.match(/[\p{L}_][\p{L}\p{M}\p{N}_']*(?:\.[\p{L}_][\p{L}\p{M}\p{N}_']*)*/gu));
  for (const name of level.disabledTheorems) {
    if (!constants.has(name)) continue;
    if (name==='Eq.symm') {
      const commands=body.replace(/\/-[\s\S]*?-\/|--[^\n]*/gu,' ');
      if (!/(?:^|[^\p{L}\p{M}\p{N}_'])symm(?![\p{L}\p{M}\p{N}_'])/u.test(commands)) continue;
    }
    return name;
  }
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
      return { ok: false, goals: [level.statement], diagnostics: [], message: msg("选择策略或输入证明。", "Add a block or write the first proof step.") };
    }
    if (level.guidedPractice) {
      const error = practiceError(level, body);
      if (error) return error;
    }
    if (cachedLevel !== level) { cachedLevel = level; previews.clear(); }
    const traceable = Array.isArray(steps) && steps.length > 0
      && steps.every(s => typeof s === 'string')
      && steps.join('\n') === body;
    if (preview && traceable && previews.has(body)) return previews.get(body);
    const doc = proofDocument(level, body, traceable ? steps : undefined);
    const result = await compile(doc.source, {
      onProgress, levelId: level.id, trustedPreludeLength: level.prelude.length,
    });
    const messages = result.diagnostics || [];
    const evidence = /['‘](?:[\w.]+\.)?brickChallenge['’] (?:does not depend on any axioms|depends on axioms:\s*\[[^\]]*\])/;
    const witness = messages.find(d =>
      d.line === doc.witnessLine && d.severity === 'info' && evidence.test(d.message));
    const printed = doc.termLine && messages.find(d=>d.line===doc.termLine &&
      d.severity==='info' && d.message.includes('brickChallenge'));
    const errors = messages.filter(d => d.severity === 'error');
    const axioms = witness?.message.match(/depends on axioms:\s*\[([^\]]*)\]/)?.[1]
      .split(',').map(name => name.trim()) || [];
    const placeholder = messages.some(d => d.severity === 'warning' && /declaration uses ['‘`]?sorry/.test(d.message))
      || (!errors.length && axioms.includes('sorryAx'));
    const extraAxioms = axioms.filter(name => !['sorryAx', 'propext', 'Classical.choice', 'Quot.sound'].includes(name));
    const goalStates = [];
    const isOpen = d => d.line === doc.lastBodyLine + 1 && /^unsolved goals\b/.test(d.message);
    const incomplete = errors.length > 0 && errors.every(isOpen) && !placeholder;
    const boundaries = traceBoundaries(messages, doc);
    const playerLines = body.replace(/\r\n?/g, '\n').split('\n');
    const editorColumn = (line, column) => 1 + Array.from(playerLines[line - 1] || '')
      .slice(0, Math.max(0, column - 4)).join('').length;
    const diagnostics = messages.filter(d => {
      if (d === witness || d === printed) return false;
      if (boundaries && d.severity === 'info' &&
          d.line >= doc.firstTraceLine && d.line < doc.firstTraceLine + boundaries.length) return false;
      if (isOpen(d)) {
        const states = remainingGoals(d.message);
        goalStates.push(...states);
        if (states.length) return false;
      }
      return true;
    }).map(d => {
      if (d.line == null || d.line < doc.firstBodyLine) return d;
      const relative = Math.min(d.line, doc.lastBodyLine) - doc.firstBodyLine;
      const line = relative + 1;
      const endLine = d.endLine - doc.firstBodyLine + 1;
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
    const errorStep = doc.stepLines?.findLastIndex(line => line <= firstError?.sourceLine) ?? -1;
    if (!incomplete && firstError) {
      goalStates.length = 0;
      const before = doc.stepLines?.[errorStep] === firstError.sourceLine && boundaries?.[errorStep];
      if (before) goalStates.push(...withoutIds(before));
    }
    const beforeError = Boolean(firstError && !incomplete && goalStates.length);
    const story = !!level.storyAxiom && extraAxioms.length === 1 &&
      (extraAxioms[0] === level.storyAxiom ||
       (extraAxioms[0].startsWith('_private.') && extraAxioms[0].endsWith('.' + level.storyAxiom)));
    // Check transitive dependencies, including indirect use through a lemma.
    const usesChoice = level.withoutChoice && axioms.some(a=>a==='Classical.choice' || a==='choice');
    const blocked = level.disabledTheorems?.length && printed && !placeholder && result.ok && !errors.length
      ? disabledDependency(level,printed.message,body) : null;
    const missingTerm = doc.termLine && !printed;
    const ok = Boolean(!blocked && !missingTerm && !usesChoice && result.ok && witness && !placeholder && (!extraAxioms.length || story) && !errors.length);
    const completion = ok ? (story ? 'story' : 'proof') : null;
    let message;
    if (placeholder) message = msg("证明中还有占位符，请补全相应的步骤。", "The proof contains a placeholder. Complete the missing steps.");
    else if (blocked) message = msg(
      '这一步引用了本关要推导的定理 {name}。请从已有条件出发，再试一种证明。回到后面的关卡就能使用这条定理。',
      'This proof invokes {name}, the very theorem to derive here. Start from the given assumptions instead. You can use the theorem in later exercises.', {name:blocked});
    else if (missingTerm && result.ok) message=msg('未能核对证明所用的定理，请重试。','Could not verify the proof dependencies. Try again.');
    else if (usesChoice && !errors.length) message = msg(
      '这份证明依赖经典选择公理。本关请只用题目给出的假设完成推理。',
      'This proof relies on classical choice. For this exercise use the given assumptions instead.');
    else if (completion === 'story') message = msg("本关借用一个假设来完成剧情。费马大定理本身还需要另行证明。", "This epilogue uses a story assumption. A mathematical proof of Fermat’s Last Theorem has not been verified here.");
    else if (ok) message = msg("证明已通过 Lean 检查。", "Lean verified this proof.");
    else if (incomplete) message = msg("还有目标需要证明。", "There are open goals.");
    else if (!errors.length && extraAxioms.length) message = msg("证明使用了本课程以外的公理：{axioms}", "This proof uses axioms outside the course: {axioms}", {axioms:extraAxioms.join(', ')});
    else if (!witness && result.ok) message = msg("Lean 未能确认本关的证明结果。", "Lean did not return a verification result for this level’s theorem.");
    const response = { ok, completion, incomplete, beforeError, placeholder, goals: goalStates.map(goal => goal.target), goalStates, diagnostics, message };
    if (blocked) response.blockedTheorem=blocked;
    if (ok && printed && level.showProofTerm) {
      response.leanTerm=printed.message;
      response.axiomReport=witness.message;
    }
    if (boundaries && witness && !placeholder && (!extraAxioms.length || story)) {
      const through = ok || incomplete ? steps.length : errorStep;
      const stepGoals = boundaries.map((goals, i) =>
        i <= through && (goals?.length || !axioms.includes('sorryAx')) ? goals : null);
      response.stepGoals = stepGoals;
      const rewriteContexts = {};
      stepGoals.forEach((states, i) => {
        if (states?.length && /^(?:repeat\s+)?(?:rw|rewrite|nth_rewrite|nth_rw)\b/u.test(steps[i] || '')) {
          rewriteContexts[i] = states[0].context;
        }
      });
      response.rewriteContexts = rewriteContexts;
      if ((ok || incomplete) && cachedLevel === level) {
        for (let i = Math.max(1, steps.length - 100); i < steps.length; i++) {
          if (!stepGoals[i]?.length) continue;
          const states = withoutIds(stepGoals[i]);
          remember(steps.slice(0, i).join('\n'), {
            ok: false, completion: null, incomplete: true, goals: states.map(s => s.target),
            goalStates: states, diagnostics: [], message: msg("还有目标需要证明。", "There are open goals."),
          });
        }
        if (incomplete) remember(body, response);
      }
    }
    return response;
  };
}
