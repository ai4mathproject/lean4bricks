import {projections,resolveChoice} from './scoped-terms.js';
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

// A plain cases/induction can leave Lean-generated names containing ✝.
// These cannot be used as ordinary terms until the learner names them.
export function anonymousCount(context=[]) {
  return context.flatMap(row=>row.split(' : ')[0].split(/\s+/u)).filter(name=>name.includes('✝')).length;
}

// Include data as well as proofs. For example, exact n can solve a Nat goal.
// Suggestions are deliberately not a type checker. Lean decides validity.
export function localTerms(level,context,block) {
  const locals=bindings(practiceContext(level,context));
  const entries=new Map();
  const count=block?.whenAnonymous ? anonymousCount(context) : 0;
  if(count){
    const names=[];
    let n=0;
    while(names.length<count) {
      const next=n<2 ? ['u','v'][n] : 'u'+n;
      if(!locals.has(next)) names.push(next);
      n++;
    }
    entries.set(names.join(' '),'');
  }
  if (!block?.expressionsOnly) {
    for (const [name,type] of locals) {
      if (!/^(?:Prop|Type|Sort)(?:\s|$)/u.test(type)) entries.set(name,type);
    }
    if (level?.projectPairs && /^(?:exact|apply) /.test(block?.code)) {
      for (const [name,type] of projections(locals)) entries.set(name,type);
    }
  }
  for (const choice of block?.scopedChoices ?? []) {
    const value=resolveChoice(choice,locals);
    if (value && !entries.has(value)) entries.set(value,'');
  }
  return entries;
}
