import { msg } from '../i18n/ui.js';
import { remainingGoals } from '../proof.js';

// The deployed core-only compiler exposes batch checking. Let Lean parse the
// entire proof and interleave read-only observations at real tactic boundaries.
// The probe never authorizes game progress. Code inside quotations is data.
const probeMacro = `namespace BrickCursor
open Lean
open Parser.Tactic
private meta def probe (token : String) (s : Syntax) (after : Bool) : MacroM (Array Syntax) := do
  let some a := s.getPos? | return #[]
  let some b := s.getTailPos? | return #[]
  let marker := Syntax.mkStrLit (token ++ ":" ++ toString a.byteIdx ++ ":" ++ toString b.byteIdx ++ ":" ++ (if after then "after" else "before"))
  let endMark := Syntax.mkStrLit (token ++ ":end")
  let start ← \`(tactic| trace $marker)
  let state ← \`(tactic| trace_state)
  let stop ← \`(tactic| trace $endMark)
  return #[start.raw, mkNullNode, state.raw, mkNullNode, stop.raw]
private meta partial def collectStates (token : String) (s : Syntax) : StateT (Array String) MacroM Syntax := do
  if s.getKind == \`Lean.Parser.Term.quot then return s
  if s.getKind == \`Lean.Parser.Tactic.«tactic_<;>_» then
    let left : TSyntax \`tactic := ⟨s[0]⟩
    let right : TSyntax \`tactic := ⟨s[2]⟩
    let l ← liftM (\`(tactic| ($left:tactic)) : MacroM _)
    let r ← liftM (\`(tactic| ($right:tactic)) : MacroM _)
    return (s.setArg 0 (← collectStates token l.raw)).setArg 2 (← collectStates token r.raw)
  let idx := if s.getKind == \`Lean.Parser.Tactic.tacticSeq1Indented then some 0 else if s.getKind == \`Lean.Parser.Tactic.tacticSeqBracketed then some 1 else none
  let some idx := idx | return s.setArgs (← s.getArgs.mapM (collectStates token))
  let members := s[idx]
  let mut items := #[]
  for i in [:members.getNumArgs] do
    let child := members[i]
    if i % 2 == 0 && !child.isMissing then
      if let some a := child.getPos? then
        if let some b := child.getTailPos? then
          modify (fun xs => xs.push (toString a.byteIdx ++ "-" ++ toString b.byteIdx))
      items := items ++ (← liftM (probe token child false)) ++ #[mkNullNode, ← collectStates token child, mkNullNode] ++ (← liftM (probe token child true))
    else
      items := items.push child
  return s.setArg idx (members.setArgs items)
macro "brick_cursor" token:str "{" body:tacticSeq "}" finish:str : tactic => do
  if finish.raw.isMissing || token.getString != finish.getString then Macro.throwError "incomplete probe syntax"
  let (tree, spans) ← (collectStates token.getString body.raw).run #[]
  let some origin := token.raw.getPos? | Macro.throwError "missing source position"
  let shape := Syntax.mkStrLit (token.getString ++ ":shape " ++ toString origin.byteIdx ++ ";" ++ String.intercalate "," spans.toList)
  let body : TSyntax \`Lean.Parser.Tactic.tacticSeq := ⟨tree⟩
  \`(tactic| (trace $shape; ($body:tacticSeq)))
end BrickCursor`;

const utf8 = new TextEncoder();
const unavailable = message => ({available: false, closed: false, goalStates: [], message});

function byteOffsets(body, start) {
  const offsets = [start];
  for (const char of body) {
    // Textarea positions count UTF-16; Lean Syntax ranges count UTF-8 bytes.
    if (char.length === 2) offsets.push(start);
    start += utf8.encode(char).length + (char === '\n' ? 4 : 0);
    offsets.push(start);
  }
  return offsets;
}

