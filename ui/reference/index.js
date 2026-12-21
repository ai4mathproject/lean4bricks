import { theoremBinders } from '../theorem-binders.js';
import { entryMeaning } from './course-library.js';
import { originLink } from './links.js';
import { activeLocale } from '../../i18n/ui.js';
import { loadCourseLocale } from '../../i18n/courses/index.js';
import { renderNotesText } from '../../i18n/courses/notes.js';
import { facts, inventory } from './catalog.js';
import { definitionsByLevel, types } from './definition-inventory.js';
import { definitionSpecs } from './definitions.js';
import { codeExamples, tacticsFor } from './tactics.js';

const definitions = new Map(definitionSpecs.map(def => [def.id, def]));
export const definitionLabels = {
  zh:['定义','本关还没有可用的定义。'], en:['Definitions','No course definitions have been introduced here yet.'],
  de:['Definitionen','Hier wurden noch keine Kursdefinitionen eingeführt.'],
  fr:['Définitions','Aucune définition du cours n’a encore été introduite ici.'],
  it:['Definizioni','Qui non sono ancora state introdotte definizioni del corso.'],
  ko:['정의','이 단계에서는 아직 강좌의 정의를 소개하지 않았습니다.'],
  'pt-BR':['Definições','Nenhuma definição do curso foi apresentada aqui ainda.'],
  ru:['Определения','На этом уровне определения курса ещё не введены.'],
  uk:['Означення','На цьому рівні означення курсу ще не введено.'],
  es:['Definiciones','Aún no se han introducido definiciones del curso en este nivel.'],
};

export const chrome = {
  zh:['本关参考','当前条件','课程定理','策略','代码示例','首次介绍','原作说明','查找定理','本关还没有可用的定理。','当前没有局部假设。','关闭参考','英文原文','待校对'],
  en:['Level reference','Local context','Course theorems','Tactics','Code examples','Introduced in','Original notes','Filter theorems','No previously introduced course theorems are available here.','There are no local assumptions here yet.','Close reference','English source','Awaiting review'],
  de:['Levelreferenz','Lokaler Kontext','Kurssätze','Taktiken','Codebeispiele','Eingeführt in','Originaldokumentation','Sätze suchen','Hier sind noch keine zuvor eingeführten Kurssätze verfügbar.','Es gibt noch keine lokalen Annahmen.','Referenz schließen','Englischer Ausgangstext','Noch ungeprüft'],
  fr:['Référence du niveau','Contexte local','Théorèmes du cours','Tactiques','Exemples de code','Introduit dans','Notes originales','Filtrer les théorèmes','Aucun théorème du cours déjà introduit ici.','Aucune hypothèse locale pour le moment.','Fermer la référence','Source anglaise','À relire'],
  it:['Riferimenti del livello','Contesto locale','Teoremi del corso','Tattiche','Esempi di codice','Introdotto in','Note originali','Cerca teoremi','Nessun teorema del corso già introdotto è disponibile qui.','Non ci sono ancora ipotesi locali.','Chiudi','Originale inglese','Da verificare'],
  ko:['단계 참고 자료','지역 문맥','강좌 정리','전략','코드 예시','처음 등장하는 단계','원본 설명','정리 검색','이 단계에서 앞서 배운 정리가 없습니다.','아직 지역 가정이 없습니다.','참고 자료 닫기','영어 원문','검토 필요'],
  'pt-BR':['Referência do nível','Contexto local','Teoremas do curso','Táticas','Exemplos de código','Introduzido em','Notas originais','Filtrar teoremas','Nenhum teorema já introduzido está disponível neste nível.','Ainda não há hipóteses locais.','Fechar referência','Original em inglês','Aguardando revisão'],
  ru:['Справка по уровню','Локальный контекст','Теоремы курса','Тактики','Примеры кода','Впервые на уровне','Исходные заметки','Поиск теорем','Здесь ещё нет введённых теорем курса.','Локальных гипотез пока нет.','Закрыть справку','Английский оригинал','Ожидает проверки'],
  uk:['Довідка рівня','Локальний контекст','Теореми курсу','Тактики','Приклади коду','Вперше на рівні','Оригінальні пояснення','Пошук теорем','На цьому рівні ще немає вивчених теорем курсу.','Локальних гіпотез поки немає.','Закрити довідку','Англійський оригінал','Очікує перевірки'],
  es:['Referencia del nivel','Contexto local','Teoremas del curso','Tácticas','Ejemplos de código','Introducido en','Notas originales','Buscar teoremas','Aún no hay teoremas del curso disponibles aquí.','Todavía no hay hipótesis locales.','Cerrar referencia','Original en inglés','Pendiente de revisión'],
};

