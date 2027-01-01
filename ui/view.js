import { toolboxTabLabels } from './reference/inventory.js';
import { renderNotesText } from '../i18n/courses/notes.js';
import { localizeChrome, msg, uiText } from '../i18n/ui.js';

export function element(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

export function button(text, label = text, className = 'small-action') {
  const node = element('button', className, text);
  node.type = 'button';
  node.setAttribute('aria-label', label);
  return node;
}

function difficultyBar() {
  const options = [['easy','简单'], ['auto','标准'], ['hard','困难']];
  return `<fieldset class="difficulty-picker"><legend>${uiText('本关难度')}</legend><div class="difficulty-track">${options.map(([value, label]) =>
    `<label><input type="radio" name="brick-difficulty" data-difficulty value="${value}"><span>${uiText(label)}</span></label>`).join('')}</div></fieldset>`;
}

export function shell(root) {
  root.classList.add('brick-game');
  const tabs = Object.entries(toolboxTabLabels()).map(([key, title]) =>
    `<button type="button" role="tab" id="tool-tab-${key}" data-tool-tab="${key}" aria-controls="tool-page-${key}" aria-selected="${key === 'tactics'}" tabindex="${key === 'tactics' ? 0 : -1}">${title}</button>`).join('');
  root.innerHTML = `
    <header class="topbar">
      <div class="topbar-inner">
        <div class="identity"><span class="brand-mark" aria-hidden="true">⊢</span><strong>Lean 证明工作室</strong></div>
        <div class="nav-actions"><button type="button" data-nav-toggle aria-controls="course-picker" aria-expanded="false" aria-label="选择关卡">关卡</button>
          <button type="button" data-map aria-haspopup="dialog">课程地图</button></div>
        <nav class="course-nav" id="course-picker" aria-label="课程导航"><label>课程 <select data-game aria-label="选择课程"></select></label>
          <label>世界 <select data-world-select aria-label="选择世界"></select></label>
          <label>关卡 <select data-level aria-label="选择关卡"></select></label>
          <label class="language-choice">语言 <select data-language aria-label="界面与课程语言"></select></label></nav>
      </div>
    </header>
    <div class="game-body">
      <div class="lesson-head">
        <div class="lesson-copy"><div class="lesson-meta"><span class="eyebrow" data-world></span><span class="count" data-count></span><span class="count" data-course-language hidden></span></div>
          <h1 data-title></h1></div>
        <details class="lesson-more"><summary data-lesson-more aria-label="${msg('更多关卡操作', 'More level actions')}" title="${msg('更多关卡操作', 'More level actions')}"><span aria-hidden="true">⋯</span></summary>
          <div class="lesson-actions"><button type="button" data-reference aria-haspopup="dialog">本关参考</button><button type="button" data-source-notes aria-haspopup="dialog" hidden>原作讲义</button><a data-original hidden target="_blank" rel="noopener noreferrer">查看原题<span aria-hidden="true"> ↗</span></a><button type="button" data-edit-hints aria-haspopup="dialog">编写提示</button></div>
        </details>
        <div class="lesson-text">
          <div class="concept-start" data-concepts hidden></div>
          <p data-intro></p>
          <div data-lesson-reading></div>
          <details data-lean-declaration hidden><summary>${msg('Lean 声明','Lean declaration')}</summary><pre dir="ltr"></pre></details>
          <details data-review hidden><summary>${msg('回顾相关关卡','Review earlier levels')}</summary><div></div></details>
          <div class="runtime-prep" data-runtime-prep hidden><strong data-prep-title role="status"></strong>
            <progress data-prep-bar aria-label="${msg('Lean 准备进度','Lean preparation progress')}"></progress>
            <span data-prep-detail></span></div></div>
      </div>
      <div class="studio">
        <section class="panel toolbox" data-panel="toolbox" aria-label="工具箱">
          <div class="panel-title tool-tab-head"><div class="tool-tabs" role="tablist" aria-label="${msg('工具箱','Toolbox')}">${tabs}</div><span data-tool-hint hidden>有提示</span>
            <button class="tool-disclosure" data-tool-toggle aria-controls="tool-contents" aria-expanded="true" type="button">展开工具箱</button></div>
          <div class="tool-groups" id="tool-contents">
          <div class="tool-tactics" data-tool-page="tactics" id="tool-page-tactics" role="tabpanel" aria-labelledby="tool-tab-tactics"><div data-new-tactics hidden></div><div class="tool-preferences">
          ${difficultyBar()}
          <button type="button" class="tool-settings-toggle" data-tool-settings aria-controls="brick-settings" aria-expanded="false" aria-label="${uiText('策略设置')}" title="${uiText('策略设置')}"><span aria-hidden="true">⚙︎</span></button>
          <button type="button" class="term-mode" data-term-mode hidden></button>
          <div class="brick-settings" id="brick-settings" hidden>
            <label class="match-filter" title="${uiText('只显示适用于当前目标的改写和化简规则')}"><input type="checkbox" data-match-only> ${uiText('只显示适用规则')}</label>
            <label class="brick-display-choice">显示方式 <select data-brick-display>
              <option value="blocks">只看策略</option><option value="both" selected>策略和 Lean</option><option value="code">只看代码</option>
            </select></label></div></div><div data-palette></div>
          <div class="custom-head"><h3 class="group-label">我的策略</h3><button type="button" data-make title="保存当前证明步骤">保存策略</button></div>
          <div data-custom></div><div data-make-form hidden><label>策略名称<input type="text" data-name maxlength="32" autocomplete="off"></label>
          <div class="form-actions"><button type="button" data-save-custom>保存</button><button type="button" data-cancel-custom>取消</button></div></div>
          <p class="tool-note" data-tool-note aria-live="polite"></p><div data-hint="toolbox"></div></div>
          <div data-tool-page="definitions" id="tool-page-definitions" role="tabpanel" aria-labelledby="tool-tab-definitions" hidden></div>
          <div data-tool-page="theorems" id="tool-page-theorems" role="tabpanel" aria-labelledby="tool-tab-theorems" hidden></div>
          </div>
        </section>
        <section class="panel desk" data-panel="workspace" aria-label="证明工作区">
          <div class="desk-head"><div class="desk-identity"><div class="panel-title"><h2>工作区</h2></div>
            <div class="mode-switch" role="group" aria-label="输入模式"><button type="button" data-mode="blocks">证明策略</button><button type="button" data-mode="lines">逐行代码</button><button type="button" data-mode="code">整块代码</button></div></div>
            <div class="desk-actions"><button type="button" class="undo" data-undo>↶ 撤销</button>
              <button type="button" class="single-step" data-single hidden>单步回看</button>
              <button type="button" data-live hidden>回到当前证明</button></div>
          </div>
          <div class="workspace-area" tabindex="0" role="region" aria-label="证明画布">
            <div class="block-view" data-block-view><div data-steps></div></div>
            <div class="lines-view" data-lines-view hidden></div>
            <div class="code-view" data-code-view hidden><div class="code-header">
              <label for="proof-code">题目声明</label><pre class="declaration-header" data-declaration></pre>
              <textarea id="proof-code" data-code aria-label="整块 Lean 证明" spellcheck="false" autocapitalize="off" autocomplete="off" placeholder="输入 Lean 策略，例如 rfl"></textarea></div></div>
            <div data-hint="workspace"></div>
          </div>
        </section>
        <section class="panel stage" data-panel="stage" aria-label="证明状态">
          <div class="panel-title"><span class="panel-icon icon-goal" aria-hidden="true">⊢</span><h2>证明状态</h2>
            <div class="stage-actions"><button type="button" class="help" data-help>获取提示</button><button type="button" class="next" data-next hidden>下一关 →</button></div></div>
          <div class="stage-contents" tabindex="0" role="region" aria-label="目标与条件"><label class="branch-select" data-branch-wrap hidden>目标<select data-branch></select></label>
          <button type="button" data-resume-goal hidden>${msg('仅预览，点此回到当前目标继续','Preview only. Return to the active goal to continue.')}</button>
          <div class="goal-box"><div class="goal-facts" data-facts hidden></div><div class="goal-heading"><h3 data-goal-label>本关要证明</h3><span class="goal-count" data-goal-count hidden></span></div>

            <div class="goal-formula"><span aria-hidden="true" data-turnstile>⊢</span><pre data-goals></pre><span class="proof-meaning" data-goal-meaning hidden></span></div>
            <p class="goal-reading" data-goal-reading hidden></p></div>
          <details class="context-box" data-context-wrap open><summary data-context-label>当前变量与假设</summary><ul class="context-list" data-context></ul></details>
          <div class="feedback" data-feedback data-state="idle" role="status"><span class="story-seal" aria-hidden="true">★</span><strong data-feedback-title></strong><div data-diagnostics></div>
            <button type="button" data-retry hidden>重试检查</button><button type="button" data-cancel-check hidden>停止检查</button></div>
          <details data-proof-output hidden>
            <summary>${msg('Lean 项与公理依赖','Lean term and axiom dependencies')}</summary>
            <code>#print brickChallenge</code><pre data-lean-term dir="ltr"></pre>
            <code>#print axioms brickChallenge</code><pre data-lean-axioms dir="ltr"></pre>
          </details>
          <div class="solution-book" data-solutions hidden></div>
          <div data-hint="stage"></div>
          </div>
        </section>
      </div>
      <p class="save-warning" data-save-warning role="status" hidden>浏览器存储不可用，本次学习记录仅保存在当前页面。</p>
    </div>`;
  localizeChrome(root);
  return selector => root.querySelector(selector);
}

export function attachDrag(node, data) {
  node.draggable = true;
  node.addEventListener('dragstart', event => {
    event.dataTransfer.effectAllowed = data.kind === 'move' ? 'move' : 'copy';
    event.dataTransfer.setData('application/x-lean4-brick', JSON.stringify(data));
  });
}

export function attachDrop(node, onDrop) {
  node.addEventListener('dragover', event => {
    if (!Array.from(event.dataTransfer.types).includes('application/x-lean4-brick')) return;
    event.preventDefault();
    node.classList.add('drop-active');
  });
  node.addEventListener('dragleave', event => {
    if (!node.contains(event.relatedTarget)) node.classList.remove('drop-active');
  });
  node.addEventListener('drop', event => {
    event.preventDefault();
    node.classList.remove('drop-active');
    let data;
    try {
      data = JSON.parse(event.dataTransfer.getData('application/x-lean4-brick'));
    } catch { return; }
    onDrop(data);
  });
}

export function paintHints(root, rules) {
  for (const anchor of ['toolbox', 'workspace', 'stage']) {
    const host = root.querySelector('[data-hint="' + anchor + '"]');
    const matches = rules.filter(hint => (hint.anchor || 'stage') === anchor);
    root.querySelector('[data-panel="' + anchor + '"]').classList.toggle('hint-focused', matches.some(hint => hint.kind === 'focus'));
    host.replaceChildren();
    for (const hint of matches) {
      const section = element('div', 'hint-card');
      section.setAttribute('role', 'note');
      section.tabIndex = -1;
      const title = hint.kind === 'focus' ? '提示 · 请看这里' : hint.kind === 'example' ? '提示 · 示例' : '提示';
      section.append(element('strong', '', uiText(title)));
      if (hint.kind === 'example') {
        const pre = element('pre');
        pre.append(element('code', '', hint.text));
        section.append(pre);
      } else {
        const content = element('div', 'hint-body');
        if (hint.lang) content.lang = hint.lang;
        if (hint.plain) content.textContent = hint.text;
        else renderNotesText(content, hint.text);
        section.append(content);
      }
      host.append(section);
    }
  }
}
