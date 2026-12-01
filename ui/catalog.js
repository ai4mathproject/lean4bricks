export function courseId(level) { return level.gameId || 'nng'; }

export function buildCatalog(levels) {
  const games = new Map();
  for (const [index, level] of levels.entries()) {
    const id = courseId(level);
    if (!games.has(id)) {
      games.set(id, { id, title: level.gameTitle || (id === 'logic' ? '逻辑基础' : '自然数游戏'), indexes: [], worlds: new Map() });
    }
    const game = games.get(id);
    if (!game.worlds.has(level.world)) game.worlds.set(level.world, []);
    game.worlds.get(level.world).push(index);
    game.indexes.push(index);
  }
  return games;
}

export function resumeIndex(indexes, levels, drafts, lastId) {
  const previous = indexes.find(i => levels[i].id === lastId);
  if (previous !== undefined) return previous;
  return indexes.find(i => !drafts.get(levels[i].id)?.passed) ?? indexes[0];
}

// A difficulty in a shared link belongs to that level, not to the next link.
export function levelURL(base, id) {
  const url = new URL(base);
  if (url.searchParams.get('level') !== id) {
    url.searchParams.delete('difficulty');
    url.searchParams.delete('ref');
  }
  url.searchParams.set('level', id);
  return url;
}
