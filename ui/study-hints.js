import {msg} from '../i18n/ui.js';
import {appliesCourseHint} from '../i18n/courses/index.js';
import {hintRules} from './model.js';

// All examples are single steps from complete, tested course proofs. Only offer
// a continuation where the learner's code is an actual prefix of that proof.
function nextExample(level, source) {
  const lines = text => text.replace(/\r\n?/g, '\n').split('\n').map(s => s.trimEnd()).filter(s => s.trim());
  const prefix = lines(source);
  for (const proof of level.fixtures?.valid || []) {
    const steps = lines(proof);
    if (prefix.length < steps.length && prefix.every((s, i) => s === steps[i])) {
      return steps[prefix.length];
    }
  }
}

const note = (text, kind = 'text', anchor = 'stage') => ({text, trigger:'help', kind, anchor});

function inspectGoal(state) {
  const target = state.target;
  for (const row of state.context || []) {
    const match = /^([\p{L}\p{N}_' ]+) : (.+)$/u.exec(row);
    if (match && match[2].trim() === target.trim()) {
      return msg('看假设 {h} 的冒号右边。它与当前待证命题 {target} 有什么关系？',
        'Read the type of {h}. How does it compare with the current goal {target}?', {h:match[1].trim().split(/ +/)[0],target});
    }
  }
  const sides = target.split(' = ');
  if (sides.length === 2 && sides[0].trim() === sides[1].trim()) {
    return msg('现在等号两边都是 {side}。哪个策略能直接结束这样的等式？',
      'Both sides now read {side}. Which tactic closes an equality of this form?', {side:sides[0].trim()});
  }
  return msg('只看当前目标 {target}。先在已知条件和可用定理中找相同的结论；对等式，还可以找能替换其中一部分的规则。',
    'Focus on the current goal {target}. Look for an assumption or theorem with that conclusion. For an equality, also look for a rule that can replace part of it.', {target});
}

export function studyHints(level, source, result, branch, language, applies = appliesCourseHint) {
  const authored = hintRules(level).filter(rule => rule.trigger === 'help' && applies(rule, source));
  if (!level.studyQuestion || (level.defaultHints && level.hints !== level.defaultHints)) return authored;
  if (result?.ok || result?.failed || result?.stopped) return [];
  const initial = !source.trim();
  // An unverified edit, an error, or a branch selected for inspection cannot
  // justify displaying the reference solution's next move.
  const state = result?.incomplete && result.goalStates?.[branch];
  if (!initial && !state) return [];
  const hints = [];
  const question = level.studyQuestion[language];
  if (initial && question) hints.push({...note(question), lang:language});
  if (!initial) hints.push({...note(inspectGoal(state)), plain:true});
  if (branch === 0) {
    // The original text records the proof position. Older adapted help cards
    // have no such position and may describe a goal several steps ahead.
    const pool = level.sourceHints || authored;
    for (const rule of pool) {
      if (rule.obsoleteControl || !applies(rule, source)) continue;
      if (typeof rule.sourcePrefix !== 'string') {
        if (initial && !question && !hints.length && rule.kind === 'text') hints.push(rule);
        continue;
      }
      // Keep literal commands for the final, explicitly requested worked step.
      if (rule.kind !== 'example') hints.push(rule);
    }
    const next = nextExample(level, source);
    if (next) hints.push(note(next, 'example', 'workspace'));
  }
  const seen = new Set();
  return hints.filter(hint => {
    if (seen.has(hint.text)) return false;
    seen.add(hint.text);
    return true;
  });
}
