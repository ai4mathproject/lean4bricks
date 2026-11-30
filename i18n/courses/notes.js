import { courseLanguage } from './index.js';

const messages = {
  zh:['原作讲义','关闭讲义','题目','介绍','原作提示','结语','世界介绍','课程介绍','参考解法到此处','起始目标','原题源码','英文回退','译文待校对','第 {n} 行'],
  en:['Original lesson','Close lesson notes','Exercise','Introduction','Original hints','Conclusion','World introduction','Course introduction','Reference proof up to this point','Initial goal','Upstream source','English fallback','Translation awaiting review','Line {n}'],
  es:['Lección original','Cerrar apuntes','Ejercicio','Introducción','Pistas originales','Conclusión','Introducción al mundo','Introducción al curso','Demostración de referencia hasta aquí','Objetivo inicial','Fuente original','Versión en inglés','Traducción pendiente de revisión','Línea {n}'],
  de:['Originallektion','Lektion schließen','Aufgabe','Einführung','Originalhinweise','Abschluss','Einführung in die Welt','Kurseinführung','Bisheriger Referenzbeweis','Anfangsziel','Originalquelle','Englische Ersatzfassung','Übersetzung noch ungeprüft','Zeile {n}'],
  fr:['Leçon originale','Fermer la leçon','Exercice','Introduction','Indices originaux','Conclusion','Introduction du monde','Introduction du cours','Preuve de référence à ce stade','But initial','Source originale','Version anglaise','Traduction à relire','Ligne {n}'],
  it:['Lezione originale','Chiudi la lezione','Esercizio','Introduzione','Suggerimenti originali','Conclusione','Introduzione al mondo','Introduzione al corso','Dimostrazione di riferimento fin qui','Obiettivo iniziale','Sorgente originale','Versione inglese','Traduzione da verificare','Riga {n}'],
  ko:['원본 학습 자료','학습 자료 닫기','문제','소개','원본 힌트','마무리','세계 소개','강좌 소개','여기까지의 예시 증명','처음 목표','원본 소스','영어 원문','번역 검토 필요','{n}행'],
  'pt-BR':['Lição original','Fechar a lição','Exercício','Introdução','Dicas originais','Conclusão','Introdução ao mundo','Introdução ao curso','Prova de referência até aqui','Objetivo inicial','Fonte original','Versão em inglês','Tradução a revisar','Linha {n}'],
  ru:['Оригинальный урок','Закрыть материалы','Задача','Введение','Подсказки оригинала','Заключение','Введение в мир','Введение в курс','Образец доказательства до этого места','Начальная цель','Исходный текст','Английская версия','Перевод ожидает проверки','Строка {n}'],
  uk:['Оригінальний урок','Закрити матеріали','Завдання','Вступ','Підказки оригіналу','Підсумок','Вступ до світу','Вступ до курсу','Зразок доведення до цього місця','Початкова ціль','Вихідний текст','Англійська версія','Переклад очікує перевірки','Рядок {n}'],
};

function node(doc, tag, text) {
  const el = doc.createElement(tag);
  if (text) el.textContent = text;
  return el;
}

function safeURL(href) {
  try { const url = new URL(href); return ['https:', 'http:'].includes(url.protocol) ? url.href : null; }
  catch { return null; }
}

// Render the Markdown constructs used by the course. Unrecognized syntax,
// HTML and image tags remain text; opening notes never fetches remote media.
function inline(parent, text) {
  const doc = parent.ownerDocument;
  const tokens = /(`[^`\n]+`|\*\*[^*\n]+\*\*|\*[^*\n]+\*|\[[^\]\n]+\]\(https?:\/\/[^)\s]+\))/g;
  let start = 0;
  for (const match of text.matchAll(tokens)) {
    parent.append(text.slice(start, match.index));
    const token = match[0];
    if (token[0] === '`') parent.append(node(doc,'code',token.slice(1,-1)));
    else if (token.startsWith('**')) parent.append(node(doc,'strong',token.slice(2,-2)));
    else if (token[0] === '*') parent.append(node(doc,'em',token.slice(1,-1)));
    else {
      const mid = token.indexOf('](');
      const url = safeURL(token.slice(mid+2,-1));
      if (url) {
        const a = node(doc,'a',token.slice(1,mid));
        a.href = url; a.target = '_blank'; a.rel = 'noopener noreferrer';
        parent.append(a);
      } else parent.append(token);
    }
    start = match.index + token.length;
  }
  parent.append(text.slice(start));
}

