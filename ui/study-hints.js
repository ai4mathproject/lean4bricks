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
      return msg('看看假设 {h} 说的是什么。它能直接证明 {target} 吗？',
        'Read the type of {h}. How does it compare with the current goal {target}?', {h:match[1].trim().split(/ +/)[0],target});
    }
  }
  const sides = target.split(' = ');
  if (sides.length === 2 && sides[0].trim() === sides[1].trim()) {
    return msg('现在等号两边都是 {side}。哪条策略能直接证明这个等式？',
      'Both sides now read {side}. Which tactic closes an equality of this form?', {side:sides[0].trim()});
  }
  return msg('要证的是 {target}。哪条假设或定理能给出这个结论？如果要证的是等式，也可以试着改写其中一部分。',
    'Focus on the current goal {target}. Look for an assumption or theorem with that conclusion. For an equality, also look for a rule that can replace part of it.', {target});
}

function practiceHints(level,source,result,branch,language,authored) {
  if (result?.ok || result?.failed || result?.stopped) return [];
  const initial=!source.trim();
  const state=initial ? level.initialGoals?.[branch] ?? {target:level.statement,context:level.context}
    : result?.goalStates?.[branch];
  if (!state) return level.stepHelp ? [] : authored;
  const help=level.stepHelp?.(state,language);
  const reading=language==='zh' && level.guide?.describe(state.target,state.context.join('\n'));
  const start=initial && !branch && authored.find(h=>h.kind==='text')?.text;
  const reason=help?.reason || start || reading?.hint || reading?.text || inspectGoal(state);
  const hints=[{...note(reason),plain:true,lang:language}];
  // Courses can pair a mathematical observation with an optional walkthrough
  // of the controls. The editor decides when to show it, not the proof engine.
  if (help?.operation) {
    // A walkthrough already explains the next step. Appending the raw tactic
    // would create a second, unrelated example card in the workspace.
    hints[0].operation=branch ? {op:'branch'} :
      result?.beforeError ? {op:'undo'} : help.operation;
    return hints;
  }
  if (branch!==0) {
    hints.push(note(msg('这里是分支预览。先完成排在前面的目标，再为这个分支添加积木。',
      'This is a branch preview. Finish the earlier goals before adding blocks to this branch.')));
    return hints;
  }
  if (result?.beforeError) hints.unshift(note(msg('先修改或移除出错的积木。下面的提示针对出错前的目标。',
    'Correct or remove the failed step. These hints refer to the preceding goal.')));
  for (const text of help?.details ?? []) hints.push({...note(text),plain:true,lang:language});
  const next=help ? help.example : nextExample(level,source);
  if (next && !next.startsWith('use ')) hints.push(note(next,'example','workspace'));
  for (const text of help?.alternatives ?? []) hints.push({...note(text),plain:true,lang:language});
  return hints;
}

export function studyHints(level, source, result, branch, language, applies = appliesCourseHint) {
  const authored = hintRules(level).filter(rule => rule.trigger === 'help' && applies(rule, source));
  if (level.defaultHints && level.hints !== level.defaultHints) {
    // A course may recognize snapshots of its superseded built-in examples.
    // Preserve user-authored rules and leave saved settings untouched.
    if (!level.isLegacyHint) return authored;
    const edited=authored.filter(h=>!level.isLegacyHint(h));
    if(edited.length) return edited;
  }
  if (level.learnerSupport?.hints && source.trim()) {
    const help=level.learnerSupport.hints({level,source,result,branch,language});
    if (help) return help;
  }
  if (level.guidedPractice) return practiceHints(level,source,result,branch,language,authored);
  if (!level.studyQuestion) return authored;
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