// Course context sometimes also describes global facts. Parse the theorem
// binders for the initial context, and prefer live local declarations after a step.
export function levelReference(level, levels, goal, lang='en', resources) {
  const game = level.courseLibrary?.id || level.gameId || 'nng';
  const page = level.referencePage;
  return {
    context: Array.isArray(goal?.context) ? goal.context : theoremBinders(level.theoremHeader),
    theorems:page ? page.theorems.map(entry => ({...entry,...entryMeaning(entry,lang)})) : level.priorTheorems ?? (inventory[level.id] || []).map(i=>facts[i]),
    definitions:page ? page.definitions.map(entry => ({...entry,label:entry.label || entry.name,...entryMeaning(entry,lang)})) : (lang==='zh' && level.guide) ? level.guide.definitions : level.definitionsEn ?? (definitionsByLevel[level.id] || []).map(i=>{
      const {id,signature,origin}=types[i], def=definitions.get(id);
      return { id, label:def.label, signature, origin:origin || def.origins[game], doc:def.docs?.[game],
        source:def.source, example:def.example, revisit:def.revisit,
        description:lang==='zh' ? def.zh : def.en };
    }),
    tactics:tacticsFor(level,lang,levels,resources?.structure?.references?.[game]?.tactics),
    examples:level.courseLibrary ? level.courseLibrary.examples.map(ex => ({...ex,caption:ex.title[lang] || ex.title.en || Object.values(ex.title)[0] || ex.kind})) : level.guidedPractice ? [] : codeExamples,
  };
}

