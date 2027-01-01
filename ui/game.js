import {anonymousHeader} from './theorem-binders.js';
import {anonymousCount,localTerms} from './tactic-toolbox.js';
import {createPatternInput,readPattern} from './pattern-input.js';
import {trackWitnessType} from './witness-types.js';
import {brickLabel,brickOperand} from './tactic-labels.js';
import {createMatchCheck,installTheoremPicker} from './theorem-picker.js';
import {levelReference} from './reference/index.js';
import { createSolutionBook } from './solution-book.js';
import { tacticName } from './reference/tactics.js';
import { availableCustom, blocksFromSource, builtInStep, choices, customParts, rewriteStep, moveStep, restoreDraft, serializeSteps, snapshotDraft } from './model.js';
import { attachDrag, attachDrop, button, element, paintHints, shell } from './view.js';
import { errorHint, goalHint, observedGoal } from './stage.js';
import { createBranchView } from './branch-layout.js';
import { canIntroduceAll, renderGoalStage } from './goal-view.js';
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
import { buildCatalog, courseId, resumeIndex, levelURL } from './catalog.js';
import { showWorldMap } from './world-map.js';
import { arrangeStudio, revealStep, setupToolTabs } from './layout.js';
import { canonicalRewritePreset, isRewriteBlock, occurrenceOf, rewriteProbeRule, rewriteMenu } from './rewrite-direction.js';
import { createRewriteLookup } from './rewrite-choices.js';
import { createRewriteEditor } from './rewrite-editor.js';
import {createApplyLocation,splitApplication} from './apply-location.js';
import {createSimpLocation} from './simp-location.js';
import {introGroup,introName} from './intro-name.js';
import {atLocation,bindings,hypothesisLocations} from './rewrite-scope.js';
import {createIntervalVariable} from './interval-variable.js';
import {createHaveEditor,parseHave} from './have-editor.js';
import {compositionMode,createComposedStep} from './composed-step.js';
import { createRuleFilter } from './rule-filter.js';
import { applicationArgument, applicationOperation, createApplicationControl } from './application-choices.js';
import { activeLocale, languageNames, msg, selectLanguage, uiText } from '../i18n/ui.js';
import { restoreDifficulties, normalizeDifficulty } from './matching-preference.js';

const contextFields = new Map([['location',createSimpLocation],['interval',createIntervalVariable]]);
const STORAGE_KEY = 'lean4game.natural-number-bricks.v1';

