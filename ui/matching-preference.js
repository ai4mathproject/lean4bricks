export function normalizeDifficulty(value) {
  if (value === 'hard' || value === 'expert') return 'hard';
  return value === 'easy' ? 'easy' : 'auto';
}

export function normalizeMatchOverride(value) {
  return ['show','hide','auto'].includes(value) ? value : 'inherit';
}

// A learner can override a single exercise without changing other worlds.
// Authors can also specify matchHelp: 'show' | 'hide' on a level.
export function matchingDifficulty(difficulty, level, overrides) {
  const preference = normalizeMatchOverride(overrides.get(level.id) ?? level.matchHelp);
  if (preference === 'show') return 'easy';
  if (preference === 'hide') return 'hard';
  if (preference === 'auto') return 'auto';
  return normalizeDifficulty(difficulty);
}

// Resolve the two formerly editable controls into one choice per level when
// opening an older save. Subsequent edits only write the per-level map.
export function restoreDifficulties(levels, saved) {
  const choices = new Map(Object.entries(saved.difficulties || {}).map(([id, value]) => [id, normalizeDifficulty(value)]));
  const overrides = new Map(Object.entries(saved.matchOverrides || {}));
  for (const level of levels) {
    if (!choices.has(level.id)) choices.set(level.id, matchingDifficulty(saved.difficulty, level, overrides));
  }
  return choices;
}
