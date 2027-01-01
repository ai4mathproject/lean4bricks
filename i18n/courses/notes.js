import { courseLanguage } from './index.js';
import {foundationsReading} from './foundations.js';
import {inductionReading} from './induction.js';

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

// The course uses elementary TeX notation in prose. Keep ordinary Lean code
// literal and format only the material explicitly delimited as mathematics.
function formula(parent, source) {
  const doc = parent.ownerDocument;
  const symbols = {times:'×', implies:'⇒', geq:'≥', leq:'≤', le:'≤', neq:'≠', ne:'≠',
    ldots:'…', forall:'∀', lor:'∨', or:'∨', in:'∈'};
  const text = source.replace(/\\operatorname\s*\{([^{}]+)\}/g,'$1')
    .replace(/\\mathbb\{([NZQR])\}/g,(_, c) => ({N:'ℕ',Z:'ℤ',Q:'ℚ',R:'ℝ'})[c])
    .replace(/\\not\s*=/g,'≠').replace(/\\([A-Za-z]+)/g,(raw, name) => symbols[name] ?? raw)
    .replace(/\\ /g,' ').trim();
  let start = 0;
  for (const match of text.matchAll(/\^\s*(?:\{([^{}]+)\}|([A-Za-z0-9]))/gu)) {
    parent.append(text.slice(start,match.index), node(doc,'sup',match[1] || match[2]));
    start = match.index + match[0].length;
  }
  parent.append(text.slice(start));
}

