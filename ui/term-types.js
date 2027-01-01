import {localType,projections} from './scoped-terms.js';
import {parseSignature} from './lean-signature.js';
import {termText} from './term-bricks.js';
import {bindings} from './rewrite-scope.js';

// The header may omit inferable binder types. Show slots immediately, then
// replace these display-only types with the elaborated signature from Lean.
export function slotParams(name,type='') {
  const annotated=type.replace(/∀\s+([\p{L}\p{M}\p{N}_'₀-₉ ]+?)\s*,/gu,'∀ ($1 : ?),')
    .replace(/∀\s*\{([\p{L}\p{M}\p{N}_'₀-₉ ]+)\}/gu,'∀ {$1 : ?}');
  const result=parseSignature(name,annotated);
  return result.parameters.filter(p=>!p.implicit);
}

// The menu can offer to expand a negation without obliging a have editor
// to supply that argument when the learner needs the negation itself.
export function menuParams(name,type='') {
  const parameters=slotParams(name,type);
  if(parameters.length) return parameters;
  // In Lean, Not P is definitionally P → False. An unparenthesized
  // conjunction/disjunction is not itself a negative hypothesis.
  const tail=type.trim();
  if (/^¬+\s*(?:[\p{L}_][\p{L}\p{N}_'₀-₉]*|\([^()]+\))$/u.test(tail)) {
    parameters.push({name:'arg'+(parameters.length+1),type:tail.slice(1).trim(),anonymous:true,implicit:false});
  }
  return parameters;
}

export function typeEnvironment(level,context) {
  const types=new Map((level?.terms ?? []).map(name=>[name,'']));
  for(const item of level?.referencePage?.theorems ?? level?.priorTheorems ?? []) {
    const decl=item.declaration ?? item.signature;
    if(!decl || !item.name || !decl.startsWith(item.name)) continue;
    const suffix=decl.slice(item.name.length).trim();
    types.set(item.name,suffix.startsWith(':')?suffix.slice(1).trim():'');
  }
  const locals=bindings(context);
  for (const [name,type] of locals) types.set(name,localType(type));
  if(level?.projectPairs) for(const [name,type] of projections(locals)) types.set(name,type);
  // Some authored courses offer a fixed constructor rather than a generic apply block.
  for (const b of level?.blocks ?? []) {
    const fixed=/^(?:apply|exact) ([\w.]+) \{arg\}$/u.exec(b.code)?.[1];
    if (fixed && b.argumentKind!=='witness' && !types.has(fixed)) types.set(fixed,'');
  }
  return types;
}

export function parameterTypes(params,args) {
  const bound=new Map();
  return params.map((param,i)=>{
    const next={...param,type:param.type.replace(/[\p{L}_][\p{L}\p{M}\p{N}_'₀-₉]*/gu,t=>bound.get(t)??t)};
    const arg=termText(args[i]);
    if(arg && !param.anonymous && param.name!=='_') {
      bound.set(param.name,/\s/u.test(arg)?'('+arg+')':arg);
    }
    return next;
  });
}

// Named holes are for an independent read-only inspection, never for grading.
export function inspectable(term) {
  const holes=new Map();
  function fill(t,path) {
    if(!t || (t.kind!=='app' && !termText(t))) {
      const id='brickSlot'+holes.size;
      holes.set(id,path);
      return {kind:'value',text:'?'+id};
    }
    if(t.kind!=='app') return t;
    if (!t.fn || (t.fn.kind!=='app' && !termText(t.fn))) return null;
    return {kind:'app',fn:fill(t.fn,path+'.fn'),args:t.args.map((a,i)=>fill(a,path+'.'+i))};
  }
  return {text:termText(fill(term,'root')),holes};
}

// An unapplied suffix can become subgoals in apply, or be inferred by rw.
// Empty slots in the middle are never silently skipped.
export function submittedTerm(tree,mode) {
  if (!['apply','rw'].includes(mode) || tree?.kind!=='app') return termText(tree);
  const args=tree.args.slice();
  while(args.length && args.at(-1)===null) args.pop();
  if(tree.fn?.name==='Exists.intro' && !args.length) return null;
  return args.length?termText({...tree,args}):termText(tree.fn);
}
