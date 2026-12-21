import { msg } from '../i18n/ui.js';
// Each logical Lean line has one native text input. A trailing newline is a
// final empty input, so switching back to the whole-file editor is lossless.
export function replaceLineText(lines, index, start, end, inserted) {
  const original = lines[index];
  const parts = inserted.replace(/\r\n?/g, '\n').split('\n');
  const before = original.slice(0, start);
  const after = original.slice(end);
  const column = parts.at(-1).length + (parts.length === 1 ? before.length : 0);
  parts[0] = before + parts[0];
  parts[parts.length - 1] += after;
  return {
    lines: [...lines.slice(0, index), ...parts, ...lines.slice(index + 1)],
    index: index + parts.length - 1,
    column,
  };
}

export function setupLineEditor(host, {
  onEdit, onReviewLine, onCompositionStart, onCompositionEnd, onUndo,
}) {
  const doc = host.ownerDocument;
  const note = doc.createElement('p');
  note.className = 'line-editor-note';
  note.textContent = msg("点击行号，查看执行这一行后的目标。", "Select a line number to see the goal after that line.");
  const list = doc.createElement('div');
  list.className = 'lean-line-list';
  list.setAttribute('role', 'group');
  list.setAttribute('aria-label', msg("逐行编辑 Lean 证明", "Edit the Lean proof line by line"));
  host.append(note, list);
  let source = '';
  let lines = [''];
  let errorSet = new Set();
  let reviewed = 0;
  let canReview = true;
  let typingInput = null;
  let composingInput = null;
  const rows = [];

  function makeRow(index) {
    const row = doc.createElement('div');
    row.className = 'lean-line-row';
    const number = doc.createElement('button');
    number.type = 'button';
    number.className = 'lean-line-number';
    number.dataset.reviewLine = String(index + 1);
    number.textContent = String(index + 1);
    const input = doc.createElement('input');
    input.type = 'text';
    input.className = 'lean-line-input';
    input.dataset.lineInput = String(index + 1);
    input.spellcheck = false;
    input.autocomplete = 'off';
    input.setAttribute('autocapitalize', 'off');
    input.setAttribute('aria-label', msg("第 {n} 行 Lean 代码", "Lean code, line {n}", {n:index + 1}));
    row.append(number, input);
    list.append(row);
    return {row, number, input};
  }

  function paint() {
    while (rows.length > lines.length) rows.pop().row.remove();
    lines.forEach((text, i) => {
      const {row, number, input} = rows[i] ?? (rows[i] = makeRow(i));
      // Reassigning an input value, even to equivalent text, can disrupt an IME.
      if (input !== composingInput && input.value !== text) input.value = text;
      const error = errorSet.has(i + 1);
      row.classList.toggle('line-error', error);
      row.classList.toggle('line-reviewed', i + 1 === reviewed);
      if (error) input.setAttribute('aria-invalid', 'true');
      else input.removeAttribute('aria-invalid');
      const description = msg("查看第 {n} 行后的目标", "Review the goal after line {n}", {n:i + 1}) + (error ? msg("（本行有错误）", " (error on this line)") : '');
      number.setAttribute('aria-label', description);
      number.setAttribute('aria-disabled', String(!canReview));
      number.title = description;
      if (i + 1 === reviewed) number.setAttribute('aria-current', 'step');
      else number.removeAttribute('aria-current');
    });
  }

  function focusLine(line = 1, column = 0) {
    const index = Math.max(0, Math.min(rows.length - 1, line - 1));
    const input = rows[index]?.input;
    if (!input) return;
    input.focus();
    const offset = Math.max(0, Math.min(input.value.length, column));
    input.setSelectionRange(offset, offset);
  }

  function change(next, {newGroup, composing = false, caret} = {}) {
    const nextSource = next.join('\n');
    if (nextSource === source) return;
    lines = next;
    source = nextSource;
    errorSet.clear();
    reviewed = 0;
    paint();
    if (caret) focusLine(caret.index + 1, caret.column);
    onEdit(source, {newGroup, composing});
  }

  function inputChanged(input, composing) {
    const index = Number(input.dataset.lineInput) - 1;
    if (rows[index]?.input !== input || input.value === lines[index]) return;
    const next = [...lines];
    next[index] = input.value;
    const newGroup = typingInput !== input;
    typingInput = input;
    change(next, {newGroup, composing});
  }

  function replaceSelection(input, text) {
    const index = Number(input.dataset.lineInput) - 1;
    const edit = replaceLineText(lines, index, input.selectionStart, input.selectionEnd, text);
    typingInput = null;
    change(edit.lines, {newGroup: true, caret: edit});
  }

  function splitLine(input) {
    const indent = input.value.slice(0, input.selectionStart).match(/^[ \t]*/u)[0];
    replaceSelection(input, '\n' + indent);
  }

  list.addEventListener('click', event => {
    const button = event.target.closest('button[data-review-line]');
    if (button && canReview) onReviewLine(Number(button.dataset.reviewLine));
  });
  list.addEventListener('input', event => {
    if (event.target.matches('[data-line-input]')) {
      inputChanged(event.target, event.isComposing || event.target === composingInput);
    }
  });
  list.addEventListener('focusout', () => { typingInput = null; });
  list.addEventListener('compositionstart', event => {
    if (!event.target.matches('[data-line-input]')) return;
    composingInput = event.target;
    onCompositionStart?.();
  });
  list.addEventListener('compositionend', event => {
    if (event.target !== composingInput) return;
    composingInput = null;
    inputChanged(event.target, true);
    onCompositionEnd?.();
  });
  list.addEventListener('paste', event => {
    const input = event.target;
    if (!input.matches('[data-line-input]') || !event.clipboardData) return;
    const text = event.clipboardData.getData('text/plain');
    if (!text) return;
    event.preventDefault();
    replaceSelection(input, text);
  });
  // Some virtual keyboards send a line-break input event without a keydown.
  list.addEventListener('beforeinput', event => {
    const input = event.target;
    if (!input.matches('[data-line-input]') || event.isComposing || input === composingInput) return;
    if (event.inputType === 'insertLineBreak' || event.inputType === 'insertParagraph') {
      event.preventDefault();
      splitLine(input);
    }
  });
  list.addEventListener('keydown', event => {
    const input = event.target;
    if (!input.matches('[data-line-input]') || event.isComposing || input === composingInput || event.keyCode === 229) return;
    const i = Number(input.dataset.lineInput) - 1;
    if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'z' && !event.shiftKey && onUndo) {
      event.preventDefault();
      typingInput = null;
      const column = input.selectionStart;
      onUndo();
      focusLine(i + 1, column);
      return;
    }
    if (event.altKey && event.key === 'Enter') {
      event.preventDefault();
      if (canReview) onReviewLine(i + 1);
      return;
    }
    if (event.ctrlKey || event.metaKey || event.altKey || event.shiftKey) return;
    const start = input.selectionStart, end = input.selectionEnd;
    if (event.key === 'Tab' && start === end) {
      const symbol = /\\(bullet|smul|ii)$/u.exec(input.value.slice(0,start));
      if (!symbol) return;
      event.preventDefault();
      input.setSelectionRange(symbol.index,end);
      replaceSelection(input,symbol[1]==='ii'?'ⅈ':'•');
    } else if (event.key === 'Enter') {
      event.preventDefault();
      splitLine(input);
    } else if (event.key === 'ArrowUp' || event.key === 'ArrowDown') {
      const target = i + (event.key === 'ArrowUp' ? -1 : 1);
      if (target < 0 || target >= lines.length) return;
      event.preventDefault();
      focusLine(target + 1, start);
    } else if (event.key === 'ArrowLeft' && start === end && start === 0 && i > 0) {
      event.preventDefault();
      focusLine(i, lines[i - 1].length);
    } else if (event.key === 'ArrowRight' && start === end && end === input.value.length && i + 1 < lines.length) {
      event.preventDefault();
      focusLine(i + 2);
    } else if (start === end && event.key === 'Backspace' && start === 0 && i > 0) {
      event.preventDefault();
      const before = lines[i - 1];
      typingInput = null;
      change([...lines.slice(0, i - 1), before + lines[i], ...lines.slice(i + 1)],
        {newGroup: true, caret: {index: i - 1, column: before.length}});
    } else if (start === end && event.key === 'Delete' && end === input.value.length && i + 1 < lines.length) {
      event.preventDefault();
      typingInput = null;
      change([...lines.slice(0, i), lines[i] + lines[i + 1], ...lines.slice(i + 2)],
        {newGroup: true, caret: {index: i, column: end}});
    }
  });

  paint();
  return {
    focusLine,
    refresh(options = {}) {
      if (typeof options.source === 'string' && options.source !== source) {
        source = options.source;
        lines = source.split('\n');
        typingInput = composingInput = null;
        errorSet.clear();
        reviewed = 0;
      }
      if (options.errorLines !== undefined) errorSet = new Set(options.errorLines ?? []);
      if (options.reviewLine !== undefined) reviewed = options.reviewLine ?? 0;
      if (options.canReview !== undefined) {
        // A settled check is a useful undo point even if the caret remains in
        // the same field while the player studies its goal or error.
        if (!canReview && options.canReview) typingInput = null;
        canReview = options.canReview;
      }
      paint();
    },
  };
}