function editorOffset(offsets, byte) {
  let left = 0, right = offsets.length;
  while (left < right) {
    const middle = (left + right) >>> 1;
    if (offsets[middle] < byte) left = middle + 1;
    else right = middle;
  }
  return left;
}

// Only inspect the characters *between* Lean's syntax nodes. A comment,
// including an unfinished or nested block comment, keeps the preceding state.
function lastTokenEnd(text) {
  let depth = 0, end = 0;
  for (let i = 0; i < text.length; i++) {
    if (text.startsWith('/-', i)) { depth++; i++; continue; }
    if (depth) {
      if (text.startsWith('-/', i)) { depth--; i++; }
    } else if (text.startsWith('--', i)) {
      i = text.indexOf('\n', i);
      if (i === -1) break;
    } else if (!/[\s;]/u.test(text[i])) end = i + 1;
  }
  return end;
}

function collect(body, prefix, token, result) {
  // A precompiled course import keeps original line numbers but shortens its
  // UTF-8 prefix. Anchor all ranges to Lean's observed position of our marker.
  const headerTail = prefix.slice(prefix.lastIndexOf('"' + token + '"'));
  const prefixLines = prefix.split('\n').length - 1;
  const lines = body.split('\n');
  let firstError = Infinity;
  const unfinishedBranches = [];
  for (const d of result.diagnostics) {
    if (d.severity !== 'error') continue;
    const open = /^unsolved goals\b/u.test(d.message);
    const line = d.line - prefixLines - 1;
    // An unfinished top-level theorem is expected while typing. An unfinished
    // focused bullet/case is different: recovery may discard that subgoal.
    if (open && (line < 0 || line >= lines.length)) continue;
    if (!Number.isInteger(line) || line < 0) { firstError = -1; break; }
    if (line >= lines.length) continue;
    const column = Math.max(0, (d.column || 0) - 4);
    const offset = lines.slice(0,line).reduce((n, s) => n + s.length + 1, 0)
      + Array.from(lines[line]).slice(0, column).join('').length;
    if (open) unfinishedBranches.push({offset, states: remainingGoals(d.message)});
    else firstError = Math.min(firstError, offset);
  }
  // Some builds emit one combined trace message per top-level command.
  const log = result.diagnostics.filter(d => d.severity === 'info').map(d => d.message).join('\n').split('\n');
  const spans = new Map();
  for (let i = 0; i < log.length; i++) {
    if (!log[i].startsWith(token + ':')) continue;
    const tag = log[i].slice(token.length + 1);
    if (tag.startsWith('shape ')) {
      const [origin, pairs] = tag.slice(6).split(';');
      if (!pairs || !Number.isSafeInteger(Number(origin))) continue;
      const offsets = byteOffsets(body, Number(origin) + utf8.encode(headerTail).length + 4);
      for (const pair of pairs.split(',')) {
        const [a, b] = pair.split('-').map(Number);
        if (Number.isInteger(a) && Number.isInteger(b) && b > a) spans.set(pair, {
          start: editorOffset(offsets, a), end: editorOffset(offsets, b),
        });
      }
      continue;
    }
    const [a, b, side] = tag.split(':');
    const span = spans.get(a + '-' + b);
    if (!span || !['before', 'after'].includes(side)) continue;
    const rows = [];
    while (i + 1 < log.length && !log[i + 1].startsWith(token + ':')) rows.push(log[++i]);
    if (log[i + 1] !== token + ':end') continue;
    i++;
    const raw = rows.join('\n').trim();
    const states = remainingGoals(raw);
    if (raw && raw !== 'no goals' && !states.length) continue;
    (span[side] ??= []).push(...states);
  }
  const observed = [...spans.values()];
  let failedBranch;
  for (const {offset, states} of unfinishedBranches) {
    const local = observed.filter(s => s.start <= offset && offset < s.end)
      .sort((a,b) => (a.end - a.start) - (b.end - b.start))[0];
    const end = local?.end ?? offset;
    if (end <= firstError && (!failedBranch || end < failedBranch.end)) failedBranch = {end, states};
  }
  return {body, spans: observed, firstError, failedBranch};
}

