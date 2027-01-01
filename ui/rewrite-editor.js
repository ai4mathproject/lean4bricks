import {resolveChoice} from './scoped-terms.js';
import {msg} from '../i18n/ui.js';
import {atLocation, bindings, rewriteScope} from './rewrite-scope.js';
import {createRuleFilter} from './rule-filter.js';
import {builtInStep, rewriteStep} from './model.js';
import {atOccurrence, occurrenceOf, rewriteOptionLabel, rewriteProbeRule, rewriteRules} from './rewrite-direction.js';

let sequence = 0;

function withTerm(text, term) {
  const parsed = rewriteRules(text);
  if (parsed?.rules.length !== 1) return null;
  return text.slice(0,text.indexOf('[')) + '[' + (parsed.rules[0].reverse ? '← ' : '') + term + ']'
    + (parsed.location ? ' at ' + parsed.location : '');
}

function changeNumber(text, n) { return occurrenceOf(text) && n ? atOccurrence(text,n) : text; }

function observedComparison(before, after, location) {
  if (!before?.length || !after) return null;
  if (location && location !== '⊢') {
    const local = g => g?.context?.find(line => line.slice(0,line.indexOf(' : ')).split(/\s+/u).includes(location))?.split(' : ').slice(1).join(' : ');
    if (before.slice(1).some(goal => goal.id === after[0]?.id)) return null;
    const original = local(before[0]), result = local(after[0]);
    return original && result ? [original,result] : null;
  }
  const closed = !after.length || before.slice(1).some(goal => goal.id === after[0].id);
  return [before[0].target, closed ? msg('该目标已完成','Goal closed') : after[0].target];
}

