import {msg} from '../i18n/ui.js';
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
  manual, onChange, onReady, onToggle, expanded=false}) {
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

  const bases = (presets.length ? presets.map(opt=>builtInStep(block,opt.value,opt.free)) : [builtInStep(block)]).filter(Boolean);
  const easy = difficulty === 'easy', hard = difficulty === 'hard';
  const indexed = /^(?:nth_rw|nth_rewrite)\b/u.test(block.code) || !!occurrenceOf(initial?.text || bases[0]?.text || '');
  header.append(rule);
  if (indexed && hard) {
    const label=el('label','rewrite-number-field');
    const symbol=el('span'); symbol.setAttribute('aria-hidden','true'); symbol.textContent='#';
    label.append(symbol,number);header.append(label);
  } else if (indexed) header.append(position);
  header.append(toggle);
  const legacy = indexed && !/^(?:nth_rw|nth_rewrite)\b/u.test(block.code) && !occurrenceOf(bases[0]?.text || '');
  let selected = initial || bases[0], spec, generation=0, dead=false, asked=false;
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
  function paint() {
    if (!spec || dead) return;
    const choices = new Map();
    const put = (command,m) => choices.set(command,rewriteOptionLabel(command,level,spec.context,command,m));
    for (const base of bases) {
      const source=stage(base.text), probe=baseRule(source), matches=values(source);
      if (!easy || !probe || (indexed && matches.length)) {
        const m = indexed ? matches.find(m=>m.occurrence === occurrenceOf(source)) : matches.find(m=>m.auto);
        put(source,hard ? null : m);
      }
      if (!indexed && !hard) for (const m of matches) {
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
    if (palette && !choices.has(command)) command=choices.keys().next().value;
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
    const menu=[...choices];
    if (manual && block.code.includes('{arg}')) menu.push([':manual',msg('手动输入…','Enter manually…')]);
    if (!choices.size) menu.unshift(['',msg('选择规则…','Select a rule…')]);
    options(rule,menu,command);
    rule.disabled=!choices.size && !manual;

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
    status.textContent = needsArgument && !hard ? msg('请指定定理参数','Supply a rule argument')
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
    if (!spec || spec.state!=='ready' || dead || (hard && !expanded)) return;
    asked=true;
    const sources=easy ? bases.map(b=>b.text) : [];
    if (selected) sources.push(selected.text);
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
      manual?.(selected?.argument || '',arg=>{
        const step=builtInStep(block,arg,true);if(step)commit(step.text);
      });
    } else if (rule.value) commit(rule.value);
  });
  position.addEventListener('change',()=>{if (current) commit(atOccurrence(current.text,Number(position.value)));});
  number.addEventListener('change',()=>{if (current) commit(atOccurrence(current.text,Number(number.value)));number.value=String(occurrenceOf(selected?.text) || 1);paint();});
  toggle.addEventListener('click',()=>{expanded=!expanded;onToggle?.(expanded);if(expanded)request();paint();});
  for (const event of ['focus','pointerdown']) rule.addEventListener(event,request);
  position.addEventListener('focus',request);
  more.addEventListener('click',()=>{
    const page = [...pages].find(([,v])=>v.next);
    if (!hard && page) { void fetchPage(page[0],page[1].next); return; }
    for (const [base,attempt] of [...failed]) void fetchPage(base,attempt.start,attempt.onlySelected);
  });
  return {header,below,update(next) {
    const changed=!spec || spec.prefix!==next.prefix || spec.state!==next.state;
    if (changed) {generation++;pages.clear();failed.clear();inFlight.clear();checkedPositions.clear();lookup?.retire?.();}
    const repaint=changed || spec.context!==next.context || spec.before!==next.before || spec.after!==next.after;
    spec=next;
    if (repaint) paint();
    if (next.auto!==false && (expanded || !hard && (easy || indexed || !palette || asked)) &&
        !doc.defaultView?.navigator?.connection?.saveData) request();
  },destroy(){dead=true;generation++;lookup?.retire?.();}};
}