function atCursor({body, spans, firstError, failedBranch}, caret) {
  if (failedBranch && caret >= failedBranch.end) {
    if (failedBranch.states.length && !lastTokenEnd(body.slice(failedBranch.end, caret))) {
      return {available:true, closed:false, goalStates:failedBranch.states, beforeError:true};
    }
    return unavailable(msg("前面的分支还有待证目标，此处没有可靠的策略状态。", "An earlier branch still has open goals. There is no reliable tactic state here."));
  }
  const width = s => s.end - s.start;
  // At an inner tactic show that branch. At a shared *end* choose the outer
  // action, e.g. a finished bullet returns to its outstanding sibling goals.
  const containing = spans.filter(s => s.start <= caret && caret < s.end).sort((a,b) => width(a) - width(b))[0];
  const preceding = spans.filter(s => s.end <= caret && (!containing || s.start >= containing.start))
    .sort((a,b) => b.end - a.end || width(b) - width(a))[0];
  const following = spans.filter(s => s.start > caret).sort((a,b) => a.start - b.start || width(b) - width(a))[0];
  let chosen = containing, side = 'before';
  if (preceding && containing?.start !== caret && !lastTokenEnd(body.slice(preceding.end, caret))) {
    chosen = preceding;
    side = 'after';
  } else if (containing && following && following.end <= containing.end) {
    // For a blank/comment line after "case left =>" or "·", the next
    // child runs inside that branch; its parent's pre-state is still unfocused.
    const start = preceding?.end ?? containing.start;
    if (caret >= start + lastTokenEnd(body.slice(start, following.start))) chosen = following;
  }
  if (!chosen && following && (!lastTokenEnd(body.slice(caret, following.start)) ||
    (!preceding && !lastTokenEnd(body.slice(0, following.start))))) chosen = following;
  if (!chosen || chosen.start > firstError) return unavailable(msg("光标处暂时没有可读取的策略状态。", "No tactic state is available at the cursor."));
  const beforeError = firstError >= chosen.start && firstError < chosen.end && firstError <= caret;
  if (beforeError) {
    // Error recovery may artificially close the focused goal. Prefer the
    // innermost reliable state before the failing tactic, not the outer bullet.
    chosen = spans.filter(s => s.start <= firstError && firstError < s.end && s.before)
      .sort((a,b) => width(a) - width(b))[0] ?? chosen;
  }
  const states = chosen[beforeError ? 'before' : side];
  if (!states) return unavailable(msg("Lean 没有执行到光标所在的策略。", "Lean did not reach the tactic at the cursor."));
  return {available: true, closed: !states.length, goalStates: states, beforeError};
}

/** Inspect the real tactic state. Reuse the source map while only the caret moves. */
export function makeCursorGoalChecker(compile) {
  let last;
  return async (level, source, offsetUtf16, onProgress) => {
    const body = source.replace(/\r\n?/g, '\n');
    const caret = source.slice(0, Math.max(0, Math.min(source.length, offsetUtf16))).replace(/\r\n?/g, '\n').length;
    if (last?.level !== level || last.body !== body) {
      const token = 'BrickCursor_' + globalThis.crypto.randomUUID();
      const prefix = [level.prelude, probeMacro, level.theoremHeader, '  brick_cursor "' + token + '" {'].join('\n') + '\n';
      const document = prefix + body.split('\n').map(line => '    ' + line).join('\n')
        + '\n    skip\n  } "' + token + '"\n';
      const promise = compile(document, {onProgress, levelId: level.id, trustedPreludeLength: level.prelude.length})
        .then(result => collect(body, prefix, token, result));
      last = {level, body, promise};
    }
    const entry = last;
    try { return atCursor(await entry.promise, caret); }
    catch (error) { if (entry === last) last = null; throw error; }
  };
}
