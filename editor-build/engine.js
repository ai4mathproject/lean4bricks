import {EditorState, StateEffect, StateField} from '@codemirror/state';
import {Decoration, EditorView, drawSelection, highlightActiveLine, highlightActiveLineGutter, keymap, lineNumbers} from '@codemirror/view';
import {HighlightStyle, StreamLanguage, bracketMatching, indentUnit, syntaxHighlighting} from '@codemirror/language';
import {defaultKeymap, history, historyKeymap, indentLess, indentMore} from '@codemirror/commands';
import {acceptCompletion, autocompletion, closeBrackets, closeBracketsKeymap, completionKeymap} from '@codemirror/autocomplete';
import {tags} from '@lezer/highlight';
import leanSymbols from '@leanprover/unicode-input/dist/abbreviations.json';

const symbols = {...leanSymbols, bullet:leanSymbols.smul, ii:'ⅈ'};

const keywords = new Set('by fun match with let in if then else do have show from suffices where case calc return'.split(' '));
const tactics = new Set('rfl rw intro intros exact apply refine constructor cases interval_cases induction obtain rcases left right use exists assumption contradiction change congr simp simp_add decide simpa symm trans calc rename_i repeat first all_goals next trivial unfold nth_rewrite revert generalize specialize by_cases by_contra contrapose done skip'.split(' '));
const openLayout = new Set(['by', 'with', 'where', 'do', '=>', '·', '(', '[', '{', '⟨']);
const lean = StreamLanguage.define({
  name: 'lean',
  startState: () => ({comment:0, string:false, base:0, continuation:false}),
  token(stream, state) {
    if (stream.sol()) state.base = stream.indentation();
    if (!state.comment && !state.string && stream.eatSpace()) return null;
    if (!state.string && (state.comment || stream.match('/-'))) {
      if (!state.comment) state.comment = 1;
      while (!stream.eol()) {
        if (stream.match('/-')) state.comment++;
        else if (stream.match('-/')) { if (--state.comment === 0) break; }
        else stream.next();
      }
      return 'comment';
    }
    if (!state.string && stream.match('--')) { stream.skipToEnd(); return 'comment'; }
    state.continuation = false;
    if (state.string || stream.eat('"')) {
      state.string = true;
      while (!stream.eol()) {
        const ch = stream.next();
        if (ch === '\\') stream.next();
        else if (ch === '"') { state.string = false; break; }
      }
      return 'string';
    }
    if (stream.match(/^'(?:\\.|[^'\\])'/u)) return 'string';
    if (stream.match(/^«[^»]*»/u)) return 'variableName';
    if (stream.match(/^\d+(?:\.\d+)?/u)) return 'number';
    if (stream.match(/^[\p{L}_][\p{L}\p{M}\p{N}_'!?]*/u)) {
      const word = stream.current();
      state.continuation = openLayout.has(word);
      if (keywords.has(word)) return 'keyword';
      if (tactics.has(word)) return 'tactic';
      return /^[A-Z]/.test(word) ? 'typeName' : 'variableName';
    }
    if (!stream.match(/^(?:=>|:=|<;>|<-|->)/)) stream.next();
    state.continuation = openLayout.has(stream.current());
    return 'operator';
  },
  indent: (state, next, {unit}) => Math.max(0, state.base + (state.continuation ? unit : 0) - (/^\s*[\]})⟩]/.test(next) ? unit : 0)),
  tokenTable: {tactic:tags.processingInstruction},
  languageData: {commentTokens:{line:'--', block:{open:'/-',close:'-/'}}, closeBrackets:{brackets:['(', '[', '{', '"', '⟨']}},
});
const colors = HighlightStyle.define([
  [tags.keyword,'keyword'], [tags.processingInstruction,'tactic'], [tags.typeName,'type'],
  [tags.number,'number'], [tags.string,'string'], [tags.comment,'comment'], [tags.operator,'operator'],
].map(([tag, name]) => ({tag, class:'lean-syntax-' + name})));

