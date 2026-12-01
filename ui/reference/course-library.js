// Library IDs, translations, and the per-level unlock lists come from the
// course's Lean file. A declaration can have several typed versions with the
// same name. Each level chooses exactly one version by ID.
function indexEntries(kind, entries, levelIds) {
  const result = new Map();
  for (const entry of entries || []) {
    if (!entry.id || result.has(entry.id)) throw new Error('Invalid or duplicate ' + kind + ' library ID: ' + entry.id);
    if (entry.origin && !levelIds.has(entry.origin)) throw new Error('Unknown reference origin: ' + entry.origin);
    result.set(entry.id, entry);
  }
  return result;
}

function available(ids, index, levelId) {
  const names = new Set();
  return (ids || []).map(id => {
    const entry = index.get(id);
    if (!entry) throw new Error('Unknown library entry ' + id + ' in level ' + levelId);
    const name = entry.name || entry.id;
    if (names.has(name)) throw new Error('Duplicate declaration ' + name + ' in level ' + levelId);
    names.add(name);
    return {...entry, id:name, name};
  });
}

export function attachCourseLibrary(levels, library, courseId) {
  const data = library || {};
  const levelIds = new Set(levels.map(level => level.id));
  const theorems = indexEntries('theorem', data.theorems, levelIds);
  const definitions = indexEntries('definition', data.definitions, levelIds);
  const tactics = indexEntries('tactic', data.tactics, levelIds);
  const pages = new Map();
  for (const page of data.levels || []) {
    if (!levelIds.has(page.id) || pages.has(page.id)) throw new Error('Invalid library page: ' + page.id);
    pages.set(page.id, page);
  }
  if (data.rewritePractice && !levelIds.has(data.rewritePractice)) throw new Error('Unknown rewrite practice level: ' + data.rewritePractice);
  const courseLibrary = {id:courseId, theorems, tactics, examples:data.examples || [], rewritePractice:data.rewritePractice || ''};
  return levels.map(level => {
    const page = pages.get(level.id);
    const referencePage = {proves:page?.proves || '', theorems:available(page?.theorems,theorems,level.id),
      definitions:available(page?.definitions,definitions,level.id)};
    if (referencePage.proves && referencePage.theorems.some(entry => entry.name === referencePage.proves)) {
      throw new Error('Level ' + level.id + ' unlocks its own theorem ' + referencePage.proves);
    }
    return {...level,courseLibrary,referencePage};
  });
}

export function entryMeaning(entry, locale) {
  const text = entry.meaning || {};
  const lang = text[locale] ? locale : text.en ? 'en' : Object.keys(text)[0];
  return {description:text[lang] || '', descriptionLang:lang};
}
