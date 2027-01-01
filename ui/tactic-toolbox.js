import {useTactic} from '../runtime/use.js';
import {bindings,practiceContext} from './rewrite-scope.js';

// Compile the opt-in Lean authoring API once, not on every palette refresh.
// Keep original templates and stable ids so saved proofs survive migration.
const templates = new Map([
  ['exact', {liveFacts:true}], ['apply', {liveFacts:true}],
  ['intro', {argumentKind:'name',groupBinders:true,args:['h']}],
  ['have', {argumentKind:'have'}],
  ['cases', {liveFacts:true}], ['induction', {liveFacts:true}],
  ['rw', {selectLocation:true}],
  ['simp', {code:'simp at {arg}', argumentKind:'location', args:['⊢']}],
  ['use', {argumentKind:'witness',liveFacts:true}],
  ['constructor', {code:'constructor'}], ['rfl', {code:'rfl'}]
]);

export function tacticToolbox(level,page=level.referencePage) {
  if (!level.tactics?.length) return level;
  const theorems = page?.theorems ?? level.priorTheorems ?? [];
  const terms = [...new Set([...(level.terms ?? []), ...theorems.map(t=>t.name).filter(Boolean)])];
  const blocks = level.tactics.flatMap(name => {
    const spec = templates.get(name);
    if (!spec) throw new Error('Unknown tactic: '+name);
    const args = ['exact','apply'].includes(name) ? terms : [];
    const block = {id:name+'-arg',code:name+' {arg}',args,...spec,contextual:true};
    if (name==='simp') return [block, {
      id:'simp-lemma',code:'simp [{arg}]',args:terms,liveFacts:true,contextual:true
    }];
    return [block];
  });
  const prelude = level.tactics.includes('use') && !level.prelude?.includes(useTactic)
    ? [level.prelude,useTactic].filter(Boolean).join('\n\n') : level.prelude;
  return {...level,prelude,priorTheorems:theorems,composable:true,blocks:[...level.blocks,...blocks]};
}

// Include data as well as proofs. For example, exact n can solve a Nat goal.
// Suggestions are deliberately not a type checker. Lean decides validity.
export function localTerms(level,context,block) {
  const entries = bindings(practiceContext(level,context));
  const available=new Set(entries.keys());
  for (const [name,type] of entries) {
    if (/^(?:Prop|Type|Sort)(?:\s|$)/u.test(type)) entries.delete(name);
  }
  // Optional projection and pattern choices may refer to names introduced
  // inside one branch. Never offer them after their binders go out of scope.
  if (block?.expressionsOnly) entries.clear();
  for (const {value,requires} of block?.scopedChoices ?? []) {
    if (!entries.has(value) && requires.every(name=>available.has(name))) entries.set(value,'');
  }
  return entries;
}
