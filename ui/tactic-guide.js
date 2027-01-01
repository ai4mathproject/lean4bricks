import {levelURL} from './catalog.js';
import {msg} from '../i18n/ui.js';
import {renderNotesText} from '../i18n/courses/notes.js';
import {inductionCaseLines} from '../i18n/courses/induction.js';
import {tacticsFor} from './reference/tactics.js';

export function levelTactics(level, levels, lang, resources) {
  const game = level.courseLibrary?.id || level.gameId || 'nng';
  const docs = resources?.structure?.references?.[game]?.tactics;
  return new Map(tacticsFor(level, lang, levels, docs).map(item => {
    const key = docs?.[item.name]?.key;
    const translated = lang !== 'en' && lang !== 'zh' && resources?.language === lang
      ? resources.translations?.[key] : '';
    // Upstream often opens with a localized Markdown heading before the summary.
    const summary = translated?.replace(/^\s*#{1,6}[^\n]*(?:\n|$)/u, '').trim().split(/\n\s*\n/u)[0];
    const induction = item.name === 'induction' && level.inductionExamples;
    const example = induction && !induction[item.example] ? Object.keys(induction)[0] : item.example;
    return [item.name, {...item, example, description:summary || item.description,
      ...(induction ? {caseExamples: command => inductionCaseLines(level,command,lang)} : {}),
      descriptionLang:summary ? lang : item.descriptionLang || (lang === 'zh' ? 'zh' : 'en')}];
  }));
}

function line(doc, tag, text) {
  const node = doc.createElement(tag);
  node.textContent = text;
  return node;
}

function example(doc, parent, tactic, level, lang) {
  if (tactic.demonstration && level) {
    const ex = tactic.demonstration;
    const details = doc.createElement('details');
    details.className = 'tactic-example';
    details.append(line(doc, 'summary', msg('看这一步', 'See this step')));
    const goals = targets => line(doc, 'pre', targets.map(target => '⊢ ' + target).join('\n'));
    details.append(goals([level.statement]));
    const command = line(doc, 'code', ex.command);
    command.dir = 'ltr';
    details.append(command, ex.targets.length ? goals(ex.targets)
      : line(doc, 'p', msg('目标已关闭', 'Goal closed')));
    const language = ex.note[lang] ? lang : ex.note.en ? 'en' : Object.keys(ex.note)[0];
    const note = doc.createElement('div');
    note.lang = language;
    renderNotesText(note, ex.note[language]);
    details.append(note);
    parent.append(details);
    return;
  }
  if (tactic.example?.startsWith('example ')) {
    parent.append(line(doc,'p',msg('独立的 Lean 示例','Independent Lean example')));
  }
  const code = line(doc, 'code', tactic.example);
  code.dir = 'ltr';
  parent.append(code);
  const cases = tactic.caseExamples?.(tactic.example) || [];
  if (cases.length) {
    parent.append(line(doc,'p',msg('对本关目标做归纳后：', 'The two branches of this level’s starting goal')));
    parent.append(line(doc,'pre',cases.join('\n\n')));
  }
}

function explanation(doc, tactic, lang) {
  const body = doc.createElement('div');
  body.lang = tactic.descriptionLang || (lang === 'zh' ? 'zh' : 'en');
  renderNotesText(body, tactic.description);
  return body;
}

function practiceLink(host, level, tactic) {
  if (tactic.name !== 'rw') return;
  const target = level.courseLibrary?.rewritePractice ?? level.rewritePractice
    ?? ((level.gameId || 'nng') === 'nng' ? 'tutorial-5' : '');
  if (!target || target === level.id) return;
  const doc = host.ownerDocument;
  const url = levelURL(doc.URL,target);
  url.searchParams.set('mode','blocks');
  const link = line(doc, 'a', msg('改写练习', 'Rewrite practice'));
  link.href = url.href;
  host.append(link);
}

export function renderNewTactics(host, level, guides, lang) {
  const doc = host.ownerDocument;
  host.replaceChildren();
  host.hidden = true;
  if (level.guidedPractice && !level.teachTactics) return;
  for (const tactic of guides.values()) {
    if (tactic.firstAppearance !== level.id) continue;
    if (level.blocks.some(b=>b.whenAnonymous && b.code.startsWith(tactic.name+' '))) continue;
    const section = doc.createElement('section');
    section.className = 'new-tactic';
    section.setAttribute('data-tactic-name', tactic.name);
    const title = line(doc, 'h3', msg('新策略 · {name}', 'New tactic · {name}', {name:tactic.name}));
    section.append(title, explanation(doc, tactic, lang));
    example(doc, section, tactic, level, lang);
    practiceLink(section,level,tactic);
    host.append(section);
    host.hidden = false;
  }
}

export function appendTacticHelp(entry, tactic, lang, level) {
  if (!tactic || (level && tactic.firstAppearance === level.id &&
    !(level.guidedPractice && !level.teachTactics))) return;
  const doc = entry.ownerDocument;
  const details = doc.createElement('details');
  details.className = 'tactic-help';
  details.setAttribute('data-tactic-name', tactic.name);
  const summary = line(doc, 'summary', msg('{name} 怎么用', 'How to use {name}', {name:tactic.name}));
  details.append(summary, explanation(doc, tactic, lang));
  example(doc, details, tactic, level, lang);
  if (level) practiceLink(details,level,tactic);
  entry.append(details);
}
