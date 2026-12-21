import {msg} from '../i18n/ui.js';
import {builtInStep,choices} from './model.js';
import {hypothesisLocations} from './rewrite-scope.js';

export function splitApplication(arg='') {
  const parts=/^(.+?)\s+at\s+([\p{L}_][\p{L}\p{M}\p{N}_'₀-₉]*)$/u.exec(arg);
  return parts ? {term:parts[1],location:parts[2]} : {term:arg,location:'⊢'};
}

export function applyStep(block,term,location='⊢') {
  if (!term?.trim()) return null;
  const forward=location!=='⊢';
  if (forward && (!block.applyAt || !/^[\p{L}_][\p{L}\p{M}\p{N}_'₀-₉]*$/u.test(location))) return null;
  const known=choices(block).some(o=>o.value===term);
  return builtInStep(block,forward?term+' at '+location:term,forward||!known);
}

// The rule and destination are edited independently. Persist the generated
// command as one ordinary apply brick, including when it came from code mode.
export function createApplyLocation(doc,{block,level,initial,ruleSelect,palette,assisted,onChange}) {
  const node=doc.createElement('div');
  node.className='apply-controls';
  const label=doc.createElement('label');
  label.className='rewrite-destination';
  const at=doc.createElement('select');
  at.className='rewrite-location apply-location';
  at.setAttribute('aria-label',msg('应用对象','Apply to'));
  label.append(msg('作用于','At'),at);
  let {term,location}=splitApplication(initial);
  let previous;
  const forward=()=>location!=='⊢';
  const rule=ruleSelect(term,chosen=>{
    const parsed=splitApplication(chosen);
    term=parsed.term;
    if (parsed.location!=='⊢') location=parsed.location;
    publish();
  });
  rule.classList.add('apply-rule');
  node.append(rule,label);
  function sync(){
    rule.hidden=assisted && !forward();
    at.value=location;
    at.title=at.selectedOptions[0]?.title || '';
  }
  function publish() {
    sync();
    onChange(applyStep(block,term,location));
  }
  at.addEventListener('change',()=>{
    location=at.value;
    if(assisted && palette && !forward()) {
      // A choice made for a hypothesis has not been verified for the goal.
      term='';
      rule.selectedIndex=-1;
    }
    publish();
  });
  return {node,forward,update(context) {
    if (!context && previous!==undefined) return;
    const key=context?.join('\n') ?? null;
    if(key===previous) return;
    previous=key;
    const names=hypothesisLocations(context,level);
    const stale=forward() && !names.has(location);
    if(stale && (!palette || !context)) names.set(location,location);
    at.replaceChildren(...['⊢',...names.keys()].map(name=>{
      const opt=doc.createElement('option');
      opt.value=name;
      opt.textContent=name==='⊢'?msg('目标','Goal'):name;
      opt.title=names.get(name) || opt.textContent;
      return opt;
    }));
    if (stale && palette && context) {
      location='⊢';
      if(assisted){term='';rule.selectedIndex=-1;}
      publish();
    } else sync();
  }};
}
