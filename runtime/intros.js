import {tacticNames} from '../ui/tactic-labels.js';
// Lean's bare intros normally creates inaccessible identifiers. Only opt
// into this setting for lessons where the next brick must reuse those names.
export function enableIntros(level) {
  if (!level.blocks.some(b=>b.code==='intros')) {
    const i=level.blocks.findIndex(b=>b.code==='intro {arg}');
    level.blocks.splice(i+1,0,{id:'lean-intros',code:'intros'});
  }
  const block=level.blocks.find(b=>b.code==='intros');
  Object.assign(block,{argumentKind:'intros',label:tacticNames.intros.zh,labels:tacticNames.intros});
  level.prelude+='\nset_option tactic.hygienic false';
  return level;
}
