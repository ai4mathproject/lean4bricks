import {parseFocusedSimp} from './focused-simp.js';
// Keep the Lean tactic body as the interchange format for both editors.
import {words} from './lean-words.js';
import { canonicalRewritePreset, rewriteRules, occurrenceOf, atOccurrence } from './rewrite-direction.js';
const occurrenceSyntax = /^rewrite \(occs := \.pos \[([1-9]\d*)\]\) (\[[^\r\n]+\](?: at [^\r\n]+)?)$/u;

export function exactRewrite(base, tactic) {
  if (!tactic || (base && tactic === base.text)) return base;
  const match = occurrenceSyntax.exec(tactic);
  if (!base || !match || !Number.isSafeInteger(Number(match[1])) || !/^(?:rw|rewrite)\s*\[/u.test(base.text)) return null;
  const before = rewriteRules(base.text), after = rewriteRules(tactic);
  if (before?.rules.length !== 1 || after?.rules.length !== 1 || before.location !== after.location ||
      before.rules[0].term !== after.rules[0].term || before.rules[0].reverse !== after.rules[0].reverse) return null;
  return {...base, text:tactic, occurrence:Number(match[1])};
}

export function choices(block) {
  return (block.args ?? []).map(choice => typeof choice === 'string'
    ? { value: choice, label: choice }
    : { value: choice.value, label: choice.label ?? choice.value });
}

export function builtInStep(block, argument = choices(block)[0]?.value ?? '', free = false) {
  const options = choices(block);
  const takesArgument = block.code.includes('{arg}');
  if (typeof argument !== 'string' || (!takesArgument && (argument !== '' || free))) return null;
  if (takesArgument) {
    if (!argument.trim()) return null;
    if (free ? /[\n\r\u2028\u2029]/u.test(argument) : !options.some(option => option.value === argument)) return null;
  }
  const source = block.argumentKind==='location' && argument==='⊢' ? 'simp'
    : parseFocusedSimp(block,argument) ? argument : block.code.split('{arg}').join(argument);
  const text = free ? source : canonicalRewritePreset(source);
  return { kind: 'brick', id: block.id, argument, text, ...(free ? {free: true} : {}) };
}

// Reconstruct an edited rewrite from the course template. A numbered strategy
// may keep an authored rule and change just the occurrence, even on fixed blocks.
export function rewriteStep(block, text) {
  if (!block || typeof text !== 'string' || /[\n\r\u2028\u2029]/u.test(text)) return null;
  const n = occurrenceOf(text);
  const args = choices(block);
  for (const opt of args.length ? args : [{value:''}]) {
    const preset = builtInStep(block,opt.value);
    if (preset?.text === text) return preset;
    if (preset && n && atOccurrence(preset.text,n) === text) return {...preset,text,occurrence:n};
  }
  const slot = block.code.split('{arg}');
  if (slot.length === 2) {
    const fixedN = occurrenceOf(block.code);
    const candidate = fixedN && n ? atOccurrence(text,fixedN) : text;
    if (candidate?.startsWith(slot[0]) && candidate.endsWith(slot[1])) {
      const argument = candidate.slice(slot[0].length,candidate.length-slot[1].length);
      const base = builtInStep(block,argument,!args.some(o=>o.value === argument));
      if (base?.text === candidate) return candidate === text ? base : {...base,text,occurrence:n};
    }
  }
  // Saved earlier versions used an indexed rewrite on a regular rw block.
  const legacy = occurrenceSyntax.exec(text);
  if (legacy && /^(?:rw|rewrite)\b/u.test(block.code) && !block.code.includes('(occs')) {
    const base = rewriteStep(block,block.code.split(/\s/u)[0] + ' ' + legacy[2]);
    return base && exactRewrite(base,text);
  }
  return null;
}

export function serializeSteps(steps) {
  return steps.map(step => step.text).join('\n');
}

export function snapshotDraft(draft, level) {
  const steps = serializeSteps(draft.steps) === draft.source ? draft.steps.slice() : blocksFromSource(draft.source, level.blocks);
  return { source: draft.source, steps };
}

function presetSteps(blocks) {
  const byText = new Map();
  for (const block of blocks) {
    const options = choices(block);
    for (const argument of options.length ? options.map(option => option.value) : ['']) {
      const step = builtInStep(block, argument);
      if (step) byText.set(step.text, step);
    }
  }
  return byText;
}

export function blocksFromSource(source, blocks) {
  if (!source) return [];
  const byText = presetSteps(blocks);
  // Compound tactic expressions, indentation, comments and final newlines are source, too.
  const candidates = [...byText.values()].filter(step => step.text).sort((a, b) => b.text.length - a.text.length);
  const templates = blocks.filter(block => block.code.split('{arg}').length === 2 && !block.code.includes('\n'))
    .sort((a, b) => b.code.length - a.code.length);
  const parsed = [];
  let offset = 0;
  while (offset < source.length) {
    let step = candidates.find(candidate => {
      const end = offset + candidate.text.length;
      return source.startsWith(candidate.text, offset) && (end === source.length || source[end] === '\n');
    });
    if (!step) {
      const end = source.indexOf('\n', offset);
      const line = source.slice(offset, end < 0 ? source.length : end);
      if (line.startsWith('conv ')) {
        const simp=templates.find(b=>parseFocusedSimp(b,line));
        if (simp) step=builtInStep(simp,line,true);
      }
      if (occurrenceOf(line)) {
        for (const block of blocks) {
          step = rewriteStep(block,line);
          if (step) break;
        }
      }
      const precise = occurrenceSyntax.exec(line);
      const baseLine = precise ? 'rw ' + precise[2] : line;
      if (!step && precise && byText.has(baseLine)) step = exactRewrite(byText.get(baseLine), line);
      for (const template of templates) {
        if (step) break;
        const [before, after] = template.code.split('{arg}');
        if (!baseLine.startsWith(before) || !baseLine.endsWith(after)) continue;
        const argument = baseLine.slice(before.length, baseLine.length - after.length);
        const free = builtInStep(template, argument, true);
        if (free?.text === baseLine) step = precise ? exactRewrite(free, line) : free;
      }
    }
    if (!step) return [{ kind: 'code', text: source }];
    parsed.push({ ...step });
    offset += step.text.length + 1;
  }
  return serializeSteps(parsed) === source ? parsed : [{ kind: 'code', text: source }];
}

export function newDraft() {
  return { mode: 'blocks', steps: [], source: '', helpCount: 0, passed: false };
}

// Restrict the upgrade to single-witness commands from the old palette.
// A complete constructor application with a proof argument is different.
function upgradeWitness(source,blocks) {
  if (!blocks.some(b=>b.argumentKind==='witness' && b.code==='use {arg}')) return source;
  return source.replace(/^([ \t]*)apply Exists\.intro (.+)$/gmu,(line,space,arg)=>
    words(arg).length===1 ? space+'use '+arg : line);
}

export function restoreDraft(saved, level) {
  const draft = newDraft();
  if (!saved || typeof saved.source !== 'string') return draft;
  const update = source => {
    // An older course migration may be indexed by either spelling.
    const upgraded=upgradeWitness(source,level.blocks);
    const key=level.draftUpdates && Object.hasOwn(level.draftUpdates,source) ? source : upgraded;
    if (level.draftUpdates && Object.hasOwn(level.draftUpdates,key))
      return upgradeWitness(level.draftUpdates[key],level.blocks);
    return level.migrateDraft?.(upgraded) ?? upgraded;
  };
  draft.source = saved.passed === true && level.completedDraftUpdates && Object.hasOwn(level.completedDraftUpdates, saved.source)
    ? level.completedDraftUpdates[saved.source] : update(saved.source);
  draft.mode = ['code', 'lines'].includes(saved.mode) ? saved.mode : 'blocks';
  draft.passed = saved.passed === true;
  if (draft.passed && Array.isArray(saved.savedProofs)) {
    draft.savedProofs = [...new Set(saved.savedProofs.filter(p => typeof p === 'string' && p.trim()).map(update))];
  }
  draft.story = draft.passed && Boolean(level.storyAxiom) && saved.story === true;
  draft.helpCount = !level.guidedPractice && Number.isSafeInteger(saved.helpCount) && saved.helpCount > 0 ? saved.helpCount : 0;
  draft.steps = blocksFromSource(draft.source, level.blocks);
  if (Array.isArray(saved.steps)) {
    const steps = saved.steps.map(step => restoreStep(step, level.blocks, true));
    if (steps.every(Boolean) && serializeSteps(steps) === draft.source) draft.steps = steps;
  }
  return draft;
}

function restoreStep(saved, blocks, allowFree) {
  if (!saved || typeof saved.text !== 'string') return null;
  if (saved.kind === 'code') return { kind: 'code', text: saved.text };
  if (saved.kind === 'custom') {
    if (!Array.isArray(saved.parts) || !saved.parts.length || typeof saved.name !== 'string') return null;
    const parts = saved.parts.map(part => part?.kind === 'brick' ? restoreStep(part, blocks, allowFree) : null);
    if (!parts.every(Boolean) || serializeSteps(parts) !== saved.text) return null;
    return { kind: 'custom', name: saved.name, parts, text: saved.text };
  }
  if (allowFree) {
    const text=upgradeWitness(saved.text,blocks);
    const witness=blocks.find(b=>b.argumentKind==='witness' && text.startsWith(b.code.split('{arg}')[0]));
    if (witness) return builtInStep(witness,text.slice(witness.code.indexOf('{arg}')),true);
  }
  const block = blocks.find(item => item.id === saved.id);
  const rebuilt = block && builtInStep(block, saved.argument, allowFree && saved.free === true);
  if (rebuilt?.text === saved.text) return rebuilt;
  if (saved.occurrence && rebuilt) {
    const choice = (atOccurrence(rebuilt.text, saved.occurrence) === saved.text && {...rebuilt,text:saved.text,occurrence:saved.occurrence}) || exactRewrite(rebuilt, saved.text);
    if (choice) return choice;
  }
  // Worlds may give the same tactic different UI identities and templates.
  // Reuse only a spelling actually generated by the destination palette.
  const presets = presetSteps(blocks);
  if (saved.occurrence) {
    const args = occurrenceSyntax.exec(saved.text)?.[2];
    const base = presets.get('rw ' + args) ?? presets.get('rewrite ' + args);
    if (base) return exactRewrite(base, saved.text);
    for (const preset of presets.values()) {
      if (atOccurrence(preset.text, saved.occurrence) === saved.text) {
        return {...preset,text:saved.text,occurrence:saved.occurrence};
      }
    }
  }
  return presets.get(saved.text) ?? null;
}

export function customParts(draft) {
  return draft.steps.flatMap(step => step.kind === 'custom' ? step.parts : [step]);
}

export function availableCustom(saved, level) {
  if (!saved || typeof saved.name !== 'string' || !saved.name.trim()) return null;
  if (!Array.isArray(saved.parts) || !saved.parts.length || !saved.parts.every(part => part?.kind === 'brick')) return null;
  const local = typeof saved.originLevelId === 'string' && saved.originLevelId === level.id;
  const parts = saved.parts.map(part => restoreStep(part, level.blocks, local));
  if (!parts.every(Boolean)) return null;
  return { kind: 'custom', name: saved.name.trim(), parts, text: serializeSteps(parts) };
}

// A drop target is a boundary between steps. It is measured before removing the source.
export function moveStep(steps, from, boundary) {
  if (from < 0 || from >= steps.length || boundary < 0 || boundary > steps.length) return steps;
  const next = [...steps];
  const [step] = next.splice(from, 1);
  next.splice(boundary > from ? boundary - 1 : boundary, 0, step);
  return next;
}

export function hintRules(level) {
  return (level.hints ?? []).map(hint => typeof hint === 'string'
    ? { text: hint, anchor: 'stage', trigger: 'help' } : hint);
}
