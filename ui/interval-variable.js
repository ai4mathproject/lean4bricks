import {msg} from '../i18n/ui.js';
import {bindings} from './rewrite-scope.js';
import {builtInStep} from './model.js';

// Follow the student's local names. Lean checks the actual inequalities.
export function intervalVariables(context=[]) {
  const locals=bindings(context);
  const lower=new Map(), ranges=new Map();
  for(const type of locals.values()) {
    const [left,right,...rest]=type.split(/\s*<\s*/u);
    if (!right || rest.length) continue;
    if (/^\d+$/u.test(left) && locals.get(right)==='Nat') lower.set(right,left);
    if (lower.has(left) && /^\d+$/u.test(right) && BigInt(right) <= BigInt(lower.get(left))+26n)
      ranges.set(left,lower.get(left)+' < '+left+' < '+right);
  }
  return ranges;
}

export function createIntervalVariable(doc, block, initial, palette, onChange) {
  const node=doc.createElement('label');
  node.className='rewrite-destination';
  const caption=doc.createElement('span');
  caption.textContent=msg('变量','Variable');
  const menu=doc.createElement('select');
  menu.className='rewrite-location interval-variable';
  menu.setAttribute('aria-label',msg('区间内的自然数变量','Bounded natural number'));
  node.append(caption,menu);
  let selected=initial;
  function select(name) {
    selected=name;
    menu.value=name;
    onChange(builtInStep(block,name,true));
  }
  menu.addEventListener('change',()=>select(menu.value));
  return {node,update(context) {
    const variables=intervalVariables(context);
    if (!palette && selected && !variables.has(selected)) variables.set(selected,selected);
    menu.replaceChildren(...Array.from(variables,([name,range])=>{
      const option=doc.createElement('option');
      option.textContent=option.value=name;
      option.title=range;
      return option;
    }));
    if (!variables.size) return false;
    if (palette && !variables.has(selected)) select(variables.keys().next().value);
    else menu.value=selected;
    return true;
  }};
}