// The rule selector owns the term. Only an indexed rewrite owns an occurrence.
// All menu values are actual commands, independent of their translated captions.
export function createRewriteEditor(doc, {level, block, presets, initial, difficulty, lookup, palette=false,
  manual, onChange, onReady, onToggle, expanded=false, checkRules}) {
  const el = (tag, cls) => {const n=doc.createElement(tag); if (cls) n.className=cls; return n;};
  const header = el('span','rewrite-controls');
  const rule = el('select','argument rewrite-rule-select');
  rule.setAttribute('aria-label',msg('改写规则','Rewrite rule'));
  const position = el('select','rewrite-position');
  const number = el('input','rewrite-number');
  number.type='number'; number.min='1'; number.step='1';
  for (const input of [position,number]) input.setAttribute('aria-label',msg('第几处','Occurrence'));
  const toggle = el('button','rewrite-disclosure');
  toggle.type='button'; toggle.setAttribute('aria-label',msg('改写前后','Before and after'));
  toggle.title=toggle.getAttribute('aria-label');
  const panel = el('div','rewrite-comparison');
  panel.id='rewrite-comparison-'+(++sequence); toggle.setAttribute('aria-controls',panel.id);
  const status = el('small','rewrite-status'); status.setAttribute('role','status');
  const more = el('button','rewrite-more'); more.type='button';
  const below = el('div','rewrite-extra'); below.append(status,more,panel);

  const authored = (presets.length ? presets.map(opt=>builtInStep(block,opt.value,opt.free)) : [builtInStep(block)]).filter(Boolean);
  const scoped = block.selectLocation;
  const location = scoped && el('select','rewrite-location');
  const filter = scoped && checkRules && createRuleFilter(checkRules,paint);
  let destination = rewriteRules(initial?.text || '')?.location || '⊢';
  let bases = authored;
  let contextKey;
  const hard = difficulty === 'hard';
  const indexed = /^(?:nth_rw|nth_rewrite)\b/u.test(block.code) || !!occurrenceOf(initial?.text || bases[0]?.text || '');
  // Ordinary Easy and Hard rewrites share the full menu. A match preview
  // must neither select a rule nor silently substitute its inferred operands.
  const chooseRule=!indexed && block.code.includes('{arg}') && (hard || difficulty==='easy');
  const easy=difficulty==='easy' && !chooseRule;
  header.append(rule);
  if (indexed && hard) {
    const label=el('label','rewrite-number-field');
    const symbol=el('span'); symbol.setAttribute('aria-hidden','true'); symbol.textContent='#';
    label.append(symbol,number);header.append(label);
  } else if (indexed) header.append(position);
  if (location) {
    const field = el('label','rewrite-destination');
    const caption = el('span');
    caption.textContent=msg('作用于','At');
    location.setAttribute('aria-label',msg('改写对象','Rewrite at'));
    field.append(caption,location);
    header.append(field);
  }
  header.append(toggle);
  const legacy = indexed && !/^(?:nth_rw|nth_rewrite)\b/u.test(block.code) && !occurrenceOf(bases[0]?.text || '');
  let selected = initial || (scoped || chooseRule ? null : bases[0]), spec, generation=0, dead=false, asked=false;
  let current, currentMatch;
  const pages = new Map(), inFlight = new Set(), failed = new Map(), checkedPositions = new Set();
  const labels = new Map();
  function stage(command) {
    if (legacy && !occurrenceOf(command)) {
      const n = occurrenceOf(selected.text);
      return command.replace(/^(?:rw|rewrite)\s*/u, 'rewrite (occs := .pos ['+n+']) ');
    }
    return changeNumber(command, occurrenceOf(selected?.text));
  }
  function baseRule(text) { return rewriteProbeRule(text); }
  function values(source) { return pages.get(baseRule(source))?.matches || []; }
  function options(control, items, value) {
    const key=JSON.stringify(items);
    if (labels.get(control)!==key) {
      labels.set(control,key);
      control.replaceChildren(...items.map(([v,label])=>{
        const option=el('option'); option.value=v; option.textContent=label; return option;
      }));
    }
    control.value=value || '';
  }
  function updateScope() {
    const context = spec.context ?? spec.before?.[0]?.context ?? [];
    const presets=authored.map(step=>step.text);
    if (block.scopedChoices?.length) {
      const locals=bindings(context);
      for(const choice of block.scopedChoices) {
        const value=resolveChoice(choice,locals);
        if(value) presets.push(block.code.replace('{arg}',()=>value));
      }
    }
    const {locations,rules} = rewriteScope(level,context,presets);
    // Preserve a saved row even while Lean is loading its preceding context.
    // A new palette selection, however, must never refer to a vanished name.
    if (destination!=='⊢' && !locations.has(destination)) {
      if (!palette) locations.set(destination,'');
      else if (spec.state==='ready') destination='⊢';
    }
    if (palette && selected && spec.state==='ready' && !rules.includes(atLocation(selected.text))) {
      selected=null;
    }
    const targets = [['⊢',msg('目标','Goal')], ...[...locations.keys()].map(name=>[name,name])];
    options(location,targets,destination);
    location.title=locations.get(destination) || msg('当前目标','Current goal');
    bases=rules.map(source=>rewriteStep(block,atLocation(source,destination))).filter(Boolean);
    if (selected) selected=rewriteStep(block,atLocation(selected.text,destination));
    filter?.update(level,spec.prefix,bases.map(s=>s.text),spec.state);
  }
  function paint() {
    if (!spec || dead) return;
    const choices = new Map();
    const put = (command,m) => {
      if (filter && !filter.has(command)) return;
      const source=scoped ? atLocation(command) : command;
      const context = spec.context ?? spec.before?.[0]?.context;
      const label=rewriteOptionLabel(source,level,context,source,m,scoped);
      const alias=level.courseLocale==='zh' && level.ruleLabels?.[label];
      choices.set(command,typeof alias==='string' ? alias : label);
    };
    for (const base of bases) {
      const source=stage(base.text), probe=baseRule(source), matches=values(source);
      if (!easy || !probe || (indexed && matches.length)) {
        const m = indexed ? matches.find(m=>m.occurrence === occurrenceOf(source)) : matches.find(m=>m.auto);
        put(source,hard ? null : m);
      }
      if (!indexed && !hard && !chooseRule) for (const m of matches) {
        if (!m.instance) continue;
        const command=withTerm(source,m.instance.term);
        if (rewriteStep(block,command)) put(command,m);
      }
    }
    if (selected) {
      const observed = values(selected.text);
      const term = rewriteRules(selected.text)?.rules[0]?.term;
      const verified = observed.some(m => m.instance?.term === term || (indexed && m.occurrence === occurrenceOf(selected.text)));
      if (!palette || !easy || verified) {
        put(selected.text, hard ? null : observed.find(m => indexed ? m.occurrence === occurrenceOf(selected.text) : m.auto));
      }
    }
    let command = selected?.text;
    if (palette && !choices.has(command)) command=chooseRule ? null : choices.keys().next().value;
    current = command ? rewriteStep(block,command) || (command===selected?.text ? selected : null) : null;

    const anchor=command || selected?.text || '';
    const matches=values(anchor);
    const selectedN=occurrenceOf(anchor);
    currentMatch=matches.find(m=>indexed ? m.occurrence===selectedN : m.auto);
    if (!indexed && !currentMatch) {
      for (const base of bases) {
        const m=values(base.text).find(m=>m.instance && withTerm(base.text,m.instance.term)===command);
        if (m) {currentMatch={...m,autoAfter:m.instance.after}; break;}
      }
    }
    if (currentMatch && command && !hard) put(command,currentMatch);
    const menu=scoped ? [...choices].map(([cmd,label])=>[atLocation(cmd),label]) : [...choices];
    if (manual && !filter && block.code.includes('{arg}')) menu.push([':manual',msg('手动输入…','Enter manually…')]);
    if (!choices.size || (chooseRule && !command)) menu.unshift(['',msg('选择规则…','Select a rule…')]);
    options(rule,menu,scoped && command ? atLocation(command) : command);
    rule.title = choices.get(command) || '';
    rule.disabled=!choices.size && (!manual || !!filter);

    position.hidden=!indexed || hard;
    number.hidden=!indexed || !hard;
    if (indexed) {
      const places=matches.map(m=>[String(m.occurrence),msg('第 {n} 处','Occurrence {n}',{n:m.occurrence})]);
      if (selectedN && !places.some(([v])=>v===String(selectedN))) {
        if (!easy || !palette) places.unshift([String(selectedN),msg('第 {n} 处','Occurrence {n}',{n:selectedN})]);
        else if (places.length && current) {
          const alternative=atOccurrence(current.text,Number(places[0][0]));
          current=rewriteStep(block,alternative);
          currentMatch=matches[0];
        } else current=null;
      }
      options(position,places,String(occurrenceOf(current?.text) || selectedN || ''));
      position.disabled=!places.length; if (doc.activeElement !== number) number.value=String(selectedN || 1);
    }
    const probe=baseRule(anchor);
    const needPage=[...pages].find(([,v])=>v.next);
    const needsRetry=failed.size>0;
    more.hidden = hard ? (!expanded || !needsRetry) : !needPage && !needsRetry;
    more.disabled=!!inFlight.size;
    more.textContent = needPage && !hard ? (indexed ? msg('更多位置','More occurrences') : msg('更多规则','More rules')) : msg('重试匹配','Retry');
    const needsArgument = pages.get(probe)?.reason === 'pattern-needs-argument';
    status.textContent = filter && filter.state==='loading' ? msg('筛选中…','Filtering…')
      : filter && filter.state==='unavailable' ? msg('暂时无法检查改写规则','Cannot check rewrite rules right now')
      : filter && filter.state==='done' && !choices.size ? msg('这里没有匹配的规则','No rules match here')
      : needsArgument && !hard ? msg('请指定定理参数','Supply a rule argument')
      : easy && palette && !current && !inFlight.size && !needsRetry && pages.size && spec.state==='ready'
      ? msg('无可用匹配','No matching rule') : '';
    status.hidden=!status.textContent;
    const scope=rewriteRules(anchor)?.location;
    const from=currentMatch?.before;
    const to=indexed ? currentMatch?.after : currentMatch?.autoAfter;
    const pair=from && to ? [from,to] : (!palette ? observedComparison(spec.before,spec.after,scope) : null);
    toggle.hidden=!pair && !(lookup && probe && spec.state==='ready');
    toggle.textContent=expanded ? '▾' : '▸';
    toggle.setAttribute('aria-expanded',String(expanded && !toggle.hidden));
    panel.hidden=!expanded || toggle.hidden;
    if (!panel.hidden) {
      const waiting=inFlight.size>0;
      const term = rewriteRules(anchor)?.rules[0]?.term;
      const inferred = currentMatch?.instantiatedTerm;
      const instance = inferred && inferred !== term ? inferred : '';
      const view=JSON.stringify([pair,instance,waiting]);
      if (labels.get(panel)!==view) {
        labels.set(panel,view);panel.replaceChildren();
        if (pair) {
          if (instance) {
            const used=el('code','rewrite-instance'); used.textContent=instance; panel.append(used);
          }
          const before=el('code'), arrow=el('span'), after=el('code');
          before.textContent=pair[0];after.textContent=pair[1];arrow.textContent=' ⇒ ';
          panel.append(before,arrow,after);
        } else panel.textContent=waiting ? msg('匹配中…','Finding matches…') : msg('暂无改写结果','No rewrite result');
      }
    }
    below.hidden=status.hidden && more.hidden && panel.hidden;
    onReady?.(current,currentMatch);
  }
  async function fetchPage(base, start=1, onlySelected=false) {
    if (!lookup || !base || spec?.state!=='ready' || inFlight.has(base) || (start===1 && pages.has(base))) return;
    const token=generation;const active=()=>!dead && token===generation;
    inFlight.add(base);failed.delete(base);
    try {
      const page=await lookup(level,spec.prefix,base,active,start,!indexed && !hard);
      if (!active()) return;
      if (!page?.available) {
        if (['pattern-needs-argument','unsupported-signature','unsupported-rule','unsupported-location'].includes(page?.reason)) {
          pages.set(base,{matches:[],next:null,reason:page.reason});
        } else failed.set(base,{start,onlySelected});
        return;
      }
      const existing=pages.get(base)?.matches || [];
      const added=onlySelected ? page.matches.filter(m=>m.occurrence === start) : page.matches;
      const merged=new Map([...existing,...added].map(m=>[m.occurrence,m]));
      const next=onlySelected ? pages.get(base)?.next : page.next;
      pages.set(base,{...page,next,matches:[...merged.values()].sort((a,b)=>a.occurrence-b.occurrence)});
    } catch { if (active()) failed.set(base,{start,onlySelected}); } finally {
      if (active()) {
        inFlight.delete(base);
        loadSelectedPosition();
        paint();
      }
    }
  }
  function loadSelectedPosition() {
    const base=baseRule(selected?.text || ''), n=occurrenceOf(selected?.text), page=pages.get(base);
    if (!n || !page?.next || n < page.next || inFlight.has(base) || page.matches.some(m=>m.occurrence === n)) return;
    const key=JSON.stringify([base,n]);
    if (checkedPositions.has(key)) return;
    checkedPositions.add(key);
    void fetchPage(base,n,true);
  }
  function request() {
    if (!spec || spec.state!=='ready' || dead || ((hard || chooseRule) && !expanded)) return;
    asked=true;
    const sources=easy ? bases.map(b=>b.text) : [];
    if (selected) sources.push(selected.text);
    else if (current) sources.push(current.text);
    for (const source of sources) {
      const base=baseRule(source);
      if (base && !failed.has(base)) void fetchPage(base);
    }
    loadSelectedPosition();
  }
  function commit(command) {
    const step=rewriteStep(block,command);
    if (!step) return;
    selected=step;paint();
    onChange?.(step,expanded);
    if (!dead) request();
  }
  rule.addEventListener('change',()=>{
    if (rule.value===':manual') {
      paint();
      const active=current || selected;
      const argument=scoped && active ? rewriteStep(block,atLocation(active.text))?.argument : active?.argument;
      manual?.(argument || '',arg=>{
        const value=scoped && !arg.trim().startsWith('[') ? '['+arg.trim()+']' : arg;
        const step=builtInStep(block,value,true);
        if(step) commit(scoped ? atLocation(step.text,destination) : step.text);
      });
    } else if (rule.value) commit(scoped ? atLocation(rule.value,destination) : rule.value);
  });
  if (location) location.addEventListener('change',()=>{
    const active=current || selected;
    destination=location.value;
    resetMatches();
    updateScope();
    if (active) commit(atLocation(active.text,destination));
    else { paint(); request(); }
  });
  position.addEventListener('change',()=>{if (current) commit(atOccurrence(current.text,Number(position.value)));});
  number.addEventListener('change',()=>{if (current) commit(atOccurrence(current.text,Number(number.value)));number.value=String(occurrenceOf(selected?.text) || 1);paint();});
  toggle.addEventListener('click',()=>{expanded=!expanded;onToggle?.(expanded);if(expanded)request();paint();});
  for (const event of ['focus','pointerdown','theorem-open']) rule.addEventListener(event,request);
  position.addEventListener('focus',request);
  more.addEventListener('click',()=>{
    const page = [...pages].find(([,v])=>v.next);
    if (!hard && page) { void fetchPage(page[0],page[1].next); return; }
    for (const [base,attempt] of [...failed]) void fetchPage(base,attempt.start,attempt.onlySelected);
  });
  function resetMatches() {
    generation++;
    pages.clear(); failed.clear(); inFlight.clear(); checkedPositions.clear();
    lookup?.retire?.();
  }
  return {header,below,update(next) {
    const nextKey=scoped ? (next.context ?? next.before?.[0]?.context ?? []).join('\n') : undefined;
    const changed=!spec || spec.prefix!==next.prefix || spec.state!==next.state || contextKey!==nextKey;
    if (changed) resetMatches();
    const repaint=changed || spec.context!==next.context || spec.before!==next.before || spec.after!==next.after;
    contextKey=nextKey;
    spec=next;
    if (scoped && changed) updateScope();
    if (repaint) paint();
    if (next.auto!==false && (expanded || !hard && (easy || indexed || !palette || asked)) &&
        !doc.defaultView?.navigator?.connection?.saveData) request();
  },destroy(){dead=true;filter?.update(level,'',[],'off');resetMatches();}};
}
