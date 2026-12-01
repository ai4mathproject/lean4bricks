import { availableCustom, blocksFromSource, builtInStep, choices, customParts, exactRewrite, moveStep, restoreDraft, serializeSteps, snapshotDraft } from './model.js';
import { attachDrag, attachDrop, button, element, paintHints, shell } from './view.js';
import { errorHint, goalHint, observedGoal } from './stage.js';
import { createBranchView } from './branch-layout.js';
import { renderGoalStage } from './goal-view.js';
import { renderDiagnostics } from './diagnostics.js';
import { renderLessonReading } from '../i18n/courses/notes.js';
import { revealReference } from './reference/links.js';
import { renderInventory } from './reference/inventory.js';
import { createTacticTooltips, tooltipParts } from './tactic-tooltip.js';
import { appendTacticHelp, levelTactics, renderNewTactics } from './tactic-guide.js';
import { studyHints } from './study-hints.js';
import { createAutoCheck } from './auto-check.js';
import { createPreparationNotice } from './preparation-notice.js';
import { setupLineEditor } from './line-editor.js';
import { setupWholeEditor } from './whole-editor.js';
import { buildCatalog, courseId, resumeIndex } from './catalog.js';
import { showWorldMap } from './world-map.js';
import { arrangeStudio, revealStep, setupToolTabs } from './layout.js';
import { canonicalRewritePreset, paintRewrite, rewriteMenu } from './rewrite-direction.js';
import { canPickRewrite, createMatchControl, createRewriteLookup } from './rewrite-choices.js';
import { createRuleFilter } from './rule-filter.js';
import { applicationArgument, applicationOperation, applicationTemplate, createApplicationControl } from './application-choices.js';
import { activeLocale, languageNames, msg, selectLanguage, uiText } from '../i18n/ui.js';
import { restoreDifficulties, normalizeDifficulty } from './matching-preference.js';

const STORAGE_KEY = 'lean4game.natural-number-bricks.v1';