function abbreviationAt(state) {
  const {head, empty} = state.selection.main;
  if (!empty) return null;
  const line = state.doc.lineAt(head);
  const match = /\\([^\\\s]+)$/.exec(state.sliceDoc(line.from, head));
  return match ? {from:head - match[0].length, to:head, name:match[1]} : null;
}
function insertSymbol(view, range, symbol, space = '') {
  const marker = symbol.indexOf('$CURSOR');
  const value = symbol.replace('$CURSOR', '') + space;
  view.dispatch({
    changes:{from:range.from, to:range.to, insert:value},
    selection:{anchor:range.from + (marker < 0 ? value.length : marker)},
    userEvent:'input.complete',
  });
  return true;
}
function expandSymbol(view, space = '') {
  const range = abbreviationAt(view.state);
  return !!range && Object.hasOwn(symbols, range.name) && insertSymbol(view, range, symbols[range.name], space);
}
function complete(context, suggestions) {
  const abbreviation = abbreviationAt(context.state);
  if (abbreviation) {
    const options = Object.entries(symbols).filter(([name]) => name.startsWith(abbreviation.name)).slice(0, 50)
      .map(([name, symbol]) => ({
        label:'\\' + name, detail:symbol.replace('$CURSOR', ''),
        apply:(view, _option, from, to) => insertSymbol(view, {from,to}, symbol),
      }));
    return {from:abbreviation.from, options};
  }
  if (!context.explicit) return null;
  const word = context.matchBefore(/[\p{L}_][\p{L}\p{N}\p{M}_']*$/u);
  const options = new Map([...keywords, ...tactics].map(label => [label, {label}]));
  for (const option of suggestions()) options.set(option.label, option);
  return {from:word?.from ?? context.pos, options:[...options.values()]};
}

const replaceDiagnostics = StateEffect.define();
const diagnosticsField = StateField.define({
  create: () => Decoration.none,
  update(current, transaction) {
    for (const effect of transaction.effects) if (effect.is(replaceDiagnostics)) return effect.value;
    return transaction.docChanged ? Decoration.none : current;
  },
  provide: field => EditorView.decorations.from(field),
});
function setDiagnostics(view, diagnostics, errorLabel) {
  const byLine = new Map();
  const ranges = [];
  for (const d of diagnostics) {
    if ((!d.severity || d.severity === 'error') && Number.isInteger(d.sourceLine) &&
        d.sourceLine >= 1 && d.sourceLine <= view.state.doc.lines) {
      if (!byLine.has(d.sourceLine)) byLine.set(d.sourceLine, String(d.message || errorLabel));
      if (!Number.isInteger(d.sourceColumn) || !Number.isInteger(d.sourceEndLine) ||
          !Number.isInteger(d.sourceEndColumn) || d.sourceEndLine < d.sourceLine || d.sourceEndLine > view.state.doc.lines) continue;
      const first = view.state.doc.line(d.sourceLine), last = view.state.doc.line(d.sourceEndLine);
      const from = first.from + d.sourceColumn - 1, to = last.from + d.sourceEndColumn - 1;
      if (first.from <= from && from <= first.to && last.from <= to && to <= last.to && from < to) {
        ranges.push(Decoration.mark({class:'lean-error-range'}).range(from, to));
      }
    }
  }
  const marks = [...byLine].map(([n, message]) => Decoration.line({
    attributes:{class:'lean-line-error', title:message},
  }).range(view.state.doc.line(n).from));
  view.dispatch({effects:replaceDiagnostics.of(Decoration.set([...marks,...ranges], true))});
}

export function mountCodeMirror(host, {source, anchor, head, onEdit, onCursor, onComposition, onBlur, suggestions, labels = {}}) {
  let inUpdate = false;
  function extensions() {
    return [
      lineNumbers(), highlightActiveLineGutter(), highlightActiveLine(), drawSelection(),
      EditorView.lineWrapping, lean, syntaxHighlighting(colors), bracketMatching(), closeBrackets(), history(),
      EditorState.tabSize.of(2), indentUnit.of('  '), diagnosticsField,
      autocompletion({ override:[context => complete(context, suggestions)], defaultKeymap:false, maxRenderedOptions:12, icons:false }),
      keymap.of([
        {key:'Tab', run:view => expandSymbol(view) || acceptCompletion(view) || indentMore(view)},
        {key:'Shift-Tab', run:indentLess}, {key:'Space', run:view => expandSymbol(view, ' ')},
        ...completionKeymap, ...closeBracketsKeymap, ...defaultKeymap, ...historyKeymap,
      ]),
      EditorView.contentAttributes.of({'aria-label':labels.editor || 'Lean code editor', 'aria-description':labels.description || '', spellcheck:'false', autocapitalize:'off'}),
      EditorView.domEventHandlers({
        compositionstart() { onComposition(true); return false; },
        compositionend() { onComposition(false); return false; },
        blur() { onBlur(); return false; },
      }),
      EditorView.updateListener.of(update => {
        if (!update.docChanged && !update.selectionSet) return;
        inUpdate = true;
        try {
          if (update.docChanged) onEdit(update.state.doc.toString());
          const selection = update.state.selection.main;
          onCursor(selection.from,selection.to,selection.anchor > selection.head ? 'backward' : 'forward');
        } finally { inUpdate = false; }
      }),
    ];
  }
  const makeState = (doc, anchor, head = anchor) => EditorState.create({doc, selection:{anchor,head}, extensions:extensions()});
  const view = new EditorView({state:makeState(source, anchor, head), parent:host});
  return {
    get updating() { return inUpdate; },
    setSource(source, resetSelection) {
      const anchor = resetSelection ? 0 : Math.min(view.state.selection.main.head, source.length);
      view.setState(makeState(source, anchor));
    },
    setDiagnostics: diagnostics => setDiagnostics(view, diagnostics, labels.error || 'Check this step.'),
    focus: () => view.focus(),
    focusLine(n, column = 1) {
      const line = view.state.doc.line(Math.min(Math.max(1,n),view.state.doc.lines));
      view.dispatch({selection:{anchor:Math.min(line.to,line.from + Math.max(0,column - 1))},scrollIntoView:true});
      view.focus();
    },
    cursor() {
      const head = view.state.selection.main.head, line = view.state.doc.lineAt(head);
      return {line:line.number, column:head - line.from + 1};
    },
    destroy: () => view.destroy(),
  };
}
