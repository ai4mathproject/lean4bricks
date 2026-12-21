import { levels as catalogLevels } from './course/levels.js';
import { attachCourseLibrary } from './ui/reference/course-library.js';
import { sourceByLevel } from './course/sources.js';
import { check, dispose } from './runtime/lean.mjs';
import { prepareRuntime } from './runtime/preparation.mjs';
import { makeProofChecker } from './proof.js';
import { makeTermProbe } from './ui/term-probe.js';
import { editHints, loadHintOverrides } from './author.js';
import { mountGame } from './ui/game.js';
import { configureUI, msg, normalizeLanguage, preferredLanguage } from './i18n/ui.js';
import { appliesCourseHint, loadCourseLocale, localizeLevel } from './i18n/courses/index.js';

// The standalone authoring path takes its reference data from the Lean course.
// Legacy demo courses can still share the same studio.
const libraries = new Map();
for (const course of new Set(catalogLevels.map(level => level.authoredCourse).filter(Boolean))) {
  const members = catalogLevels.filter(level => level.authoredCourse === course);
  const decorated = attachCourseLibrary(members, course.library, course.id);
  members.forEach((member,i) => libraries.set(member,decorated[i]));
}
const levels = catalogLevels.map(level=>libraries.get(level) || level);

let storage;
try { storage = globalThis.localStorage; } catch { /* Language can still be selected by URL. */ }
const language = preferredLanguage(location.search, storage, navigator.languages);
configureUI(language);
const siteId = document.querySelector('meta[name="lean4bricks-game"]')?.content;
const stateKey = siteId ? 'lean4bricks.' + siteId + '.v1' : 'lean4game.natural-number-bricks.v1';
let initialLevel = new URLSearchParams(location.search).get('level');
if (!initialLevel) {
  try { initialLevel = JSON.parse(storage?.getItem(stateKey) || '{}').current; } catch { /* Fresh session. */ }
}
const runtime = prepareRuntime(check, dispose);
runtime.warm(levels.find(level => level.id === initialLevel) || levels[0]);
const app = document.getElementById('app');
const waiting = setTimeout(() => {
  app.setAttribute('aria-busy','true');
  app.textContent = msg('正在载入课程…', 'Loading course…');
}, 160);
let resources;
if (levels.some(level => !level.courseText)) {
  for (const candidate of new Set([language, 'en'])) {
    try { resources = await loadCourseLocale(candidate); break; }
    catch (error) { console.warn('Course language unavailable:', candidate, error); }
  }
}
clearTimeout(waiting);
app.removeAttribute('aria-busy');
const playableLevels = levels.map(original => {
  const base = {...original, originalUrl:sourceByLevel.get(original.id)};
  const level = resources || base.courseText ? localizeLevel(base, resources, language) : base;
  const courseLocale = level.courseLocale || original.authoredCourse?.language || 'zh';
  return {...level, courseLocale, gameTitle:level.courseTitle || original.gameTitle, requestedCourseLocale:language,
    courseFallback:normalizeLanguage(courseLocale) !== language,
    defaultHints:level.hints, hints:loadHintOverrides(level.id,language) ?? level.hints};
});

let cursorService;
async function checkCursor(...args) {
  cursorService ??= import('./ui/cursor-goal.js').then(module => module.makeCursorGoalChecker(runtime.check));
  return (await cursorService)(...args);
}

let matchService;
async function checkRewriteMatches(...args) {
  matchService ??= import('./ui/rewrite-matches.js').then(module => module.makeRewriteMatchChecker(runtime.check))
    .catch(error => { matchService = undefined; throw error; });
  return (await matchService)(...args);
}

let applications, ruleFilter;
async function checkApplicationMatches(...args) {
  applications ??= import('./ui/application-matches.js').then(m => m.makeApplicationMatchChecker(runtime.check))
    .catch(error => { applications = undefined; throw error; });
  return (await applications)(...args);
}
async function checkApplicableRules(...args) {
  ruleFilter ??= import('./ui/applicable-rules.js').then(m => m.makeApplicableRulesChecker(runtime.check))
    .catch(error => { ruleFilter = undefined; throw error; });
  return (await ruleFilter)(...args);
}

mountGame(app, {
  levels: playableLevels,
  resources,
  siteId,
  checkProof: makeProofChecker(runtime.check),
  checkTerm: makeTermProbe(runtime.check),
  checkCursor,
  checkRewriteMatches,
  checkApplicationMatches,
  checkApplicableRules,
  cancelCheck: runtime.cancel,
  runtimePreparation: runtime,
  editHints,
  appliesCourseHint,
  async showSourceNotes(level, button) {
    const {showSourceNotes} = await import('./i18n/courses/notes.js');
    showSourceNotes(level, button, language);
  },
});