export function mountGame(root, { levels, siteId, resources, checkProof, checkTerm, checkCursor, checkRewriteMatches, checkApplicableRules, checkApplicationMatches, cancelCheck, runtimePreparation, editHints, showSourceNotes, appliesCourseHint }) {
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
  // A course can temporarily omit a world. Preserve its drafts verbatim
  // without including those levels in the active progress or navigation.
  const dormant=Object.entries(saved.drafts ?? {}).filter(([id])=>!drafts.has(id));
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
  const modeButton=$('[data-term-mode]');
  let advancedTerms=false;
  function paintTermMode() {
    modeButton.hidden=!level.simpleByDefault;
    root.dataset.simpleTerms=String(!!level.simpleByDefault && !advancedTerms);
    modeButton.textContent=advancedTerms?msg('返回简版','Simple mode'):msg('组合积木','Compose blocks');
    modeButton.setAttribute('aria-pressed',String(advancedTerms));
  }
  modeButton.addEventListener('click',()=>{
    advancedTerms=!advancedTerms;
    paintTermMode();
    renderStage();
  });
  function helpForDraft() {
    if (stepCursor || cursorOutcome) return [];
    return studyHints(level, draft.source, liveOutcome, selectedBranch, level.courseLocale || activeLocale(), appliesCourseHint);
  }
  const expandedRewrites = new WeakSet();
  const lookupMatches = checkRewriteMatches && createRewriteLookup(checkRewriteMatches);
  const ruleFilter = createRuleFilter(checkApplicableRules, renderPalette);
  const filterableRule = block => (isRewriteBlock(block) && !block.selectLocation) || /^simp\s+(?:only\s+)?(?:\[|\{arg\})/u.test(block.code);
  // An explicit operand can be essential (e.g. when expanding x in reverse).
  const ruleOptions = (block, context) => rewriteMenu(block, choices(block), level,
    root.dataset.difficulty === 'hard' && !block.selectLocation, context);
  const filterEnabled = () => root.dataset.matchOnly==='true' && root.dataset.difficulty!=='hard';
  const tacticFor = (block, value = '') => block.code.split('{arg}').join(value);
  const filterSource = source => occurrenceOf(source) ? rewriteProbeRule(source) || source : source;
  function refreshRuleFilter() {
    if (!filterEnabled()) return ruleFilter.update(level,'',[],'off');
    const candidates = [];
    for (const block of level.blocks.filter(filterableRule)) {
      if (!block.code.includes('{arg}')) { candidates.push(canonicalRewritePreset(block.code)); continue; }
      for (const opt of ruleOptions(block)) candidates.push(tacticFor(block,opt.value));
      const saved = paletteValues.get(block.id);
      if (saved?.free) candidates.push(tacticFor(block,saved.argument));
    }
    if (!candidates.length) return ruleFilter.update(level,'',[],'off');
    const status = !draft.source.trim() ? 'ready' : !liveOutcome ? 'waiting'
      : liveOutcome.ok ? 'closed' : liveOutcome.incomplete ? 'ready' : 'invalid';
    return ruleFilter.update(level,draft.source,[...new Set(candidates.map(filterSource))],status);
  }
  let simpFocus;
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

  function previewingBranch() {
    return selectedBranch>0 && draft.mode==='blocks';
  }

  function applicationState() {
    if (previewingBranch()) return 'waiting';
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
  function paletteState() {
    return {
      prefix:draft.source,context:paletteContext(),ready:applicationState()==='ready',
      simple:root.dataset.simpleTerms==='true',
      target:liveOutcome?.goalStates?.[0]?.target ?? level.initialGoals?.[0]?.target ?? level.statement,
    };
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
    const data = {current:level.id, drafts:Object.fromEntries([...dormant,...used]), customs, brickDisplay:displaySelect.value,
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

  const paintSolutions = createSolutionBook($('[data-solutions]'), () => {
    if (!liveOutcome?.ok || liveOutcome.completion === 'story' || !draft.source.trim()) return;
    const saved = draft.savedProofs || [];
    if (!saved.includes(draft.source)) draft.savedProofs = [...saved, draft.source];
    snapshot();
    draft.steps = [];
    draft.source = '';
    codeEditGroup = false;
    changed();
    resetLearnerPalette();
    if (draft.mode === 'code') wholeEditor.focus();
    else if (draft.mode === 'lines') lineEditor.focusLine(1);
    else $('.workspace-area').focus();
  });

  function snapshot() {
    history.push(snapshotDraft(draft, level));
    if (history.length > 60) history.shift();
  }

  // A walkthrough is a view of the live goal. It never supplies arguments,
  // edits the proof, or changes the student's choice of tactic.
  let highlighted;
  function operationTarget(op) {
    if(op==='branch') return $('[data-branch]');
    if(op==='undo') return $('[data-undo]:enabled') ??
      [...root.querySelectorAll('[data-steps] [data-row-action="移除"]')].at(-1);
    return [...root.querySelectorAll('[data-palette] .palette-entry')]
      .find(entry=>!entry.hidden && entry.dataset.proofOp===op);
  }
  function highlightOperation(operation,locate=false) {
    highlighted?.classList.remove('operation-target');
    highlighted=operation ? operationTarget(operation.op) : null;
    if(!highlighted) return;
    const inPalette=highlighted.classList.contains('palette-entry');
    if(inPalette) toolTabs.show('tactics');
    highlighted.classList.add('operation-target');
    if(locate) {
      const field=[...highlighted.querySelectorAll('input:enabled,select:not(.theorem-native):enabled,button:enabled')]
        .find(control=>!control.closest('[hidden]'));
      (field ?? highlighted).focus({preventScroll:true});
      highlighted.scrollIntoView?.({block:'center'});
    } else if(inPalette) {
      // Scroll the toolbox only. Keep the written instructions in view.
      const box=$('#tool-contents');
      const rect=highlighted.getBoundingClientRect(), bounds=box.getBoundingClientRect();
      if(rect.top<bounds.top || rect.bottom>bounds.bottom)
        box.scrollTop+=rect.top-bounds.top-10;
    }
  }
  function operationGuide(operation) {
    const {op}=operation;
    let steps=operation.steps;
    if(op==='branch') steps=[msg('当前是分支预览。在目标选择框中选第一项，先完成当前分支。','This is a preview. Select the first goal to work on the active branch.')];
    if(op==='undo') steps=[$('[data-undo]').disabled
      ? msg('在工作区找到要修改的那一步，改好输入后点「应用修改」，或点行末的 × 移除它。','Edit the step and apply the change, or remove it with ×.')
      : msg('点工作区的「撤销」退回上一步。改好输入后，再点一次积木。','Use Undo in the workspace. Correct the input, then click the block again.')];
    const guide=element('div','operation-guide');
    const heading=element('div','operation-heading');
    const title=op==='undo' ? msg('修改证明','Edit the proof') : op==='branch' ? msg('分支预览','Previewing a branch') :
      highlighted?.querySelector('.piece-caption')?.textContent;
    heading.append(element('strong','',title || msg('操作指南','How to play')));
    if(highlighted) {
      const link=button(msg('定位','Locate'),msg('定位到操作控件','Locate this control'),'locate-operation');
      link.addEventListener('click',()=>highlightOperation(operation,true));
      heading.append(link);
    }
    const list=element('ol');
    if(op==='have' && level.simpleByDefault) list.append(element('li','advanced-help',msg('先在工具箱顶部点「返回简版」。','First choose Simple mode at the top of the toolbox.')));
    for(const text of steps) list.append(element('li','',text));
    guide.append(heading,list);
    return guide;
  }

  function attachOperation(card,operation) {
    card.classList.add('guided-hint');
    card.querySelector('strong').textContent=msg('数学思路','Mathematical idea');
    const toggle=button(msg('操作指南','How to play'),undefined,'operation-toggle');
    toggle.setAttribute('aria-expanded','false');
    card.append(toggle);
    toggle.addEventListener('click',()=>{
      const open=toggle.getAttribute('aria-expanded')!=='true';
      toggle.setAttribute('aria-expanded',String(open));
      highlightOperation(open ? operation : null);
      if(open) {
        card.append(operationGuide(operation));
        card.scrollIntoView?.({block:'nearest'});
      } else card.querySelector('.operation-guide')?.remove();
    });
  }

  function displayHints(hints,operation) {
    const same=hints.length===lastPaintedHints.length && hints.every((hint, i) =>
      ['text','kind','anchor','lang'].every(key => hint[key] === lastPaintedHints[i][key]));
    if(same && JSON.stringify(operation)===JSON.stringify(lastPaintedHints[0]?.operation)) {
      if(highlighted && !root.contains(highlighted)) highlightOperation(operation);
      return;
    }
    highlightOperation(null);
    lastPaintedHints=hints;
    paintHints(root, hints);
    layout.toolHint(hints.some(hint => hint.anchor === 'toolbox'));
    if(operation) attachOperation($('[data-hint="stage"] .hint-card'),operation);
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
    if(lastPaintedHints.some(h=>h.operation)) dismissHints();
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
    resetLearnerPalette();
  }

  function resetLearnerPalette() {
    // Undo can remove the binder of a previously composed argument. Never
    // leave a free term from the abandoned state armed for the next click.
    if (level.learnerSupport && draft.mode==='blocks') {
      paletteValues.clear();
      renderPalette();
      renderStage();
    }
  }

  function canAddBrick() {
    if (previewingBranch()) return false;
    if (level.learnerSupport && liveOutcome && !liveOutcome.incomplete && !liveOutcome.ok) return false;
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

  function bindBrickFace(trigger, brick, getStep) {
    // Bind after the inline fields have been placed. Keep a single click
    // handler for the button (including keyboard activation) and its frame.
    const face = trigger.closest('.name-piece, .rewrite-palette-title') ?? trigger;
    face.classList.add('brick-face');
    face.addEventListener('click', event => {
      if (brick.disabled || event.defaultPrevented || event.button > 0) return;
      const control = event.target.closest('button, input, select, option, textarea, label, a, summary, [contenteditable]');
      if (control && control !== brick) return;
      addStep(getStep());
    });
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
  const theoremPicker=installTheoremPicker(root,{
    compact:true,
    getLevel:()=>level,
    getTheorems:()=>levelReference(level,levels,undefined,activeLocale(),resources).theorems,
    getContext:select=>{
      const row=select.closest('.step-row');
      if(!row) return paletteContext() ?? [];
      const i=Number(row.dataset.stepIndex);
      return liveOutcome?.stepGoals?.[i]?.[0]?.context ?? (i===0 ? level.context : []) ?? [];
    },
    getMatchRequest(select) {
      if (root.dataset.difficulty!=='easy' || !checkApplicableRules) return null;
      const rewrite=select.matches('.rewrite-rule-select');
      if (!rewrite && !select.dataset.theorem) return null;
      const row=select.closest('.step-row');
      const index=row ? Number(row.dataset.stepIndex) : draft.steps.length;
      if (row ? index>0 && !liveOutcome?.stepGoals?.[index]?.length : applicationState()!=='ready') return null;
      const prefix=row ? serializeSteps(draft.steps.slice(0,index)) : draft.source;
      const destination=select.closest('.apply-controls,.rewrite-controls')?.querySelector('.rewrite-location')?.value;
      const block=level.blocks.find(b=>b.id===select.dataset.blockId);
      if (!rewrite && !block) return null;
      return {prefix,destination,check:async(values,signal)=>{
        const commands=values.map(value=>{
          if (rewrite) return destination ? atLocation(value,destination) : value;
          const tactic=tacticFor(block,value);
          return destination && destination!=='⊢' ? tactic+' at '+destination : tactic;
        });
        const result=await checkApplicableRules(level,prefix,commands,{signal});
        if (!result?.available) return null;
        const valid=new Set(result.applicable);
        return {matches:values.filter((_,i)=>valid.has(commands[i])),partial:!!result.uncertain?.length};
      }};
    },
    hideTooltip:()=>tooltips.hide(),
  });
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
      const rewrite = data.rewriteText ?? data.precise;
      const step = isRewriteBlock(item) && typeof rewrite === 'string'
        ? rewriteStep(item, rewrite) : builtInStep(item, data.argument, data.free === true);
      if (!step) return;
      const prefix = serializeSteps(draft.steps.slice(0,boundary));
      if (data.matchPrefix !== undefined && data.matchPrefix !== prefix && checkApplicableRules) {
        const lesson = level, source = draft.source;
        void checkApplicableRules(lesson,prefix,[step.text]).then(result => {
          if (level !== lesson || draft.source !== source) return;
          if (result?.applicable?.includes(step.text)) addStep(step,boundary);
          else $('[data-tool-note]').textContent = msg('此处无法使用该规则。','That rule cannot be applied here.');
        }).catch(() => {
          if (level === lesson && draft.source === source) $('[data-tool-note]').textContent = msg('未能确认改写，请重试。','Could not verify the rewrite. Try again.');
        });
        return;
      }
      addStep(step,boundary);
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
    const courseMenu = $('[data-game]');
    if (courseMenu) {
      const label=courseMenu.closest('label');
      if (label) label.hidden = catalog.size === 1;
      courseMenu.replaceChildren(...Array.from(catalog.values(), c => option(c.id, uiText(c.title))));
      courseMenu.value = game.id;
    }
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
    $('[data-declaration]').textContent = anonymousHeader(level.theoremHeader ?? level.statement);
    const concepts = $('[data-concepts]');
    const guide = level.courseLocale === 'zh' && level.guide;
    const definitions=guide?.definitions ?? level.definitionsEn;
    concepts.hidden = !definitions;
    concepts.replaceChildren();
    if (definitions) {
      for (const def of definitions) {
        if (def.referenceOnly) continue;
        const row = element('p');
        row.append(element('strong','',def.label), ' ', def.signature);
        concepts.append(row);
      }
      if (guide) concepts.append(element('p','concept-example',guide.example));
    }
    const task = $('[data-intro]');
    task.classList.toggle('lesson-task', !!level.guidedPractice);
    task.textContent = level.intro || '';
    if (level.guidedPractice) task.prepend(element('strong','',msg('本关挑战','Challenge')+'  '));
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
    const syntax=level.showTacticNames==='lean';
    const declaration=$('[data-lean-declaration]');
    declaration.hidden=!syntax;
    if(declaration.dataset.lesson!==level.id) {
      declaration.dataset.lesson=level.id;
      if(!declaration.dataset.initialized && syntax) {
        declaration.open=true;
        declaration.dataset.initialized='yes';
      }
      declaration.querySelector('pre').textContent=syntax ? level.theoremHeader : '';
      if(syntax) $('[data-context-wrap]').open=true;
    }
    const review=$('[data-review]');
    if(review.dataset.lesson!==level.id) {
      review.dataset.lesson=level.id;
      review.open=false;
      const links=[];
      for(const id of level.reviewIds??[]) {
        const target=levels.find(item=>item.id===id);
        if(!target || target===level) continue;
        const url=levelURL(root.ownerDocument.URL,id);
        url.searchParams.delete('map');
        url.searchParams.delete('world');
        const link=element('a','',target.worldTitle+' · '+target.title);
        link.href=url.href;
        links.push(link);
      }
      review.querySelector('div').replaceChildren(...links);
      review.hidden=!links.length;
    }
    const origin=$('[data-original]');
    const courseSource=level.authoredCourse?.graph?.source;
    const url=level.originalUrl || courseSource;
    if (origin) {
      origin.hidden=!url;
      if (url) origin.href=url;
      else origin.removeAttribute('href');
      origin.firstChild.textContent=level.originalUrl ? msg('查看原题','Original level') : msg('原版游戏','Original game');
    }
    $('[data-edit-hints]').hidden = !editHints;
    if ($('[data-source-notes]')) $('[data-source-notes]').hidden = !level.originalLesson || !showSourceNotes;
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
    advancedTerms=false;
    root.dataset.difficulty = difficulties.get(level.id);
    root.dataset.matchOnly = String(matchFilters.get(level.id) ?? level.matchOnly ?? false);
    draft = drafts.get(level.id);
    if (level.guidedPractice) draft.helpCount = 0;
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

  function askArgument(block, previous, label, onConfirm, findOpener, usedNames) {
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
    const apply = button(block.argumentKind==='name' ? msg('使用名称','Use name') : uiText('确认参数'));
    const actions = element('div', 'argument-actions');
    actions.append(cancel, apply);
    dialog.append(field, preview, actions);
    const close = () => {
      if (dialog.open && typeof dialog.close === 'function') dialog.close();
      dialog.remove();
    };
    const update = () => {
      if (usedNames?.has(input.value.trim())) {
        preview.textContent = msg('这个名字已经在使用，请换一个。','This name is already in use.');
        apply.disabled = true;
        return;
      }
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

  function witnessSelect(field,block,getState,palette=false) {
    const label=element('label','witness-select');
    const name=element('span','witness-type');
    label.append(name,field);
    const tracker=trackWitnessType(level,block,getState,checkTerm,caption=>{
      name.textContent=caption;
      field.setAttribute('aria-label',caption);
    });
    if(palette) {
      refreshMatches.push(tracker.refresh);
      paletteMatches.push(tracker);
    } else rowMatches.push(tracker);
    tracker.refresh();
    return label;
  }

  function argSelect(block, selected, free, onChange, label, {fixedMenu,palette=false,rowState}={}) {
    const select = element('select', 'argument');
    const naming = block.argumentKind==='name';
    const op=applicationOperation(block);
    if (op && (root.dataset.difficulty!=='auto' || ['apply {arg}','exact {arg}'].includes(block.code))) {
      select.dataset.theorem=op;
      select.dataset.blockId=block.id;
      if (block.code===op+' {arg}' && ['exact','apply'].includes(op)) {
        select.dataset.compose='true';
        select.addEventListener('term-compose',event=>commit(event.detail,true));
      }
    }
    select.setAttribute('aria-label', label);
    if (naming) {
      select.classList.add('name-choice');
      select.title = msg('选择变量名或假设名','Choose a variable or hypothesis name');
    }
    const menu = fixedMenu || choices(block);
    for (const opt of menu) {
      const alias=level.courseLocale==='zh' && level.ruleLabels?.[opt.value];
      const option = element('option', '', typeof alias==='string' ? alias : opt.label);
      option.title=opt.value;
      option.value = opt.value;
      select.append(option);
    }
    const current = element('option');
    const exact=select.dataset.theorem==='exact';
    const picker=!!select.dataset.theorem && root.dataset.difficulty!=='auto';
    const custom = element('option', '', naming ? msg('自定名称…','Other name…')
      : exact ? msg('输入 Lean 表达式…','Enter a Lean expression…') : uiText('手动输入参数…'));
    custom.dataset.manual = 'true';
    select.append(current, custom);
    if (fixedMenu) custom.remove();
    const sync = () => {
      // A term outside the presets may have come from a local hypothesis.
      // Keep the term visible even while Lean is rebuilding the row context.
      current.textContent = naming || exact || picker ? selected : msg('手动输入 · {value}', 'Custom · {value}', {value:selected});
      if (naming) select.style.setProperty('--name-width',Math.max(3,Array.from(selected).length)+'ch');
      const fallback = !!selected && !menu.some(opt => opt.value === selected) &&
        select.querySelector('[data-group-names]')?.value!==selected;
      if(select.dataset.theorem) {
        current.dataset.term=selected;
        current.value=selected;
      }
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
    const live=block.liveFacts || (picker && block.code===op+' {arg}');
    if (live && (palette || rowState)) {
      if (palette) {
        const prompt=element('option','',block.prompt?.[activeLocale()] || block.prompt?.en ||
          (exact ? msg('选择假设或定理…','Choose a hypothesis or theorem…') : msg('选择依据…','Choose a fact…')));
        prompt.value='';
        prompt.disabled=true;
        select.prepend(prompt);
      }
      const fixed=menu.length;
      let last, lastLocal;
      const refresh=()=>{
        const context=palette ? paletteContext() : rowState().context;
        if (!context && !block.contextual) return;
        const names=block.contextual && block.code!=='simp [{arg}]'
          ? localTerms(level,context,block) : hypothesisLocations(context,level);
        const key=JSON.stringify([!!context,...names]);
        if (last===key) return;
        last=key;
        const dynamic=menu.splice(fixed);
        if (dynamic.some(o=>o.value===selected)) lastLocal=selected;
        for (const opt of dynamic) opt.node.remove();
        for (const [name,type] of names) {
          if (menu.some(opt=>opt.value===name)) continue;
          const node=element('option','',block.contextual && type && root.dataset.difficulty!=='hard' ? name+' : '+type : name);
          node.value=name;
          node.title=type;
          select.insertBefore(node,current);
          menu.push({value:name,free:true,node});
        }
        // Updating a previous step's options must never rewrite the proof.
        if (palette && context && lastLocal && lastLocal===selected && !names.has(selected)) {
          lastLocal=undefined;
          commit('',false);
        }
        else sync();
        if (palette && !selected) select.value='';
      };
      if (palette) refreshMatches.push(refresh);
      else rowMatches.push({refresh,destroy:()=>{}});
      refresh();
    }
    let usedNames;
    if (palette && naming && block.code==='intro {arg}') {
      let lastGoal;
      const refresh=()=>{
        const {ready,context,target}=paletteState();
        if (!ready || !context) return;
        const key=JSON.stringify([context,target]);
        if (lastGoal===key) return;
        lastGoal=key;
        usedNames=bindings(context);
        const names=menu.map(opt=>opt.value);
        for (const opt of select.options) {
          if (opt!==current && opt!==custom) opt.disabled=usedNames.has(opt.value);
        }
        let next=introName(target,usedNames,names,selected);
        if (block.groupBinders) {
          select.querySelector('[data-group-names]')?.remove();
          const group=introGroup(target,usedNames);
          if (group && !names.includes(group)) {
            const option=element('option','',group);
            option.value=group;
            option.dataset.groupNames='true';
            option.title=msg('引入这一组变量','Introduce this group');
            select.prepend(option);
          }
          next=group || introName(target,usedNames,names,selected.includes(' ')?'':selected);
        }
        if (next!==selected) commit(next,!names.includes(next));
        else sync();
      };
      refreshMatches.push(refresh);
      refresh();
    }
    select.addEventListener('change', () => {
      if (select.selectedOptions[0] === custom) {
        sync();
        askArgument(block, selected, label, value => commit(value, true), undefined, usedNames);
      } else if (select.selectedOptions[0] !== current) commit(select.value, !!select.selectedOptions[0]?.dataset.groupNames || !!menu.find(opt => opt.value === select.value)?.free);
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
    const palette = $('[data-palette]');
    tooltips.hideWithin(palette);
    palette.replaceChildren();
    paletteMatches.splice(0).forEach(control => control.destroy());
    refreshMatches.length = 0;
    simpFocus=undefined;
    refreshAddButtons.length = 0;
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
      entry.dataset.proofOp=item.code.split(' ')[0];
      if (item.whenAnonymous) {
        const refresh=()=>{entry.hidden=!anonymousCount(paletteContext());};
        refreshMatches.push(refresh);
        refresh();
      } else if (level.showBlock && item.argumentKind!=='witness') {
        const visible=()=>{
          const state=liveOutcome?.goalStates?.[0] ?? (!draft.source.trim() && level.initialGoals?.[0]);
          if (state) entry.hidden=!level.showBlock(item,state);
        };
        refreshMatches.push(visible);
        visible();
      }
      const mode = root.dataset.difficulty || 'auto', easy = mode === 'easy';
      const filtered = ruleFilter.state !== 'off' && filterableRule(item);
      let args = ruleOptions(item, paletteContext());
      if (filtered) {
        if (ruleFilter.state !== 'done') continue;
        if (!item.code.includes('{arg}')) {
          if (!ruleFilter.has(filterSource(canonicalRewritePreset(item.code)))) continue;
        } else {
          const previous = paletteValues.get(item.id);
          if (previous?.free && !args.some(o => o.value === previous.argument)) {
            args = [...args, {value:previous.argument,label:previous.argument,free:true}];
          }
          args = args.filter(o => ruleFilter.has(filterSource(tacticFor(item,o.value))));
          if (previous && !args.some(o => o.value === previous.argument)) paletteValues.delete(item.id);
          if (!args.length) continue;
        }
      }
      const operation=applicationOperation(item);
      const picker=(mode!=='auto' || item.contextual) && !!operation;
      const app=!!checkApplicationMatches && !!operation && !easy;
      const savedArg = paletteValues.get(item.id);
      // Restore deliberate choices, never a default or generated suggestion.
      const useSaved = !picker || savedArg?.picked || savedArg?.appManual;
      const have = item.argumentKind==='have';
      const witness = item.argumentKind==='witness' && !!level.createWitnessEditor;
      const first = have || witness || item.liveFacts || picker ? undefined : args[0];
      const {argument, free} = (useSaved && savedArg) || {argument:first?.value ?? '', free:!!first?.free};
      const label = brickLabel(item, level.showTacticNames);
      const brick = button('', msg('添加策略：{label}', 'Add block: {label}', {label}), 'piece palette-piece');
      const trigger = element('span', 'tactic-trigger');
      trigger.append(brick);
      const inlineCode = element('code', 'piece-inline-code');
      brick.append(element('span','piece-caption',label), inlineCode);
      const operand=brickOperand(item);
      if(operand) brick.append(element('code','piece-operand',operand));
      const payload = { kind: 'brick', id: item.id, argument, free };
      const code = element('code', 'palette-code');
      const rewriting = isRewriteBlock(item);
      const baseStep = () => builtInStep(item,payload.argument,payload.free);
      let rewriteSelection, matched, refreshApplication, applicationField;
      const bulkIntro=item.argumentKind==='intros';
      const selectedStep = () => {
        if (bulkIntro && !canIntroduceAll(paletteState().target)) return null;
        return rewriting ? rewriteSelection : baseStep();
      };
      attachDrag(brick, payload);
      const setAvailable = bindAddButton(brick, trigger, label);
      const paintButton = () => {
        const step = selectedStep();
        code.hidden = have && !step;
        const emptyLabel=witness || item.argumentKind==='pattern' || item.argumentKind==='interval' || have || bulkIntro || picker || (rewriting && mode!=='auto');
        code.textContent=step?.text ?? (emptyLabel ? entry.dataset.proofOp : uiText('先填写参数'));
        inlineCode.textContent = code.textContent;
        setAvailable(!!step);
        tooltips.refresh(trigger);
      };
      const update = () => {
        paintButton();
        refreshApplication?.();
      };
      tooltips.bind(trigger, () => ({label, parts:tooltipParts(guides, [{
        template:item.code, source:selectedStep()?.text || (witness ? item.code.split(' {arg}')[0] : have ? 'have' : baseStep()?.text),
        context:paletteContext(), match:matched,
      }], level)}));
      entry.append(trigger);
      if (witness) {
        const field=level.createWitnessEditor(root.ownerDocument,{block:item,onPreview:step=>{
          payload.argument=step?.argument ?? '';
          payload.free=true;
          update();
        }});
        const row=element('div','name-piece witness-piece');
        row.append(trigger,field.node);
        entry.append(row);
        const refresh=()=>{
          const target=liveOutcome?.goalStates?.[0]?.target ?? (!draft.source.trim() ? level.initialGoals?.[0]?.target ?? level.statement : null);
          entry.hidden=!field.update(target);
        };
        refreshMatches.push(refresh);
        refresh();
      } else if (item.argumentKind==='pattern') {
        const field=createPatternInput(root.ownerDocument,{block:item,level,onPreview:step=>{
          payload.argument=step?.argument ?? '';
          payload.free=!!step;
          update();
        }});
        const row=element('div','name-piece pattern-piece');
        row.append(trigger,field.node);
        entry.append(row);
        const refresh=()=>field.update(paletteState());
        refreshMatches.push(refresh);
        refresh();
      } else if (have) {
        const field = createHaveEditor(root.ownerDocument,{block:item,level,probe:checkTerm,schema:checkApplicationMatches,onPreview:step=>{
          payload.argument = step?.argument ?? '';
          payload.free = !!step?.free;
          update();
        }});
        entry.append(field.node);
        const refresh=()=>field.update(paletteContext(),paletteState());
        refreshMatches.push(refresh);
        paletteMatches.push(field);
        refresh();
      } else if (contextFields.has(item.argumentKind)) {
        const row = element('div','name-piece simp-piece');
        const field = contextFields.get(item.argumentKind)(root.ownerDocument,item,argument,true,step=>{
          payload.argument = step?.argument ?? '';
          payload.free = !!step?.free;
          if (step) paletteValues.set(item.id, {argument:step.argument, free:!!step.free});
          else paletteValues.delete(item.id);
          if (item.simpExpressions) for (const pick of root.querySelectorAll('.simp-subterm'))
            pick.setAttribute('aria-pressed',String(pick.dataset.simpCommand===payload.argument));
          update();
        },level);
        row.append(trigger,field.node);
        entry.append(row);
        if (item.simpExpressions) {
          simpFocus={block:item,menu:field.menu,pick(command,location) {
            const selected=field.menu.value===command;
            toolTabs.show('tactics');
            field.choose(selected ? location : command);
            if (!selected) {
              brick.focus({preventScroll:true});
              brick.scrollIntoView?.({block:'nearest'});
            }
          }};
        }
        const help=easy && item.argumentKind==='location' && checkApplicableRules &&
          createMatchCheck(root.ownerDocument,'simp-check',result=>{
            const labels=result.matches.join('、');
            if(labels) return msg('可以化简 {labels}','Can simplify {labels}',{labels});
            return result.partial ? msg('部分选项未能检查','Some choices could not be checked')
              : msg('没有可化简的位置','No simplifications found');
          });
        if(help) {
          entry.append(help.node);
          paletteMatches.push(help);
        }
        let lastCheck;
        const refresh=()=>{
          const state=paletteState();
          field.update(state.context,state.target);
          if(!help) return;
          const key=JSON.stringify([state.ready,state.prefix,state.context,state.target]);
          if(key===lastCheck) return;
          lastCheck=key;
          help.update(!state.ready || field.menu.options.length<2 ? null : async signal=>{
            const rows=Array.from(field.menu.options,o=>[builtInStep(item,o.value,true).text,o.textContent]);
            const result=await checkApplicableRules(level,state.prefix,rows.map(([command])=>command),{signal});
            if(!result?.available) return null;
            return {matches:rows.filter(([command])=>result.applicable.includes(command)).map(([,label])=>label),
              partial:!!result.uncertain?.length};
          });
        };
        refreshMatches.push(refresh);
        refresh();
      } else if (item.applyAt) {
        const row=element('div','name-piece apply-piece');
        applicationField=createApplyLocation(root.ownerDocument,{
          level,block:item,initial:argument,palette:true,
          ruleSelect:(term,choose)=>argSelect(item,term,true,choose,msg('应用的定理','Theorem to apply'),{palette:true}),
          onChange:step=>{
            payload.argument=step?.argument ?? '';
            payload.free=!!step?.free;
            paletteValues.set(item.id,{argument:payload.argument,free:payload.free,picked:true});
            update();
          },
        });
        row.append(trigger,applicationField.node);
        entry.append(row);
        const refresh=()=>applicationField.update(paletteContext());
        refreshMatches.push(refresh);
        refresh();
      } else if (!rewriting && item.code.includes('{arg}')) {
        const naming = item.argumentKind==='name';
        const fieldLabel = naming ? msg('变量名或假设名','Variable or hypothesis name')
          : msg('{label}的参数', 'Argument for {label}', {label});
        const field = argSelect(item, argument, free, (arg, manual) => {
          paletteValues.set(item.id, {argument: arg, free: manual,picked:true});
          payload.argument = arg;
          payload.free = manual;
          matched = null;
          update();
        }, fieldLabel, {fixedMenu:filtered ? args : undefined,palette:true});
        if (naming || picker) {
          const row = element('div',picker?'name-piece fact-piece':'name-piece');
          row.append(trigger,field);
          entry.append(row);
        } else if(item.code==='use {arg}') {
          entry.append(witnessSelect(field,item,paletteState,true));
        } else entry.append(field);
      }
      if (app) {
        const choose = (step, manual = false) => {
          if (!step || applicationField?.forward()) return;
          paletteValues.set(item.id, {argument:step.argument, free:step.free===true, appManual:manual});
          renderPalette();
        };
        const inspector = createApplicationControl(root.ownerDocument, checkApplicationMatches,
          tactic => choose(applicationStep(item,tactic), mode === 'hard'),
          () => askArgument(item,payload.argument,label,arg => choose(builtInStep(item,arg,true),true),
            () => entry.querySelector('.application-manual')));
        function refresh() {
          const forward=applicationField?.forward();
          entry.classList.toggle('applying-forward',!!forward);
          inspector.update({level, prefix:draft.source, block:item, picker, state:forward?'waiting':applicationState(), difficulty:mode,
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
      if (rewriting) {
        const title = element('div','rewrite-palette-title');
        title.append(trigger);entry.prepend(title);
        const editor = createRewriteEditor(root.ownerDocument,{level,block:item,presets:args,
          initial:savedArg?.rewriteText && rewriteStep(item,savedArg.rewriteText) || (item.selectLocation || mode!=='auto' ? null : baseStep()),
          checkRules:item.selectLocation && filterEnabled() ? checkApplicableRules : undefined,
          difficulty:mode,lookup:lookupMatches,palette:true,
          manual:filtered ? null : (value,apply)=>askArgument(item,value,label,apply,()=>editor.header.querySelector('select')),
          onChange:step=>paletteValues.set(item.id,{argument:step.argument,free:!!step.free,rewriteText:step.text}),
          onReady:(step,match)=>{
            rewriteSelection=step; matched=match;
            payload.rewriteText=step?.text;
            payload.matchPrefix=easy || occurrenceOf(step?.text) ? draft.source : undefined;
            paintButton();
          }});
        const refresh = () => editor.update({prefix:draft.source,state:applicationState(),context:paletteContext(),
          auto:draft.mode === 'blocks' && toolTabs.active === 'tactics' && !$('#tool-contents').hidden});
        paletteMatches.push(editor); refreshMatches.push(refresh);
        title.append(editor.header);entry.append(editor.below);refresh();
      }
      update();
      entry.append(code);
      if (level.composable && compositionMode(item)) {
        const panel=createComposedStep(root.ownerDocument,{
          level,block:item,probe:checkTerm,schema:checkApplicationMatches,onCommit:step=>addStep(step),
        });
        const refresh=()=>panel.update(paletteState());
        paletteMatches.push(panel);
        refreshMatches.push(refresh);
        entry.append(panel.node);
        refresh();
      }
      if (bulkIntro) refreshMatches.push(paintButton);
      bindBrickFace(trigger, brick, selectedStep);
      appendTacticHelp(entry, guides.get(tacticName(item.code)), activeLocale(), level);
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
      attachDrag(brick, { kind: 'custom', index: i });
      const trigger = element('span', 'tactic-trigger');
      trigger.append(brick);
      bindAddButton(brick, trigger, step.name);
      bindBrickFace(trigger, brick, () => step);
      tooltips.bind(trigger, () => ({label:step.name, parts:tooltipForStep(step, paletteContext())}));
      customList.append(trigger);
    });
    $('[data-make-form]').hidden = !makerOpen;
  }

  function stepRow(step, i) {
    const row = element('div', 'step-row');
    row.dataset.stepIndex=String(i);
    row.dataset.proofOp=step.text.split(' ')[0];
    row.classList.toggle('step-current', i + 1 === stepCursor);
    const controls = element('div', 'step-actions');
    const title = element('div', 'step-title');
    const def = level.blocks.find(item => item.id === step.id);
    const rowState=()=>{
      const state=liveOutcome?.stepGoals?.[i]?.[0];
      return {context:state?.context ?? (i===0 ? level.context : undefined),
        simple:root.dataset.simpleTerms==='true',
        target:state?.target ?? level.initialGoals?.[0]?.target ?? level.statement,
        prefix:serializeSteps(draft.steps.slice(0,i)),ready:!!state || i===0};
    };
    const appMode = root.dataset.difficulty || 'auto';
    const app = step.kind === 'brick' && !!checkApplicationMatches && !!applicationOperation(def) && appMode!=='easy';
    let label = step.kind === 'custom' ? step.name : brickLabel(def, level.showTacticNames);
    if (step.kind === 'code') label = uiText('Lean 代码');
    row.append(element('span', 'step-number', String(i + 1)));
    const body = element('div', 'step-block ' + (step.kind === 'custom' ? 'step-custom' : ''));
    title.append(element('strong', '', label));
    const operand=brickOperand(def);
    if(operand) title.append(element('code','piece-operand',operand));
    if (def?.argumentKind==='witness' && level.createWitnessEditor) {
      const field=level.createWitnessEditor(root.ownerDocument,{block:def,initial:step,onCommit:next=>{
        const changed=draft.steps.slice();
        changed[i]=next;
        editSteps(changed);
        stackCanvas.children[i]?.querySelector('.witness-fields input')?.focus({preventScroll:true});
      }});
      const refresh=()=>field.update(liveOutcome?.stepGoals?.[i]?.[0]?.target);
      title.append(field.node);
      rowMatches.push({refresh,destroy:()=>{}});
      refresh();
    } else if (def?.argumentKind==='pattern' && readPattern(step.text.split(' ')[0],step.argument)) {
      const field=createPatternInput(root.ownerDocument,{block:def,level,initial:step,onCommit:next=>{
        const changed=draft.steps.slice();
        changed[i]=next;
        editSteps(changed);
      }});
      const refresh=()=>field.update(rowState());
      title.append(field.node);
      rowMatches.push({refresh,destroy:()=>{}});
      refresh();
    } else if (def?.argumentKind==='have' && parseHave(step.argument)) {
      const field=createHaveEditor(root.ownerDocument,{block:def,initial:step,level,probe:checkTerm,schema:checkApplicationMatches,onCommit:next=>{
        const changed=draft.steps.slice();
        changed[i]=next;
        editSteps(changed);
        stackCanvas.children[i]?.querySelector('.have-name')?.focus({preventScroll:true});
      }});
      const refresh=()=>{
        const state=rowState();
        field.update(state.context,state);
      };
      title.append(field.node);
      rowMatches.push({refresh,destroy:field.destroy});
      refresh();
    } else if (contextFields.has(def?.argumentKind)) {
      const field = contextFields.get(def.argumentKind)(root.ownerDocument,def,step.argument,false,next=>{
        if (next.text===step.text) return;
        const changed = draft.steps.slice();
        changed[i] = next;
        editSteps(changed);
        $('[data-steps]').children[i]?.querySelector('.rewrite-location')?.focus({preventScroll:true});
      },level);
      const refresh=()=>{const state=rowState();field.update(state.context,state.target);};
      title.append(field.node);
      rowMatches.push({refresh,destroy:()=>{}});
      refresh();
    } else if (def?.applyAt) {
      const field=createApplyLocation(root.ownerDocument,{
        block:def,level,initial:step.argument,palette:false,
        ruleSelect:(term,choose)=>argSelect(def,term,true,choose,msg('应用的定理','Theorem to apply'),{rowState}),
        onChange:next=>{
          if (!next || next.text===step.text) return;
          const changed=draft.steps.slice();
          changed[i]=next;
          editSteps(changed);
        },
      });
      const refresh=()=>field.update(rowState().context);
      title.append(field.node);
      rowMatches.push({refresh,destroy:()=>{}});
      refresh();
    } else if (!isRewriteBlock(def) && def?.code.includes('{arg}')) {
      const field=argSelect(def, step.argument, step.free === true, (arg, manual) => {
        const changed = draft.steps.slice();
        changed[i] = builtInStep(def, arg, manual);
        editSteps(changed);
      }, def.argumentKind==='name'
        ? msg('第 {n} 步的变量名或假设名','Variable or hypothesis name for step {n}',{n:i+1})
        : msg('第 {n} 步的参数', 'Argument for step {n}', {n:i+1}), {rowState});
      if(def.code==='use {arg}') {
        title.append(witnessSelect(field,def,rowState));
      } else title.append(field);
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
    if (app && !(def.applyAt && splitApplication(step.argument).location!=='⊢')) {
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
        difficulty:appMode, selected:step.text, explicit:true,picker:appMode!=='auto',
      })});
      body.append(inspector.node);
    }
    if (step.kind === 'brick' && isRewriteBlock(def)) {
      const prefix = serializeSteps(draft.steps.slice(0,i));
      const editor = createRewriteEditor(root.ownerDocument,{level,block:def,presets:ruleOptions(def,context()),initial:step,
        difficulty:appMode,lookup:lookupMatches,expanded:expandedRewrites.has(step),
        onToggle:open=>{if (open) expandedRewrites.add(step); else expandedRewrites.delete(step);},
        manual:(value,apply)=>askArgument(def,value,label,apply,()=>editor.header.querySelector('select')),
        onReady:(_,m)=>{ matched=m; tooltips.refresh(body); },
        onChange:(next,open)=>{
          if (next.text === step.text) return;
          if (open) expandedRewrites.add(next);
          const active = root.ownerDocument.activeElement;
          const field = editor.header.contains(active) && ['rewrite-rule-select','rewrite-location','rewrite-position','rewrite-number'].find(name=>active.classList.contains(name));
          const steps = draft.steps.slice();
          steps[i] = next;
          editSteps(steps);
          if (field) $('[data-steps]').children[i]?.querySelector('.'+field+':enabled')?.focus({preventScroll:true});
        }});
      const refresh = () => editor.update({prefix,context:context(),before:liveOutcome?.stepGoals?.[i],
        after:liveOutcome?.stepGoals?.[i+1],state:phase === 'idle' ? 'ready' : 'waiting',auto:i<3});
      rowMatches.push({destroy:editor.destroy,refresh});
      title.append(editor.header);body.append(editor.below);refresh();
    }
    if (level.composable && step.kind==='brick' && compositionMode(def) && !step.occurrence) {
      const panel=createComposedStep(root.ownerDocument,{
        level,block:def,initial:step,probe:checkTerm,schema:checkApplicationMatches,
        onCommit:next=>{
          const changed=draft.steps.slice();
          changed[i]=next;
          editSteps(changed);
          stackCanvas.children[i]?.querySelector('.compose-step summary')?.focus({preventScroll:true});
        },
      });
      const refresh=()=>panel.update(rowState());
      rowMatches.push({refresh,destroy:panel.destroy});
      body.append(panel.node);
      refresh();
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
    theoremPicker.refresh();
    const displayed = cursorOutcome ?? outcome;
    $('[data-resume-goal]').hidden=!previewingBranch();
    const canPick = draft.mode==='blocks' && !stepCursor && !selectedBranch && applicationState()==='ready';
    renderGoalStage(root, level, displayed, selectedBranch,canPick ? simpFocus : undefined);
    $('[data-palette]').inert=previewingBranch();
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
    const proofOutput=$('[data-proof-output]');
    proofOutput.hidden=!canSave || state!=='passed' || !liveOutcome.leanTerm;
    if(proofOutput.hidden) proofOutput.open=false;
    for (const [selector,key] of [['[data-lean-term]','leanTerm'],['[data-lean-axioms]','axiomReport']]) {
      const value=proofOutput.hidden?'':liveOutcome[key];
      if($(selector).textContent!==value) $(selector).textContent=value;
    }
    paintSolutions(level, draft, activeLocale(), canSave && state === 'passed');
    $('[data-make]').hidden = !canSave;
    $('.custom-head').hidden = !canSave && !$('[data-custom]').childElementCount;
    const title = uiText(titles[state]);
    const feedbackTitle = $('[data-feedback-title]');
    if (feedbackTitle.textContent !== title) feedbackTitle.textContent = title;
    const diagnostics = $('[data-diagnostics]');
    if (problem && phase === 'idle') {
      renderDiagnostics(diagnostics, problem, {mode:draft.mode, stepForLine, onLocate:locate, expandLean:level.showTacticNames==='lean'});
    } else {
      const text = state === 'passed' ? (outcome.completion === 'story' ? outcome.message : (level.genericConclusion ? '' : level.conclusion))
        : state === 'checking' ? progressMessage : '';
      if (diagnostics.textContent !== (text || '') || diagnostics.childElementCount) diagnostics.textContent = text || '';
    }
    $('[data-retry]').hidden = phase !== 'idle' || !(outcome?.failed || outcome?.stopped);
    $('[data-cancel-check]').hidden = !canStop;
    const help = helpForDraft();
    const helpButton = $('[data-help]');
    const guided=help.find(h=>h.operation);
    if(guided && !displayed?.ok) {
      helpButton.hidden=false;
      helpButton.disabled=false;
      helpButton.textContent=draft.helpCount?msg('收起提示','Hide hint'):uiText('获取提示');
      helpButton.setAttribute('aria-expanded',String(!!draft.helpCount));
      if(draft.helpCount) displayHints([guided],guided.operation);
      else displayHints([]);
      return;
    }
    helpButton.removeAttribute('aria-expanded');
    helpButton.hidden = !help.length || !!displayed?.ok;
    helpButton.disabled = draft.helpCount >= help.length;
    helpButton.textContent = uiText(!draft.helpCount ? '获取提示' : helpButton.disabled ? '已查看全部提示' : '下一条提示');
    const next = levels[index + 1];
    $('[data-next]').hidden = !liveOutcome?.ok || !next || courseId(next) !== courseId(level);
    $('[data-next]').textContent = uiText(next?.world !== level.world ? '下一世界 →' : '下一关 →');
    const automaticHint = !level.guidedPractice && goalHint(level, observedGoal(displayed, selectedBranch));
    const visible = help.slice(0, draft.helpCount);
    if (automaticHint) visible.unshift(automaticHint);
    if (!level.guidedPractice && errorNotice && problem && !stepCursor) visible.unshift(errorNotice);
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
        } else if (!result.incomplete && !result.failed && (lastFailureSource !== source || level.learnerSupport)) {
          const hint = errorHint(level, result, failedRuns++, source);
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
    paintTermMode();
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
    $('[data-match-only]').checked = filterEnabled();
    $('[data-match-only]').disabled = root.dataset.difficulty==='hard';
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
  $('[data-source-notes]')?.addEventListener('click', () => showSourceNotes?.(level, $('[data-lesson-more]')));
  $('[data-reference]').addEventListener('click', async () => {
    const opener = $('[data-lesson-more]');
    const {showLevelReference} = await import('./reference/index.js');
    showLevelReference({level, levels, goal:observedGoal(cursorOutcome ?? outcome, selectedBranch), opener, follow:followReference});
  });
  $('[data-language]').addEventListener('change', event => selectLanguage(event.target.value, persist()));
  displaySelect.addEventListener('change', () => { root.dataset.brickDisplay = displaySelect.value; persist(); });
  $('[data-game]')?.addEventListener('change', event => {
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
  $('[data-resume-goal]').addEventListener('click',()=>{
    selectedBranch=0;
    dismissHints();
    renderStage();
    $('[data-branch]').focus({preventScroll:true});
  });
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
    const help=helpForDraft();
    if(help.some(h=>h.operation)) {
      draft.helpCount=draft.helpCount?0:1;
      renderStage();
      if(draft.helpCount) $('[data-hint="stage"] .guided-hint')?.scrollIntoView?.({block:'nearest'});
      return;
    }
    const hint = help[draft.helpCount];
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
