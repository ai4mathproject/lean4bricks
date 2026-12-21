import {msg} from '../i18n/ui.js';
import {builtInStep} from './model.js';
import {hypothesisLocations} from './rewrite-scope.js';

// The palette follows the active goal. Placed bricks follow the context
// immediately before their step and keep their destination during rechecks.
export function createSimpLocation(doc, block, initial, palette, onChange) {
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
  return {node,update(context) {
    if (!context && last!==undefined) return;
    const key=context?.join('\n') ?? null;
    if (key===last) return;
    last=key;
    locations=hypothesisLocations(context);
    const missing=selected!=='⊢' && !locations.has(selected);
    if (missing && (!palette || !context)) locations.set(selected,'');
    menu.replaceChildren(...['⊢',...locations.keys()].map(value=>{
      const option=doc.createElement('option');
      option.value=value;
      option.textContent=value==='⊢'? msg('目标','Goal') : value;
      option.title=locations.get(value) || option.textContent;
      return option;
    }));
    if (missing && palette && context) choose('⊢');
    else sync();
  }};
}
