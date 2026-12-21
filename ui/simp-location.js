import {parseFocusedSimp,simpSpans} from './focused-simp.js';
import {msg} from '../i18n/ui.js';
import {builtInStep} from './model.js';
import {hypothesisLocations} from './rewrite-scope.js';

// The palette follows the active goal. Placed bricks follow the context
// immediately before their step and keep their destination during rechecks.
export function createSimpLocation(doc, block, initial, palette, onChange, level) {
  const node=doc.createElement('label');
  node.className='rewrite-destination';
  const caption=doc.createElement('span');
  caption.textContent=msg('作用于','At');
  const menu=doc.createElement('select');
  menu.className='rewrite-location simp-location';
  menu.setAttribute('aria-label',msg('化简对象','Simplify at'));
  node.append(caption,menu);
  let selected=initial || '⊢', last, locations=new Map();
  function sync() {
    menu.value=selected;
    menu.title=locations.get(selected) || (selected==='⊢' ? msg('当前目标','Current goal') : selected);
  }
  function choose(value) {
    selected=value;
    sync();
    onChange(builtInStep(block,value,!block.args.includes(value)));
  }
  menu.addEventListener('change',()=>choose(menu.value));
  return {node,menu,choose,update(context,target='') {
    if (!context && last!==undefined) return;
    const key=JSON.stringify([context,target]);
    if (key===last) return;
    last=key;
    locations=hypothesisLocations(context,level);
    const items=new Map();
    for (const [name,text] of [['⊢',target],...locations]) {
      const caption=name==='⊢'?msg('目标','Goal'):name;
      items.set(name,caption);
      for(const part of simpSpans(block,text,name))
        items.set(part.command,caption+' · '+part.label);
    }
    const missing=!items.has(selected);
    const focus=parseFocusedSimp(block,selected);
    if (missing && (!palette || !context))
      items.set(selected,focus ? focus.location+' · '+focus.expression : selected);
    menu.replaceChildren(...Array.from(items,([value,label])=>{
      const option=doc.createElement('option');
      option.value=value;
      option.textContent=label;
      option.title=locations.get(value) || label;
      return option;
    }));
    if (missing && palette && context) choose(items.has(focus?.location)?focus.location:'⊢');
    else sync();
  }};
}
