import { activeLocale, languageNames, normalizeLanguage } from './i18n/ui.js';
import { authorText, localizeAuthorTemplate } from './i18n/author-strings.js';
import { hasGoalFilter } from './ui/stage.js';
import { syncPickerFocus } from './ui/dialog-focus.js';

const fields = {
  trigger: { help: '学生点击「获取提示」', error: 'Lean 报告步骤有误', goal: '当前目标满足条件' },
  anchor: { stage: '证明状态', workspace: '工作区', toolbox: '工具箱' },
  kind: { text: '文字', focus: '高亮并提示', example: '代码示例' },
};

function keyFor(id, locale) {
  const language = normalizeLanguage(locale) || 'en';
  return (language === 'zh' ? 'lean4game.brick-hints.v1.' : 'lean4game.brick-hints.i18n.v1.' + language + '.') + encodeURIComponent(id);
}

function normalize(rule) {
  const value = typeof rule === 'string' ? { text: rule } : (rule || {});
  const safe = { text: typeof value.text === 'string' ? value.text : '' };
  for (const [field, options] of Object.entries(fields)) {
    safe[field] = Object.hasOwn(options, value[field]) ? value[field] : Object.keys(options)[0];
  }
  if (typeof value.sourcePrefix === 'string') safe.sourcePrefix = value.sourcePrefix;
  if (typeof value.brickPrefix === 'string') safe.brickPrefix = value.brickPrefix;
  if (typeof value.lang === 'string') safe.lang = value.lang;
  if (typeof value.needsReview === 'boolean') safe.needsReview = value.needsReview;
  if (safe.trigger === 'goal') {
    safe.branch = typeof value.branch === 'string' ? value.branch.trim() : '';
    safe.contains = typeof value.contains === 'string' ? value.contains.trim() : '';
  }
  return safe;
}

export function loadHintOverrides(id, locale = activeLocale()) {
  try {
    const raw = localStorage.getItem(keyFor(id, locale));
    if (raw === null) return null;
    const saved = JSON.parse(raw);
    if (!Array.isArray(saved) || saved.some(rule => typeof rule?.text !== 'string' || !rule.text.trim()
      || (Object.hasOwn(rule, 'sourcePrefix') && typeof rule.sourcePrefix !== 'string'))) return null;
    const rules = saved.map(normalize);
    return rules.some(rule => rule.trigger === 'goal' && !hasGoalFilter(rule)) ? null : rules;
  } catch { return null; }
}

// A null override restores the original course rules, including their proof
// position metadata and any built-in study questions attached to the lesson.
export function editedHintOverride(rules, normalizedDefaults) {
  const normalized = rules.map(normalize);
  return JSON.stringify(normalized) === JSON.stringify(normalizedDefaults) ? null : normalized;
}

function node(tag, cls = '', text) {
  const el = document.createElement(tag);
  if (cls) el.className = cls;
  if (text !== undefined) el.textContent = text;
  return el;
}

