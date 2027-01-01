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
  again.addEventListener('click', () => { list.open=false; startAttempt(); });
  // A course may retain the learner's own text when a new statement needs
  // a clean editor. Archived attempts never become executable proof steps.
  const archive=el('details');
  archive.hidden=true;
  host.append(list, again, archive);
  let archiveLevel;
  let lastLevel, lastAttempts;
  function code(source) {
    const node = el('pre');
    node.dir = 'ltr';
    node.append(el('code', source));
    return node;
  }
  return (level, draft, locale, canStart) => {
    const unlocked = !!(draft.passed && !draft.story && level.solutions?.length);
    if (level !== archiveLevel) {
      archiveLevel=level;
      archive.open=false;
      const attempts=level.archivedProofs;
      archive.hidden=!attempts?.length;
      archive.replaceChildren();
      if (!archive.hidden) {
        archive.append(el('summary',msg('改版前的证明记录','My earlier attempts')),
          el('p',msg('下方是本机保留的旧版草稿。新版题目的条件或步骤有调整，可以对照查看。','Your earlier drafts are kept on this device for reference. The premises or steps have changed.')));
        for (const source of attempts) archive.append(code(source));
      }
    }
    host.hidden = !unlocked && archive.hidden;
    list.hidden = !unlocked;
    again.hidden = !unlocked || !canStart;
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
