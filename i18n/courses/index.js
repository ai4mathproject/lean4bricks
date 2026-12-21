export const courseLanguages = ['zh', 'en', 'de', 'fr', 'it', 'ko', 'pt-BR', 'ru', 'uk'];

const guidance = {
  zh:['对照当前目标和可用条件，再决定下一步。','请检查最后一个步骤的条件和目标。','本关已完成。','已完成费马大定理剧情彩蛋。'],
  en:['Compare the goal with the available assumptions, then choose your next step.','Check the last step against the current goal and its assumptions.','Level complete.','You have completed the Fermat story epilogue.'],
  de:['Vergleiche das Ziel mit den verfügbaren Annahmen und wähle den nächsten Schritt.','Prüfe den letzten Schritt anhand des Ziels und der Annahmen.','Level abgeschlossen.','Der Epilog zu Fermats letztem Satz ist abgeschlossen.'],
  fr:['Comparez le but aux hypothèses disponibles pour choisir la prochaine étape.','Vérifiez la dernière étape à la lumière du but et des hypothèses.','Niveau terminé.','Vous avez terminé l’épilogue sur le théorème de Fermat.'],
  it:['Confronta l’obiettivo con le ipotesi disponibili e scegli il passo successivo.','Controlla l’ultimo passo rispetto all’obiettivo e alle ipotesi.','Livello completato.','Hai completato l’epilogo sul teorema di Fermat.'],
  ko:['현재 목표를 주어진 가정과 비교하고 다음 단계를 선택하세요.','마지막 단계가 목표와 가정에 맞는지 확인하세요.','단계를 완료했습니다.','페르마의 마지막 정리 이야기의 에필로그를 완료했습니다.'],
  'pt-BR':['Compare o objetivo com as hipóteses disponíveis e escolha o próximo passo.','Confira o último passo com base no objetivo e nas hipóteses.','Nível concluído.','Você concluiu o epílogo sobre o teorema de Fermat.'],
  ru:['Сравните цель с имеющимися гипотезами и выберите следующий шаг.','Проверьте, соответствует ли последний шаг цели и гипотезам.','Уровень пройден.','Вы завершили сюжетный эпилог о теореме Ферма.'],
  uk:['Порівняйте ціль із наявними гіпотезами та оберіть наступний крок.','Перевірте, чи відповідає останній крок цілі та гіпотезам.','Рівень пройдено.','Ви завершили сюжетний епілог про теорему Ферма.'],
};

export function courseLanguage(tag) {
  const language = String(tag || 'zh').toLowerCase().split(/[-_]/)[0];
  return courseLanguages.find(item => item.toLowerCase().split('-')[0] === language) ?? 'en';
}

const caches = new WeakMap();
async function fetchJSON(url) {
  const response = await fetch(url, {signal:AbortSignal.timeout(7000)});
  if (!response.ok) throw new Error('Course locale: HTTP ' + response.status + ' ' + url.pathname);
  return response.json();
}

export async function loadCourseLocale(tag, readJSON = fetchJSON) {
  const language = courseLanguage(tag);
  if (!caches.has(readJSON)) caches.set(readJSON, new Map());
  const cache = caches.get(readJSON);
  function file(id) {
    if (!cache.has(id)) {
      cache.set(id, Promise.resolve().then(() => readJSON(new URL('./data/' + id + '.json', import.meta.url)))
        .catch(error => { cache.delete(id); throw error; }));
    }
    return cache.get(id);
  }
  const [structure, en, localized] = await Promise.all([file('structure'), file('en'), file(language)]);
  const editorial = {...localized.readings, ...localized.editorial};
  const sourceReview = new Set(localized.review);
  return {language, structure, en:en.text, editorial, sourceTranslations:localized.text, sourceReview,
    translations:{...localized.text, ...editorial}, readings:localized.readings || {},
    review:new Set([...sourceReview].filter(key => !Object.hasOwn(editorial,key)))};
}

// The upstream Hint tactic records goals from a reference proof. Never offer a
// hint solely because it has the right ordinal or belongs to the current level.
export function appliesCourseHint(hint, source = '') {
  if (typeof hint.sourcePrefix !== 'string') return true;
  function clean(text) {
    return String(text).replace(/\r\n?/g,'\n').split('\n').map(line => line.trimEnd()).filter(line => line.trim()).join('\n');
  }
  const cleaned = clean(source);
  return cleaned === clean(hint.sourcePrefix) ||
    (typeof hint.brickPrefix === 'string' && cleaned === clean(hint.brickPrefix));
}