export async function showLevelReference({level, levels, goal, opener, follow}) {
  const doc = opener?.ownerDocument ?? document;
  if (doc.querySelector('.level-reference[open]')) return;
  const lang = activeLocale(), labels = chrome[lang] || chrome.en;
  const zh = lang === 'zh', game = level.courseLibrary?.id || level.gameId || 'nng';
  const defLabels = definitionLabels[lang] || definitionLabels.en;
  const byId = new Map(levels.map(l=>[l.id,l]));
  function el(tag, text, cls) {
    const n = doc.createElement(tag);
    if (text) n.textContent = text;
    if (cls) n.className = cls;
    return n;
  }
  const dialog=el('dialog',null,'level-reference');
  dialog.setAttribute('aria-label',labels[0]+' · '+level.title);
  const head=el('header'), caption=el('div'), close=el('button','×');
  caption.append(el('p',level.title),el('h2',labels[0])); close.type='button';
  close.setAttribute('aria-label',labels[10]); head.append(caption,close);
  const nav=el('nav'), body=el('section',null,'reference-body');
  nav.setAttribute('aria-label',labels[0]);
  let resources, active='tactics';
  function origin(container, id, kind, name) {
    const target = byId.get(id);
    if (target) container.append(originLink(doc,target,kind,name,level,follow && (ref => {
      dismiss();
      return follow(ref);
    })));
  }
  function documentFor(container,kind,name) {
    if (!resources) {
      container.dataset.pendingRuleKind=kind;
      container.dataset.pendingRuleName=name;
      return;
    }
    const key=resources.structure?.references?.[game]?.[kind]?.[name]?.key;
    if (!key) return;
    const text=resources.translations[key] || resources.en[key];
    if (!text) return;
    const part=el('details'), translated=Boolean(resources.translations[key]);
    const suffix = resources.review.has(key) ? labels[12] : (!translated && resources.language !== 'en' ? labels[11] : '');
    const heading = resources.editorial?.[key] && lang === 'zh' ? '详细说明（中文修订）' : labels[6];
    part.append(el('summary',heading+(suffix?' · '+suffix:'')));
    const prose=el('div'); prose.lang=translated ? resources.language : 'en';
    // Long reference docs are rendered only when the student opens one.
    part.addEventListener('toggle',()=>{if(part.open&&!prose.hasChildNodes())renderNotesText(prose,text);});
    part.append(prose); container.append(part);
  }
  const tabs = new Map();
  function render() {
    const model=levelReference(level,levels,goal,lang,resources);
    for(const [key,b] of tabs) b.setAttribute('aria-pressed',String(key===active));
    body.replaceChildren();body.scrollTop=0;
    if (active==='context') {
      if (!model.context.length) body.append(el('p',labels[9]));
      for(const item of model.context) body.append(el('pre',item));
    } else if (active==='theorems') {
      if (!model.theorems.length) {body.append(el('p',labels[8]));return;}
      const input=el('input'), list=el('div');input.type='search';input.placeholder=labels[7];input.setAttribute('aria-label',labels[7]);
      body.append(input,list);
      const rows=model.theorems.map(fact=>{
        const row=el('article');row.append(el('h3',fact.name),el('pre',fact.declaration || fact.signature));
        if (fact.description) {
          const explanation = el('p',fact.description);
          if (fact.descriptionLang) explanation.lang = fact.descriptionLang;
          row.append(explanation);
        }
        origin(row,fact.origin,'theorems',fact.name);documentFor(row,'theorems',fact.name);list.append(row);return row;
      });
      input.addEventListener('input',()=>rows.forEach((row,i)=>{row.hidden=!model.theorems[i].signature.toLowerCase().includes(input.value.trim().toLowerCase());}));
    } else if (active==='definitions') {
      for (const def of model.definitions) {
        const row=el('article'), explanation=el('p',def.description);
        explanation.lang=zh?'zh':'en';
        row.append(el('h3',def.label),el('pre',def.signature),explanation);
        origin(row,def.origin,'definitions',def.id);
        if(def.doc) documentFor(row,'definitions',def.doc);
        body.append(row);
      }
      if (level.librarySource) {
        const library = el('article');
        library.append(el('h3', zh ? '本关的 Lean 定义与引理' : 'Lean definitions and lemmas for this level'),
          el('pre', level.librarySource));
        body.append(library);
      } else if (!model.definitions.length) body.append(el('p',defLabels[1]));
    } else if (active==='tactics') {
      for(const tactic of model.tactics){
        const row=el('article');row.append(el('h3',tactic.name));
        const explanation=el('p',tactic.description);explanation.lang=zh?'zh':'en';
        row.append(explanation,el('pre',tactic.example));origin(row,tactic.origin,'tactics',tactic.name);
        documentFor(row,'tactics',tactic.name);body.append(row);
      }
    } else {
      for(const kind of new Set(model.examples.map(example => example.kind))) {
        const group=el('article');group.append(el('h3',kind));
        const text=kind==='calc' ?
          (zh?'用 calc 可以逐步推导。每一行写出下一步的式子和理由，_ 代表上一行右边的式子。':'A calc chain gives a new right-hand side and evidence for each link. The underscore uses the previous right-hand side.') :
          (zh?'在逐行代码和整块代码模式中，可以用 grind 从已有假设自动推理。例如，若已知 a = b 和 b = c，可以让它尝试证明 a = c。':'Use grind in either code editor for automated reasoning from the available facts, for example on equalities. If it does not close the goal, continue with explicit proof steps.');
        if (kind === 'calc' || kind === 'grind') {
          const description=el('p',text);description.lang=zh?'zh':'en';group.append(description);
        }
        for (const example of model.examples.filter(x=>x.kind===kind)) {
          const part=el('details'), label=el('summary',example.caption || (zh?example.zh:example.en));
          part.open=kind==='grind' || example===model.examples[0];
          part.append(label,el('pre',example.header+'\n'+example.body.split('\n').map(s=>'  '+s).join('\n')));
          group.append(part);
        }
        body.append(group);
      }
    }
  }
  for (const [key,label] of [['context',labels[1]],['theorems',labels[2]],['definitions',defLabels[0]],['tactics',labels[3]],['examples',labels[4]]]) {
    if (key === 'examples' && level.courseLibrary && !level.courseLibrary.examples.length) continue;
    const button=el('button',label);button.type='button';button.dataset.referenceSection=key;
    button.addEventListener('click',()=>{active=key;render();});
    tabs.set(key,button);nav.append(button);
  }
  function dismiss() {
    if(dialog.open && dialog.close)dialog.close(); dialog.remove();
    if(opener?.isConnected)(opener.closest('[hidden]')? doc.querySelector('[data-nav-toggle]'):opener)?.focus();
  }
  close.addEventListener('click',dismiss); dialog.addEventListener('cancel',e=>{e.preventDefault();dismiss();});
  // The inspected signatures are local; attach fetched documentation to
  // existing rows so changing tabs or typing in the filter keeps its focus.
  dialog.append(head,nav,body); doc.body.append(dialog);
  if(dialog.showModal)dialog.showModal();else dialog.setAttribute('open','');
  close.focus();render();
  if (level.courseText) return;
  try {
    resources=await loadCourseLocale(level.requestedCourseLocale || lang);
    if(dialog.isConnected) for(const row of body.querySelectorAll('[data-pending-rule-name]')) {
      const {pendingRuleKind:kind,pendingRuleName:name}=row.dataset;
      delete row.dataset.pendingRuleName;
      delete row.dataset.pendingRuleKind;
      documentFor(row,kind,name);
    }
  } catch { /* The inspected signatures and local fallback descriptions remain available offline. */ }
}
