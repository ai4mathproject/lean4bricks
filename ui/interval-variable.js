import {msg} from '../i18n/ui.js';
import {bindings} from './rewrite-scope.js';
import {builtInStep} from './model.js';

// These are the strict Nat bounds consumed by the course macro in binder
// order. An empty menu still needs to tell the learner what is missing.
function intervalState(context=[]) {
  const locals=bindings(context);
  // Lean marks shadowed names with a dagger. An inaccessible hypothesis
  // still supplies its bound, but a shadowed variable cannot be selected.
  const hiddenVariable=context.some(row=>/^[^:]*✝[^:]*:\s*Nat$/u.test(row));
  const lower=new Map(), ranges=new Map();
  let tooLarge=false;
  for (const row of context) {
    const type=row.match(/^.+?\s+:\s+(.+)$/u)?.[1];
    if (!type) continue;
    const [left,right,...rest]=type.split(/\s*<\s*/u);
    if (!right || rest.length) continue;
    if (/^\d+$/u.test(left) && locals.get(right)==='Nat') lower.set(right,left);
    if (lower.has(left) && /^\d+$/u.test(right)) {
      if (BigInt(right) > BigInt(lower.get(left))+26n) tooLarge=true;
      else ranges.set(left,lower.get(left)+' < '+left+' < '+right);
    }
  }
  const name=lower.keys().next().value;
  const reason=hiddenVariable ? msg('变量重名，请改名','Rename the shadowed variable')
    : tooLarge ? msg('最多枚举 25 个值','Up to 25 values')
    : name ? msg('{name} 缺少上界','Missing upper bound for {name}',{name})
    : msg('需要自然数的上下界','Requires a bounded Nat');
  return {ranges,reason};
}

export function intervalVariables(context) {
  return intervalState(context).ranges;
}

export function createIntervalVariable(doc, block, initial, palette, onChange) {
  const node=doc.createElement('label');
  node.className='rewrite-destination interval-field';
  const caption=doc.createElement('span');
  const menu=doc.createElement('select');
  menu.className='rewrite-location interval-variable';
  menu.setAttribute('aria-label',msg('区间内的自然数变量','Bounded natural number'));
  node.append(caption,menu);
  let selected=initial, previous;
  function select(name) {
    selected=name;
    menu.value=name;
    onChange(name ? builtInStep(block,name,true) : null);
  }
  menu.addEventListener('change',()=>select(menu.value));
  return {node,update(context) {
    const key=context?.join('\n') ?? null;
    if (previous===key) return !menu.disabled;
    previous=key;
    const {ranges,reason}=intervalState(context);
    if (!palette && selected && !ranges.has(selected)) ranges.set(selected,selected);
    menu.hidden=menu.disabled=!ranges.size;
    caption.textContent=ranges.size ? msg('变量','Variable') : reason;
    menu.replaceChildren(...Array.from(ranges,([name,range])=>{
      const option=doc.createElement('option');
      option.textContent=option.value=name;
      option.title=range;
      return option;
    }));
    if (palette && !ranges.has(selected)) select(ranges.keys().next().value ?? '');
    else menu.value=selected;
    return !!ranges.size;
  }};
}