export function editHints(level, onSaved, currentGoal) {
  if (document.querySelector('dialog.hint-editor[open]')) return;
  const previousFocus = document.activeElement;
  const locale = activeLocale();
  const defaults = (level.defaultHints ?? level.hints ?? []).map(normalize);
  let rules = (level.hints ?? []).map(normalize);
  let selected = rules.length ? 0 : -1;
  const dialog = node('dialog', 'hint-editor');
  dialog.setAttribute('aria-label', '编写本关提示');
  dialog.innerHTML = `
    <header class="hint-editor-head"><div><h2>编写提示</h2><p data-lesson-title></p><small data-hint-language></small></div>
      <button type="button" data-close aria-label="关闭提示编辑器">×</button></header>
    <div class="hint-editor-body">
      <section class="hint-index"><div class="hint-index-head"><h3>提示顺序</h3>
        <select class="hint-picker" data-picker aria-label="选择要编辑的提示"></select><button type="button" data-add>＋ 新建</button></div>
      <nav data-list aria-label="关卡提示"></nav></section>
      <section class="hint-fields"><p class="hint-empty" data-empty>还没有提示。点击「新建」编写第一条。</p>
      <div data-form hidden><div class="hint-selects">
        <label>出现时机<select data-field="trigger"></select></label>
        <label>出现位置<select data-field="anchor"></select></label>
        <label>提示形式<select data-field="kind"></select></label></div>
        <fieldset data-goal-fields hidden><legend>匹配当前子目标</legend>
          <label>分支名<input data-field="branch" placeholder="例如 succ"></label>
          <label>目标中包含的文字<input data-field="contains" placeholder="例如 0 +"></label>
          <small>至少填一项。两项都填时，必须同时满足。每个目标只显示第一条匹配的提示。</small>
          <button type="button" data-capture>填入当前分支和目标</button>
          <small data-no-goal>有待证目标时，可从当前分支复制匹配条件。</small>
        </fieldset>
        <details data-source-binding hidden><summary>对应的证明步骤</summary><pre data-source-prefix></pre></details>
        <label class="hint-text-label">提示内容<textarea data-field="text" rows="4" placeholder="写给学生的下一条线索…"></textarea></label>
        <div class="hint-preview" aria-label="提示预览"><strong data-preview-label></strong><div data-preview-body></div></div>
        <div class="hint-rule-actions"><button type="button" data-up>↑ 上移</button><button type="button" data-down>↓ 下移</button><button type="button" data-remove>删除这条提示</button></div>
      </div></section>
    </div>
    <footer class="hint-editor-foot"><p class="hint-form-status" data-status role="status"></p>
      <div class="hint-foot-left"><button type="button" data-reset>恢复默认提示</button><small>修改保存在本机</small></div>
      <div class="hint-foot-right"><button type="button" data-cancel>取消</button><button type="button" data-session hidden>仅用于本次试玩</button><button type="button" class="hint-primary" data-save>保存并试玩</button></div></footer>`;
  localizeAuthorTemplate(dialog);
  const $ = selector => dialog.querySelector(selector);
  $('[data-hint-language]').textContent = authorText('提示语言：{language}',{language:languageNames[locale] || locale});
  const stopTrackingFocus = syncPickerFocus(dialog, '(max-width: 42rem)',
    $('[data-list]'), $('[data-picker]'), () => $('.hint-list-item[aria-pressed="true"]'));
  $('[data-lesson-title]').textContent = level.title;
  $('[data-capture]').hidden = !currentGoal;
  $('[data-no-goal]').hidden = !!currentGoal;
  for (const [field, options] of Object.entries(fields)) {
    const select = $('[data-field="' + field + '"]');
    for (const [value, label] of Object.entries(options)) {
      const option = node('option', '', authorText(label));
      option.value = value;
      select.append(option);
    }
  }

  function displayPreview() {
    const rule = rules[selected];
    const preview = $('.hint-preview');
    preview.dataset.kind = rule.kind;
    $('[data-preview-label]').textContent = authorText('预览 · {anchor}', {anchor:authorText(fields.anchor[rule.anchor])});
    const sample = node(rule.kind === 'example' ? 'pre' : 'p', '', rule.text || authorText('提示内容'));
    $('[data-preview-body]').replaceChildren(sample);
  }

  function renderList() {
    const list = $('[data-list]');
    const picker = $('[data-picker]');
    list.replaceChildren();
    picker.replaceChildren();
    picker.disabled = !rules.length;
    if (!rules.length) picker.append(node('option', '', authorText('还没有提示')));
    rules.forEach((rule, i) => {
      const choose = node('button', 'hint-list-item');
      choose.type = 'button';
      choose.setAttribute('aria-pressed', String(selected === i));
      choose.append(node('small', '', (i + 1) + ' · ' + authorText(fields.trigger[rule.trigger])), node('span', '', rule.text.trim() || authorText('新提示')));
      choose.addEventListener('click', () => {
        selected = i;
        render();
        $('[data-field="text"]').focus();
      });
      list.append(choose);
      const preview = rule.text.trim().replace(/\s+/g, ' ');
      const summary = preview.length > 32 ? preview.slice(0, 32) + '…' : preview;
      const opt = node('option', '', (i + 1) + ' · ' + (summary || authorText('新提示')));
      opt.value = String(i);
      opt.selected = i === selected;
      picker.append(opt);
    });
  }

  function render() {
    renderList();
    const rule = rules[selected];
    $('[data-form]').hidden = !rule;
    $('[data-empty]').hidden = !!rule;
    $('[data-up]').disabled = selected <= 0;
    $('[data-down]').disabled = selected >= rules.length - 1;
    if (!rule) return;
    $('[data-source-binding]').hidden = typeof rule.sourcePrefix !== 'string';
    $('[data-source-prefix]').textContent = rule.sourcePrefix || authorText('证明开始时');
    $('[data-goal-fields]').hidden = rule.trigger !== 'goal';
    for (const field of [...Object.keys(fields), 'text', 'branch', 'contains']) {
      $('[data-field="' + field + '"]').value = rule[field] || '';
    }
    displayPreview();
  }

  function editCurrent(event) {
    const rule = rules[selected];
    if (!rule) return;
    rule[event.target.dataset.field] = event.target.value;
    $('[data-goal-fields]').hidden = rule.trigger !== 'goal';
    $('[data-status]').textContent = '';
    renderList();
    displayPreview();
  }

  function move(distance) {
    const next = selected + distance;
    if (next < 0 || next >= rules.length) return;
    [rules[next], rules[selected]] = [rules[selected], rules[next]];
    selected = next;
    render();
  }

  function close() {
    stopTrackingFocus();
    if (typeof dialog.close === 'function' && dialog.open) dialog.close();
    dialog.remove();
    const returnTarget = previousFocus?.closest('#course-picker[hidden]')
      ? document.querySelector('[data-nav-toggle]') : previousFocus;
    if (returnTarget?.isConnected) returnTarget.focus();
  }

  function save(persist) {
    const missing = rules.findIndex(rule => !rule.text.trim() || (rule.trigger === 'goal' && !hasGoalFilter(rule)));
    if (missing >= 0) {
      selected = missing;
      render();
      const field = rules[missing].text.trim() ? 'branch' : 'text';
      $('[data-status]').textContent = field === 'branch'
        ? authorText('请为第 {n} 条提示填写分支名或目标中的文字。',{n:missing + 1})
        : authorText('请补全第 {n} 条提示，或移除空提示。',{n:missing + 1});
      $('[data-field="' + field + '"]').focus();
      return;
    }
    const override = editedHintOverride(rules, defaults);
    if (persist) {
      try {
        if (override === null) localStorage.removeItem(keyFor(level.id, locale));
        else localStorage.setItem(keyFor(level.id, locale), JSON.stringify(override));
      } catch {
        $('[data-status]').textContent = authorText('浏览器无法保存修改。你仍可在本次试玩中使用这些提示。');
        $('[data-session]').hidden = false;
        return;
      }
    }
    level.hints = override ?? level.defaultHints ?? defaults;
    close();
    onSaved?.();
  }

  $('[data-picker]').addEventListener('change', event => {
    selected = Number(event.target.value);
    render();
    $('.hint-fields').scrollTop = 0;
  });
  for (const select of dialog.querySelectorAll('select[data-field]')) select.addEventListener('change', editCurrent);
  for (const field of ['text', 'branch', 'contains']) {
    $('[data-field="' + field + '"]').addEventListener('input', editCurrent);
  }
  $('[data-capture]').addEventListener('click', () => {
    if (!currentGoal || selected < 0) return;
    rules[selected].branch = currentGoal.name || '';
    rules[selected].contains = currentGoal.target.replace(/\s+/g, ' ').trim();
    $('[data-status]').textContent = authorText('已填入当前目标。缩短匹配文字，可让提示也适用于类似目标。');
    render();
  });
  $('[data-add]').addEventListener('click', () => {
    rules.push(normalize(''));
    selected = rules.length - 1;
    render();
    $('[data-field="text"]').focus();
  });
  $('[data-remove]').addEventListener('click', () => {
    rules.splice(selected, 1);
    selected = Math.min(selected, rules.length - 1);
    render();
  });
  $('[data-up]').addEventListener('click', () => move(-1));
  $('[data-down]').addEventListener('click', () => move(1));
  $('[data-reset]').addEventListener('click', () => {
    rules = defaults.map(normalize);
    selected = rules.length ? 0 : -1;
    $('[data-status]').textContent = authorText('已恢复课程默认提示，保存后生效。');
    render();
  });
  $('[data-save]').addEventListener('click', () => save(true));
  $('[data-session]').addEventListener('click', () => save(false));
  $('[data-close]').addEventListener('click', close);
  $('[data-cancel]').addEventListener('click', close);
  dialog.addEventListener('cancel', event => { event.preventDefault(); close(); });
  document.body.append(dialog);
  render();
  if (typeof dialog.showModal === 'function') dialog.showModal();
  else dialog.setAttribute('open', '');
  $('[data-add]').focus();
}
