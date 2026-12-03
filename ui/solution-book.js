import {msg} from '../i18n/ui.js';
import {renderNotesText} from '../i18n/courses/notes.js';

function textFor(values, locale) {
  const lang = values[locale] ? locale : values.en ? 'en' : Object.keys(values)[0];
  return {lang, text:values[lang]};
}

// Keep disclosures open across automatic checks, but close them when changing lessons.
export function createSolutionBook(host, startAttempt) {
  const doc = host.ownerDocument;
  const el = (tag, text) => {
    const node = doc.createElement(tag);
    if (text !== undefined) node.textContent = text;
    return node;
  };
  const list = el('details');
  const summary = el('summary', msg('解法对照', 'Compare proofs'));
  const body = el('div');
  list.append(summary, body);
  const again = el('button', msg('另试一解', 'Try another proof'));
  again.type = 'button';
  again.addEventListener('click', startAttempt);
  host.append(list, again);
  let lastLevel, lastAttempts;
  function code(source) {
    const node = el('pre');
    node.dir = 'ltr';
    node.append(el('code', source));
    return node;
  }
  return (level, draft, locale, canStart) => {
    const unlocked = !!(draft.passed && !draft.story && level.solutions?.length);
    host.hidden = !unlocked;
    again.hidden = !canStart;
    if (level !== lastLevel) list.open = false;
    if (!unlocked) {
      body.replaceChildren();
      lastLevel = lastAttempts = undefined;
      return;
    }
    if (level === lastLevel && draft.savedProofs === lastAttempts) return;
    lastLevel = level;
    lastAttempts = draft.savedProofs;
    const sections = level.solutions.map(solution => {
      const section = el('section');
      const title = textFor(solution.title, locale), note = textFor(solution.note, locale);
      const heading = el('h4', title.text);
      heading.lang = title.lang;
      const reason = el('div');
      reason.lang = note.lang;
      renderNotesText(reason, note.text);
      section.append(heading, reason, code(solution.proof));
      return section;
    });
    for (const [i, source] of (draft.savedProofs || []).entries()) {
      const saved = el('details');
      saved.append(el('summary', msg('我的证法 {n}', 'My proof {n}', {n:i+1})), code(source));
      sections.push(saved);
    }
    body.replaceChildren(...sections);
  };
}