export function renderNotesText(parent, text) {
  const doc = parent.ownerDocument;
  let paragraph = [], code = null, list = null;
  function flush() {
    if (paragraph.length) {
      const p = node(doc,'p');
      inline(p,paragraph.join(' '));
      parent.append(p);
      paragraph = [];
    }
    list = null;
  }
  for (const line of text.split('\n')) {
    if (/^\s*```/.test(line)) {
      if (code) { const pre = node(doc,'pre'); pre.append(node(doc,'code',code.join('\n'))); parent.append(pre); code = null; }
      else { flush(); code = []; }
      continue;
    }
    if (code) { code.push(line); continue; }
    const heading = /^#{1,6}\s+(.+)$/.exec(line);
    const bullet = /^\s*[-*]\s+(.+)$/.exec(line);
    if (heading) { flush(); const h = node(doc,'h4'); inline(h,heading[1]); parent.append(h); }
    else if (bullet) {
      if (!list) { flush(); list = node(doc,'ul'); parent.append(list); }
      const li = node(doc,'li'); inline(li,bullet[1]); list.append(li);
    } else if (!line.trim()) flush();
    else { list = null; paragraph.push(line.trim()); }
  }
  if (code) { const pre = node(doc,'pre'); pre.append(node(doc,'code',code.join('\n'))); parent.append(pre); }
  flush();
}

export function showSourceNotes(level, opener, uiLocale = 'zh') {
  const doc = opener?.ownerDocument ?? document;
  if (doc.querySelector('dialog.course-notes[open]') || !level.originalLesson) return;
  const n = level.originalLesson, t = messages[uiLocale] || messages[courseLanguage(uiLocale)];
  const dialog = node(doc,'dialog'); dialog.className = 'course-notes';
  dialog.setAttribute('aria-label', t[0] + ' · ' + n.title);
  const head = node(doc,'header'), heading = node(doc,'div');
  const caption = node(doc,'p',t[0]), name = node(doc,'h2',n.title);
  name.lang = n.fallbackFields.includes('title') ? 'en' : n.language;
  heading.append(caption,name);
  const close = node(doc,'button','×'); close.type = 'button'; close.setAttribute('aria-label',t[1]);
  function dismiss() {
    if (dialog.open && dialog.close) dialog.close();
    dialog.remove();
    if (opener?.isConnected) {
      const next = opener.closest('[hidden]') ? doc.querySelector('[data-nav-toggle]') : opener;
      next?.focus();
    }
  }
  close.addEventListener('click',dismiss);
  dialog.addEventListener('cancel',event => {event.preventDefault();dismiss();});
  head.append(heading, close);
  const body = node(doc,'div'); body.className = 'course-notes-body';
  function badge(el, field) {
    const label = n.fallbackFields.includes(field) ? t[11] : n.reviewFields.includes(field) ? t[12] : null;
    if (label) { const b = node(doc,'small',label); b.className='course-notes-status'; el.append(' ',b); }
  }
  if (uiLocale !== 'en' && n.language === 'en' && !n.fallbackFields.includes('title')) {
    const b = node(doc,'small',t[11]); b.className = 'course-notes-status'; heading.append(b);
  } else badge(heading,'title');
  function section(field, label, open = false) {
    if (!n[field]) return;
    const panel = node(doc,'details'); panel.open = open;
    const summary = node(doc,'summary',label); badge(summary,field);
    const prose = node(doc,'div'); prose.lang = n.fallbackFields.includes(field) ? 'en' : n.language;
    renderNotesText(prose,n[field]); panel.append(summary,prose); body.append(panel);
  }
  section('description',t[2],true); section('intro',t[3],true);
  if (n.hints.length) {
    const group=node(doc,'details'), summary=node(doc,'summary',t[4] + ' (' + n.hints.length + ')'); group.append(summary);
    for (const [i,hint] of n.hints.entries()) {
      const part=node(doc,'details'), title=node(doc,'summary',t[13].replace('{n}',hint.line) + ' · ' + (hint.after ? t[8] : t[9]));
      badge(title,'hint.'+i); part.append(title);
      if (hint.after) part.append(node(doc,'pre',hint.after));
      const txt=node(doc,'div'); txt.lang=n.fallbackFields.includes('hint.'+i) ? 'en' : n.language;
      renderNotesText(txt,hint.text); part.append(txt); group.append(part);
    }
    body.append(group);
  }
  section('conclusion',t[5]); section('worldIntro',t[6] + ' · ' + n.worldTitle); section('gameIntro',t[7] + ' · ' + n.gameTitle);
  const url = safeURL(n.sourceUrl || level.originalUrl);
  if (url) {const link=node(doc,'a',t[10]+' ↗');link.href=url;link.target='_blank';link.rel='noopener noreferrer';body.append(link);}
  dialog.append(head,body); doc.body.append(dialog);
  if (dialog.showModal) dialog.showModal(); else dialog.setAttribute('open','');
  close.focus();
}