export function mountGame(root, { levels, siteId, resources, checkProof, checkCursor, checkRewriteMatches, checkApplicableRules, checkApplicationMatches, cancelCheck, runtimePreparation, editHints, showSourceNotes, appliesCourseHint }) {
  if (!levels?.length) throw new Error('至少需要一关。');
  const storageKey = siteId ? "lean4bricks." + siteId + ".v1" : STORAGE_KEY;
  const $ = shell(root);
  const tooltips = createTacticTooltips(root);
  const layout = arrangeStudio(root);
  const paintBranches = createBranchView($('[data-steps]'));
  let saved = {};
  try { saved = JSON.parse(localStorage.getItem(storageKey)) ?? {}; }
  catch { $('[data-save-warning]').hidden = false; }
  if (globalThis.history?.state?.brickLanguageDrafts) saved = globalThis.history.state.brickLanguageDrafts;
  const drafts = new Map(levels.map(level => [level.id, restoreDraft(saved.drafts?.[level.id], level)]));
  const histories = new Map(levels.map(level => [level.id, []]));
  const customs = Array.isArray(saved.customs) ? saved.customs : [];
  const displaySelect = $('[data-brick-display]');
  displaySelect.value = ['blocks','both','code'].includes(saved.brickDisplay) ? saved.brickDisplay : 'both';
  root.dataset.brickDisplay = displaySelect.value;
  for (const [tag, name] of Object.entries(languageNames)) {
    const option = element('option','',name);
    option.value = tag;
    option.lang = tag;
    $('[data-language]').append(option);
  }
  $('[data-language]').value = activeLocale();
  const catalog = buildCatalog(levels);
  const lastVisits = new Map(Object.entries(saved.lastVisits || {}));
  const requested = new URLSearchParams(globalThis.location?.search || '');
  const difficulties = restoreDifficulties(levels, saved);
  const matchFilters = new Map(Object.entries(saved.matchFilters || {}));
  const requestedIndex = levels.findIndex(item => item.id === requested.get('level'));
  let index = requestedIndex >= 0 ? requestedIndex : Math.max(0, levels.findIndex(item => item.id === saved.current));
  let level = levels[index];
  if (requested.has('difficulty')) difficulties.set(level.id, normalizeDifficulty(requested.get('difficulty')));
  root.dataset.difficulty = difficulties.get(level.id);
  root.dataset.matchOnly = String(matchFilters.get(level.id) ?? level.matchOnly ?? false);
  let draft = drafts.get(level.id);
  if (['blocks','lines','code'].includes(requested.get('mode'))) draft.mode = requested.get('mode');
  let history = histories.get(level.id);
  let outcome = null;
  let liveOutcome = null;
  const checks = createAutoCheck({cancelActive: cancelCheck});
  let phase = 'idle';
  let slowTimer;
  let canStop = false;
  let composing = false;
  let progressMessage = '';
  let preparing = false;
  let lastFailureSource = null;
  let cursorOutcome = null;
  let cursorPosition = null;
  let requestedOffset = null;
  let stepCursor = 0;
  let selectedBranch = 0;
  let errorNotice = null;
  let guides = new Map();
  let lastPaintedHints = [];
  let failedRuns = 0;
  let codeEditGroup = false;
  let makerOpen = false;
  let renderedStack = null;
  const paletteValues = new Map();
  function helpForDraft() {
    if (stepCursor || cursorOutcome) return [];
    return studyHints(level, draft.source, liveOutcome, selectedBranch, level.courseLocale || activeLocale(), appliesCourseHint);
  }
  const rewritePreviews = [];
  const rewriteSelects = new WeakMap();
  let previousRewriteContext;
  const placedRewrites = new Map();
  let lastPlacedContexts;
  const lookupMatches = checkRewriteMatches && createRewriteLookup(checkRewriteMatches);
  const ruleFilter = createRuleFilter(checkApplicableRules, renderPalette);
  const filterableRule = block => /^(?:repeat\s+)?(?:rw|rewrite|nth_rewrite)\b|^simp\s+(?:only\s+)?(?:\[|\{arg\})/u.test(block.code);
  const ruleOptions = (block, context) => rewriteMenu(block, choices(block), level, root.dataset.difficulty === 'hard', context);
  const tacticFor = (block, value = '') => block.code.split('{arg}').join(value);
  function refreshRuleFilter() {
    if (root.dataset.matchOnly !== 'true') return ruleFilter.update(level,'',[],'off');
    const candidates = [];
    for (const block of level.blocks.filter(filterableRule)) {
      if (!block.code.includes('{arg}')) { candidates.push(canonicalRewritePreset(block.code)); continue; }
      for (const opt of ruleOptions(block)) candidates.push(tacticFor(block,opt.value));
      const saved = paletteValues.get(block.id);
      if (saved?.free) candidates.push(tacticFor(block,saved.argument));
    }
    const status = !draft.source.trim() ? 'ready' : !liveOutcome ? 'waiting'
      : liveOutcome.ok ? 'closed' : liveOutcome.incomplete ? 'ready' : 'invalid';
    return ruleFilter.update(level,draft.source,[...new Set(candidates)],status);
  }
  const paletteMatches = [], rowMatches = [];
  const refreshMatches = [];
  const refreshAddButtons = [];
  let lastAddAllowed;
  const toolTabs = setupToolTabs(root, name => {
    tooltips.hide();
    layout.showTools();
    $('#tool-contents').scrollTop = 0;
    if (name === 'tactics') for (const refresh of refreshMatches) refresh();
  });

  function applicationState() {
    if (!draft.source.trim()) return 'ready';
    if (!liveOutcome) return 'waiting';
    if (liveOutcome.ok) return 'closed';
    return liveOutcome.incomplete ? 'ready' : 'invalid';
  }

  function applicationStep(block, tactic) {
    const argument = applicationArgument(block, tactic);
    if (argument === null) return null;
    const free = !choices(block).some(option => option.value === argument);
    return builtInStep(block, argument, free);
  }

  function paletteContext() {
    if (!draft.source.trim()) return level.context;
    return liveOutcome?.incomplete ? liveOutcome.goalStates?.[0]?.context : undefined;
  }
  const wholeEditor = setupWholeEditor($('[data-code]'), {
    onCursor(position) {
      cursorPosition = position;
      if (draft.mode === 'code') requestCursor();
    },
  });
  const lineEditor = setupLineEditor($('[data-lines-view]'), {
    onEdit(source, meta = {}) {
      if (source === draft.source) return;
      if (meta.newGroup) snapshot();
      draft.source = source;
      composing = !!meta.composing;
      changed(300);
    },
    onReviewLine: reviewUnit,
    onUndo: undo,
    onCompositionStart: startComposition,
    onCompositionEnd: endComposition,
  });

  function persist() {
    lastVisits.set(courseId(level), level.id);
    lastVisits.set(courseId(level) + '/' + level.world, level.id);
    const used = [...drafts].filter(([, d]) => d.source || d.passed || d.helpCount || d.mode !== 'blocks');
    const data = {current:level.id, drafts:Object.fromEntries(used), customs, brickDisplay:displaySelect.value,
      difficulties:Object.fromEntries(difficulties), matchFilters:Object.fromEntries(matchFilters), lastVisits:Object.fromEntries(lastVisits)};
    try {
      localStorage.setItem(storageKey, JSON.stringify(data));
      if (globalThis.history?.state?.brickLanguageDrafts) {
        const state = {...globalThis.history.state};
        delete state.brickLanguageDrafts;
        globalThis.history.replaceState(state, '');
      }
    } catch { $('[data-save-warning]').hidden = false; return data; }
  }

  function snapshot() {
    history.push(snapshotDraft(draft, level));
    if (history.length > 60) history.shift();
  }

  function displayHints(hints) {
    if (hints.length === lastPaintedHints.length && hints.every((hint, i) => ['text','kind','anchor','lang'].every(key => hint[key] === lastPaintedHints[i][key]))) return;
    lastPaintedHints = hints;
    paintHints(root, hints);
    layout.toolHint(hints.some(hint => hint.anchor === 'toolbox'));
  }

  function dismissHints() {
    draft.helpCount = 0;
    errorNotice = null;
    displayHints([]);
  }

  function invalidate() {
    checks.invalidate();
    endActivity();
    liveOutcome = null;
    cursorOutcome = null;
    requestedOffset = null;
    stepCursor = 0;
    selectedBranch = 0;
    outcome = null;
    makerOpen = false;
    $('[data-make-form]').hidden = true;
    $('[data-tool-note]').textContent = '';
    dismissHints();
  }

  function endActivity() {
    clearTimeout(slowTimer);
    canStop = false;
    phase = 'idle';
  }

  function changed(delay = 0) {
    invalidate();
    persist();
    if (!composing) scheduleCheck({delay});
    renderEditor();
    renderStage();
  }

  function syncBlocks() {
    if (serializeSteps(draft.steps) !== draft.source) draft.steps = blocksFromSource(draft.source, level.blocks);
  }

  function editSteps(next) {
    if (draft.steps.length === next.length && draft.steps.every((step, i) => step === next[i])) return;
    snapshot();
    draft.steps = next;
    draft.source = serializeSteps(next);
    codeEditGroup = false;
    changed();
  }

  function setMode(mode) {
    tooltips.hide();
    if (draft.mode === mode) return;
    syncBlocks();
    if (draft.mode === 'code' && phase === 'idle') checks.invalidate();
    cursorOutcome = cursorPosition = requestedOffset = null;
    const interruptedComposition = composing;
    composing = false;
    draft.mode = mode;
    updateAddress();
    codeEditGroup = false;
    if (stepCursor) showLive();
    persist();
    if (interruptedComposition || (mode === 'blocks' && draft.source.trim() && !liveOutcome?.stepGoals)) scheduleCheck();
    renderEditor();
    renderStage();
    if (mode === 'code') { wholeEditor.focus(); requestCursor(); }
    else if (mode === 'lines') lineEditor.focusLine(1);
  }

  function undo() {
    const previous = history.pop();
    if (!previous) return;
    draft.steps = previous.steps;
    draft.source = previous.source;
    codeEditGroup = false;
    changed();
  }

  function canAddBrick() {
    // The next block needs the result for the whole draft. A cursor or replay
    // can be looking at an earlier goal even after the proof has finished.
    if (liveOutcome?.ok || (!liveOutcome?.incomplete && liveOutcome?.stepGoals?.some(goals => goals?.length === 0))) return false;
    return !!liveOutcome || !draft.source.trim() || (phase !== 'waiting' && phase !== 'checking');
  }

  function bindAddButton(brick, trigger, label) {
    let hasArguments = true;
    const paint = () => {
      const enabled = hasArguments && canAddBrick();
      brick.disabled = !enabled;
      brick.draggable = enabled;
      trigger.tabIndex = enabled ? -1 : 0;
      if (enabled) {
        trigger.removeAttribute('role');
        trigger.removeAttribute('aria-label');
      } else {
        trigger.setAttribute('role','group');
        trigger.setAttribute('aria-label', label);
      }
    };
    refreshAddButtons.push(paint);
    paint();
    return ready => { hasArguments = ready; paint(); };
  }

  function addStep(step, boundary) {
    if (!step || !canAddBrick()) return;
    syncBlocks();
    const next = draft.steps.slice();
    next.splice(boundary ?? next.length, 0, step);
    editSteps(next);
    if (draft.mode === 'blocks') revealStep(root, boundary ?? next.length - 1);
  }

  const stackCanvas = $('[data-steps]');
  function paintDropZone() {
    const zone = stackCanvas.querySelector('.drop-zone');
    if (!zone) return;
    const moving = zone.dataset.moving === 'true';
    zone.hidden = !moving && !canAddBrick();
    const text = moving ? msg('移到最后', 'Move to end')
      : uiText(draft.steps.length ? '＋ 添加策略' : '点选或拖入策略');
    if (zone.textContent !== text) zone.textContent = text;
  }
  stackCanvas.addEventListener('dragstart', event => {
    const zone = stackCanvas.querySelector('.drop-zone');
    if (!zone || !event.target.closest('.step-block')) return;
    zone.dataset.moving = 'true';
    paintDropZone();
  });
  stackCanvas.addEventListener('dragend', () => {
    const zone = stackCanvas.querySelector('.drop-zone');
    if (zone) delete zone.dataset.moving;
    paintDropZone();
  });

  function dropped(data, boundary) {
    if (!data || typeof data !== 'object') return;
    if (data.kind !== 'move' && !canAddBrick()) return;
    if (data.kind === 'move' && Number.isInteger(data.from)) {
      editSteps(moveStep(draft.steps, data.from, boundary));
    } else if (data.kind === 'brick') {
      const item = level.blocks.find(def => def.id === data.id);
      if (!item) return;
      const base = builtInStep(item, data.argument, data.free === true);
      if (root.dataset.difficulty === 'easy' && base && canPickRewrite(base.text)) {
        if (!data.precise) return;
        const prefix = serializeSteps(draft.steps.slice(0,boundary));
        if (prefix !== data.matchPrefix) {
          const lesson = level, source = draft.source;
          const current = () => level === lesson && draft.source === source && root.dataset.difficulty === 'easy';
          const n = data.precise === base.text ? 1 : exactRewrite(base,data.precise)?.occurrence;
          if (!n || !lookupMatches) return;
          void lookupMatches(level,prefix,base.text,current,n).then(result => {
            if (!current()) return;
            const same = result?.matches?.find(m => m.tactic === data.precise && m.from === data.matchFrom && m.to === data.matchTo);
            if (same) addStep(exactRewrite(base,same.tactic),boundary);
            else $('[data-tool-note]').textContent = msg('请先选择要改写的式子。','The selected rewrite instance does not match at this position.');
          });
          return;
        }
      }
      addStep(exactRewrite(base, data.precise), boundary);
    } else if (data.kind === 'custom' && Number.isInteger(data.index)) {
      addStep(availableCustom(customs[data.index], level), boundary);
    }
  }

  function renderNav() {
    const game = catalog.get(courseId(level));
    const here = game.worlds.get(level.world);
    if (siteId && catalog.size === 1) $('.identity strong').textContent = uiText(game.title);
    const option = (value, text) => {
      const node = element('option', '', text);
      node.value = String(value);
      return node;
    };
    $('[data-game]').replaceChildren(...Array.from(catalog.values(), c => option(c.id, uiText(c.title))));
    $('[data-game]').value = game.id;
    $('[data-world-select]').replaceChildren(...Array.from(game.worlds, ([name, indexes]) => option(name, levels[indexes[0]].worldTitle || name.split(' · ').at(-1))));
    $('[data-world-select]').value = level.world;
    $('[data-level]').replaceChildren(...here.map((i, n) => {
      const item = levels[i];
      const record = drafts.get(item.id);
      const badge = record.story ? '★ ' : record.passed ? '✓ ' : '';
      return option(i, badge + (n + 1) + ' · ' + item.title);
    }));
    $('[data-level]').value = String(index);
    const completed = indexes => indexes.filter(i => drafts.get(levels[i].id).passed).length;
    $('[data-count]').textContent = msg('本世界进度 {world} · 课程进度 {course}', 'World {world} · Course {course}', {
      world:completed(here) + '/' + here.length, course:completed(game.indexes) + '/' + game.indexes.length});
    $('[data-world]').textContent = msg('{world}　/　第 {n} 关', '{world} / Level {n}', {world:level.worldTitle || level.world, n:here.indexOf(index)+1});
    document.title = level.title + ' · ' + uiText(game.title);
    $('[data-title]').textContent = level.title;
    $('[data-declaration]').textContent = (level.theoremHeader ?? level.statement).replace(/^theorem brickChallenge\b/, 'example');
    $('[data-intro]').textContent = level.intro || '';
    $('[data-intro]').hidden = !level.intro || $('[data-lesson-reading]').hasChildNodes();
    const note = $('[data-course-language]');
    const fallback = level.courseFallbackFields || [];
    const mixed = fallback.includes('title') || fallback.includes('intro');
    note.hidden = !level.courseFallback && !mixed;
    note.textContent = level.courseFallback ? msg('课程内容：{language}', 'Course content: {language}', {
      language:languageNames[level.courseLocale] || level.courseLocale})
      : mixed ? msg('部分内容为英文', 'Some text is in English') : '';
    $('[data-title]').lang = fallback.includes('title') ? 'en' : level.courseLocale || activeLocale();
    $('[data-intro]').lang = fallback.includes('intro') ? 'en' : level.courseLocale || activeLocale();
    $('[data-original]').hidden = !level.originalUrl;
    if (level.originalUrl) $('[data-original]').href = level.originalUrl;
    $('[data-edit-hints]').hidden = !editHints;
    $('[data-source-notes]').hidden = !level.originalLesson || !showSourceNotes;
  }

  function goTo(i) {
    tooltips.hide();
    if (!levels[i] || i === index) return;
    checks.cancel();
    root.querySelector('[data-origin-statement]')?.remove();
    endActivity();
    composing = false;
    liveOutcome = null;
    cursorOutcome = cursorPosition = requestedOffset = null;
    lastFailureSource = null;
    selectedBranch = 0;
    index = i;
    level = levels[i];
    root.dataset.difficulty = difficulties.get(level.id);
    root.dataset.matchOnly = String(matchFilters.get(level.id) ?? level.matchOnly ?? false);
    draft = drafts.get(level.id);
    updateAddress();
    history = histories.get(level.id);
    codeEditGroup = false;
    outcome = null;
    stepCursor = 0;
    makerOpen = false;
    errorNotice = null;
    paletteValues.clear();
    failedRuns = 0;
    $('[data-make-form]').hidden = true;
    $('[data-tool-note]').textContent = '';
    persist();
    scheduleCheck();
    renderAll();
    for (const panel of root.querySelectorAll('.workspace-area, .stage-contents, .tool-groups')) panel.scrollTop = 0;
  }

  function updateAddress() {
    if (!globalThis.location || !globalThis.history?.replaceState) return;
    const url = new URL(globalThis.location.href);
    if (url.searchParams.get('level') !== level.id) url.searchParams.delete('ref');
    url.searchParams.set('level', level.id);
    url.searchParams.set('mode', draft.mode);
    if (url.searchParams.has('difficulty')) url.searchParams.set('difficulty', difficulties.get(level.id));
    globalThis.history.replaceState(null, '', url);
  }

  function askArgument(block, previous, label, onConfirm, findOpener) {
    const dialog = element('dialog', 'argument-dialog');
    dialog.setAttribute('aria-label', label);
    const field = element('label', '', label);
    const input = element('input', 'free-argument');
    input.type = 'text';
    input.autocomplete = 'off';
    input.spellcheck = false;
    input.value = previous;
    field.append(input);
    const preview = element('code');
    preview.setAttribute('aria-live', 'polite');
    const cancel = button(uiText('取消'));
    const apply = button(uiText('确认参数'));
    const actions = element('div', 'argument-actions');
    actions.append(cancel, apply);
    dialog.append(field, preview, actions);
    const close = () => {
      if (dialog.open && typeof dialog.close === 'function') dialog.close();
      dialog.remove();
    };
    const update = () => {
      const step = builtInStep(block, input.value, true);
      preview.textContent = step?.text ?? uiText('请输入一行 Lean 表达式。');
      apply.disabled = !step;
    };
    const focusOwner = () => {
      const owner = findOpener?.() ?? [...root.querySelectorAll('select.argument')].find(control => control.getAttribute('aria-label') === label);
      const target = owner?.closest('#tool-contents[hidden]') ? $('[data-tool-toggle]') : owner;
      target?.focus({preventScroll:true});
    };
    cancel.addEventListener('click', () => { close(); focusOwner(); });
    dialog.addEventListener('cancel', event => { event.preventDefault(); close(); focusOwner(); });
    apply.addEventListener('click', () => {
      if (!builtInStep(block, input.value, true)) return;
      close();
      onConfirm(input.value);
      focusOwner();
    });
    input.addEventListener('input', update);
    input.addEventListener('paste', event => {
      if (!/[\n\r\u2028\u2029]/u.test(event.clipboardData?.getData('text/plain') ?? '')) return;
      event.preventDefault();
      preview.textContent = uiText('参数只能写一行。多行证明请用代码模式。');
      apply.disabled = true;
    });
    input.addEventListener('keydown', event => {
      if (event.key === 'Enter' && !event.isComposing) { event.preventDefault(); apply.click(); }
    });
    document.body.append(dialog);
    if (typeof dialog.showModal === 'function') dialog.showModal();
    else dialog.setAttribute('open', '');
    update();
    input.focus();
    input.select();
  }

  function argSelect(block, selected, free, onChange, label, fixedMenu, context) {
    const select = element('select', 'argument');
    select.setAttribute('aria-label', label);
    const menu = fixedMenu || ruleOptions(block, context);
    const presetLabels = new Map();
    for (const opt of menu) {
      const option = element('option', '', opt.label);
      option.value = opt.value;
      presetLabels.set(opt.value, option);
      select.append(option);
    }
    if (root.dataset.difficulty === 'hard' && /^(?:repeat\s+)?(?:rw|rewrite|nth_rewrite)\b/u.test(block.code)) {
      rewriteSelects.set(select, nextContext => {
        for (const opt of ruleOptions(block, nextContext)) {
          const option = presetLabels.get(opt.value);
          if (option && option.textContent !== opt.label) option.textContent = opt.label;
        }
      });
    }
    const current = element('option');
    const custom = element('option', '', uiText('手动输入参数…'));
    custom.dataset.manual = 'true';
    select.append(current, custom);
    if (fixedMenu) custom.remove();
    const sync = () => {
      current.textContent = msg('手动输入 · {value}', 'Custom · {value}', {value:selected});
      const fallback = !!selected && !menu.some(opt => opt.value === selected);
      current.hidden = !fallback;
      current.disabled = current.hidden;
      if (fallback) current.selected = true;
      else if (selected) select.value = selected;
      else select.selectedIndex = -1;
    };
    const commit = (value, manual) => {
      selected = value;
      free = manual;
      sync();
      onChange(value, manual);
    };
    sync();
    select.addEventListener('change', () => {
      if (select.selectedOptions[0] === custom) {
        sync();
        askArgument(block, selected, label, value => commit(value, true));
      } else if (select.selectedOptions[0] !== current) commit(select.value, !!menu.find(opt => opt.value === select.value)?.free);
    });
    return select;
  }

  function tooltipForStep(step, context, match) {
    const parts = step.kind === 'custom' ? step.parts : [step];
    return tooltipParts(guides, parts.map((part, index) => ({
      source:part.text, template:level.blocks.find(b => b.id === part.id)?.code,
      context:index === 0 ? context : undefined, match:parts.length === 1 ? match : null,
    })), level);
  }

  function renderPalette() {
    refreshRuleFilter();
    if (root.dataset.difficulty === 'hard' && rowMatches.length) {
      rowMatches.splice(0).forEach(control => control.destroy());
      placedRewrites.clear();
      renderedStack = null;
    }
    const palette = $('[data-palette]');
    tooltips.hideWithin(palette);
    palette.replaceChildren();
    paletteMatches.splice(0).forEach(control => control.destroy());
    refreshMatches.length = 0;
    refreshAddButtons.length = 0;
    rewritePreviews.length = 0;
    if (ruleFilter.state !== 'off') {
      const labels = {
        waiting:msg('正在读取当前目标…','Waiting for the current proof state…'),
        loading:msg('筛选中…','Filtering…'),
        invalid:msg('前面的证明尚未通过。','Check the preceding proof first.'),
        closed:'',
        unavailable:msg('暂时无法判断哪些规则适用。','Available rules could not be confirmed.'),
        done:ruleFilter.uncertain.length ? msg('部分规则未能检查','Some rules could not be checked')
          : ruleFilter.size ? ''
          : msg('没有规则能匹配当前目标。','No rules match the current goal.'),
      };
      const note = element('p','rule-filter-status',labels[ruleFilter.state]);
      note.setAttribute('role','status');
      if (note.textContent) palette.append(note);
    }
    for (const item of level.blocks) {
      const entry = element('div', 'palette-entry');
      const mode = root.dataset.difficulty || 'auto', easy = mode === 'easy';
      const filtered = ruleFilter.state !== 'off' && filterableRule(item);
      let args = ruleOptions(item, paletteContext());
      if (filtered) {
        if (ruleFilter.state !== 'done') continue;
        if (!item.code.includes('{arg}')) {
          if (!ruleFilter.has(canonicalRewritePreset(item.code))) continue;
        } else {
          const previous = paletteValues.get(item.id);
          if (previous?.free && !args.some(o => o.value === previous.argument)) {
            args = [...args, {value:previous.argument,label:previous.argument,free:true}];
          }
          args = args.filter(o => ruleFilter.has(tacticFor(item,o.value)));
          if (previous && !args.some(o => o.value === previous.argument)) paletteValues.delete(item.id);
          if (!args.length) continue;
        }
      }
      const app = !!checkApplicationMatches && !!applicationOperation(item);
      const savedArg = paletteValues.get(item.id);
      // A suggestion for another proof prefix (or from Easy after switching
      // to Hard) must not silently become the student's argument choice.
      const useSaved = !app || mode === 'auto' || (mode === 'hard'
        ? savedArg?.appManual : savedArg?.verifiedAt === draft.source);
      const first = app && mode !== 'auto' ? undefined : args[0];
      const {argument, free} = (useSaved && savedArg) || {argument:first?.value ?? '', free:!!first?.free};
      const label = uiText(item.label);
      const brick = button('', msg('添加策略：{label}', 'Add block: {label}', {label}), 'piece palette-piece');
      const trigger = element('span', 'tactic-trigger');
      trigger.append(brick);
      const inlineCode = element('code', 'piece-inline-code');
      brick.append(element('span','piece-caption',label), inlineCode);
      const payload = { kind: 'brick', id: item.id, argument, free };
      const code = element('code', 'palette-code');
      const direction = element('div', 'rewrite-preview');
      const baseStep = () => builtInStep(item, payload.argument, payload.free);
      let matched = null, selectionPrefix = draft.source, requestedChoice = null;
      const selectedStep = () => {
        const base = baseStep();
        if ((easy || requestedChoice) && base && canPickRewrite(base.text) && !payload.precise) return null;
        return exactRewrite(base, payload.precise);
      };
      const paintDirection = () => paintRewrite(direction, baseStep()?.text || '', level,
        paletteContext(), matched, mode);
      if (/^(?:repeat\s+)?(?:rw|rewrite|nth_rewrite)\b/u.test(item.code)) {
        rewritePreviews.push(paintDirection);
      }
      let control;
      let refreshApplication;
      const updateMatches = () => {
        if (selectionPrefix !== draft.source) {
          payload.precise = requestedChoice = null;
          selectionPrefix = draft.source;
        }
        if (!control) return;
        const state = !draft.source.trim() ? 'ready' : !liveOutcome ? 'waiting'
          : liveOutcome.ok ? 'closed' : liveOutcome.incomplete ? 'ready' : 'invalid';
        control.update({level, prefix:draft.source, rule:baseStep()?.text || '', context:paletteContext(), state,
          selected:requestedChoice, auto:draft.mode === 'blocks' && toolTabs.active === 'tactics' && !$('#tool-contents').hidden});
      };
      attachDrag(brick, payload);
      const setAvailable = bindAddButton(brick, trigger, label);
      const paintButton = () => {
        const step = selectedStep();
        code.textContent = step?.text ?? (app && mode === 'hard' ? applicationTemplate(item,level)
          : easy && (app || baseStep()) ? msg('请选择一种匹配结果','Choose a verified instance') : uiText('先填写参数'));
        inlineCode.textContent = code.textContent;
        paintDirection();
        setAvailable(!!step);
        tooltips.refresh(trigger);
      };
      const update = () => {
        paintButton();
        updateMatches();
        refreshApplication?.();
      };
      brick.addEventListener('click', () => addStep(selectedStep()));
      tooltips.bind(trigger, () => ({label, parts:tooltipParts(guides, [{
        template:item.code, source:selectedStep()?.text || baseStep()?.text,
        context:paletteContext(), match:matched,
      }], level)}));
      entry.append(trigger);
      if (item.code.includes('{arg}') && (!app || mode === 'auto')) {
        entry.append(argSelect(item, argument, free, (arg, manual) => {
          paletteValues.set(item.id, {argument: arg, free: manual});
          payload.argument = arg;
          payload.free = manual;
          payload.precise = requestedChoice = null;
          matched = null;
          update();
        }, msg('{label}的参数', 'Argument for {label}', {label}), filtered ? args : undefined, paletteContext()));
      }
      if (app) {
        let verifiedAt = useSaved ? savedArg?.verifiedAt : undefined;
        const choose = (step, manual = false) => {
          if (!step) return;
          payload.argument = step.argument;
          payload.free = step.free === true;
          verifiedAt = manual ? undefined : draft.source;
          paletteValues.set(item.id, {argument:payload.argument, free:payload.free, appManual:manual, verifiedAt});
          if (mode === 'auto') { renderPalette(); return; }
          paintButton();
          refresh();
        };
        const inspector = createApplicationControl(root.ownerDocument, checkApplicationMatches,
          tactic => choose(applicationStep(item,tactic), mode === 'hard'),
          () => askArgument(item,payload.argument,label,arg => choose(builtInStep(item,arg,true),true),
            () => entry.querySelector('.application-manual')));
        function refresh() {
          if (mode === 'easy' && verifiedAt !== undefined && verifiedAt !== draft.source) {
            verifiedAt = undefined;
            payload.argument = '';
            payload.free = false;
            paletteValues.delete(item.id);
            paintButton();
          }
          inspector.update({level, prefix:draft.source, block:item, state:applicationState(), difficulty:mode,
            palette:true, auto:draft.mode === 'blocks' && toolTabs.active === 'tactics' && !$('#tool-contents').hidden,
            selected:baseStep()?.text, explicit:!!payload.argument});
        }
        entry.addEventListener('focusin', inspector.inspectOnDemand);
        entry.addEventListener('pointerdown', inspector.inspectOnDemand);
        refreshApplication = refresh;
        refreshMatches.push(refresh);
        paletteMatches.push(inspector);
        entry.append(inspector.node);
        refresh();
      }
      if (lookupMatches && mode !== 'hard' && /^(?:rw|rewrite)\b/u.test(item.code)) {
        control = createMatchControl(root.ownerDocument, lookupMatches, tactic => {
          requestedChoice = tactic;
          payload.precise = null;
          update();
        }, match => {
          matched = match;
          payload.precise = easy || requestedChoice ? match?.tactic ?? null : null;
          payload.matchPrefix = payload.precise ? draft.source : null;
          payload.matchFrom = match?.from;
          payload.matchTo = match?.to;
          paintButton();
        }, true, true, mode);
        paletteMatches.push(control);
        refreshMatches.push(updateMatches);
        entry.append(control.node);
      }
      update();
      entry.append(direction, code);
      appendTacticHelp(entry, guides.get(item.code.split(' ')[0]), activeLocale(), level);
      palette.append(entry);
    }
    const customList = $('[data-custom]');
    tooltips.hideWithin(customList);
    customList.replaceChildren();
    customs.forEach((savedCustom, i) => {
      const step = availableCustom(savedCustom, level);
      if (!step) return;
      const brick = button('', msg('添加自定义策略：{name}', 'Add my block: {name}', {name:step.name}), 'piece custom-piece');
      brick.append(element('span','piece-caption',step.name),element('code','piece-inline-code',step.text));
      brick.addEventListener('click', () => addStep(step));
      attachDrag(brick, { kind: 'custom', index: i });
      const trigger = element('span', 'tactic-trigger');
      trigger.append(brick);
      bindAddButton(brick, trigger, step.name);
      tooltips.bind(trigger, () => ({label:step.name, parts:tooltipForStep(step, paletteContext())}));
      customList.append(trigger);
    });
    $('[data-make-form]').hidden = !makerOpen;
  }

  function stepRow(step, i) {
    const row = element('div', 'step-row');
    row.classList.toggle('step-current', i + 1 === stepCursor);
    const controls = element('div', 'step-actions');
    const title = element('div', 'step-title');
    const def = level.blocks.find(item => item.id === step.id);
    const app = step.kind === 'brick' && !!checkApplicationMatches && !!applicationOperation(def);
    const appMode = root.dataset.difficulty || 'auto';
    let label = step.kind === 'custom' ? step.name : uiText(def?.label || '');
    if (step.kind === 'code') label = uiText('Lean 代码');
    row.append(element('span', 'step-number', String(i + 1)));
    const body = element('div', 'step-block ' + (step.kind === 'custom' ? 'step-custom' : ''));
    title.append(element('strong', '', label));
    if (def?.code.includes('{arg}') && (!app || appMode === 'auto')) {
      title.append(argSelect(def, step.argument, step.free === true, (arg, manual) => {
        const changed = draft.steps.slice();
        changed[i] = builtInStep(def, arg, manual);
        editSteps(changed);
      }, msg('第 {n} 步的参数', 'Argument for step {n}', {n:i+1}), undefined, i === 0 ? level.context : liveOutcome?.rewriteContexts?.[i]));
    }
    const source = element('pre', '', step.text);
    if (step.kind === 'code') {
      body.classList.add('free-code-block');
      const edit = button(uiText('编辑'), uiText('编辑这段 Lean 代码'));
      edit.addEventListener('click', () => setMode('code'));
      title.append(edit);
    }
    body.append(title);
    const context = () => i === 0 ? level.context : liveOutcome?.rewriteContexts?.[i];
    let matched = null;
    body.tabIndex = 0;
    body.setAttribute('role','group');
    body.setAttribute('aria-label',label);
    tooltips.bind(body, () => ({label, parts:tooltipForStep(step, context(), matched)}));
    if (app) {
      const replace = replacement => {
        if (!replacement || replacement.text === step.text) return;
        const next = draft.steps.slice();
        next[i] = replacement;
        editSteps(next);
      };
      const inspector = createApplicationControl(root.ownerDocument,checkApplicationMatches,
        tactic => replace(applicationStep(def,tactic)),
        () => askArgument(def,step.argument,label,arg => replace(builtInStep(def,arg,true)),
          () => $('[data-steps]').children[i]?.querySelector('.application-manual')));
      body.addEventListener('focusin', inspector.inspectOnDemand);
      body.addEventListener('pointerdown', inspector.inspectOnDemand);
      const prefix = serializeSteps(draft.steps.slice(0,i));
      rowMatches.push({destroy:inspector.destroy, refresh:() => inspector.update({
        level, prefix, block:def, state:phase === 'idle' ? 'ready' : 'waiting',
        difficulty:appMode, selected:step.text, explicit:true,
      })});
      body.append(inspector.node);
    }
    if (step.kind === 'brick' && /^(?:repeat\s+)?(?:rw|rewrite|nth_rewrite)\b/u.test(step.text)) {
      const direction = element('div', 'rewrite-preview');
      const base = def && builtInStep(def, step.argument, step.free);
      const mode = root.dataset.difficulty || 'auto';
      const paint = context => {
        for (const select of title.querySelectorAll('select.argument')) rewriteSelects.get(select)?.(context);
        paintRewrite(direction, base?.text || step.text, level, context, matched, mode);
        tooltips.refresh(body);
      };
      paint(context());
      if (lookupMatches && mode !== 'hard' && base && canPickRewrite(base.text)) {
        const control = createMatchControl(root.ownerDocument, lookupMatches, tactic => {
          const replacement = exactRewrite(base, tactic);
          if (!replacement) return;
          const changed = draft.steps.slice(); changed[i] = replacement; editSteps(changed);
        }, match => { matched = match; paint(context()); }, i < 3, false, mode);
        const prefix = serializeSteps(draft.steps.slice(0, i));
        rowMatches.push({destroy:control.destroy, refresh:() => control.update({
          level, prefix, rule:base.text, selected:step.occurrence ? step.text : null,
          state:phase === 'idle' ? 'ready' : 'waiting',
        })});
        body.append(control.node);
      }
      if (i) placedRewrites.set(i, paint);
      body.append(direction);
    }
    body.append(source);
    attachDrag(body, { kind: 'move', from: i });
    for (const [symbol, name, action, nextIndex, disabled] of [
      ['↑', '上移', () => editSteps(moveStep(draft.steps, i, i - 1)), i - 1, i === 0],
      ['↓', '下移', () => editSteps(moveStep(draft.steps, i, i + 2)), i + 1, i === draft.steps.length - 1],
      ['×', '移除', () => editSteps(draft.steps.filter((_, n) => n !== i)), Math.min(i, draft.steps.length - 2), false]
    ]) {
      const control = button(symbol, msg('{action}第 {n} 步', '{action}: step {n}', {action:uiText(name), n:i+1}), 'icon-button');
      control.title = control.getAttribute('aria-label');
      control.disabled = disabled;
      control.dataset.rowAction = name;
      control.addEventListener('click', () => {
        action();
        const row = $('[data-steps]').children[nextIndex];
        const target = row?.querySelector('[data-row-action="' + name + '"]:enabled')
          ?? row?.querySelector('[data-row-action]:enabled') ?? $('[data-undo]');
        target.focus({preventScroll:true});
        revealStep(root, nextIndex);
      });
      controls.append(control);
    }
    row.append(body, controls);
    attachDrop(row, data => dropped(data, i));
    return row;
  }

  function renderEditor() {
    const codeMode = draft.mode === 'code';
    for (const tab of root.querySelectorAll('[data-mode]')) {
      tab.setAttribute('aria-pressed', String(tab.dataset.mode === draft.mode));
    }
    $('[data-code-view]').hidden = !codeMode;
    $('[data-block-view]').hidden = draft.mode !== 'blocks';
    if (codeMode) {
      if ($('[data-code]').value !== draft.source) $('[data-code]').value = draft.source;
    } else if (draft.mode === 'blocks') {
      const steps = $('[data-steps]');
      if (renderedStack !== draft.steps) {
        placedRewrites.clear();
        rowMatches.splice(0).forEach(control => control.destroy());
        tooltips.hideWithin(steps);
        steps.replaceChildren(...draft.steps.map(stepRow));
        const drop = element('div', 'drop-zone');
        attachDrop(drop, data => dropped(data, draft.steps.length));
        steps.append(drop);
        renderedStack = draft.steps;
      }
      paintDropZone();
      paintBranches(level, draft.steps, liveOutcome?.stepGoals);
      if (lastPlacedContexts !== liveOutcome?.rewriteContexts) {
        lastPlacedContexts = liveOutcome?.rewriteContexts;
        for (const [i, paint] of placedRewrites) paint(lastPlacedContexts?.[i]);
      }
      const highlighted = steps.querySelector('.step-current');
      const current = stepCursor ? steps.children[stepCursor - 1] : null;
      if (current !== highlighted) {
        highlighted?.classList.remove('step-current');
        current?.classList.add('step-current');
      }
    }
    $('[data-undo]').disabled = !history.length;
    const reviewing = stepCursor > 0;
    $('[data-single]').hidden = draft.mode === 'code' || unitCount() < 2;
    $('[data-single]').disabled = phase !== 'idle' || !liveOutcome || liveOutcome.failed;
    $('[data-live]').hidden = !reviewing;
    const issue = currentProblem();
    const errorLines = (issue?.diagnostics ?? []).filter(d => d.severity === 'error' && d.sourceLine).map(d => d.sourceLine);
    if (draft.mode === 'blocks') {
      const marked = $('[data-steps]').querySelector('.step-error');
      const row = errorLines.length ? $('[data-steps]').children[stepForLine(errorLines[0]) - 1] : null;
      if (row !== marked) {
        marked?.classList.remove('step-error');
        row?.classList.add('step-error');
      }
    }
    const linesMode = draft.mode === 'lines';
    $('[data-lines-view]').hidden = !linesMode;
    if (linesMode) lineEditor.refresh({source:draft.source, errorLines, reviewLine:stepCursor, canReview:phase === 'idle' && !!liveOutcome});
    if (codeMode) wholeEditor.refresh({source:draft.source, diagnostics:issue?.diagnostics ?? [],
      levelId:level.id, level, goalStates:(cursorOutcome ?? outcome)?.goalStates ?? []});
  }

  function currentProblem() {
    if (!outcome || outcome.ok || outcome.incomplete || outcome.prefixComplete || outcome.stopped || outcome.cursorUnavailable) return null;
    return outcome;
  }

  function unitCount() {
    if (!draft.source.trim()) return 0;
    return draft.mode === 'lines' ? draft.source.split('\n').length : draft.steps.length;
  }

  function stepForLine(line) {
    if (!Number.isInteger(line) || line < 1) return null;
    let end = 0;
    for (let i = 0; i < draft.steps.length; i++) {
      end += draft.steps[i].text.split('\n').length;
      if (line <= end) return i + 1;
    }
    return null;
  }

  function locate(line) {
    const column = currentProblem()?.diagnostics?.find(d => d.sourceLine === line)?.sourceColumn || 1;
    if (draft.mode === 'lines') { lineEditor.focusLine(line, column - 1); return; }
    if (draft.mode === 'code') { wholeEditor.focusLine(line, column); return; }
    const index = stepForLine(line);
    if (!index) return;
    const row = $('[data-steps]').children[index - 1];
    row.tabIndex = -1;
    row.focus({preventScroll:true});
    revealStep(root, index - 1);
    row.scrollIntoView?.({block:'nearest'});
  }

  function renderStage() {
    if (refreshRuleFilter()) renderPalette();
    const addAllowed = canAddBrick();
    if (lastAddAllowed !== addAllowed) {
      lastAddAllowed = addAllowed;
      for (const refresh of refreshAddButtons) refresh();
    }
    for (const refresh of refreshMatches) refresh();
    if (draft.mode === 'blocks') for (const control of rowMatches) control.refresh();
    const context = paletteContext();
    if (previousRewriteContext !== context) {
      previousRewriteContext = context;
      for (const paint of rewritePreviews) paint();
      for (const select of $('[data-palette]').querySelectorAll('select.argument')) {
        rewriteSelects.get(select)?.(context);
      }
    }
    const displayed = cursorOutcome ?? outcome;
    renderGoalStage(root, level, displayed, selectedBranch);
    const problem = currentProblem();
    const state = phase === 'checking' && preparing ? 'preparing' : phase !== 'idle' ? phase : outcome?.stopped ? 'stopped' : outcome?.failed ? 'unavailable'
      : problem ? 'open' : outcome?.partial ? 'step' : outcome?.ok
        ? (cursorOutcome && !cursorOutcome.cursorClosed ? 'idle' : 'passed')
        : outcome?.incomplete ? 'incomplete' : 'idle';
    $('[data-feedback]').dataset.state = state;
    $('[data-feedback]').classList.toggle('story-success', state === 'passed' && outcome?.completion === 'story');
    const titles = { idle:'', waiting:'等待检查…', preparing:msg('Lean 就绪后会自动检查','Your proof will be checked when Lean is ready'), checking:'Lean 正在检查…', stopped:'已停止检查',
      step: (draft.mode === 'lines' ? msg('回看第 {n} 行','Reviewing line {n}',{n:stepCursor}) : msg('回看第 {n} 步','Reviewing step {n}',{n:stepCursor})),
      passed:outcome?.completion === 'story' ? '已完成剧情彩蛋' : '关卡完成！🎉',
      incomplete:'', unavailable:'', open:'' };
    $('[data-feedback]').hidden = state === 'incomplete';
    const canSave = !!liveOutcome?.ok && liveOutcome.completion !== 'story';
    $('[data-make]').hidden = !canSave;
    $('.custom-head').hidden = !canSave && !$('[data-custom]').childElementCount;
    const title = uiText(titles[state]);
    const feedbackTitle = $('[data-feedback-title]');
    if (feedbackTitle.textContent !== title) feedbackTitle.textContent = title;
    const diagnostics = $('[data-diagnostics]');
    if (problem && phase === 'idle') {
      renderDiagnostics(diagnostics, problem, {mode:draft.mode, stepForLine, onLocate:locate});
    } else {
      const text = state === 'passed' ? (outcome.completion === 'story' ? outcome.message : (level.genericConclusion ? '' : level.conclusion))
        : state === 'checking' ? progressMessage : '';
      if (diagnostics.textContent !== (text || '') || diagnostics.childElementCount) diagnostics.textContent = text || '';
    }
    $('[data-retry]').hidden = phase !== 'idle' || !(outcome?.failed || outcome?.stopped);
    $('[data-cancel-check]').hidden = !canStop;
    const help = helpForDraft();
    const helpButton = $('[data-help]');
    helpButton.hidden = !help.length || !!displayed?.ok;
    helpButton.disabled = draft.helpCount >= help.length;
    helpButton.textContent = uiText(!draft.helpCount ? '获取提示' : helpButton.disabled ? '已查看全部提示' : '下一条提示');
    const next = levels[index + 1];
    $('[data-next]').hidden = !liveOutcome?.ok || !next || courseId(next) !== courseId(level);
    $('[data-next]').textContent = uiText(next?.world !== level.world ? '下一世界 →' : '下一关 →');
    const automaticHint = goalHint(level, observedGoal(displayed, selectedBranch));
    const visible = help.slice(0, draft.helpCount);
    if (automaticHint) visible.unshift(automaticHint);
    if (errorNotice && problem && !stepCursor) visible.unshift(errorNotice);
    displayHints(displayed?.ok ? [] : visible);
  }

  function scheduleCheck({delay = 0, until = 0} = {}) {
    const source = draft.source;
    if (!source.trim() || composing) return;
    const lesson = level;
    const mode = draft.mode;
    const stack = mode === 'blocks' ? (until ? draft.steps.slice(0, until) : draft.steps) : null;
    const body = until ? (stack ? serializeSteps(stack) : source.split('\n').slice(0, until).join('\n')) : source;
    const steps = stack?.map(step => step.text);
    endActivity();
    phase = 'waiting';
    progressMessage = '';
    selectedBranch = 0;
    cursorOutcome = null;
    stepCursor = until;
    checks.schedule(async ({isCurrent, noteProgress}) => {
      if (!isCurrent()) return;
      phase = 'checking';
      slowTimer = setTimeout(() => {
        if (isCurrent()) { canStop = true; renderStage(); }
      }, 1200);
      renderEditor();
      renderStage();
      let result;
      try {
        const progress = message => {
          noteProgress();
          if (isCurrent()) { progressMessage = String(message); renderStage(); }
        };
        if (until && mode === 'lines' && checkCursor) {
          const at = await checkCursor(lesson, source, body.length, progress);
          if (at.beforeError) {
            const diagnostics = liveOutcome?.diagnostics?.filter(d => d.sourceLine === until) ?? [];
            result = {ok:false, beforeError:true, goalStates:at.goalStates, cursorLine:until, diagnostics,
              ...(diagnostics.length ? {} : {message:msg('Lean 在这一步遇到错误。','Lean encountered an error at this step.')})};
          } else {
            result = at.available
              ? {ok:!!at.closed, incomplete:!at.closed, goalStates:at.goalStates, cursorLine:until}
              : {ok:false, cursorUnavailable:true, cursorLine:until};
          }
        } else {
          result = await checkProof(lesson, body, progress, {steps, preview:!!until});
        }
      } catch (error) {
        result = {failed:true, message:error instanceof Error ? error.message : String(error)};
      }
      if (!isCurrent()) return;
      endActivity();
      if (until) {
        outcome = {...result, ok:false, partial:true, prefixComplete:!!result.ok};
      } else {
        liveOutcome = outcome = result;
        if (result.ok) {
          const firstPass = !draft.passed || draft.story !== (result.completion === 'story');
          draft.passed = true;
          draft.story = result.completion === 'story';
          failedRuns = 0;
          lastFailureSource = null;
          if (firstPass) renderNav();
        } else if (!result.incomplete && !result.failed && lastFailureSource !== source) {
          const hint = errorHint(level, result, failedRuns++);
          errorNotice = hint;
          lastFailureSource = source;
        }
        persist();
      }
      renderEditor();
      renderStage();
      if (!until && !result.failed && draft.mode === 'code') requestCursor();
    }, delay);
  }

  function showLive() {
    checks.invalidate();
    endActivity();
    stepCursor = selectedBranch = 0;
    cursorOutcome = null;
    requestedOffset = null;
    outcome = liveOutcome;
    if (!outcome && draft.source.trim()) scheduleCheck();
    renderEditor();
    renderStage();
  }

  function reviewUnit(n) {
    if (phase !== 'idle' || !liveOutcome || liveOutcome.failed || !draft.source.trim()) return;
    if (n >= unitCount()) { showLive(); return; }
    scheduleCheck({until:n});
    renderEditor();
    if (draft.mode === 'blocks') revealStep(root, n - 1);
    renderStage();
  }

  function requestCursor() {
    if (!checkCursor || draft.mode !== 'code' || composing || phase !== 'idle' || !liveOutcome || liveOutcome.failed) return;
    const position = cursorPosition ?? wholeEditor.cursor();
    if (!position) return;
    const lines = draft.source.split('\n');
    const row = Math.min(lines.length, Math.max(1, position.line)) - 1;
    const offset = lines.slice(0, row).reduce((sum, text) => sum + text.length + 1, 0)
      + Math.min(lines[row].length, Math.max(0, position.column - 1));
    if (offset === requestedOffset) return;
    requestedOffset = offset;
    selectedBranch = 0;
    cursorOutcome = null;
    if (offset >= draft.source.trimEnd().length && (liveOutcome.ok || liveOutcome.incomplete || liveOutcome.beforeError)) {
      checks.invalidate();
      renderStage();
      return;
    }
    cursorOutcome = {cursorLine:row + 1, cursorPending:true};
    renderStage();
    const lesson = level, source = draft.source;
    checks.schedule(async ({isCurrent, noteProgress}) => {
      try {
        const positionResult = await checkCursor(lesson, source, offset, noteProgress);
        if (!isCurrent()) return;
        cursorOutcome = positionResult.available ? {
          goalStates: positionResult.goalStates, incomplete: !positionResult.closed && !positionResult.beforeError,
          beforeError: !!positionResult.beforeError,
          cursorClosed: !!positionResult.closed, cursorLine: row + 1,
        } : { cursorLine: row + 1, cursorUnavailable: true };
      } catch {
        if (!isCurrent()) return;
        cursorOutcome = { cursorLine: row + 1, cursorUnavailable: true };
      }
      renderEditor();
      renderStage();
    }, 120);
  }

  function startComposition() {
    composing = true;
    invalidate();
    renderStage();
  }

  function endComposition() {
    composing = false;
    if (draft.mode === 'code' && draft.source !== $('[data-code]').value) {
      if (!codeEditGroup) { snapshot(); codeEditGroup = true; }
      draft.source = $('[data-code]').value;
    }
    changed(300);
  }

  const followReference = ref => revealReference(root, ref, level, toolTabs.show, resources?.structure?.levels?.[level.id]?.declared);

  function renderAll() {
    paintPreferences();
    renderNav();
    const reading = renderLessonReading($('[data-lesson-reading]'), level, activeLocale());
    $('[data-intro]').hidden = Boolean(reading) || !level.intro;
    guides = levelTactics(level, levels, activeLocale(), resources);
    const newTactics = $('[data-new-tactics]');
    renderNewTactics(newTactics, level, guides, activeLocale());
    if (!newTactics.hidden && !draft.passed && toolTabs.active === 'tactics') layout.showTools();
    for (const kind of ['definitions','theorems']) {
      renderInventory($('[data-tool-page="' + kind + '"]'), level, levels, resources, tooltips, kind, followReference);
    }
    renderPalette();
    renderEditor();
    renderStage();
  }

  function paintPreferences() {
    for (const radio of root.querySelectorAll('input[data-difficulty]')) radio.checked = radio.value === root.dataset.difficulty;
    $('[data-match-only]').checked = root.dataset.matchOnly === 'true';
  }
  function changePreferences() {
    const effective = difficulties.get(level.id);
    const filter = String(matchFilters.get(level.id) ?? level.matchOnly ?? false);
    const changed = root.dataset.difficulty !== effective || root.dataset.matchOnly !== filter;
    root.dataset.difficulty = effective;
    root.dataset.matchOnly = filter;
    persist();
    paintPreferences();
    if (changed) {
      renderedStack = null;
      renderPalette();
      renderEditor();
      renderStage();
    }
  }
  for (const radio of root.querySelectorAll('input[data-difficulty]')) {
    radio.addEventListener('change', () => {
      difficulties.set(level.id, radio.value);
      if (new URLSearchParams(globalThis.location?.search).has('difficulty')) updateAddress();
      changePreferences();
    });
  }
  const settingsButton = $('[data-tool-settings]');
  const settings = $('#brick-settings');
  function showSettings(open) {
    settings.hidden = !open;
    settingsButton.setAttribute('aria-expanded', String(open));
  }
  settingsButton.addEventListener('click', () => showSettings(settings.hidden));
  settings.addEventListener('keydown', event => {
    if (event.key === 'Escape') {
      showSettings(false);
      settingsButton.focus();
    }
  });
  $('[data-match-only]').addEventListener('change', event => {
    matchFilters.set(level.id, event.target.checked);
    changePreferences();
  });

  $('[data-map]').addEventListener('click', () => showWorldMap({
    catalog, levels, drafts, lastVisits, index, onSelect: goTo, counter: $('[data-count]'),
  }));
  $('[data-source-notes]').addEventListener('click', () => showSourceNotes?.(level, $('[data-lesson-more]')));
  $('[data-reference]').addEventListener('click', async () => {
    const opener = $('[data-lesson-more]');
    const {showLevelReference} = await import('./reference/index.js');
    showLevelReference({level, levels, goal:observedGoal(cursorOutcome ?? outcome, selectedBranch), opener, follow:followReference});
  });
  $('[data-language]').addEventListener('change', event => selectLanguage(event.target.value, persist()));
  displaySelect.addEventListener('change', () => { root.dataset.brickDisplay = displaySelect.value; persist(); });
  $('[data-game]').addEventListener('change', event => {
    const game = catalog.get(event.target.value);
    if (game) goTo(resumeIndex(game.indexes, levels, drafts, lastVisits.get(game.id)));
  });
  $('[data-world-select]').addEventListener('change', event => {
    const id = courseId(level);
    const world = event.target.value;
    const indexes = catalog.get(id).worlds.get(world);
    if (indexes) goTo(resumeIndex(indexes, levels, drafts, lastVisits.get(id + '/' + world)));
  });
  $('[data-level]').addEventListener('change', event => {
    goTo(Number(event.target.value));
    layout.closePicker();
  });
  $('[data-next]').addEventListener('click', () => goTo(index + 1));
  $('[data-branch]').addEventListener('change', event => {
    selectedBranch = Number(event.target.value);
    dismissHints();
    renderStage();
  });
  for (const tab of root.querySelectorAll('[data-mode]')) tab.addEventListener('click', () => setMode(tab.dataset.mode));
  $('[data-undo]').addEventListener('click', undo);
  $('[data-cancel-check]').addEventListener('click', () => {
    checks.cancel();
    endActivity();
    outcome = { stopped: true };
    stepCursor = 0;
    renderEditor();
    renderStage();
  });
  $('[data-retry]').addEventListener('click', () => {
    scheduleCheck({until:stepCursor});
    renderEditor();
    renderStage();
  });
  $('[data-single]').addEventListener('click', () => reviewUnit(stepCursor + 1));
  $('[data-live]').addEventListener('click', showLive);
  $('[data-code]').addEventListener('compositionstart', startComposition);
  $('[data-code]').addEventListener('compositionend', endComposition);
  $('[data-code]').addEventListener('blur', () => { codeEditGroup = false; });
  $('[data-code]').addEventListener('input', event => {
    if (draft.source === event.target.value) return;
    if (!codeEditGroup) { snapshot(); codeEditGroup = true; }
    draft.source = event.target.value;
    if (event.isComposing) composing = true;
    changed(300);
  });
  $('[data-help]').addEventListener('click', () => {
    const hint = helpForDraft()[draft.helpCount];
    if (!hint) return;
    draft.helpCount++;
    persist();
    renderStage();
    if (hint.anchor === 'toolbox') toolTabs.show('tactics');
    const anchor = root.querySelector('[data-hint="' + (['workspace', 'toolbox'].includes(hint.anchor) ? hint.anchor : 'stage') + '"]');
    const card = anchor.lastElementChild;
    card?.focus({preventScroll:true});
    card?.scrollIntoView?.({ block: 'nearest' });
  });
  $('[data-edit-hints]').addEventListener('click', () => editHints?.(level, () => {
    failedRuns = 0;
    dismissHints(); renderStage(); persist();
  }, observedGoal(cursorOutcome ?? outcome, selectedBranch)));
  $('[data-make]').addEventListener('click', () => {
    const note = $('[data-tool-note]');
    if (!liveOutcome?.ok || liveOutcome.completion === 'story') { note.textContent = uiText('证明通过后可保存策略。'); return; }
    syncBlocks();
    if (!customParts(draft).every(step => step.kind === 'brick')) {
      note.textContent = uiText('请先用本关策略完成证明。'); return;
    }
    makerOpen = true;
    note.textContent = '';
    $('[data-make-form]').hidden = false;
    $('[data-name]').focus();
  });
  $('[data-save-custom]').addEventListener('click', () => {
    const name = $('[data-name]').value.trim();
    if (!name) { $('[data-tool-note]').textContent = uiText('请输入策略名称。'); return; }
    if (customs.some(item => item?.name === name)) {
      $('[data-tool-note]').textContent = uiText('策略名称已存在。'); return;
    }
    if (!makerOpen || !liveOutcome?.ok) return;
    customs.push({ name, originLevelId: level.id, parts: customParts(draft) });
    makerOpen = false;
    $('[data-name]').value = '';
    $('[data-tool-note]').textContent = msg('已保存「{name}」。', 'Saved “{name}”.', {name});
    persist();
    renderPalette();
  });
  $('[data-cancel-custom]').addEventListener('click', () => {
    makerOpen = false;
    $('[data-make-form]').hidden = true;
    $('[data-tool-note]').textContent = '';
  });
  // A deep link is also a visit, even if the player switches courses before editing.
  persist();
  scheduleCheck();
  renderAll();
  const updatePreparation = createPreparationNotice($);
  runtimePreparation?.observe(info => {
    const previous = preparing;
    preparing = updatePreparation(info);
    if (previous !== preparing && phase === 'checking') renderStage();
  });
  if (requested.get('map') === '1') $('[data-map]').click();
  else followReference(requested.get('ref'));
}
