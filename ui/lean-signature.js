import {close,groupEnd} from './lean-words.js';

const id = /^[\p{L}_][\p{L}\p{N}\p{M}_'₀-₉]*(?:\.[\p{L}_][\p{L}\p{N}\p{M}_'₀-₉]*)*$/u;
function arrow(s) {
  for (let i=0;i<s.length;i++) {
    if (close[s[i]]) { const end = groupEnd(s,i); if(end<0) return -1; i=end-1; }
    else if (s[i]==='→') return i;
  }
  return -1;
}

export function parseSignature(term,type) {
  const parameters = [];
  let rest = type.trim();
  const base = {term,type,parameters};
  while (rest) {
    if (rest.startsWith('∀ ')) {
      rest = rest.slice(2).trimStart();
      // A textbook declaration can contain an unparenthesized typed
      // binder even in the codomain of a function (P → ∀ x : R, Q x).
      if (!close[rest[0]]) {
        const bare=/^([\p{L}\p{M}\p{N}_'₀-₉ ]+?)\s*:\s*/u.exec(rest);
        if (!bare) return {...base,conclusion:rest,parsed:false};
        const names=bare[1].trim().split(/\s+/u);
        let i=bare[0].length;
        while(i<rest.length && rest[i]!==',') {
          i=close[rest[i]]?groupEnd(rest,i):i+1;
          if(i<0) return {...base,conclusion:rest,parsed:false};
        }
        const domain=rest.slice(bare[0].length,i).trim();
        if(!domain || i===rest.length || names.some(n=>!id.test(n))) return {...base,conclusion:rest,parsed:false};
        parameters.push(...names.map(name=>({name,type:domain,implicit:false,anonymous:name==='_'})));
        rest=rest.slice(i+1).trimStart();
        continue;
      }
      while (rest[0] !== ',') {
        if (!close[rest[0]]) return {...base,conclusion:rest,parsed:false};
        const end = groupEnd(rest,0);
        if (end<0) return {...base,conclusion:rest,parsed:false};
        const inner = rest.slice(1,end-1);
        const at = inner.indexOf(' : ');
        if (at < 0) return {...base,conclusion:rest,parsed:false};
        const names = inner.slice(0,at).trim().split(/\s+/u);
        if (names.some(n=>!id.test(n))) return {...base,conclusion:rest,parsed:false};
        parameters.push(...names.map(name=>({name,type:inner.slice(at+3),implicit:rest[0]!=='(',anonymous:name==='_'})));
        rest = rest.slice(end).trimStart();
      }
      rest = rest.slice(1).trimStart();
      continue;
    }
    const pos = arrow(rest);
    if (pos < 0) break;
    const left = rest.slice(0,pos).trim();
    let named = false;
    if (close[left[0]] && groupEnd(left,0) === left.length) {
      const inside = left.slice(1,-1), at = inside.indexOf(' : ');
      if (at > 0 && id.test(inside.slice(0,at))) {
        parameters.push({name:inside.slice(0,at),type:inside.slice(at+3),implicit:left[0]!=='('}); named=true;
      }
    }
    if (!named) parameters.push({name:'arg'+(parameters.length+1),type:left,implicit:false,anonymous:true});
    rest=rest.slice(pos+1).trimStart();
  }
  return {...base,conclusion:rest,parsed:true};
}
