// Templates are menu suggestions. They never edit an existing proof or
// replace Lean's check. Map complete identifiers, leaving field names alone.
import {close,groupEnd} from './lean-words.js';

const symbol=/(?<![.\p{L}\p{N}\p{M}_'₀-₉])[\p{L}_][\p{L}\p{M}\p{N}_'₀-₉]*/gu;
export function identifiers(source) {
  return [...new Set(source.match(symbol)??[])];
}
export function substituteLocals(text,names) {
  return text.replace(symbol,name=>names.get(name)??name);
}

export function localType(declaration) {
  return declaration.split(' := ')[0].trim();
}

// When a quantifier binds a name again it stops referring to the outer
// local. Do not substitute it in the quantified body.
function instantiateType(type,mapping) {
  const bound=type.match(/^[∀∃]\s*\(?([\p{L}\p{M}\p{N}_' ]+?)\s*(?=:|,)/u);
  const pi=type.match(/^\(([\p{L}\p{M}\p{N}_' ]+?)\s*:/u);
  if(!bound && !pi) return substituteLocals(type,mapping);
  const outer=new Map(mapping);
  for(const key of identifiers((bound??pi)[1])) outer.delete(key);
  return substituteLocals(type,outer);
}

function tidy(type) {
  return localType(type).replace(/\s+/gu,' ').replace(/¬\s+/gu,'¬');
}

// Parameters come in declaration order so a later type can mention earlier
// terms. For repeated domains, remember their order within the group.
// A different branch can legitimately reuse a name with a different type.
export function resolveChoice(choice,locals) {
  if (!choice.requires.every(name=>locals.has(name))) return null;
  if (!choice.parameters?.length && !choice.binders?.length) return choice.value;
  const mapping=new Map(), used=new Set(choice.requires);
  for (const [formal,type,ordinal,peerCount] of choice.parameters??[]) {
    const expected=tidy(instantiateType(type,mapping));
    const peers=[...locals].filter(([,actual])=>tidy(actual)===expected);
    const names=peers.map(([name])=>name).filter(name=>!used.has(name));
    const samePosition=peers.length===peerCount && peers[ordinal]?.[0];
    const key=[samePosition,formal].find(name=>names.includes(name))
      ?? (names.length===1?names[0]:null);
    if(!key) return null;
    mapping.set(formal,key);
    used.add(key);
  }
  // A renamed input must not be captured by an inner lambda or pattern.
  const reserved=new Set([...locals.keys(),...identifiers(choice.value)]);
  for(const name of choice.binders??[]) {
    if(!used.has(name) || mapping.has(name)) continue;
    let suffix=1;
    while(reserved.has(name+suffix)) suffix++;
    mapping.set(name,name+suffix);
    reserved.add(name+suffix);
  }
  return substituteLocals(choice.value,mapping);
}

function unwrap(source) {
  let s=source.trim();
  while(s.startsWith('(') && groupEnd(s,0)===s.length) s=s.slice(1,-1).trim();
  return s;
}

// Only project an outer product or conjunction. In particular, never offer
// h.1 for the implication P → Q ∧ R, or for an existential or a disjunction.
export function pairTypes(source,base) {
  const type=unwrap(localType(source));
  if(/^(?:[∀∃Σ]|fun\b|let\b|if\b|match\b)/u.test(type)) return;
  let at=-1;
  for(let i=0;i<type.length;i++) {
    const ch=type[i];
    if(close[ch]){
      const end=groupEnd(type,i);
      if(end<0) return;
      i=end-1;
    } else if ('→↔∨≃⊕'.includes(ch)) return;
    else if (ch==='∧'||ch==='×') {
      if(at===-1) at=i;
    }
  }
  if(at<0) return;
  const left=type.slice(0,at).trim(),right=type.slice(at+1).trim();
  if (!left || !right) return;
  const binder=left.match(/^\(([\p{L}_][\p{L}\p{N}_']*)\s*:\s*(.+)\)$/u);
  if(binder) return [binder[2],substituteLocals(unwrap(right),new Map([[binder[1],base+'.1']]))];
  return [unwrap(left),unwrap(right)];
}

export function projections(locals) {
  const result=new Map();
  for (const [name,type] of locals) {
    const parts=pairTypes(type,name);
    if(parts) {
      parts.forEach((part,i)=>result.set(name+'.'+(i+1),part));
      continue;
    }
    // Simple proposition / type variables, not general infix expressions.
    // More elaborate applications still go through Lean's signature probe.
    const fields=localType(type).match(/^([\p{L}\p{N}_']+) (↔|≃) ([\p{L}\p{N}_']+)$/u);
    if(!fields) continue;
    const [,left,op,right]=fields;
    if(op==='↔'){
      result.set(name+'.mp',left+' → '+right);
      result.set(name+'.mpr',right+' → '+left);
    } else {
      result.set(name+'.toFun',left+' → '+right);
      result.set(name+'.invFun',right+' → '+left);
      result.set(name+'.left_inv','∀ (a : '+left+'), '+name+'.invFun ('+name+'.toFun a) = a');
      result.set(name+'.right_inv','∀ (b : '+right+'), '+name+'.toFun ('+name+'.invFun b) = b');
    }
  }
  return result;
}
