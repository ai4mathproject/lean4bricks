import { msg } from '../i18n/ui.js';
import { hintRules } from './model.js';

export function restoredHelp(level, count) {
  return hintRules(level).filter(h => h.trigger === 'help').slice(0, count);
}

const filterText = value => typeof value === 'string' ? value.replace(/\s+/g, ' ').trim() : '';

export function hasGoalFilter(rule) {
  return Boolean(filterText(rule.branch) || filterText(rule.contains));
}

export function observedGoal(result, selected) {
  if (result?.ok || !result?.incomplete) return null;
  return result.goalStates?.[selected] ?? result.goalStates?.[0] ?? null;
}

export function goalHint(level, state) {
  if (!state) return null;
  const name = state.name ?? '';
  const target = filterText(state.target);
  return hintRules(level).find(rule => {
    if (rule.trigger !== 'goal' || !hasGoalFilter(rule)) return false;
    const branch = filterText(rule.branch);
    const contains = filterText(rule.contains);
    return (!branch || name === branch || name.split('.').at(-1) === branch)
      && (!contains || target.includes(contains));
  }) ?? null;
}

export function stageGoal(level, result, selected = 0) {
  const states = result?.goalStates ?? [];
  const branches = states.map((state, i) => state.name || msg("目标 {n}", "Goal {n}", {n:i + 1}));
  if (states.length) {
    const index = states[selected] ? selected : 0;
    const state = states[index];
    return {
      branches, index,
      label: state.name ? msg("当前目标 · {branch}", "Current goal · {branch}", {branch:state.name}) : msg("当前目标", "Current Goal"),
      context: state.context.join('\n'),
      target: state.target,
    };
  }
  const targets = Array.isArray(result?.goals) ? result.goals.join('\n\n') : result?.goals;
  return {
    branches, index: 0,
    label: result?.completion === 'story' ? msg("彩蛋中的命题", "Epilogue statement") : result?.ok ? msg("已证明", "Proved") : targets ? msg("当前证明状态", "Proof state") : msg("关卡目标", "Level goal"),
    context: Array.isArray(level.context) ? level.context.join('\n') : level.context || '',
    target: targets?.trim() || level.statement,
  };
}

export function stageDiagnostics(result) {
  if (!result) return [];
  if (result.incomplete) return [];
  const states = result.goalStates ?? [];
  const seen = new Set([result.message].filter(Boolean));
  for (const diagnostic of result.diagnostics ?? []) {
    let text = typeof diagnostic === 'string' ? diagnostic : diagnostic.message;
    if (!text) continue;
    for (const state of states) {
      const block = [...(state.name ? ['case ' + state.name] : []), ...state.context, '⊢ ' + state.target].join('\n');
      text = text.replace(block, '').trim();
    }
    if (text && !/^(unsolved goals|remaining goals)\s*:?$/i.test(text)) seen.add(text);
  }
  return [...seen];
}

export function errorHint(level, result, failedRuns, source='') {
  if (result.ok || result.incomplete) return null;
  if (level.learnerSupport?.error && (!level.defaultHints || level.hints===level.defaultHints)) {
    const feedback=level.learnerSupport.error({level,source,result,language:level.courseLocale});
    if (feedback) return feedback;
  }
  const hints = hintRules(level).filter(h => h.trigger === 'error');
  return hints[Math.min(failedRuns, hints.length - 1)] ?? null;
}