export function excerpt(text, limit = 245) {
  const paragraphs = text.replace(/```[^\n]*[\s\S]*?(?:```|$)/g,'').split(/\n\s*\n/);
  const paragraph = paragraphs.map(p => p.split('\n').filter(s => !/^\s*#{1,6}\s/.test(s)).join(' ').trim())
    .find(p => p && !/^!\[|^<img|^\|/.test(p)) || '';
  const plain = paragraph.replace(/\[([^\]]+)\]\([^)]+\)/g,'$1').replace(/[`$]/g,'')
    .replace(/\*\*([^*]+)\*\*/g,'$1').replace(/\*([^*\s][^*]*)\*/g,'$1').replace(/\s+/g,' ').trim();
  if (plain.length <= limit) return plain;
  const prefix = plain.slice(0, limit);
  const sentences = [...prefix.matchAll(/[.!?。！？](?=\s|$|[\u3000-\u9fff])/g)];
  if (sentences.length && sentences.at(-1).index > 45) return prefix.slice(0, sentences.at(-1).index + 1);
  const at = prefix.lastIndexOf(' ');
  return prefix.slice(0, at > limit * .7 ? at : limit).trimEnd() + '…';
}

export function localizeLevel(level, resources, requestedLanguage = resources?.language ?? 'zh') {
  if (level.courseText) {
    const courseLocale = Object.hasOwn(level.courseText, requestedLanguage) ? requestedLanguage : 'en';
    return {...level, ...level.courseText[courseLocale], courseLocale, requestedCourseLocale:requestedLanguage,
      courseFallback:courseLocale !== requestedLanguage};
  }
  if (!resources) return {...level, courseLocale:'zh'};
  const {structure, language:requested, en, translations, review, editorial = {}} = resources;
  const originalText = resources.sourceTranslations ?? translations;
  const originalReview = resources.sourceReview ?? review;
  const lesson = structure.levels[level.id];
  if (!lesson) {
    if (!level.editions) return level;
    const base = level.authoredCourse.language;
    const lang = requested === base || level.editions[requested] ? requested : level.editions.en ? 'en' : base;
    const world = level.authoredCourse.worlds.find(w => w.id === level.worldId)?.editions?.[lang];
    return {...level, ...level.editions[lang], courseLocale:lang, requestedCourseLocale:requested,
      courseFallback:lang !== requested,
      ...(world ? {worldTitle:world.title, worldDescription:world.description, worldDescriptionLang:lang} : {})};
  }
  const world = structure.worlds[lesson.world], game = structure.games[world.game];
  const originalLanguage = world.game === 'logic' ? 'en' : requested;
  const language = requested === 'zh' ? 'zh' : originalLanguage;
  const notes = {language:originalLanguage, requestedLanguage:requested, sourceUrl:level.originalUrl,
    fallbackFields:[], reviewFields:[], hints:[]};
  const revised = {};
  function read(name, key) {
    if (!key) return '';
    if (Object.hasOwn(editorial,key)) revised[name] = editorial[key];
    if (!originalText[key] && requested !== 'en') notes.fallbackFields.push(name);
    else if (originalReview.has(key)) notes.reviewFields.push(name);
    return originalText[key] || en[key] || '';
  }
  for (const field of ['title','intro','description','conclusion']) notes[field] = read(field, lesson[field]);
  notes.worldTitle = read('worldTitle', world.title);
  notes.worldIntro = read('worldIntro', world.intro);
  notes.gameTitle = read('gameTitle', game.title);
  notes.gameIntro = read('gameIntro', game.intro);
  notes.readingIntro = !originalText[lesson.intro] && resources.readings?.[lesson.intro] || '';
  // These pinned world texts end with a standalone Start-button prompt.
  // The level is already open. Keep the complete passage in the source notes.
  if (/\n\s*\n(?:Let's learn some basic tactics\. )?Click on "Start" (?:below\s+to begin your quest|to proceed)\.$/.test(en[world.intro] || '')) {
    const paragraphs = notes.worldIntro.split(/\n\s*\n/);
    if (paragraphs.length > 1 && /["“„«](?:Start|开始|Commencer|Via|시작하기|Começar|Начать|Почати)["”“»]/u.test(paragraphs.at(-1))) {
      notes.readingWorldIntro = paragraphs.slice(0,-1).join('\n\n');
    }
  }
  notes.firstInWorld = Object.keys(structure.levels).find(id => structure.levels[id].world === lesson.world) === level.id;
  notes.firstInCourse = notes.firstInWorld && Object.keys(structure.worlds).find(id => structure.worlds[id].game === world.game) === lesson.world;
  // The source notes retain the navigation of the upstream game. Flag affected
  // passages in the reading panel so players can find the equivalent controls.
  notes.legacyControls = ['intro','worldIntro','gameIntro'].filter(field => {
    const key = {intro:lesson.intro, worldIntro:world.intro, gameIntro:game.intro}[field];
    return /\b(?:click|typewriter|raw code|hit "(?:Execute|Enter)"|(?:under|in) (?:the |your )?["*]?Theorems)\b/i.test(en[key] || '');
  });
  notes.hints = lesson.hints.map((hint,i) => ({...hint, text:read('hint.' + i, hint.key)}));
  const editedFields = Object.keys(revised);
  let edition = notes;
  if (editedFields.length) {
    edition = {...notes, ...Object.fromEntries(Object.entries(revised).filter(([field]) => !field.startsWith('hint.'))),
      editedFields, fallbackFields:notes.fallbackFields.filter(field => !Object.hasOwn(revised,field)),
      reviewFields:notes.reviewFields.filter(field => !Object.hasOwn(revised,field)),
      legacyControls:notes.legacyControls.filter(field => !Object.hasOwn(revised,field)),
      hints:notes.hints.map((hint,i) => ({...hint, text:revised['hint.' + i] ?? hint.text}))};
    if (revised.intro) edition.readingIntro = revised.intro;
    if (revised.worldIntro) edition.readingWorldIntro = revised.worldIntro;
  }
  const meta = {
    originalLesson:notes, readingLesson:edition, requestedCourseLocale:requested, courseLocale:language, courseFallback:language !== requested,
    courseTitle:language === 'zh' ? (world.game === 'logic' ? '逻辑基础' : '自然数游戏') : notes.gameTitle,
    worldTitle:language === 'zh' ? level.world.split(' · ').at(-1) : notes.worldTitle,
    courseFallbackFields:[], courseReviewFields:[],
  };
  const fields = ['intro','description'].filter(field => notes[field]);
  const introField = fields.find(field => !notes.fallbackFields.includes(field)) || fields[0];
  const text = guidance[language];
  const reference = level.fixtures?.valid?.[0] || '';
  const hints = (level.teachingIntro ? [] : edition.hints).filter(h => !/(^|\n)\s*(?:·\s*)?Branch\b/.test(h.after)).map(h => {
    // The brick reference spells the focused natural-number cases as a flat
    // sequence. Allow that spelling only when it is also an actual prefix of
    // this exact level's verified brick solution.
    const flat = h.after.split('\n').map(line => line.trim().replace(/^·\s*/, '')).filter(Boolean).join('\n');
    const isBrickPrefix = flat && (reference === flat || reference.startsWith(flat + '\n'));
    return { text:h.text, anchor:'stage', trigger:'help', kind:'text', sourcePrefix:h.after,
      obsoleteControl:['tutorial-1.hint.1', 'tutorial-2.hint.2', 'algorithm-6.hint.3'].includes(h.key),
      ...(isBrickPrefix ? {brickPrefix:flat} : {}),
      lang:translations[h.key] ? requested : 'en', needsReview:review.has(h.key) };
  });
  if (language === 'zh') return {...level, ...meta, sourceHints:hints};
  hints.push({text:text[0], anchor:'stage', trigger:'help', kind:'text'});
  const first = level.fixtures?.valid?.[0]?.split('\n')[0];
  if (first && !hints.some(h => h.sourcePrefix === '' && h.text.includes(first))) {
    hints.push({text:first, anchor:'toolbox', trigger:'help', kind:'example', sourcePrefix:''});
  }
  hints.push({text:text[1], anchor:'workspace', trigger:'error', kind:'text'});
  for (const [field, from] of [['title','title'],['worldTitle','worldTitle'],['intro',introField],['conclusion','conclusion']]) {
    if (notes.fallbackFields.includes(from)) meta.courseFallbackFields.push(field);
    if (notes.reviewFields.includes(from)) meta.courseReviewFields.push(field);
  }
  const conclusion = excerpt(notes.conclusion);
  return {...level, ...meta, title:notes.title || level.title, intro:excerpt(notes[introField] || ''),
    genericConclusion:!level.storyAxiom && (!conclusion || conclusion === text[2]),
    conclusion:level.storyAxiom ? text[3] : (conclusion || text[2]), hints};
}
