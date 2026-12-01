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

// Observe the *parsed* top-level tactics. The numeric markers are outside the
// learner's proof and provide separate diagnostic locations for each boundary.
// In particular, adding observations cannot complete an unfinished tactic or
// change the scope of a bullet, a nested proof, or a multiline custom brick.
const tracedTactics = [
  'open Lean Lean.Parser.Tactic in',
  'macro "brick_steps " origin:str "{" body:tacticSeq "}" marker:str "[" bounds:num,* "]" : tactic => do',
  '  if marker.raw.isMissing || marker.getString != "brick done" then Macro.throwError "incomplete proof syntax"',
  '  let some start := origin.raw.getTailPos? | Macro.throwError "missing start"',
  '  let marks := bounds.getElems',
  '  let mut atMark := 0',
  '  let sequence := body.raw[0]',
  '  if sequence.getKind != `Lean.Parser.Tactic.tacticSeq1Indented then return ← `(tactic| ($body:tacticSeq))',
  '  let members := sequence[0]',
  '  let mut items := #[]',
  '  for i in [:members.getNumArgs] do',
  '    let child := members[i]',
  '    if i % 2 == 0 then',
  '      if let some p := child.getPos? then',
  '        let offset := p.byteIdx - start.byteIdx',
  '        while atMark < marks.size && marks[atMark]!.getNat < offset do',
  '          atMark := atMark + 1',
  '        if let some mark := marks[atMark]? then',
  '          if mark.getNat == offset then',
  '            let ids ← withRef mark.raw `(tactic| all_goals (set_option pp.raw true in show_term skip))',
  '            let states ← withRef mark.raw `(tactic| trace_state)',
  '            items := items ++ #[ids.raw, mkNullNode, states.raw, mkNullNode]',
  '            atMark := atMark + 1',
  '    items := items.push child',
  '  let body : TSyntax `Lean.Parser.Tactic.tacticSeq := ⟨body.raw.setArg 0 (sequence.setArg 0 (members.setArgs items))⟩',
  '  `(tactic| ($body:tacticSeq))',
].join('\n');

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
  const prefix = [level.prelude, trace ? tracedTactics : guardedTactics, level.theoremHeader,
    trace ? '  brick_steps "start" {' : '  brick_start {'].join('\n') + '\n';
  const lines = body.replace(/\r\n?/g, '\n').split('\n');
  const anchors = trace ? ' [\n' + trace.marks.map(n => '    ' + n).join(',\n') + '\n  ]' : '';
  const source = prefix + lines.map(line => '    ' + line).join('\n')
    + '\n    done\n  } "brick done"' + anchors + '\n#print axioms brickChallenge\n';
  const firstBodyLine = prefix.split('\n').length;
  const lastBodyLine = firstBodyLine + lines.length - 1;
  return {source, firstBodyLine, lastBodyLine, witnessLine:source.split('\n').length - 1,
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
      if (d === witness) return false;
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
    if (boundaries && witness && !placeholder && (!extraAxioms.length || story)) {
      const through = ok || incomplete ? steps.length : errorStep;
      const stepGoals = boundaries.map((goals, i) =>
        i <= through && (goals?.length || !axioms.includes('sorryAx')) ? goals : null);
      response.stepGoals = stepGoals;
      const rewriteContexts = {};
      stepGoals.forEach((states, i) => {
        if (states?.length && /^(?:repeat\s+)?(?:rw|rewrite|nth_rewrite)\b/u.test(steps[i] || '')) {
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
