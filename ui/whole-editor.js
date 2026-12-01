import { msg } from '../i18n/ui.js';
// The plain textarea stays editable while the local editor module is loading.
export function setupWholeEditor(textarea, {onCursor = () => {}} = {}) {
  const doc = textarea.ownerDocument;
  const host = doc.createElement('div');
  host.className = 'lean-whole-editor';
  host.hidden = true;
  textarea.after(host);
  let engine, loading, factory, nativeComposing = false, destroyed = false;
  let levelId, displayedLevel, displayedSource, diagnosticKey = '';
  let diagnostics = [], syncQueued = false;
  let level, goalStates, lastCursor;
  const event = name => new doc.defaultView.Event(name, {bubbles:true});
  function cursor() {
    if (engine) return engine.cursor();
    const head = textarea.selectionDirection === 'backward' ? textarea.selectionStart : textarea.selectionEnd;
    const before = textarea.value.slice(0, head ?? 0);
    return {line:before.split('\n').length, column:before.length - before.lastIndexOf('\n')};
  }
  function emitCursor() {
    if (destroyed || (textarea.closest('[hidden]') && (!engine || host.closest('[hidden]')))) return;
    const pos = cursor();
    if (lastCursor?.level === levelId && lastCursor.source === textarea.value &&
        lastCursor.pos.line === pos.line && lastCursor.pos.column === pos.column) return;
    lastCursor = {level:levelId, source:textarea.value, pos};
    onCursor(pos);
  }
  function suggestions() {
    const words = new Map();
    for (const block of level?.blocks || []) {
      for (const arg of block.args || []) {
        const value = typeof arg === 'string' ? arg : arg.value;
        for (const [name] of value.matchAll(/[\p{L}_][\p{L}\p{M}\p{N}_'.!?]*/gu)) {
          words.set(name, {label:name, detail:msg("策略参数", "Block argument")});
        }
      }
      const tactic = block.code.match(/^[\p{L}_][\p{L}\p{M}\p{N}_'.!?]*/u)?.[0];
      if (tactic) words.set(tactic, {label:tactic, detail:msg("本关策略", "Level block"), boost:2});
    }
    const context = goalStates?.[0]?.context ?? level?.context;
    for (const binding of Array.isArray(context) ? context : []) {
      const match = /^([\p{L}\p{M}\p{N}_'.✝\s]+)\s*:/u.exec(binding);
      if (match) for (const name of match[1].trim().split(/\s+/)) {
        words.set(name,{label:name, detail:msg("局部名称", "Local name"), boost:5});
      }
    }
    return [...words.values()];
  }
  function sync() {
    if (!engine || destroyed) return;
    if (engine.updating) {
      if (!syncQueued) {
        syncQueued = true;
        queueMicrotask(() => { syncQueued = false; sync(); });
      }
      return;
    }
    const newLevel = levelId !== displayedLevel;
    if (newLevel || displayedSource !== textarea.value) {
      engine.setSource(textarea.value, newLevel);
      displayedLevel = levelId;
      displayedSource = textarea.value;
      diagnosticKey = '';
      queueMicrotask(emitCursor);
    }
    const key = JSON.stringify(diagnostics.map(d => [d.sourceLine,d.sourceColumn,d.sourceEndLine,d.sourceEndColumn,d.severity,d.message]));
    if (key !== diagnosticKey) {
      diagnosticKey = key;
      engine.setDiagnostics(diagnostics);
    }
  }
  function mount() {
    if (!factory || engine || destroyed || nativeComposing || textarea.closest('[hidden]')) return;
    try {
      const hadFocus = doc.activeElement === textarea;
      host.hidden = false;
      displayedSource = textarea.value;
      displayedLevel = levelId;
      const backwards = textarea.selectionDirection === 'backward';
      engine = factory(host, {
        source:displayedSource, anchor:backwards ? textarea.selectionEnd : textarea.selectionStart,
        head:backwards ? textarea.selectionStart : textarea.selectionEnd,
        labels: {
          editor:msg('整块 Lean 代码', 'Lean code editor'),
          description:msg('输入反斜杠缩写后，按 Tab 键转换为数学符号。先按 Esc，再按 Tab 可离开编辑器。', 'Press Tab to expand a backslash abbreviation. Press Escape, then Tab, to leave the editor.'),
          error:msg('这一步需要调整。', 'Check this step.'),
        },
        onEdit(text) {
          displayedSource = text;
          textarea.value = text;
          textarea.dispatchEvent(event('input'));
        },
        onCursor(from, to, direction) { textarea.setSelectionRange(from, to, direction); emitCursor(); },
        suggestions,
        onComposition(start) { textarea.dispatchEvent(event(start ? 'compositionstart' : 'compositionend')); },
        onBlur() { textarea.dispatchEvent(event('blur')); },
      });
      textarea.hidden = true;
      sync();
      if (hadFocus) engine.focus();
      emitCursor();
    } catch (error) {
      engine?.destroy();
      engine = undefined;
      host.hidden = true;
      textarea.hidden = false;
      factory = undefined;
      console.warn(msg("Lean 代码编辑器加载失败，已使用文本框。", "The Lean editor could not load. The text area is available."), error);
    }
  }
  function load() {
    if (loading || destroyed) { mount(); return; }
    loading = import('./vendor/lean-editor.mjs').then(({mountCodeMirror}) => {
      factory = mountCodeMirror;
      mount();
    }).catch(error => {
      console.warn(msg("Lean 代码编辑器资源不可用，已使用文本框。", "The Lean editor assets are unavailable. The text area is available."), error);
    });
  }
  function nativeStart() { if (!engine) nativeComposing = true; }
  function nativeEnd() { if (!engine) { nativeComposing = false; queueMicrotask(mount); } }
  textarea.addEventListener('compositionstart', nativeStart);
  textarea.addEventListener('compositionend', nativeEnd);
  const fallbackCursor = () => { if (!engine && !textarea.hidden) emitCursor(); };
  for (const name of ['select','click','keyup','input']) textarea.addEventListener(name, fallbackCursor);
  return {
    refresh(data) {
      if (destroyed) return;
      if (typeof data.source === 'string' && data.source !== textarea.value) textarea.value = data.source;
      levelId = data.levelId;
      level = data.level;
      goalStates = data.goalStates;
      diagnostics = data.diagnostics || [];
      load();
      sync();
    },
    focus() { if (engine) engine.focus(); else textarea.focus(); emitCursor(); },
    focusLine(line, column = 1) {
      if (engine) { engine.focusLine(line, column); return; }
      const lines = textarea.value.split('\n');
      const n = Math.min(Math.max(1,line),lines.length);
      const head = lines.slice(0,n - 1).reduce((offset, text) => offset + text.length + 1, 0)
        + Math.min(lines[n - 1].length,Math.max(0,column - 1));
      textarea.focus();
      textarea.setSelectionRange(head, head);
      emitCursor();
    },
    cursor,
    destroy() {
      destroyed = true;
      textarea.removeEventListener('compositionstart', nativeStart);
      textarea.removeEventListener('compositionend', nativeEnd);
      for (const name of ['select','click','keyup','input']) textarea.removeEventListener(name, fallbackCursor);
      engine?.destroy();
      host.remove();
      textarea.hidden = false;
    },
  };
}