// Render the Markdown constructs used by the course. Unrecognized syntax,
// HTML and image tags remain text; opening notes never fetches remote media.
function inline(parent, text) {
  const doc = parent.ownerDocument;
  // Asterisks between factors, as in "2 * y" or "x*y=z*w", are operators.
  const tokens = /(`[^`\n]+`|\$\$[^$]+?\$\$|\$[^$\n]+\$|\*\*(?:`[^`\n]+`|[^*`\n])+\*\*|(?<![A-Za-z0-9_*])\*(?![\s*])[^*\n]+?(?<!\s)\*(?![A-Za-z0-9_*])|\[[^\]\n]+\]\(https?:\/\/[^)\s]+\))/g;
  let start = 0;
  for (const match of text.matchAll(tokens)) {
    parent.append(text.slice(start, match.index));
    const token = match[0];
    if (token[0] === '`') parent.append(node(doc,'code',token.slice(1,-1)));
    else if (token[0] === '$') {
      const display = token.startsWith('$$'), size = display ? 2 : 1;
      const math = node(doc,'span'); math.className = display ? 'lesson-math display' : 'lesson-math';
      formula(math,token.slice(size,-size)); parent.append(math);
    }
    else if (token[0] === '*') {
      const strong = token.startsWith('**'), size = strong ? 2 : 1;
      const emphasis = node(doc,strong ? 'strong' : 'em');
      inline(emphasis,token.slice(size,-size)); parent.append(emphasis);
    }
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

const currentControls = {
  zh:'原文沿用原版游戏的按钮名称。在这里，关卡打开后就能开始，编辑后会自动检查。工作区可切换证明策略、逐行代码和整块代码，本关的策略、定理和定义可直接查阅。',
  en:'The text uses the original game’s control names. This level starts when opened and checks edits automatically. Use the workspace tabs for blocks, line-by-line or full code, and the level’s lists for tactics, theorems and definitions.',
  de:'Der Text nennt die Bedienelemente des Originalspiels. Hier startet das Level direkt und Änderungen werden automatisch geprüft. Im Arbeitsbereich wechselst du zwischen Blöcken, einzelnen Zeilen und vollständigem Code. Taktiken, Sätze und Definitionen findest du in den Listen des Levels.',
  es:'El texto usa los controles del juego original. Aquí el nivel empieza al abrirse y se comprueba al editar. En el área de trabajo puedes alternar entre bloques, líneas y código completo. El nivel incluye listas de tácticas, teoremas y definiciones.',
  fr:'Le texte reprend les commandes du jeu d’origine. Ici, le niveau commence dès son ouverture et chaque modification est vérifiée automatiquement. L’espace de travail propose les blocs, le code ligne par ligne et le code complet. Les listes du niveau présentent les tactiques, théorèmes et définitions.',
  it:'Il testo usa i comandi del gioco originale. Qui il livello inizia quando lo apri e le modifiche vengono verificate automaticamente. Nell’area di lavoro puoi scegliere blocchi, singole righe o codice completo. Le liste del livello riportano tattiche, teoremi e definizioni.',
  ko:'원문에는 이전 게임의 조작법이 나옵니다. 여기서는 단계를 열면 바로 시작하고 편집한 내용은 자동으로 검사됩니다. 작업 공간에서 블록, 한 줄씩 입력, 전체 코드 중 하나를 선택하세요. 이 단계의 목록에서 전술, 정리, 정의를 볼 수 있습니다.',
  'pt-BR':'O texto usa os controles do jogo original. Aqui a fase começa ao abrir e as alterações são verificadas automaticamente. Na área de trabalho, escolha blocos, linhas ou código completo. As listas da fase contêm táticas, teoremas e definições.',
  ru:'В тексте упоминаются элементы интерфейса оригинальной игры. Здесь уровень начинается при открытии, а изменения проверяются автоматически. В рабочей области можно выбрать блоки, построчный ввод или полный код. Тактики, теоремы и определения доступны в списках уровня.',
  uk:'У тексті згадано елементи керування оригінальної гри. Тут рівень починається одразу, а зміни перевіряються автоматично. У робочій області можна вибрати блоки, порядкове введення чи повний код. Тактики, теореми й означення доступні в списках рівня.',
};
const rendered = new WeakMap();

// Keep the same reading DOM when proof feedback updates on the same level.
export function renderLessonReading(host, level, uiLocale) {
  const previous = rendered.get(host);
  if (previous?.level === level && previous.locale === uiLocale) return !host.hidden;
  rendered.set(host,{level,locale:uiLocale});
  host.replaceChildren();
  const n = level.readingLesson || level.originalLesson;
  let passages;
  if (level.authoredCourse) {
    const readings = level.readings || [];
    const language = readings.some(passage => passage.lang === uiLocale) ? uiLocale : 'en';
    passages = readings.filter(passage => passage.lang === language);
  } else {
    passages = [foundationsReading(level,uiLocale), inductionReading(level,uiLocale)].filter(Boolean);
  }
  const usable = n && (n.intro || n.readingIntro || n.description);
  // Chinese logic exercises have their own authored introductions.
  const showOriginal = !level.sourceNotesOnly && usable && !(uiLocale === 'zh' && n.language === 'en' && !n.readingIntro);
  host.hidden = !showOriginal && !passages.length;
  if (host.hidden) return false;
  const doc = host.ownerDocument, t = messages[uiLocale] || messages.en;
  const main = node(doc,'section'); main.className = 'lesson-reading';
  main.append(node(doc,'h2',t[3]));
  const body = node(doc,'div'); body.className = 'lesson-reading-body';
  function section(container, field) {
    const adapted = field === 'intro' && (level.teachingIntro?.[level.courseLocale] || n.readingIntro);
    const trimmedWorld = field === 'worldIntro' && n.readingWorldIntro;
    const value = adapted || trimmedWorld || n[field];
    if (!value) return;
    const pane = node(doc,'div');
    if (field === 'description') pane.setAttribute('data-lesson-statement','');
    const fallback = !adapted && (n.fallbackFields.includes(field) || (n.language === 'en' && uiLocale !== 'en'));
    pane.lang = fallback ? 'en' : n.language;
    if (fallback) container.append(node(doc,'small',t[11]));
    if (!adapted && !trimmedWorld && n.legacyControls?.includes(field)) {
      const note = node(doc,'aside',currentControls[uiLocale] || currentControls.en);
      note.className = 'lesson-reading-controls'; container.append(note);
    }
    renderNotesText(pane,value); container.append(pane);
  }
  for (const passage of passages) {
    const pane = node(doc,'section'); pane.lang = passage.lang;
    pane.className = 'lesson-concept';
    if (passage.definition) pane.setAttribute('data-teaches-definition', passage.definition);
    if (passage.lang === 'en' && uiLocale !== 'en') pane.append(node(doc,'small',t[11]));
    pane.append(node(doc,'h3',passage.title));
    renderNotesText(pane,passage.body); body.append(pane);
  }
  if (showOriginal) {
    section(body,'intro');
    if (n.description && n.description !== n.intro) section(body,'description');
  } else if (level.intro) body.append(node(doc,'p',level.intro));
  function context(field, label) {
    if (!n[field]) return;
    const extra = node(doc,'section');
    extra.append(node(doc,'h3', label)); section(extra,field); body.append(extra);
  }
  if (showOriginal && n.firstInWorld) context('worldIntro',t[6] + ' · ' + n.worldTitle);
  if (showOriginal && n.firstInCourse) context('gameIntro',t[7] + ' · ' + n.gameTitle);
  main.append(body); host.append(main);
  return true;
}

export function showSourceNotes(level, opener, uiLocale = 'zh', showUpstream = false) {
  const doc = opener?.ownerDocument ?? document;
  if (doc.querySelector('dialog.course-notes[open]') || !level.originalLesson) return;
  const hasEdition = Boolean(level.readingLesson?.editedFields?.length);
  const n = hasEdition && !showUpstream ? level.readingLesson : level.originalLesson;
  const t = messages[uiLocale] || messages[courseLanguage(uiLocale)];
  const dialog = node(doc,'dialog'); dialog.className = 'course-notes';
  dialog.setAttribute('aria-label', t[0] + ' · ' + n.title);
  const head = node(doc,'header'), heading = node(doc,'div');
  const caption = node(doc,'p',hasEdition ? (showUpstream ? '上游原译' : '本课程中文讲义') : t[0]), name = node(doc,'h2',n.title);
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
  if (hasEdition) {
    const compare = node(doc,'button',showUpstream ? '回到本课程中文讲义' : '对照上游原译');
    compare.type = 'button';
    compare.addEventListener('click',() => {
      dialog.remove();
      showSourceNotes(level,opener,uiLocale,!showUpstream);
    });
    body.append(compare);
  }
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
