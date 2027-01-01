// A reference, a literal and an application all produce a term. Only the
// enclosing tactic becomes a proof step, so incomplete slots never reach Lean.
import {close,groupEnd,words} from './lean-words.js';

const ident=/^[\p{L}_][\p{L}\p{M}\p{N}_'₀-₉]*(?:\.(?:[\p{L}_][\p{L}\p{M}\p{N}_'₀-₉]*|[1-9]\d*))*$/u;
const grouped=s=>!!close[s[0]] && groupEnd(s,0)===s.length;
const atom=s=>ident.test(s) || /^\d+$/u.test(s) || grouped(s);

export const asArgument=text=>atom(text)?text:'('+text+')';

export const ref=(name='')=>({kind:'ref',name});
export const value=(text='')=>({kind:'value',text});
export const application=(fn=null,args=[null])=>({kind:'app',fn,args});

export function termText(term) {
  if (!term) return null;
  if (term.kind==='ref') return ident.test(term.name) && term.name!=='_' ? term.name : null;
  if (term.kind==='value') {
    const input=term.text.trim().replaceAll('，',',').replaceAll('（','(').replaceAll('）',')');
    if (!input || /[\r\n\u2028\u2029]/u.test(input)) return null;
    return /^-?\d+\s*,\s*-?\d+$/u.test(input) ? '('+input+')' : input;
  }
  if (term.kind!=='app' || !term.args.length) return null;
  const parts=[term.fn,...term.args].map(termText);
  if (parts.some(s=>!s)) return null;
  return parts.map(asArgument).join(' ');
}

// Only decompose the application syntax we can round-trip. An unrecognized
// expression (infix, lambda, annotated proof, etc.) remains a single term.
export function readTerm(text) {
  const src=text.trim();
  if (!src) return null;
  if (ident.test(src) && src!=='_') return ref(src);
  const tokens=words(src);
  if (tokens.length<2 || !tokens.every(atom) || /^(fun|by|let|if|match)$/u.test(tokens[0])) return value(src);
  const nodes=tokens.map(s=>{
    if (s.startsWith('(') && grouped(s)) {
      const inner=readTerm(s.slice(1,-1));
      if (inner?.kind==='app') return inner;
    }
    return ident.test(s) && s!=='_' ? ref(s) : value(s);
  });
  const tree=application(nodes[0],nodes.slice(1));
  return termText(tree)===src ? tree : value(src);
}
